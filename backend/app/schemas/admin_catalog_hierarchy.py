from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AdminDraftOptionGroup(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    options: list[str]


class AdminDraftPresentation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["round", "special"]
    diameter_cm: int | None = None
    name: str | None = None
    portions_min: int
    portions_max: int

    @model_validator(mode="after")
    def validate_shape(self) -> "AdminDraftPresentation":
        if self.portions_min < 1 or self.portions_max < self.portions_min:
            raise ValueError("Invalid estimated portion range")
        if self.type == "round" and (self.diameter_cm is None or self.name is not None):
            raise ValueError("Round presentations require only a diameter")
        if self.type == "special" and (self.name is None or self.diameter_cm is not None):
            raise ValueError("Special presentations require only a name")
        return self


class AdminDraftProductNode(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    source_id: str | None = None
    editorial_description_draft: str | None = None
    aliases: list[str]
    option_groups: list[AdminDraftOptionGroup]
    presentations: list[AdminDraftPresentation] = Field(default_factory=list)
    portion_counts_are_estimates: bool = False
    portion_notice: str | None = None
    special_dimensions_status: Literal["pending"] | None = None
    status: str


class AdminDraftSubcategoryNode(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    status: str
    products: list[AdminDraftProductNode]


class AdminDraftCategoryNode(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    status: str
    subcategories: list[AdminDraftSubcategoryNode]
    products: list[AdminDraftProductNode]
