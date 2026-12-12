from datetime import datetime
from enum import Enum
from typing import Any
from uuid import uuid4

from sqlalchemy import Boolean, CheckConstraint, DateTime, Enum as SqlEnum, ForeignKey, Index, Integer, JSON, String, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class DnsRecordType(str, Enum):
    A = "A"
    AAAA = "AAAA"
    CNAME = "CNAME"
    TXT = "TXT"
    MX = "MX"
    NS = "NS"
    PTR = "PTR"
    SRV = "SRV"
    CAA = "CAA"
    SOA = "SOA"


class RoutingPolicy(str, Enum):
    SIMPLE = "simple"
    WEIGHTED = "weighted"
    LATENCY = "latency"
    FAILOVER = "failover"


class FailoverRole(str, Enum):
    PRIMARY = "primary"
    SECONDARY = "secondary"


class DnsRecord(Base):
    __tablename__ = "dns_records"
    __table_args__ = (
        UniqueConstraint("hosted_zone_id", "name", "record_type", "set_identifier", name="uq_dns_record_set_identifier"),
        CheckConstraint("ttl BETWEEN 1 AND 2147483647", name="ck_dns_record_ttl"),
        CheckConstraint("routing_policy IN ('simple', 'weighted', 'latency', 'failover')", name="ck_dns_record_routing_policy"),
        CheckConstraint(
            "(routing_policy = 'simple' AND set_identifier IS NULL AND weight IS NULL AND region IS NULL AND failover_role IS NULL) OR "
            "(routing_policy = 'weighted' AND set_identifier IS NOT NULL AND weight IS NOT NULL AND weight BETWEEN 0 AND 255 AND region IS NULL AND failover_role IS NULL) OR "
            "(routing_policy = 'latency' AND set_identifier IS NOT NULL AND weight IS NULL AND region IS NOT NULL AND length(region) > 0 AND failover_role IS NULL) OR "
            "(routing_policy = 'failover' AND set_identifier IS NOT NULL AND weight IS NULL AND region IS NULL AND failover_role IN ('primary', 'secondary'))",
            name="ck_dns_record_routing_fields",
        ),
        Index("ix_dns_records_zone_name", "hosted_zone_id", "name"),
        Index("ix_dns_records_zone_type", "hosted_zone_id", "record_type"),
        Index("ix_dns_records_zone_policy", "hosted_zone_id", "routing_policy"),
        Index(
            "uq_dns_simple_record_set", "hosted_zone_id", "name", "record_type", unique=True,
            sqlite_where=text("routing_policy = 'simple'"),
        ),
        Index(
            "uq_dns_failover_role", "hosted_zone_id", "name", "record_type", "failover_role", unique=True,
            sqlite_where=text("routing_policy = 'failover' AND failover_role IS NOT NULL"),
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    hosted_zone_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("hosted_zones.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(254), nullable=False)
    record_type: Mapped[DnsRecordType] = mapped_column(
        SqlEnum(
            DnsRecordType,
            values_callable=lambda record_types: [record_type.value for record_type in record_types],
            native_enum=False,
            create_constraint=True,
            name="ck_dns_record_type",
        ),
        nullable=False,
    )
    ttl: Mapped[int] = mapped_column(Integer, nullable=False)
    values: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False)
    system_generated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    routing_policy: Mapped[str] = mapped_column(String(16), nullable=False, default=RoutingPolicy.SIMPLE.value, server_default=RoutingPolicy.SIMPLE.value)
    set_identifier: Mapped[str | None] = mapped_column(String(128), nullable=True)
    weight: Mapped[int | None] = mapped_column(Integer, nullable=True)
    region: Mapped[str | None] = mapped_column(String(32), nullable=True)
    failover_role: Mapped[str | None] = mapped_column(String(10), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    hosted_zone: Mapped["HostedZone"] = relationship(back_populates="records")
