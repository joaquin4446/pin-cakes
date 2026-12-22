from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.api.dependencies import get_database
from app.repositories.catalog import get_product_by_slug, list_categories, list_products
from app.schemas.catalog import CatalogCategory, CatalogProduct, CatalogProductList

router = APIRouter(tags=["catalog"])
DatabaseDep = Annotated[AsyncDatabase, Depends(get_database)]


@router.get("/categories", response_model=list[CatalogCategory])
async def get_categories(database: DatabaseDep) -> list[dict]:
    try:
        return await list_categories(database)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc


@router.get("/products", response_model=CatalogProductList)
async def get_products(
    database: DatabaseDep,
    category: str | None = Query(default=None, min_length=1, max_length=80, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"),
    limit: int = Query(default=50, ge=1, le=100),
) -> CatalogProductList:
    try:
        products = await list_products(database, category_slug=category, limit=limit)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    return CatalogProductList(items=products, limit=limit)


@router.get("/products/{slug}", response_model=CatalogProduct)
async def get_product(
    database: DatabaseDep,
    slug: str = Path(min_length=1, max_length=80, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"),
) -> dict:
    try:
        product = await get_product_by_slug(database, slug)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    return product


def _database_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Catalog service is temporarily unavailable",
        headers={"Retry-After": "5"},
    )
