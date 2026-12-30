from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator


class AdminDraftOptionGroup(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    options: list[str]


class AdminRoundPresentation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["round"]
    diameter_cm: StrictInt = Field(gt=0)
    portions_min: StrictInt = Field(ge=1)
    portions_max: StrictInt = Field(ge=1)

    @model_validator(mode="after")
    def validate_portions(self) -> "AdminRoundPresentation":
        if self.portions_max < self.portions_min:
            raise ValueError("Invalid estimated portion range")
        return self


class AdminSpecialPresentation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["special"]
    name: str = Field(min_length=1)
    portions_min: StrictInt = Field(ge=1)
    portions_max: StrictInt = Field(ge=1)

    @model_validator(mode="after")
    def validate_portions(self) -> "AdminSpecialPresentation":
        if self.portions_max < self.portions_min:
            raise ValueError("Invalid estimated portion range")
        return self


class AdminUnitsPresentation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["units"]
    quantity_units: StrictInt = Field(gt=0)


class AdminWeightPresentation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["weight"]
    weight_grams: StrictInt = Field(gt=0)


AdminDraftPresentation = Annotated[
    AdminRoundPresentation | AdminSpecialPresentation | AdminUnitsPresentation | AdminWeightPresentation,
    Field(discriminator="type"),
]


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
