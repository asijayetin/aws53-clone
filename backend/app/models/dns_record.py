from datetime import datetime
from enum import Enum
from typing import Any
from uuid import uuid4

from sqlalchemy import CheckConstraint, DateTime, Enum as SqlEnum, ForeignKey, Index, Integer, JSON, String, UniqueConstraint, func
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


class DnsRecord(Base):
    __tablename__ = "dns_records"
    __table_args__ = (
        UniqueConstraint("hosted_zone_id", "name", "record_type", name="uq_dns_record_set"),
        CheckConstraint("ttl BETWEEN 1 AND 2147483647", name="ck_dns_record_ttl"),
        Index("ix_dns_records_zone_name", "hosted_zone_id", "name"),
        Index("ix_dns_records_zone_type", "hosted_zone_id", "record_type"),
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
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    hosted_zone: Mapped["HostedZone"] = relationship(back_populates="records")
