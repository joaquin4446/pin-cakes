from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AdminProductDraftCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=3, max_length=120)
    description: str = Field(default="", max_length=1000)
    category_id: str | None = None

    @field_validator("name", "description", mode="before")
    @classmethod
    def trim_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("category_id", mode="before")
    @classmethod
    def normalize_category_id(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class AdminProductDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    category_id: str | None
    status: Literal["draft"]
    created_at: datetime
    updated_at: datetime


class AdminProductDraftPage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[AdminProductDraft]
    total: int