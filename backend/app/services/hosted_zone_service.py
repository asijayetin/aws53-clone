from sqlalchemy.exc import IntegrityError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import DomainValidationError, DuplicateResourceError, ResourceNotFoundError
from app.models.hosted_zone import HostedZone
from app.repositories.dns_record_repository import DnsRecordRepository
from app.repositories.hosted_zone_repository import HostedZoneRepository
from app.schemas.common import PageResponse
from app.schemas.hosted_zone import HostedZoneCreate, HostedZoneRead, HostedZoneUpdate
from app.services.zone_defaults import default_zone_records


class HostedZoneService:
    def __init__(self, db: Session):
        self.db = db
        self.zones = HostedZoneRepository(db)
        self.records = DnsRecordRepository(db)

    def list(self, search: str | None, offset: int, limit: int) -> PageResponse[HostedZoneRead]:
        zones, total = self.zones.list(search, offset, limit)
        items = [
            HostedZoneRead.model_validate(zone).model_copy(update={"record_count": len(zone.records)})
            for zone in zones
        ]
        return PageResponse[HostedZoneRead](items=items, total=total, offset=offset, limit=limit)

    def get(self, zone_id: str) -> HostedZoneRead:
        zone = self._get_model(zone_id)
        return HostedZoneRead.model_validate(zone).model_copy(update={"record_count": len(zone.records)})

    def create(self, payload: HostedZoneCreate) -> HostedZoneRead:
        if self.zones.get_by_name_and_type(payload.name, payload.zone_type):
            raise DuplicateResourceError("A hosted zone with this name and type already exists")
        zone = self.zones.add(
            HostedZone(name=payload.name, zone_type=payload.zone_type, description=payload.description)
        )
        self.db.flush()
        self.db.add_all(default_zone_records(zone))
        self._commit()
        return HostedZoneRead.model_validate(zone).model_copy(update={"record_count": len(zone.records)})

    def update(self, zone_id: str, payload: HostedZoneUpdate) -> HostedZoneRead:
        zone = self._get_model(zone_id)
        changes = payload.model_dump(exclude_unset=True)
        new_name = changes.get("name", zone.name)
        new_type = changes.get("zone_type", zone.zone_type)
        if (new_name, new_type) != (zone.name, zone.zone_type):
            if self.records.count_user_records_for_zone(zone.id):
                raise DomainValidationError("A hosted zone with records cannot be renamed")
            if self.zones.get_by_name_and_type(new_name, new_type):
                raise DuplicateResourceError("A hosted zone with this name and type already exists")
            if new_name != zone.name:
                for record in zone.records:
                    if record.system_generated:
                        record.name = new_name
                        if record.record_type.value == "SOA":
                            record.values = [{**record.values[0], "rname": f"hostmaster.{new_name}"}]
        for field, value in changes.items():
            setattr(zone, field, value)
        self._commit()
        return HostedZoneRead.model_validate(zone).model_copy(update={"record_count": len(zone.records)})

    def delete(self, zone_id: str) -> None:
        zone = self._get_model(zone_id)
        self._ensure_no_user_records(zone)
        self.zones.delete(zone)
        self._commit()

    def delete_many(self, zone_ids: list[str]) -> int:
        zones = list(self.db.scalars(select(HostedZone).where(HostedZone.id.in_(zone_ids))).all())
        if len(zones) != len(zone_ids):
            raise ResourceNotFoundError("One or more hosted zones were not found")
        for zone in zones:
            self._ensure_no_user_records(zone)
            self.zones.delete(zone)
        self._commit()
        return len(zones)

    def _get_model(self, zone_id: str) -> HostedZone:
        zone = self.zones.get(zone_id)
        if zone is None:
            raise ResourceNotFoundError("Hosted zone not found")
        return zone

    def _ensure_no_user_records(self, zone: HostedZone) -> None:
        if self.records.count_user_records_for_zone(zone.id):
            raise DomainValidationError(
                "Delete customer-created DNS records before deleting this hosted zone. "
                "Its system-generated NS and SOA records will be removed with the zone."
            )

    def _commit(self) -> None:
        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise DuplicateResourceError("The change conflicts with an existing hosted zone") from exc

