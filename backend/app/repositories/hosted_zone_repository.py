from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.hosted_zone import HostedZone


class HostedZoneRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, zone_id: str) -> HostedZone | None:
        return self.db.get(HostedZone, zone_id)

    def get_by_name_and_type(self, name: str, zone_type: str) -> HostedZone | None:
        statement = select(HostedZone).where(HostedZone.name == name, HostedZone.zone_type == zone_type)
        return self.db.scalar(statement)

    def list(self, search: str | None, offset: int, limit: int) -> tuple[list[HostedZone], int]:
        statement = select(HostedZone)
        count_statement = select(func.count()).select_from(HostedZone)
        if search:
            predicate = HostedZone.name.ilike(f"%{search}%")
            statement = statement.where(predicate)
            count_statement = count_statement.where(predicate)
        zones = list(self.db.scalars(statement.order_by(HostedZone.name).offset(offset).limit(limit)).all())
        return zones, int(self.db.scalar(count_statement) or 0)

    def add(self, zone: HostedZone) -> HostedZone:
        self.db.add(zone)
        return zone

    def delete(self, zone: HostedZone) -> None:
        self.db.delete(zone)
