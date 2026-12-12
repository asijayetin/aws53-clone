"""add SOA records and protect generated hosted-zone records

Revision ID: a71d9c4e2f60
Revises: f42c9a1d7b30
Create Date: 2026-12-12
"""
from typing import Sequence, Union
from uuid import uuid4

from alembic import op
import sqlalchemy as sa


revision: str = "a71d9c4e2f60"
down_revision: Union[str, None] = "f42c9a1d7b30"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("dns_records") as batch_op:
        batch_op.drop_constraint("ck_dns_record_type", type_="check")
        batch_op.add_column(sa.Column("system_generated", sa.Boolean(), server_default=sa.text("0"), nullable=False))
        batch_op.create_check_constraint(
            "ck_dns_record_type",
            "record_type IN ('A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'PTR', 'SRV', 'CAA', 'SOA')",
        )

    connection = op.get_bind()
    zones = sa.table("hosted_zones", sa.column("id", sa.String), sa.column("name", sa.String))
    records = sa.table(
        "dns_records",
        sa.column("id", sa.String),
        sa.column("hosted_zone_id", sa.String),
        sa.column("name", sa.String),
        sa.column("record_type", sa.String),
        sa.column("ttl", sa.Integer),
        sa.column("values", sa.JSON),
        sa.column("routing_policy", sa.String),
        sa.column("set_identifier", sa.String),
        sa.column("weight", sa.Integer),
        sa.column("region", sa.String),
        sa.column("failover_role", sa.String),
        sa.column("system_generated", sa.Boolean),
    )

    for zone_id, zone_name in connection.execute(sa.select(zones.c.id, zones.c.name)):
        token = zone_id.replace("-", "")[:8]
        nameservers = [
            f"ns-{token}.awsdns-01.com.",
            f"ns-{token}.awsdns-02.net.",
            f"ns-{token}.awsdns-03.org.",
            f"ns-{token}.awsdns-04.co.uk.",
        ]
        apex_ns = connection.execute(
            sa.select(records.c.id, records.c["values"]).where(
                records.c.hosted_zone_id == zone_id,
                records.c.name == zone_name,
                records.c.record_type == "NS",
            )
        ).first()
        if apex_ns:
            nameservers = [item["value"] for item in apex_ns[1] if isinstance(item, dict) and isinstance(item.get("value"), str)]
            if not nameservers:
                raise RuntimeError(f"Hosted zone {zone_name} has an invalid apex NS record and cannot be migrated safely")
            connection.execute(
                records.update().where(records.c.id == apex_ns[0]).values(system_generated=True)
            )
        else:
            connection.execute(records.insert().values(
                id=str(uuid4()), hosted_zone_id=zone_id, name=zone_name, record_type="NS", ttl=172800,
                values=[{"value": nameserver} for nameserver in nameservers], routing_policy="simple",
                set_identifier=None, weight=None, region=None, failover_role=None, system_generated=True,
            ))

        connection.execute(records.insert().values(
            id=str(uuid4()), hosted_zone_id=zone_id, name=zone_name, record_type="SOA", ttl=900,
            values=[{
                "mname": nameservers[0], "rname": f"hostmaster.{zone_name}", "serial": 1,
                "refresh": 7200, "retry": 900, "expire": 1209600, "minimum": 86400,
            }],
            routing_policy="simple", set_identifier=None, weight=None, region=None,
            failover_role=None, system_generated=True,
        ))


def downgrade() -> None:
    connection = op.get_bind()
    non_generated_soa = connection.execute(
        sa.text("SELECT COUNT(*) FROM dns_records WHERE record_type = 'SOA' AND system_generated = 0")
    ).scalar_one()
    if non_generated_soa:
        raise RuntimeError("Remove user-imported SOA records before downgrading; their SOA data would be lost.")

    op.execute(sa.text("DELETE FROM dns_records WHERE record_type = 'SOA'"))
    with op.batch_alter_table("dns_records") as batch_op:
        batch_op.drop_constraint("ck_dns_record_type", type_="check")
        batch_op.drop_column("system_generated")
        batch_op.create_check_constraint(
            "ck_dns_record_type",
            "record_type IN ('A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'PTR', 'SRV', 'CAA')",
        )
