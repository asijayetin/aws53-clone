import json
from datetime import datetime, timezone

from app.models.dns_record import DnsRecord, DnsRecordType
from app.models.hosted_zone import HostedZone


def _quote_bind(value: str) -> str:
    return '"' + value.replace("\\", "\\\\").replace('"', '\\"').replace("\r", "").replace("\n", "\\n") + '"'


def _record_data(record: DnsRecord, value: dict) -> str:
    if record.record_type in {DnsRecordType.A, DnsRecordType.AAAA, DnsRecordType.CNAME, DnsRecordType.NS, DnsRecordType.PTR}:
        return str(value["value"])
    if record.record_type == DnsRecordType.TXT:
        return _quote_bind(str(value["value"]))
    if record.record_type == DnsRecordType.MX:
        return f"{value['priority']} {value['exchange']}"
    if record.record_type == DnsRecordType.SRV:
        return f"{value['priority']} {value['weight']} {value['port']} {value['target']}"
    if record.record_type == DnsRecordType.CAA:
        return f"{value['flags']} {value['tag']} {_quote_bind(str(value['value']))}"
    if record.record_type == DnsRecordType.SOA:
        return (
            f"{value['mname']} {value['rname']} (\n"
            f"  {value['serial']} {value['refresh']} {value['retry']} {value['expire']} {value['minimum']}\n"
            ")"
        )
    raise ValueError(f"Unsupported record type: {record.record_type}")


def export_zone_as_json(zone: HostedZone, records: list[DnsRecord]) -> str:
    return json.dumps(
        {
            "hosted_zone": {
                "id": zone.id,
                "name": zone.name,
                "zone_type": zone.zone_type,
                "description": zone.description,
                "created_at": zone.created_at.isoformat() if zone.created_at else None,
                "updated_at": zone.updated_at.isoformat() if zone.updated_at else None,
            },
            "records": [
                {
                    "id": record.id,
                    "name": record.name,
                    "type": record.record_type.value,
                    "ttl": record.ttl,
                    "values": record.values,
                    "routing_policy": record.routing_policy,
                    "set_identifier": record.set_identifier,
                    "weight": record.weight,
                    "region": record.region,
                    "failover_role": record.failover_role,
                    "system_generated": record.system_generated,
                }
                for record in records
            ],
        },
        indent=2,
    )


def export_zone_as_bind(zone: HostedZone, records: list[DnsRecord]) -> str:
    origin = zone.name
    lines = [f"$ORIGIN {origin}", "$TTL 300"]
    apex_nameservers = [
        value["value"]
        for record in records
        if record.record_type == DnsRecordType.NS and record.name == origin
        for value in record.values
    ]
    default_ns = apex_nameservers or [f"ns1.{origin}"]
    apex_soa = next(
        (record for record in records if record.record_type == DnsRecordType.SOA and record.name == origin),
        None,
    )
    if apex_soa:
        for value in apex_soa.values:
            lines.append(f"@ {apex_soa.ttl} IN SOA {_record_data(apex_soa, value)}")
    else:
        serial = datetime.now(timezone.utc).strftime("%Y%m%d%H")
        lines.extend([
            f"@ IN SOA {default_ns[0]} hostmaster.{origin} (",
            f"  {serial} 7200 900 1209600 86400",
            ")",
        ])
    if not apex_nameservers:
        lines.append(f"@ 172800 IN NS {default_ns[0]}")

    for record in records:
        if record.record_type == DnsRecordType.SOA and record.name == origin:
            continue
        owner = "@" if record.name == origin else record.name[: -(len(origin) + 1)]
        if record.routing_policy != "simple":
            policy_fields = [f"set identifier: {record.set_identifier}"]
            if record.weight is not None:
                policy_fields.append(f"weight: {record.weight}")
            if record.region is not None:
                policy_fields.append(f"region: {record.region}")
            if record.failover_role is not None:
                policy_fields.append(f"role: {record.failover_role}")
            lines.append(f"; Route 53 {record.routing_policy} routing ({', '.join(policy_fields)})")
        for value in record.values:
            lines.append(f"{owner} {record.ttl} IN {record.record_type.value} {_record_data(record, value)}")
    return "\n".join(lines) + "\n"
