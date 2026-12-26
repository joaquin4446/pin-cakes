from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.api.dependencies import get_database, require_roles
from app.repositories.catalog import list_admin_categories, list_admin_products
from app.schemas.admin_catalog import AdminCatalogPage, AdminCategoryPage

router = APIRouter(prefix="/admin/catalog", tags=["admin-catalog"])
AdminDep = Annotated[dict, Depends(require_roles("ADMIN"))]
DatabaseDep = Annotated[AsyncDatabase, Depends(get_database)]
Page = Annotated[int, Query(ge=1)]
PageSize = Annotated[int, Query(ge=1, le=100)]


@router.get("/products", response_model=AdminCatalogPage)
async def get_admin_products(
    _admin: AdminDep,
    database: DatabaseDep,
    page: Page = 1,
    page_size: PageSize = 20,
) -> AdminCatalogPage:
    try:
        items, total = await list_admin_products(database, page=page, page_size=page_size)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    return AdminCatalogPage(items=items, total=total, page=page, page_size=page_size)


@router.get("/categories", response_model=AdminCategoryPage)
async def get_admin_categories(
    _admin: AdminDep,
    database: DatabaseDep,
    page: Page = 1,
    page_size: PageSize = 20,
) -> AdminCategoryPage:
    try:
        items, total = await list_admin_categories(database, page=page, page_size=page_size)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    return AdminCategoryPage(items=items, total=total, page=page, page_size=page_size)


def _database_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Catalog service is temporarily unavailable",
        headers={"Retry-After": "5"},
    )
