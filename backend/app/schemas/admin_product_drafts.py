from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class AdminProductDraftCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=3, max_length=120)
    description: str = Field(default="", max_length=1000)
    category_id: str | None = None
    category_draft_id: str | None = None

    @field_validator("name", "description", mode="before")
    @classmethod
    def trim_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("category_id", "category_draft_id", mode="before")
    @classmethod
    def normalize_category_reference(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_category_reference(self) -> AdminProductDraftCreate:
        if self.category_id is not None and self.category_draft_id is not None:
            raise ValueError("Only one category reference may be set")
        return self


class AdminProductDraftUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    category_id: str | None = None
    category_draft_id: str | None = None

    @field_validator("name", "description", mode="before")
    @classmethod
    def trim_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("category_id", "category_draft_id", mode="before")
    @classmethod
    def normalize_category_reference(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_patch_fields(self) -> AdminProductDraftUpdate:
        if not self.model_fields_set:
            raise ValueError("At least one editable field is required")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("Name cannot be null")
        if "description" in self.model_fields_set and self.description is None:
            raise ValueError("Description cannot be null")
        if self.category_id is not None and self.category_draft_id is not None:
            raise ValueError("Only one category reference may be set")
        return self


class AdminEditorialDescriptionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    editorial_description_draft: str | None = Field(..., max_length=1000)

    @field_validator("editorial_description_draft", mode="before")
    @classmethod
    def trim_editorial_description(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class AdminDraftOptionGroup(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    options: list[str]


class AdminProductDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    category_id: str | None
    category_draft_id: str | None = None
    subcategory_draft_id: str | None = None
    aliases: list[str] = Field(default_factory=list)
    option_groups: list[AdminDraftOptionGroup] = Field(default_factory=list)
    source_id: str | None = None
    editorial_description_draft: str | None = None
    status: Literal["draft"]
    created_at: datetime
    updated_at: datetime


class AdminProductDraftPage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[AdminProductDraft]
    total: int
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=100)