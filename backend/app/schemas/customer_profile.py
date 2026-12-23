import re
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator

_PHONE_PATTERN = re.compile(r"^\+?[0-9](?:[0-9 .()/-]*[0-9])?$")


class CustomerProfileUpdate(BaseModel):
    """The only customer-editable profile field in this stage."""

    model_config = ConfigDict(extra="forbid")

    phone: Annotated[str | None, StringConstraints(max_length=32)]

    @field_validator("phone", mode="before")
    @classmethod
    def normalize_phone(cls, value: object) -> object:
        if value is None:
            return None
        if not isinstance(value, str):
            return value
        normalized = value.strip()
        if not normalized:
            return None
        if not _PHONE_PATTERN.fullmatch(normalized):
            raise ValueError("phone must contain digits and common phone separators only")
        digits = sum(character.isdigit() for character in normalized)
        if not 7 <= digits <= 15:
            raise ValueError("phone must contain between 7 and 15 digits")
        return normalized


class CustomerProfile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phone: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None