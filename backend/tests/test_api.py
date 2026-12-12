import pytest
from sqlalchemy import func, select

from app.models.dns_record import DnsRecord
from app.models.hosted_zone import HostedZone
from app.seed_demo import seed_demo_data_if_empty


def create_zone(client, name="example.com"):
    response = client.post("/api/hosted-zones", json={"name": name, "description": "Primary zone"})
    assert response.status_code == 201, response.text
    return response.json()


def test_authentication_protects_management_routes(client):
    assert client.get("/api/hosted-zones").status_code == 401
    assert client.post("/api/hosted-zones", json={"name": "blocked.example"}).status_code == 401
    assert client.post("/api/hosted-zones/not-a-zone/records", json={"name": "www", "type": "A", "values": ["192.0.2.1"]}).status_code == 401
    assert client.get("/api/auth/session").json() == {"authenticated": False, "username": None}
    invalid = client.post("/api/auth/login", json={"username": "demo", "password": "wrong"})
    assert invalid.status_code == 401
    login = client.post("/api/auth/login", json={"username": "demo", "password": "demo"})
    assert login.status_code == 200
    assert "httponly" in login.headers["set-cookie"].lower()
    assert "samesite=lax" in login.headers["set-cookie"].lower()
    assert client.get("/api/auth/session").json() == {"authenticated": True, "username": "demo"}
    protected = client.get("/api/hosted-zones", headers={"Origin": "http://localhost:3000"})
    assert protected.status_code == 200
    assert protected.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert protected.headers["cache-control"] == "private, no-store, max-age=0, must-revalidate"
    assert protected.headers["x-content-type-options"] == "nosniff"
    assert protected.headers["x-frame-options"] == "DENY"
    assert protected.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/hosted-zones").status_code == 401


def test_login_is_throttled_and_successful_login_clears_attempts(client):
    for _ in range(7):
        response = client.post("/api/auth/login", json={"username": "demo", "password": "wrong"})
        assert response.status_code == 401
    assert client.post("/api/auth/login", json={"username": "demo", "password": "demo"}).status_code == 200
    for _ in range(8):
        response = client.post("/api/auth/login", json={"username": "demo", "password": "wrong"})
        assert response.status_code == 401
    throttled = client.post("/api/auth/login", json={"username": "demo", "password": "demo"})
    assert throttled.status_code == 429
    assert int(throttled.headers["retry-after"]) > 0


def test_hosted_zone_crud_search_and_duplicate_conflict(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    assert zone["name"] == "example.com."
    assert zone["record_count"] == 2
    zone_id = zone["id"]

    duplicate = client.post("/api/hosted-zones", json={"name": "EXAMPLE.COM"})
    assert duplicate.status_code == 409
    page = client.get("/api/hosted-zones?q=example&offset=0&limit=10").json()
    assert page["total"] == 1
    assert page["items"][0]["id"] == zone_id

    update = client.patch(f"/api/hosted-zones/{zone_id}", json={"description": "Updated"})
    assert update.status_code == 200
    assert update.json()["description"] == "Updated"
    assert client.patch(f"/api/hosted-zones/{zone_id}", json={"name": None}).status_code == 422
    assert client.delete(f"/api/hosted-zones/{zone_id}").status_code == 204
    assert client.get(f"/api/hosted-zones/{zone_id}").status_code == 404


def test_new_zone_has_protected_system_nameserver_and_soa_records(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    records_url = f"/api/hosted-zones/{zone['id']}/records"
    records = client.get(records_url).json()["items"]
    assert len(records) == 2
    ns_record = next(record for record in records if record["type"] == "NS")
    soa_record = next(record for record in records if record["type"] == "SOA")
    assert ns_record["name"] == soa_record["name"] == "example.com."
    assert ns_record["system_generated"] is True
    assert len(ns_record["values"]) == 4
    assert soa_record["system_generated"] is True
    assert soa_record["ttl"] == 900
    assert soa_record["values"] == [{
        "mname": ns_record["values"][0]["value"],
        "rname": "hostmaster.example.com.",
        "serial": 1,
        "refresh": 7200,
        "retry": 900,
        "expire": 1209600,
        "minimum": 86400,
    }]

    assert client.patch(f"{records_url}/{soa_record['id']}", json={"ttl": 300}).status_code == 422
    assert client.delete(f"{records_url}/{soa_record['id']}").status_code == 422
    assert client.post(f"{records_url}/bulk-delete", json={"ids": [ns_record["id"]]}).status_code == 422
    apex_ns_create = client.post(records_url, json={
        "name": "@", "type": "NS", "ttl": 172800, "values": [{"value": "ns-custom.example.net"}],
    })
    assert apex_ns_create.status_code == 422

    invalid_soa = client.post(records_url, json={
        "name": "www", "type": "SOA", "ttl": 300,
        "values": [{"mname": "ns1.example.com", "rname": "hostmaster.example.com", "serial": 1, "refresh": 2, "retry": 3, "expire": 4, "minimum": 5}],
    })
    assert invalid_soa.status_code == 422
    invalid_apex_name = client.post(records_url, json={
        "name": "other.example.com", "type": "SOA", "ttl": 300,
        "values": [{"mname": "ns1.example.com", "rname": "hostmaster.example.com", "serial": 1, "refresh": 2, "retry": 3, "expire": 4, "minimum": 5}],
    })
    assert invalid_apex_name.status_code == 422


def test_zone_deletion_requires_customer_records_to_be_removed(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    records_url = f"/api/hosted-zones/{zone['id']}/records"
    record = client.post(records_url, json={
        "name": "www", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.10"}],
    }).json()
    assert client.patch(f"/api/hosted-zones/{zone['id']}", json={"name": "renamed.example"}).status_code == 422
    assert client.delete(f"/api/hosted-zones/{zone['id']}").status_code == 422
    bulk = client.post("/api/hosted-zones/bulk-delete", json={"ids": [zone["id"]]})
    assert bulk.status_code == 422
    assert client.get(f"/api/hosted-zones/{zone['id']}").status_code == 200
    assert client.delete(f"{records_url}/{record['id']}").status_code == 204
    assert client.delete(f"/api/hosted-zones/{zone['id']}").status_code == 204


def test_renaming_empty_zone_keeps_managed_records_at_new_apex(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    updated = client.patch(f"/api/hosted-zones/{zone['id']}", json={"name": "renamed.example"})
    assert updated.status_code == 200, updated.text
    assert updated.json()["name"] == "renamed.example."
    records = client.get(f"/api/hosted-zones/{zone['id']}/records").json()["items"]
    assert {record["name"] for record in records} == {"renamed.example."}
    soa = next(record for record in records if record["type"] == "SOA")
    assert soa["values"][0]["rname"] == "hostmaster.renamed.example."


@pytest.mark.parametrize(
    ("record_type", "values"),
    [
        ("A", [{"value": "192.0.2.7"}]),
        ("AAAA", [{"value": "2001:db8::7"}]),
        ("CNAME", [{"value": "alias.example.net"}]),
        ("TXT", [{"value": "verification token"}]),
        ("MX", [{"priority": 10, "exchange": "mail.example.net"}]),
        ("NS", [{"value": "ns1.example.net"}]),
        ("PTR", [{"value": "host.example.net"}]),
        ("SRV", [{"priority": 10, "weight": 20, "port": 443, "target": "service.example.net"}]),
        ("CAA", [{"flags": 0, "tag": "issue", "value": "letsencrypt.org"}]),
    ],
)
def test_create_record_types_and_retrieve_them(logged_in_client, record_type, values):
    client = logged_in_client
    zone = create_zone(client)
    response = client.post(
        f"/api/hosted-zones/{zone['id']}/records",
        json={"name": "www", "type": record_type, "ttl": 300, "values": values},
    )
    assert response.status_code == 201, response.text
    record = response.json()
    assert record["name"] == "www.example.com."
    assert record["type"] == record_type
    assert record["ttl"] == 300

    page = client.get(f"/api/hosted-zones/{zone['id']}/records?q=www").json()
    assert page["total"] == 1
    assert page["items"][0]["id"] == record["id"]


def test_record_validation_duplicate_and_cname_rules(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    records_url = f"/api/hosted-zones/{zone['id']}/records"

    invalid_address = client.post(
        records_url,
        json={"name": "www", "type": "A", "ttl": 300, "values": [{"value": "2001:db8::1"}]},
    )
    assert invalid_address.status_code == 422
    invalid_ttl = client.post(
        records_url,
        json={"name": "www", "type": "TXT", "ttl": 0, "values": [{"value": "x"}]},
    )
    assert invalid_ttl.status_code == 422
    out_of_zone = client.post(
        records_url,
        json={"name": "www.other.net.", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.4"}]},
    )
    assert out_of_zone.status_code == 422
    apex_cname = client.post(
        records_url,
        json={"name": "@", "type": "CNAME", "ttl": 300, "values": [{"value": "target.example.net"}]},
    )
    assert apex_cname.status_code == 422

    a_record = client.post(
        records_url,
        json={"name": "www", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.4"}]},
    )
    assert a_record.status_code == 201
    cname_conflict = client.post(
        records_url,
        json={"name": "www", "type": "CNAME", "ttl": 300, "values": [{"value": "target.example.net"}]},
    )
    assert cname_conflict.status_code == 422
    duplicate = client.post(
        records_url,
        json={"name": "www", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.5"}]},
    )
    assert duplicate.status_code == 409
    different_zone = create_zone(client, "other.example")
    assert client.get(f"/api/hosted-zones/{different_zone['id']}/records/{a_record.json()['id']}").status_code == 404


def test_record_update_delete_and_zone_cascade(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    records_url = f"/api/hosted-zones/{zone['id']}/records"
    created = client.post(
        records_url,
        json={"name": "www", "type": "A", "ttl": 60, "values": [{"value": "192.0.2.8"}]},
    ).json()
    updated = client.patch(
        f"{records_url}/{created['id']}",
        json={"ttl": 600, "values": [{"value": "192.0.2.9"}]},
    )
    assert updated.status_code == 200
    assert updated.json()["ttl"] == 600
    assert updated.json()["values"] == [{"value": "192.0.2.9"}]
    assert client.delete(f"{records_url}/{created['id']}").status_code == 204

    created = client.post(
        records_url,
        json={"name": "mail", "type": "TXT", "ttl": 60, "values": [{"value": "persisted"}]},
    ).json()
    assert client.delete(f"/api/hosted-zones/{zone['id']}").status_code == 422
    assert client.delete(f"{records_url}/{created['id']}").status_code == 204
    assert client.delete(f"/api/hosted-zones/{zone['id']}").status_code == 204
    assert client.get(records_url).status_code == 404
    with client.app.state.test_session_factory() as db:
        remaining = db.scalar(select(func.count()).select_from(DnsRecord).where(DnsRecord.hosted_zone_id == zone["id"]))
        assert remaining == 0


def test_bind_import_and_zone_exports(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    bind_contents = '''$ORIGIN example.com.
$TTL 1h
@ 300 IN SOA ns1.example.com. hostmaster.example.com. (
  2026121201 7200 900 1209600 3600
)
@ IN NS ns1.example.com.
www 300 IN A 192.0.2.10
    IN AAAA 2001:db8::10
_text IN TXT "hello " "world" ; comments are ignored
alias IN CNAME www.example.com.
mail IN MX 10 mail.example.com.
_sip._tcp IN SRV 10 20 5060 sip.example.com.
ptr IN PTR host.example.net.
@ IN CAA 0 issue "letsencrypt.org"
'''
    response = client.post(
        f"/api/hosted-zones/{zone['id']}/records/import-bind",
        json={"contents": bind_contents},
    )
    assert response.status_code == 201, response.text
    records = response.json()
    assert {record["type"] for record in records} == {"A", "AAAA", "NS", "SOA", "TXT", "CNAME", "MX", "SRV", "PTR", "CAA"}
    assert len(records) == 10
    assert next(record for record in records if record["type"] == "SOA")["system_generated"] is True
    imported_soa = next(record for record in records if record["type"] == "SOA")
    assert imported_soa["values"] == [{
        "mname": "ns1.example.com.", "rname": "hostmaster.example.com.", "serial": 2026121201,
        "refresh": 7200, "retry": 900, "expire": 1209600, "minimum": 3600,
    }]
    txt = next(record for record in records if record["type"] == "TXT")
    assert txt["values"] == [{"value": "hello world"}]

    exported_json = client.get(f"/api/hosted-zones/{zone['id']}/export?format=json")
    assert exported_json.status_code == 200
    assert exported_json.headers["content-type"].startswith("application/json")
    assert len(exported_json.json()["records"]) == 10
    soa_export = next(record for record in exported_json.json()["records"] if record["type"] == "SOA")
    assert soa_export["values"][0]["serial"] == 2026121201

    exported_bind = client.get(f"/api/hosted-zones/{zone['id']}/export?format=bind")
    assert exported_bind.status_code == 200
    assert "$ORIGIN example.com." in exported_bind.text
    assert "SOA" in exported_bind.text
    assert "@ 300 IN SOA ns1.example.com. hostmaster.example.com. (" in exported_bind.text
    assert exported_bind.text.count(" IN SOA ") == 1
    assert 'TXT "hello world"' in exported_bind.text


def test_bind_import_rejects_invalid_file_without_partial_records(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    response = client.post(
        f"/api/hosted-zones/{zone['id']}/records/import-bind",
        json={"contents": "$ORIGIN example.com.\nwww IN A not-an-ip\n"},
    )
    assert response.status_code == 422
    assert client.get(f"/api/hosted-zones/{zone['id']}/records").json()["total"] == 2


def test_bulk_delete_is_atomic_for_zones_and_records(logged_in_client):
    client = logged_in_client
    first_zone = create_zone(client)
    second_zone = create_zone(client, "other.example")
    missing_zone = client.post(
        "/api/hosted-zones/bulk-delete",
        json={"ids": [first_zone["id"], "missing-zone"]},
    )
    assert missing_zone.status_code == 404
    assert client.get("/api/hosted-zones").json()["total"] == 2

    records_url = f"/api/hosted-zones/{first_zone['id']}/records"
    records = [
        client.post(records_url, json={"name": name, "type": "A", "ttl": 300, "values": [{"value": address}]}).json()
        for name, address in (("www", "192.0.2.1"), ("api", "192.0.2.2"))
    ]
    partial = client.post(f"{records_url}/bulk-delete", json={"ids": [records[0]["id"], "missing-record"]})
    assert partial.status_code == 404
    assert client.get(records_url).json()["total"] == 4
    deleted_records = client.post(f"{records_url}/bulk-delete", json={"ids": [record["id"] for record in records]})
    assert deleted_records.json() == {"deleted_count": 2}

    deleted_zones = client.post(
        "/api/hosted-zones/bulk-delete",
        json={"ids": [first_zone["id"], second_zone["id"]]},
    )
    assert deleted_zones.json() == {"deleted_count": 2}
    assert client.get("/api/hosted-zones").json()["total"] == 0


def test_bulk_create_records_saves_together_and_rolls_back_conflicts(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    records_url = f"/api/hosted-zones/{zone['id']}/records/bulk"
    created = client.post(records_url, json={"records": [
        {"name": "www", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.10"}]},
        {"name": "mail", "type": "MX", "ttl": 300, "values": [{"priority": 10, "exchange": "mail.example.com"}]},
    ]})
    assert created.status_code == 201, created.text
    assert len(created.json()) == 2

    conflict = client.post(records_url, json={"records": [
        {"name": "api", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.11"}]},
        {"name": "api", "type": "CNAME", "ttl": 300, "values": [{"value": "target.example.net"}]},
    ]})
    assert conflict.status_code == 422
    assert client.get(f"/api/hosted-zones/{zone['id']}/records").json()["total"] == 4


def test_routing_policy_record_sets_create_update_and_validate(logged_in_client):
    client = logged_in_client
    zone = create_zone(client)
    records_url = f"/api/hosted-zones/{zone['id']}/records"

    weighted_response = client.post(f"{records_url}/bulk", json={"records": [
        {"name": "weighted", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.20"}], "routing_policy": "weighted", "set_identifier": "east", "weight": 200},
        {"name": "weighted", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.21"}], "routing_policy": "weighted", "set_identifier": "west", "weight": 55},
    ]})
    assert weighted_response.status_code == 201, weighted_response.text
    weighted_records = weighted_response.json()
    assert {record["weight"] for record in weighted_records} == {55, 200}
    assert {record["routing_policy"] for record in weighted_records} == {"weighted"}

    updated = client.patch(
        f"{records_url}/{weighted_records[0]['id']}",
        json={"weight": 128},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["weight"] == 128

    latency = client.post(records_url, json={
        "name": "latency", "type": "AAAA", "ttl": 300,
        "values": [{"value": "2001:db8::20"}], "routing_policy": "latency",
        "set_identifier": "us-east", "region": "us-east-1",
    })
    assert latency.status_code == 201, latency.text
    assert latency.json()["region"] == "us-east-1"

    failover_response = client.post(f"{records_url}/bulk", json={"records": [
        {"name": "failover", "type": "A", "ttl": 60, "values": [{"value": "192.0.2.30"}], "routing_policy": "failover", "set_identifier": "primary", "failover_role": "primary"},
        {"name": "failover", "type": "A", "ttl": 60, "values": [{"value": "192.0.2.31"}], "routing_policy": "failover", "set_identifier": "secondary", "failover_role": "secondary"},
    ]})
    assert failover_response.status_code == 201, failover_response.text
    assert {record["failover_role"] for record in failover_response.json()} == {"primary", "secondary"}

    invalid_weight = client.post(records_url, json={
        "name": "bad-weight", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.40"}],
        "routing_policy": "weighted", "set_identifier": "bad", "weight": 256,
    })
    assert invalid_weight.status_code == 422

    invalid_region = client.post(records_url, json={
        "name": "bad-region", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.41"}],
        "routing_policy": "latency", "set_identifier": "bad", "region": "not-a-region",
    })
    assert invalid_region.status_code == 422

    mixed_policy = client.post(records_url, json={
        "name": "weighted", "type": "A", "ttl": 300, "values": [{"value": "192.0.2.22"}],
        "routing_policy": "latency", "set_identifier": "mixed", "region": "us-west-2",
    })
    assert mixed_policy.status_code == 422

    duplicate_failover_role = client.post(f"{records_url}/bulk", json={"records": [
        {"name": "bad-failover", "type": "A", "ttl": 60, "values": [{"value": "192.0.2.50"}], "routing_policy": "failover", "set_identifier": "primary-1", "failover_role": "primary"},
        {"name": "bad-failover", "type": "A", "ttl": 60, "values": [{"value": "192.0.2.51"}], "routing_policy": "failover", "set_identifier": "primary-2", "failover_role": "primary"},
    ]})
    assert duplicate_failover_role.status_code == 409

    exported_json = client.get(f"/api/hosted-zones/{zone['id']}/export?format=json").json()
    weighted_json = next(record for record in exported_json["records"] if record["routing_policy"] == "weighted")
    assert weighted_json["set_identifier"] in {"east", "west"}
    assert weighted_json["weight"] in {55, 128, 200}
    exported_bind = client.get(f"/api/hosted-zones/{zone['id']}/export?format=bind")
    assert "; Route 53 weighted routing (set identifier:" in exported_bind.text


def test_demo_seed_only_populates_an_empty_database(client):
    with client.app.state.test_session_factory() as db:
        assert seed_demo_data_if_empty(db) is True
        zone = db.scalar(select(HostedZone))
        assert zone is not None
        assert zone.name == "example.com."
        assert db.scalar(select(func.count()).select_from(DnsRecord)) == 10
        assert seed_demo_data_if_empty(db) is False
        assert db.scalar(select(func.count()).select_from(DnsRecord)) == 10
