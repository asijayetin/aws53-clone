from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import DomainValidationError, DuplicateResourceError, ResourceNotFoundError
from app.models.dns_record import DnsRecord, DnsRecordType
from app.models.hosted_zone import HostedZone
from app.repositories.dns_record_repository import DnsRecordRepository
from app.repositories.hosted_zone_repository import HostedZoneRepository
from app.schemas.common import PageResponse
from app.schemas.dns_record import DnsRecordCreate, DnsRecordRead, DnsRecordUpdate
from app.services.dns_validation import normalize_record_name, validate_record_values


class DnsRecordService:
    def __init__(self, db: Session):
        self.db = db
        self.zones = HostedZoneRepository(db)
        self.records = DnsRecordRepository(db)

    def list(self, zone_id: str, search: str | None, offset: int, limit: int) -> PageResponse[DnsRecordRead]:
        self._get_zone(zone_id)
        records, total = self.records.list(zone_id, search, offset, limit)
        return PageResponse[DnsRecordRead](
            items=[DnsRecordRead.model_validate(record) for record in records],
            total=total,
            offset=offset,
            limit=limit,
        )

    def get(self, zone_id: str, record_id: str) -> DnsRecordRead:
        self._get_zone(zone_id)
        return DnsRecordRead.model_validate(self._get_record(zone_id, record_id))

    def create(self, zone_id: str, payload: DnsRecordCreate) -> DnsRecordRead:
        zone = self._get_zone(zone_id)
        name, record_type, values = self._validated_fields(
            zone, payload.name, payload.record_type, payload.ttl, payload.values
        )
        self._check_conflicts(zone_id, name, record_type)
        record = self.records.add(
            DnsRecord(
                hosted_zone_id=zone.id,
                name=name,
                record_type=record_type,
                ttl=payload.ttl,
                values=values,
            )
        )
        self._commit()
        return DnsRecordRead.model_validate(record)

    def update(self, zone_id: str, record_id: str, payload: DnsRecordUpdate) -> DnsRecordRead:
        zone = self._get_zone(zone_id)
        record = self._get_record(zone_id, record_id)
        changes = payload.model_dump(exclude_unset=True, by_alias=False)
        name, record_type, values = self._validated_fields(
            zone,
            changes.get("name", record.name),
            changes.get("record_type", record.record_type),
            changes.get("ttl", record.ttl),
            changes.get("values", record.values),
        )
        self._check_conflicts(zone_id, name, record_type, exclude_id=record.id)
        record.name = name
        record.record_type = record_type
        record.ttl = changes.get("ttl", record.ttl)
        record.values = values
        self._commit()
        return DnsRecordRead.model_validate(record)

    def delete(self, zone_id: str, record_id: str) -> None:
        self.records.delete(self._get_record(zone_id, record_id))
        self._commit()

    def delete_many(self, zone_id: str, record_ids: list[str]) -> int:
        self._get_zone(zone_id)
        records = list(self.db.scalars(
            select(DnsRecord).where(
                DnsRecord.hosted_zone_id == zone_id,
                DnsRecord.id.in_(record_ids),
            )
        ).all())
        if len(records) != len(record_ids):
            raise ResourceNotFoundError("One or more DNS records were not found in this hosted zone")
        for record in records:
            self.records.delete(record)
        self._commit()
        return len(records)

    def create_many(self, zone_id: str, payloads: list[DnsRecordCreate]) -> list[DnsRecordRead]:
        zone = self._get_zone(zone_id)
        staged: dict[tuple[str, DnsRecordType], DnsRecord] = {}
        by_name: dict[str, set[DnsRecordType]] = {}

        for payload in payloads:
            name, record_type, values = self._validated_fields(
                zone, payload.name, payload.record_type, payload.ttl, payload.values
            )
            key = (name, record_type)
            if key in staged:
                raise DuplicateResourceError("The request contains duplicate record sets")
            staged_types = by_name.setdefault(name, set())
            if record_type == DnsRecordType.CNAME and staged_types:
                raise DomainValidationError("A CNAME record cannot coexist with another record type at the same name")
            if DnsRecordType.CNAME in staged_types:
                raise DomainValidationError("A CNAME record cannot coexist with another record type at the same name")
            self._check_conflicts(zone_id, name, record_type)
            staged_types.add(record_type)
            staged[key] = DnsRecord(
                hosted_zone_id=zone.id,
                name=name,
                record_type=record_type,
                ttl=payload.ttl,
                values=values,
            )

        try:
            for record in staged.values():
                self.records.add(record)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise DuplicateResourceError("The request conflicts with an existing DNS record set") from exc
        return [DnsRecordRead.model_validate(record) for record in staged.values()]

    def import_records(self, zone_id: str, payloads: list[DnsRecordCreate]) -> list[DnsRecordRead]:
        return self.create_many(zone_id, payloads)

    def _validated_fields(
        self,
        zone: HostedZone,
        name: str,
        record_type: DnsRecordType,
        ttl: int,
        values: list[dict[str, Any]],
    ) -> tuple[str, DnsRecordType, list[dict[str, Any]]]:
        if ttl < 1 or ttl > 2_147_483_647:
            raise DomainValidationError("TTL must be between 1 and 2147483647 seconds")
        canonical_name = normalize_record_name(name, zone.name)
        if record_type == DnsRecordType.CNAME and canonical_name == zone.name:
            raise DomainValidationError("A CNAME record cannot be created at the hosted zone apex")
        return canonical_name, record_type, validate_record_values(record_type, values)

    def _check_conflicts(self, zone_id: str, name: str, record_type: DnsRecordType, exclude_id: str | None = None) -> None:
        for existing in self.records.at_name(zone_id, name):
            if existing.id == exclude_id:
                continue
            if existing.record_type == record_type:
                raise DuplicateResourceError("A record set with this name and type already exists")
            if existing.record_type == DnsRecordType.CNAME or record_type == DnsRecordType.CNAME:
                raise DomainValidationError("A CNAME record cannot coexist with another record type at the same name")

    def _get_zone(self, zone_id: str) -> HostedZone:
        zone = self.zones.get(zone_id)
        if zone is None:
            raise ResourceNotFoundError("Hosted zone not found")
        return zone

    def _get_record(self, zone_id: str, record_id: str) -> DnsRecord:
        record = self.records.get(zone_id, record_id)
        if record is None:
            raise ResourceNotFoundError("DNS record not found in this hosted zone")
        return record

    def _commit(self) -> None:
        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise DuplicateResourceError("The DNS record conflicts with an existing record set") from exc

