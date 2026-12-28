import re
from ipaddress import ip_address
from typing import Annotated

from bson import ObjectId
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.api.dependencies import (
    AuthContextDep,
    get_database,
    require_csrf,
    require_roles,
    require_trusted_origin,
)
from app.core.config import validate_admin_product_drafts_configuration
from app.repositories.admin_catalog_hierarchy import get_private_catalog_hierarchy
from app.repositories.admin_category_drafts import (
    DuplicateCategoryDraftNameError,
    create_category_draft,
    list_category_drafts,
    serialize_category_draft,
    update_category_draft,
)
from app.repositories.admin_product_drafts import (
    InvalidDraftCategoryError,
    create_product_draft,
    delete_product_draft,
    is_approved_product_source,
    list_product_drafts,
    serialize_product_draft,
    update_editorial_description_draft,
    update_product_draft,
)
from app.repositories.catalog import list_admin_categories, list_admin_products
from app.schemas.admin_catalog import AdminCatalogPage, AdminCategoryPage
from app.schemas.admin_catalog_hierarchy import AdminDraftCategoryNode
from app.schemas.admin_category_drafts import (
    AdminCategoryDraft,
    AdminCategoryDraftCreate,
    AdminCategoryDraftUpdate,
)
from app.schemas.admin_product_drafts import (
    AdminEditorialDescriptionUpdate,
    AdminProductDraft,
    AdminProductDraftCreate,
    AdminProductDraftPage,
    AdminProductDraftUpdate,
)

router = APIRouter(prefix="/admin/catalog", tags=["admin-catalog"])
AdminDep = Annotated[dict, Depends(require_roles("ADMIN"))]
DatabaseDep = Annotated[AsyncDatabase, Depends(get_database)]
Page = Annotated[int, Query(ge=1)]
PageSize = Annotated[int, Query(ge=1, le=100)]
DraftSearch = Annotated[str, Query(max_length=80)]


def _require_drafts_enabled(request: Request) -> None:
    settings = request.app.state.settings
    try:
        validate_admin_product_drafts_configuration(settings)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Not found") from exc

    peer = request.client.host if request.client is not None else None
    try:
        is_loopback = peer is not None and ip_address(peer).is_loopback
    except ValueError:
        is_loopback = False
    if not is_loopback:
        raise HTTPException(status_code=404, detail="Not found")


DraftsEnabledDep = Annotated[None, Depends(_require_drafts_enabled)]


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


@router.get("/drafts", response_model=AdminProductDraftPage)
async def get_product_drafts(
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    database: DatabaseDep,
    page: Page = 1,
    page_size: PageSize = 20,
    search: DraftSearch = "",
) -> AdminProductDraftPage:
    search_term = search.strip()
    query = {"name": {"$regex": re.escape(search_term), "$options": "i"}} if search_term else {}
    try:
        items, total = await list_product_drafts(
            database, page=page, page_size=page_size, query=query
        )
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    return AdminProductDraftPage(
        items=[serialize_product_draft(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/draft-hierarchy", response_model=list[AdminDraftCategoryNode])
async def get_admin_draft_hierarchy(
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    database: DatabaseDep,
) -> list[dict]:
    try:
        return await get_private_catalog_hierarchy(database)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc


@router.post("/drafts", response_model=AdminProductDraft, status_code=status.HTTP_201_CREATED)
async def post_product_draft(
    payload: AdminProductDraftCreate,
    request: Request,
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    context: AuthContextDep,
    database: DatabaseDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> dict:
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    category_id = None
    category_draft_id = None
    if payload.category_id is not None:
        if not ObjectId.is_valid(payload.category_id):
            raise HTTPException(status_code=422, detail="Invalid category")
        category_id = ObjectId(payload.category_id)
    if payload.category_draft_id is not None:
        if not ObjectId.is_valid(payload.category_draft_id):
            raise HTTPException(status_code=422, detail="Invalid category draft")
        category_draft_id = ObjectId(payload.category_draft_id)
    try:
        draft = await create_product_draft(
            database,
            name=payload.name,
            description=payload.description,
            category_id=category_id,
            category_draft_id=category_draft_id,
        )
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    if draft is None:
        raise HTTPException(status_code=422, detail="Invalid category reference")
    return serialize_product_draft(draft)


@router.patch("/drafts/{draft_id}", response_model=AdminProductDraft)
async def patch_product_draft(
    draft_id: str,
    payload: AdminProductDraftUpdate,
    request: Request,
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    context: AuthContextDep,
    database: DatabaseDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> dict:
    if not ObjectId.is_valid(draft_id):
        raise HTTPException(status_code=422, detail="Invalid draft ID")
    require_trusted_origin(request)
    require_csrf(context, csrf_header)

    updates = payload.model_dump(exclude_unset=True)
    for field in ("category_id", "category_draft_id"):
        if field in updates:
            category_id = updates[field]
            if category_id is not None and not ObjectId.is_valid(category_id):
                raise HTTPException(status_code=422, detail="Invalid category reference")
            updates[field] = ObjectId(category_id) if category_id is not None else None

    try:
        draft = await update_product_draft(
            database, draft_id=ObjectId(draft_id), updates=updates
        )
    except InvalidDraftCategoryError as exc:
        raise HTTPException(status_code=422, detail="Invalid category reference") from exc
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    if draft is None:
        try:
            existing = await database["catalog_product_drafts"].find_one(
                {"_id": ObjectId(draft_id), "status": "draft"}
            )
        except (PyMongoError, TimeoutError, OSError) as exc:
            raise _database_unavailable() from exc
        if existing is not None and is_approved_product_source(existing.get("source_id")):
            raise HTTPException(status_code=409, detail="Approved product fields are protected")
        raise HTTPException(status_code=404, detail="Draft not found")
    return serialize_product_draft(draft)


@router.patch("/drafts/{draft_id}/editorial-description", response_model=AdminProductDraft)
async def patch_editorial_description_draft(
    draft_id: str,
    payload: AdminEditorialDescriptionUpdate,
    request: Request,
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    context: AuthContextDep,
    database: DatabaseDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> dict:
    if not ObjectId.is_valid(draft_id):
        raise HTTPException(status_code=422, detail="Invalid draft ID")
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    try:
        draft = await update_editorial_description_draft(
            database, draft_id=ObjectId(draft_id), description=payload.editorial_description_draft
        )
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    if draft is None:
        raise HTTPException(status_code=404, detail="Approved draft not found")
    return serialize_product_draft(draft)


@router.delete("/drafts/{draft_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_admin_product_draft(
    draft_id: str,
    request: Request,
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    context: AuthContextDep,
    database: DatabaseDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> None:
    if not ObjectId.is_valid(draft_id):
        raise HTTPException(status_code=422, detail="Invalid draft ID")
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    try:
        deleted = await delete_product_draft(database, draft_id=ObjectId(draft_id))
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    if not deleted:
        try:
            existing = await database["catalog_product_drafts"].find_one(
                {"_id": ObjectId(draft_id), "status": "draft"}
            )
        except (PyMongoError, TimeoutError, OSError) as exc:
            raise _database_unavailable() from exc
        if existing is not None and is_approved_product_source(existing.get("source_id")):
            raise HTTPException(status_code=409, detail="Approved product fields are protected")
        raise HTTPException(status_code=404, detail="Draft not found")


@router.get("/category-drafts", response_model=list[AdminCategoryDraft])
async def get_category_drafts(
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    database: DatabaseDep,
) -> list[dict]:
    try:
        documents = await list_category_drafts(database)
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    return [serialize_category_draft(document) for document in documents]


@router.post(
    "/category-drafts",
    response_model=AdminCategoryDraft,
    status_code=status.HTTP_201_CREATED,
)
async def post_category_draft(
    payload: AdminCategoryDraftCreate,
    request: Request,
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    context: AuthContextDep,
    database: DatabaseDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> dict:
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    try:
        document = await create_category_draft(
            database, name=payload.name, description=payload.description
        )
    except DuplicateCategoryDraftNameError as exc:
        raise HTTPException(status_code=409, detail="Category draft name already exists") from exc
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    return serialize_category_draft(document)


@router.patch("/category-drafts/{draft_id}", response_model=AdminCategoryDraft)
async def patch_category_draft(
    draft_id: str,
    payload: AdminCategoryDraftUpdate,
    request: Request,
    _admin: AdminDep,
    _drafts_enabled: DraftsEnabledDep,
    context: AuthContextDep,
    database: DatabaseDep,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> dict:
    if not ObjectId.is_valid(draft_id):
        raise HTTPException(status_code=422, detail="Invalid category draft ID")
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    updates = payload.model_dump(exclude_unset=True)
    try:
        document = await update_category_draft(
            database, draft_id=ObjectId(draft_id), updates=updates
        )
    except DuplicateCategoryDraftNameError as exc:
        raise HTTPException(status_code=409, detail="Category draft name already exists") from exc
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _database_unavailable() from exc
    if document is None:
        raise HTTPException(status_code=404, detail="Category draft not found")
    return serialize_category_draft(document)


def _database_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Catalog service is temporarily unavailable",
        headers={"Retry-After": "5"},
    )
