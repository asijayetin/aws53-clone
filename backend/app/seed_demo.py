from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.dns_record import DnsRecord, DnsRecordType
from app.models.hosted_zone import HostedZone

_SAMPLE_RECORDS = [
    ("example.com.", DnsRecordType.A, 300, [{"value": "192.0.2.10"}]),
    ("example.com.", DnsRecordType.AAAA, 300, [{"value": "2001:db8::10"}]),
    ("example.com.", DnsRecordType.NS, 172800, [{"value": "ns-1.example.com."}, {"value": "ns-2.example.com."}]),
    ("example.com.", DnsRecordType.MX, 3600, [{"priority": 10, "exchange": "mail.example.com."}]),
    ("example.com.", DnsRecordType.CAA, 300, [{"flags": 0, "tag": "issue", "value": "letsencrypt.org"}]),
    ("www.example.com.", DnsRecordType.CNAME, 300, [{"value": "app.example.net."}]),
    ("_verify.example.com.", DnsRecordType.TXT, 300, [{"value": "route53-clone-demo-verification"}]),
    ("_sip._tcp.example.com.", DnsRecordType.SRV, 300, [{"priority": 10, "weight": 20, "port": 5060, "target": "sip.example.net."}]),
    ("ptr.example.com.", DnsRecordType.PTR, 300, [{"value": "host.example.net."}]),
]


def seed_demo_data_if_empty(db: Session) -> bool:
    existing = db.scalar(select(func.count()).select_from(HostedZone))
    if existing:
        return False
    zone = HostedZone(
        name="example.com.",
        zone_type="public",
        description="Sample zone for exploring the Route 53 clone. All addresses use documentation-only example ranges.",
    )
    db.add(zone)
    db.flush()
    db.add_all([
        DnsRecord(
            hosted_zone_id=zone.id,
            name=name,
            record_type=record_type,
            ttl=ttl,
            values=values,
        )
        for name, record_type, ttl, values in _SAMPLE_RECORDS
    ])
    db.commit()
    return True


def main() -> None:
    with SessionLocal() as db:
        seeded = seed_demo_data_if_empty(db)
    print("Created sample hosted zone and DNS records." if seeded else "Database already contains hosted zones; kept existing data.")


if __name__ == "__main__":
    main()
