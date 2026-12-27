from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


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


class AdminProductDraftUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    category_id: str | None = None

    @field_validator("name", "description", mode="before")
    @classmethod
    def trim_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("category_id", mode="before")
    @classmethod
    def normalize_category_id(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_patch_fields(self) -> AdminProductDraftUpdate:
        if not self.model_fields_set:
            raise ValueError("At least one editable field is required")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("Name cannot be null")
        if "description" in self.model_fields_set and self.description is None:
            raise ValueError("Description cannot be null")
        return self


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
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=100)