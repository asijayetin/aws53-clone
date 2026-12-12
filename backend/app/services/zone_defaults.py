from app.models.dns_record import DnsRecord, DnsRecordType
from app.models.hosted_zone import HostedZone


def nameservers_for_zone(zone: HostedZone) -> list[str]:
    """Create stable, visibly simulated Route 53-style nameservers per zone."""
    token = zone.id.replace("-", "")[:8]
    return [
        f"ns-{token}.awsdns-01.com.",
        f"ns-{token}.awsdns-02.net.",
        f"ns-{token}.awsdns-03.org.",
        f"ns-{token}.awsdns-04.co.uk.",
    ]


def default_zone_records(zone: HostedZone) -> list[DnsRecord]:
    nameservers = nameservers_for_zone(zone)
    return [
        DnsRecord(
            hosted_zone_id=zone.id,
            name=zone.name,
            record_type=DnsRecordType.NS,
            ttl=172800,
            values=[{"value": nameserver} for nameserver in nameservers],
            system_generated=True,
        ),
        DnsRecord(
            hosted_zone_id=zone.id,
            name=zone.name,
            record_type=DnsRecordType.SOA,
            ttl=900,
            values=[{
                "mname": nameservers[0],
                "rname": f"hostmaster.{zone.name}",
                "serial": 1,
                "refresh": 7200,
                "retry": 900,
                "expire": 1209600,
                "minimum": 86400,
            }],
            system_generated=True,
        ),
    ]
