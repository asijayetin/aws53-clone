from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict

T = TypeVar("T", bound=BaseModel)


class PageResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    offset: int
    limit: int


class DatabaseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)
