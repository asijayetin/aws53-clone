from datetime import datetime
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.schemas.common import DatabaseModel
from app.services.dns_validation import normalize_zone_name


class HostedZoneCreate(DatabaseModel):
    name: str = Field(min_length=1, max_length=254)
    zone_type: Literal["public", "private"] = "public"
    description: str | None = Field(default=None, max_length=500)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return normalize_zone_name(value)

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class HostedZoneUpdate(DatabaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=254)
    zone_type: Literal["public", "private"] | None = None
    description: str | None = Field(default=None, max_length=500)

    @field_validator("name", "zone_type", mode="before")
    @classmethod
    def reject_null_identity_fields(cls, value):
        if value is None:
            raise ValueError("This field cannot be null")
        return value

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        return normalize_zone_name(value) if value is not None else None

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None

    @model_validator(mode="after")
    def require_changes(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be supplied")
        return self


class HostedZoneRead(DatabaseModel):
    id: str
    name: str
    zone_type: str
    description: str | None
    record_count: int = 0
    created_at: datetime
    updated_at: datetime
