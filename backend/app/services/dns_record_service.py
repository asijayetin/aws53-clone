import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import DomainValidationError, DuplicateResourceError, ResourceNotFoundError
from app.models.dns_record import DnsRecord, DnsRecordType, FailoverRole, RoutingPolicy
from app.models.hosted_zone import HostedZone
from app.repositories.dns_record_repository import DnsRecordRepository
from app.repositories.hosted_zone_repository import HostedZoneRepository
from app.schemas.common import PageResponse
from app.schemas.dns_record import DnsRecordCreate, DnsRecordRead, DnsRecordUpdate
from app.services.dns_validation import normalize_record_name, validate_record_values

_SET_IDENTIFIER = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
_AWS_REGION = re.compile(r"^[a-z]{2}(?:-[a-z0-9]+)+-\d+$")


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
        routing = self._validated_routing_fields(
            payload.routing_policy, payload.set_identifier, payload.weight, payload.region, payload.failover_role
        )
        self._reject_direct_system_record(zone, name, record_type)
        self._check_conflicts(zone_id, name, record_type, routing)
        record = self.records.add(DnsRecord(
            hosted_zone_id=zone.id,
            name=name,
            record_type=record_type,
            ttl=payload.ttl,
            values=values,
            **routing,
        ))
        self._commit()
        return DnsRecordRead.model_validate(record)

    def update(self, zone_id: str, record_id: str, payload: DnsRecordUpdate) -> DnsRecordRead:
        zone = self._get_zone(zone_id)
        record = self._get_record(zone_id, record_id)
        if record.system_generated:
            raise DomainValidationError("System-generated NS and SOA records are managed by the hosted zone")
        changes = payload.model_dump(exclude_unset=True, by_alias=False)
        name, record_type, values = self._validated_fields(
            zone,
            changes.get("name", record.name),
            changes.get("record_type", record.record_type),
            changes.get("ttl", record.ttl),
            changes.get("values", record.values),
        )
        self._reject_direct_system_record(zone, name, record_type)
        routing = self._validated_routing_fields(
            changes.get("routing_policy", record.routing_policy),
            changes.get("set_identifier", record.set_identifier),
            changes.get("weight", record.weight),
            changes.get("region", record.region),
            changes.get("failover_role", record.failover_role),
        )
        self._check_conflicts(zone_id, name, record_type, routing, exclude_id=record.id)
        record.name = name
        record.record_type = record_type
        record.ttl = changes.get("ttl", record.ttl)
        record.values = values
        for field, value in routing.items():
            setattr(record, field, value)
        self._commit()
        return DnsRecordRead.model_validate(record)

    def delete(self, zone_id: str, record_id: str) -> None:
        record = self._get_record(zone_id, record_id)
        if record.system_generated:
            raise DomainValidationError("System-generated NS and SOA records cannot be deleted directly")
        self.records.delete(record)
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
        if any(record.system_generated for record in records):
            raise DomainValidationError("System-generated NS and SOA records cannot be deleted directly")
        for record in records:
            self.records.delete(record)
        self._commit()
        return len(records)

    def create_many(self, zone_id: str, payloads: list[DnsRecordCreate], *, commit: bool = True) -> list[DnsRecordRead]:
        zone = self._get_zone(zone_id)
        staged: list[DnsRecord] = []
        staged_identifiers: set[tuple[str, DnsRecordType, str | None]] = set()
        staged_policies: dict[tuple[str, DnsRecordType], RoutingPolicy] = {}
        staged_failover_roles: set[tuple[str, DnsRecordType, FailoverRole]] = set()
        by_name: dict[str, set[DnsRecordType]] = {}

        for payload in payloads:
            name, record_type, values = self._validated_fields(
                zone, payload.name, payload.record_type, payload.ttl, payload.values
            )
            routing = self._validated_routing_fields(
                payload.routing_policy, payload.set_identifier, payload.weight, payload.region, payload.failover_role
            )
            self._reject_direct_system_record(zone, name, record_type)
            group = (name, record_type)
            policy = RoutingPolicy(routing["routing_policy"])
            existing_policy = staged_policies.get(group)
            if existing_policy is not None and existing_policy != policy:
                raise DomainValidationError("All record sets with the same name and type must use the same routing policy")
            staged_policies[group] = policy

            name_types = by_name.setdefault(name, set())
            if record_type == DnsRecordType.CNAME and name_types:
                raise DomainValidationError("A CNAME record cannot coexist with another record type at the same name")
            if DnsRecordType.CNAME in name_types:
                raise DomainValidationError("A CNAME record cannot coexist with another record type at the same name")
            name_types.add(record_type)

            key = (name, record_type, routing["set_identifier"])
            if key in staged_identifiers:
                raise DuplicateResourceError("The request contains duplicate record sets")
            staged_identifiers.add(key)
            if policy == RoutingPolicy.FAILOVER:
                role = FailoverRole(routing["failover_role"])
                role_key = (name, record_type, role)
                if role_key in staged_failover_roles:
                    raise DuplicateResourceError(f"The request contains more than one {role.value} failover record")
                staged_failover_roles.add(role_key)

            self._check_conflicts(zone_id, name, record_type, routing)
            staged.append(DnsRecord(
                hosted_zone_id=zone.id,
                name=name,
                record_type=record_type,
                ttl=payload.ttl,
                values=values,
                **routing,
            ))

        try:
            for record in staged:
                self.records.add(record)
            if commit:
                self.db.commit()
            else:
                self.db.flush()
        except IntegrityError as exc:
            self.db.rollback()
            raise DuplicateResourceError("The request conflicts with an existing DNS record set") from exc
        return [DnsRecordRead.model_validate(record) for record in staged]

    def import_records(self, zone_id: str, payloads: list[DnsRecordCreate]) -> list[DnsRecordRead]:
        zone = self._get_zone(zone_id)
        system_records = {
            record.record_type: record
            for record in zone.records
            if record.system_generated and record.name == zone.name
        }
        updates: dict[str, tuple[DnsRecord, int, list[dict[str, Any]]]] = {}
        ordinary: list[DnsRecordCreate] = []
        for payload in payloads:
            name, record_type, values = self._validated_fields(
                zone, payload.name, payload.record_type, payload.ttl, payload.values
            )
            routing = self._validated_routing_fields(
                payload.routing_policy, payload.set_identifier, payload.weight, payload.region, payload.failover_role
            )
            if record_type in {DnsRecordType.NS, DnsRecordType.SOA} and name == zone.name:
                if routing["routing_policy"] != RoutingPolicy.SIMPLE.value:
                    raise DomainValidationError("Hosted-zone NS and SOA records must use simple routing")
                system_record = system_records.get(record_type)
                if system_record is None:
                    raise ResourceNotFoundError(f"The hosted zone is missing its system-generated {record_type.value} record")
                if system_record.id in updates:
                    raise DuplicateResourceError(f"BIND import contains duplicate apex {record_type.value} sets")
                updates[system_record.id] = (system_record, payload.ttl, values)
            else:
                ordinary.append(payload)

        # Stage ordinary record sets first; commit them together with NS/SOA updates below.
        created = self.create_many(zone_id, ordinary, commit=False) if ordinary else []
        for record, ttl, values in updates.values():
            record.ttl = ttl
            record.values = values
        if created or updates:
            self._commit()
        updated = [DnsRecordRead.model_validate(record) for record, _, _ in updates.values()]
        return [*updated, *created]

    @staticmethod
    def _reject_direct_system_record(zone: HostedZone, name: str, record_type: DnsRecordType) -> None:
        if record_type == DnsRecordType.SOA:
            raise DomainValidationError("SOA is maintained by the hosted zone; update it by importing a BIND zone file")
        if record_type == DnsRecordType.NS and name == zone.name:
            raise DomainValidationError("The hosted-zone apex NS set is managed by the hosted zone")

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
        if record_type == DnsRecordType.SOA:
            if canonical_name != zone.name:
                raise DomainValidationError("An SOA record must be at the hosted-zone apex")
            if len(values) != 1:
                raise DomainValidationError("An SOA record set must contain exactly one value")
        return canonical_name, record_type, validate_record_values(record_type, values)

    @staticmethod
    def _validated_routing_fields(
        policy_value: RoutingPolicy | str,
        set_identifier: str | None,
        weight: int | None,
        region: str | None,
        failover_role: FailoverRole | str | None,
    ) -> dict[str, str | int | None]:
        try:
            policy = RoutingPolicy(policy_value)
        except ValueError as exc:
            raise DomainValidationError("Routing policy must be simple, weighted, latency, or failover") from exc

        identifier = set_identifier.strip() if set_identifier is not None else None
        normalized_region = region.strip().lower() if region is not None else None
        try:
            role = FailoverRole(failover_role).value if failover_role is not None else None
        except ValueError as exc:
            raise DomainValidationError("Failover role must be primary or secondary") from exc

        if policy == RoutingPolicy.SIMPLE:
            if any(value is not None for value in (identifier, weight, normalized_region, role)):
                raise DomainValidationError("Simple routing does not accept a set identifier or policy-specific fields")
            return {"routing_policy": policy.value, "set_identifier": None, "weight": None, "region": None, "failover_role": None}

        if not identifier or not _SET_IDENTIFIER.fullmatch(identifier):
            raise DomainValidationError("Set identifier must start with a letter or number and contain only letters, numbers, dots, underscores, or hyphens (up to 128 characters)")

        if policy == RoutingPolicy.WEIGHTED:
            if weight is None or not 0 <= weight <= 255:
                raise DomainValidationError("Weighted routing requires a weight from 0 to 255")
            if normalized_region is not None or role is not None:
                raise DomainValidationError("Weighted routing accepts only a weight and set identifier")
        elif policy == RoutingPolicy.LATENCY:
            if not normalized_region or not _AWS_REGION.fullmatch(normalized_region):
                raise DomainValidationError("Latency routing requires a valid AWS region, such as us-east-1")
            if weight is not None or role is not None:
                raise DomainValidationError("Latency routing accepts only a region and set identifier")
        elif policy == RoutingPolicy.FAILOVER:
            if role is None:
                raise DomainValidationError("Failover routing requires a primary or secondary role")
            if weight is not None or normalized_region is not None:
                raise DomainValidationError("Failover routing accepts only a role and set identifier")

        return {
            "routing_policy": policy.value,
            "set_identifier": identifier,
            "weight": weight,
            "region": normalized_region,
            "failover_role": role,
        }

    def _check_conflicts(
        self,
        zone_id: str,
        name: str,
        record_type: DnsRecordType,
        routing: dict[str, str | int | None],
        exclude_id: str | None = None,
    ) -> None:
        policy = str(routing["routing_policy"])
        for existing in self.records.at_name(zone_id, name):
            if existing.id == exclude_id:
                continue
            if existing.record_type == DnsRecordType.CNAME or record_type == DnsRecordType.CNAME:
                raise DomainValidationError("A CNAME record cannot coexist with another record type at the same name")
            if existing.record_type != record_type:
                continue
            if existing.routing_policy != policy:
                raise DomainValidationError("All record sets with the same name and type must use the same routing policy")
            if policy == RoutingPolicy.SIMPLE.value:
                raise DuplicateResourceError("A simple record set with this name and type already exists")
            if existing.set_identifier == routing["set_identifier"]:
                raise DuplicateResourceError("A record set with this name, type, and identifier already exists")
            if policy == RoutingPolicy.FAILOVER.value and existing.failover_role == routing["failover_role"]:
                role = str(routing["failover_role"])
                raise DuplicateResourceError(f"A {role} failover record already exists for this name and type")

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
