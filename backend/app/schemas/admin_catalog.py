from pydantic import BaseModel, ConfigDict, Field

from app.schemas.catalog import CatalogCategory, CatalogProduct


class AdminCatalogPage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[CatalogProduct]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=100)


class AdminCategoryPage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[CatalogCategory]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=100)
