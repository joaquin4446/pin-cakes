from pydantic import BaseModel, ConfigDict


class AdminDraftOptionGroup(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    options: list[str]


class AdminDraftProductNode(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    source_id: str | None = None
    editorial_description_draft: str | None = None
    aliases: list[str]
    option_groups: list[AdminDraftOptionGroup]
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
