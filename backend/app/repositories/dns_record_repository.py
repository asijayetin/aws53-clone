from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.dns_record import DnsRecord, DnsRecordType


class DnsRecordRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, zone_id: str, record_id: str) -> DnsRecord | None:
        return self.db.scalar(
            select(DnsRecord).where(DnsRecord.id == record_id, DnsRecord.hosted_zone_id == zone_id)
        )

    def list(self, zone_id: str, search: str | None, offset: int, limit: int) -> tuple[list[DnsRecord], int]:
        statement = select(DnsRecord).where(DnsRecord.hosted_zone_id == zone_id)
        count_statement = select(func.count()).select_from(DnsRecord).where(DnsRecord.hosted_zone_id == zone_id)
        if search:
            predicate = DnsRecord.name.ilike(f"%{search}%")
            statement = statement.where(predicate)
            count_statement = count_statement.where(predicate)
        records = list(
            self.db.scalars(statement.order_by(DnsRecord.name, DnsRecord.record_type).offset(offset).limit(limit)).all()
        )
        return records, int(self.db.scalar(count_statement) or 0)

    def at_name(self, zone_id: str, name: str) -> list[DnsRecord]:
        statement = select(DnsRecord).where(DnsRecord.hosted_zone_id == zone_id, DnsRecord.name == name)
        return list(self.db.scalars(statement).all())

    def count_for_zone(self, zone_id: str) -> int:
        statement = select(func.count()).select_from(DnsRecord).where(DnsRecord.hosted_zone_id == zone_id)
        return int(self.db.scalar(statement) or 0)

    def count_user_records_for_zone(self, zone_id: str) -> int:
        statement = select(func.count()).select_from(DnsRecord).where(
            DnsRecord.hosted_zone_id == zone_id,
            DnsRecord.system_generated.is_(False),
        )
        return int(self.db.scalar(statement) or 0)

    def add(self, record: DnsRecord) -> DnsRecord:
        self.db.add(record)
        return record

    def delete(self, record: DnsRecord) -> None:
        self.db.delete(record)
