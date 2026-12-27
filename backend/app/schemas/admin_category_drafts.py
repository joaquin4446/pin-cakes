from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class AdminCategoryDraftCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=3, max_length=80)
    description: str = Field(default="", max_length=300)

    @field_validator("name", mode="before")
    @classmethod
    def normalize_name_spaces(cls, value: object) -> object:
        return " ".join(value.split()) if isinstance(value, str) else value

    @field_validator("description", mode="before")
    @classmethod
    def trim_description(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class AdminCategoryDraftUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=3, max_length=80)
    description: str | None = Field(default=None, max_length=300)

    @field_validator("name", mode="before")
    @classmethod
    def normalize_name_spaces(cls, value: object) -> object:
        return " ".join(value.split()) if isinstance(value, str) else value

    @field_validator("description", mode="before")
    @classmethod
    def trim_description(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_patch_fields(self) -> AdminCategoryDraftUpdate:
        if not self.model_fields_set:
            raise ValueError("At least one editable field is required")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("Name cannot be null")
        if "description" in self.model_fields_set and self.description is None:
            raise ValueError("Description cannot be null")
        return self


class AdminCategoryDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    status: Literal["draft"]
    created_at: datetime
    updated_at: datetime
