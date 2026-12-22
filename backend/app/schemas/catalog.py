from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=1, max_length=80)]
CurrencyCode = Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]


class CatalogCategory(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=24, max_length=24)
    slug: Slug
    name: str = Field(min_length=1, max_length=100)
    is_active: bool
    is_demo: Literal[True] = True


class CatalogProduct(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=24, max_length=24)
    slug: Slug
    name: str = Field(min_length=1, max_length=160)
    description: str = Field(min_length=1, max_length=2000)
    category_id: str = Field(min_length=24, max_length=24)
    price_amount: int | None = Field(default=None, ge=0)
    currency: CurrencyCode | None = None
    availability: Literal["available", "unavailable", "quote_required"]
    created_at: datetime
    popularity_score: int = Field(ge=0, le=100)
    image: None = None
    is_demo: Literal[True] = True

    @field_validator("created_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("created_at must include a timezone")
        return value

    @model_validator(mode="after")
    def validate_price_and_currency(self) -> "CatalogProduct":
        if (self.price_amount is None) != (self.currency is None):
            raise ValueError("price_amount and currency must both be set or both be null")
        if self.availability == "quote_required" and self.price_amount is not None:
            raise ValueError("quote_required products cannot have a fixed price")
        return self


class CatalogProductList(BaseModel):
    items: list[CatalogProduct]
    limit: int
