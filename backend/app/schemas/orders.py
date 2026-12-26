from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

ObjectIdHex = Annotated[str, StringConstraints(pattern=r"^[0-9a-fA-F]{24}$")]
Instructions = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class OrderCustomization(BaseModel):
    model_config = ConfigDict(extra="forbid")

    special_instructions: Instructions | None = None


class OrderItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: ObjectIdHex
    quantity: int = Field(ge=1, le=20, strict=True)
    customization: OrderCustomization | None = None

    @field_validator("product_id")
    @classmethod
    def normalize_product_id(cls, value: str) -> str:
        return value.lower()


class OrderCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[OrderItemInput] = Field(min_length=1, max_length=10)
    special_instructions: Instructions | None = None


class OrderItemSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: str
    product_snapshot: dict[str, str]
    quantity: int
    customization: OrderCustomization | None = None


class OrderStatusEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    from_status: None = None
    to_status: Literal["RECEIVED"] = "RECEIVED"
    actor_id: str | None = Field(default=None, exclude=True)
    at: datetime


class OrderResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    status: Literal["RECEIVED"]
    items: list[OrderItemSnapshot]
    special_instructions: str | None = None
    created_at: datetime
    updated_at: datetime
    version: Literal[1] = 1
    status_history: list[OrderStatusEvent]
    message: str


class OrderList(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[OrderResponse]
    limit: int
    next_cursor: str | None = None


class TestOrderFixture(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    slug: str
    name: str


class TestOrderFixtureList(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[TestOrderFixture]
