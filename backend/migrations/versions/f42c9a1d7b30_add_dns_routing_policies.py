"""add DNS routing policies

Revision ID: f42c9a1d7b30
Revises: e29d6a23eb16
Create Date: 2026-12-12
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f42c9a1d7b30"
down_revision: Union[str, None] = "e29d6a23eb16"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("dns_records") as batch_op:
        batch_op.drop_constraint("uq_dns_record_set", type_="unique")
        batch_op.add_column(sa.Column("routing_policy", sa.String(length=16), server_default="simple", nullable=False))
        batch_op.add_column(sa.Column("set_identifier", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("weight", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("region", sa.String(length=32), nullable=True))
        batch_op.add_column(sa.Column("failover_role", sa.String(length=10), nullable=True))
        batch_op.create_check_constraint(
            "ck_dns_record_routing_policy",
            "routing_policy IN ('simple', 'weighted', 'latency', 'failover')",
        )
        batch_op.create_check_constraint(
            "ck_dns_record_routing_fields",
            "(routing_policy = 'simple' AND set_identifier IS NULL AND weight IS NULL AND region IS NULL AND failover_role IS NULL) OR "
            "(routing_policy = 'weighted' AND set_identifier IS NOT NULL AND weight IS NOT NULL AND weight BETWEEN 0 AND 255 AND region IS NULL AND failover_role IS NULL) OR "
            "(routing_policy = 'latency' AND set_identifier IS NOT NULL AND weight IS NULL AND region IS NOT NULL AND length(region) > 0 AND failover_role IS NULL) OR "
            "(routing_policy = 'failover' AND set_identifier IS NOT NULL AND weight IS NULL AND region IS NULL AND failover_role IN ('primary', 'secondary'))",
        )
        batch_op.create_unique_constraint(
            "uq_dns_record_set_identifier",
            ["hosted_zone_id", "name", "record_type", "set_identifier"],
        )

    op.create_index("ix_dns_records_zone_policy", "dns_records", ["hosted_zone_id", "routing_policy"])
    op.create_index(
        "uq_dns_simple_record_set",
        "dns_records",
        ["hosted_zone_id", "name", "record_type"],
        unique=True,
        sqlite_where=sa.text("routing_policy = 'simple'"),
    )
    op.create_index(
        "uq_dns_failover_role",
        "dns_records",
        ["hosted_zone_id", "name", "record_type", "failover_role"],
        unique=True,
        sqlite_where=sa.text("routing_policy = 'failover' AND failover_role IS NOT NULL"),
    )


def downgrade() -> None:
    connection = op.get_bind()
    non_simple_count = connection.execute(
        sa.text("SELECT COUNT(*) FROM dns_records WHERE routing_policy != 'simple'")
    ).scalar_one()
    if non_simple_count:
        raise RuntimeError("Delete non-simple routing-policy records before downgrading; otherwise their policy metadata would be lost.")

    op.drop_index("uq_dns_failover_role", table_name="dns_records")
    op.drop_index("uq_dns_simple_record_set", table_name="dns_records")
    op.drop_index("ix_dns_records_zone_policy", table_name="dns_records")
    with op.batch_alter_table("dns_records") as batch_op:
        batch_op.drop_constraint("uq_dns_record_set_identifier", type_="unique")
        batch_op.drop_constraint("ck_dns_record_routing_fields", type_="check")
        batch_op.drop_constraint("ck_dns_record_routing_policy", type_="check")
        batch_op.drop_column("failover_role")
        batch_op.drop_column("region")
        batch_op.drop_column("weight")
        batch_op.drop_column("set_identifier")
        batch_op.drop_column("routing_policy")
        batch_op.create_unique_constraint("uq_dns_record_set", ["hosted_zone_id", "name", "record_type"])
