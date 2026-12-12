from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field, field_validator

T = TypeVar("T", bound=BaseModel)


class PageResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    offset: int
    limit: int


class DatabaseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class BulkDeleteRequest(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=1000)

    @field_validator("ids")
    @classmethod
    def require_unique_ids(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("IDs must be unique")
        return value


class BulkDeleteResponse(BaseModel):
    deleted_count: int
