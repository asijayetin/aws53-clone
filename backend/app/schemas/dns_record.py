from datetime import datetime
from typing import Any

from pydantic import ConfigDict, Field, field_validator, model_validator

from app.models.dns_record import DnsRecordType, FailoverRole, RoutingPolicy
from app.schemas.common import DatabaseModel

_VALUE_FIELDS = {
    DnsRecordType.A: {"value"},
    DnsRecordType.AAAA: {"value"},
    DnsRecordType.CNAME: {"value"},
    DnsRecordType.TXT: {"value"},
    DnsRecordType.NS: {"value"},
    DnsRecordType.PTR: {"value"},
    DnsRecordType.MX: {"priority", "exchange"},
    DnsRecordType.SRV: {"priority", "weight", "port", "target"},
    DnsRecordType.CAA: {"flags", "tag", "value"},
    DnsRecordType.SOA: {"mname", "rname", "serial", "refresh", "retry", "expire", "minimum"},
}


class RecordFieldsMixin:
    name: str = Field(min_length=1, max_length=254)
    record_type: DnsRecordType = Field(alias="type")
    ttl: int = Field(ge=1, le=2_147_483_647)
    values: list[dict[str, Any]] = Field(min_length=1, max_length=100)
    routing_policy: RoutingPolicy = RoutingPolicy.SIMPLE
    set_identifier: str | None = Field(default=None, min_length=1, max_length=128)
    weight: int | None = Field(default=None, ge=0, le=255)
    region: str | None = Field(default=None, min_length=1, max_length=32)
    failover_role: FailoverRole | None = None

    @field_validator("values")
    @classmethod
    def validate_value_shapes(cls, values: list[dict[str, Any]], info):
        record_type = info.data.get("record_type")
        if record_type is None:
            return values
        required = _VALUE_FIELDS[record_type]
        for value in values:
            if set(value) != required:
                raise ValueError(f"{record_type.value} values must contain exactly: {', '.join(sorted(required))}")
            if record_type in {DnsRecordType.A, DnsRecordType.AAAA, DnsRecordType.CNAME, DnsRecordType.TXT, DnsRecordType.NS, DnsRecordType.PTR}:
                if not isinstance(value["value"], str):
                    raise ValueError("value must be a string")
            elif record_type == DnsRecordType.MX:
                if type(value["priority"]) is not int or not isinstance(value["exchange"], str):
                    raise ValueError("MX values require an integer priority and string exchange")
            elif record_type == DnsRecordType.SRV:
                if any(type(value[field]) is not int for field in ("priority", "weight", "port")) or not isinstance(value["target"], str):
                    raise ValueError("SRV values require integer priority, weight, port, and string target")
            elif record_type == DnsRecordType.CAA:
                if type(value["flags"]) is not int or not isinstance(value["tag"], str) or not isinstance(value["value"], str):
                    raise ValueError("CAA values require integer flags and string tag and value")
            elif record_type == DnsRecordType.SOA:
                if not isinstance(value["mname"], str) or not isinstance(value["rname"], str):
                    raise ValueError("SOA values require string primary and responsible names")
                if any(type(value[field]) is not int for field in ("serial", "refresh", "retry", "expire", "minimum")):
                    raise ValueError("SOA serial and timers must be integers")
        return values


class DnsRecordCreate(RecordFieldsMixin, DatabaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class DnsRecordUpdate(DatabaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=254)
    record_type: DnsRecordType | None = Field(default=None, alias="type")
    ttl: int | None = Field(default=None, ge=1, le=2_147_483_647)
    values: list[dict[str, Any]] | None = Field(default=None, min_length=1, max_length=100)
    routing_policy: RoutingPolicy | None = None
    set_identifier: str | None = Field(default=None, min_length=1, max_length=128)
    weight: int | None = Field(default=None, ge=0, le=255)
    region: str | None = Field(default=None, min_length=1, max_length=32)
    failover_role: FailoverRole | None = None

    @field_validator("name", "record_type", "ttl", "values", "routing_policy", mode="before")
    @classmethod
    def reject_null_fields(cls, value):
        if value is None:
            raise ValueError("This field cannot be null")
        return value

    @model_validator(mode="after")
    def require_changes(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be supplied")
        return self


class DnsRecordRead(DatabaseModel):
    id: str
    hosted_zone_id: str
    name: str
    record_type: DnsRecordType = Field(alias="type")
    ttl: int
    values: list[dict[str, Any]]
    routing_policy: RoutingPolicy
    set_identifier: str | None
    weight: int | None
    region: str | None
    failover_role: FailoverRole | None
    system_generated: bool
    created_at: datetime
    updated_at: datetime


class BindImportRequest(DatabaseModel):
    contents: str = Field(min_length=1, max_length=1_000_000)


class BulkDnsRecordCreate(DatabaseModel):
    records: list[DnsRecordCreate] = Field(min_length=1, max_length=100)
