from typing import Annotated, Any

from bson import ObjectId
from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Request, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.api.dependencies import (
    AuthContextDep,
    get_database,
    require_csrf,
    require_roles,
    require_test_order_api,
    require_trusted_origin,
)
from app.repositories.orders import (
    IdempotencyConflict,
    build_order_document,
    decode_cursor,
    find_idempotent_order,
    get_customer_order,
    idempotency_digest,
    insert_order,
    list_customer_orders,
    request_fingerprint,
    serialize_order,
)
from app.schemas.orders import OrderCreate, OrderList, OrderResponse, TestOrderFixtureList

router = APIRouter(
    prefix="/orders",
    tags=["synthetic order requests"],
    dependencies=[Depends(require_test_order_api)],
)
CustomerDep = Annotated[dict[str, Any], Depends(require_roles("CUSTOMER"))]
DatabaseDep = Annotated[AsyncDatabase, Depends(get_database)]


@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order_request(
    payload: OrderCreate,
    request: Request,
    context: AuthContextDep,
    _customer: CustomerDep,
    database: DatabaseDep,
    idempotency_key: Annotated[
        str,
        Header(
            alias="Idempotency-Key",
            min_length=16,
            max_length=128,
            pattern=r"^[A-Za-z0-9._~-]+$",
        ),
    ],
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> dict[str, Any]:
    require_trusted_origin(request)
    require_csrf(context, csrf_header)
    if not getattr(request.app.state, "order_indexes_ready", False):
        raise _unavailable()
    customer_id = context["user"].get("_id")
    if not isinstance(customer_id, ObjectId):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    key_hash = idempotency_digest(idempotency_key)
    request_hash = request_fingerprint(payload.model_dump(mode="json"))
    try:
        existing = await find_idempotent_order(
            database,
            customer_id=customer_id,
            key_hash=key_hash,
            request_hash=request_hash,
        )
        if existing is not None:
            return serialize_order(existing)

        items = []
        for item in payload.items:
            product_id = ObjectId(item.product_id)
            product = await database["products"].find_one(
                {
                    "_id": product_id,
                    "is_demo": True,
                    "order_test_fixture": True,
                    "availability": {"$in": ["available", "quote_required"]},
                }
            )
            if product is None:
                raise HTTPException(status_code=422, detail="Product is not an eligible test fixture")
            category = await database["categories"].find_one(
                {
                    "_id": product.get("category_id"),
                    "is_demo": True,
                    "is_active": True,
                },
                {"_id": 1},
            )
            if category is None or not product.get("name") or not product.get("slug"):
                raise HTTPException(status_code=422, detail="Product is not an eligible test fixture")
            items.append(
                {
                    "product_id": product_id,
                    "product_snapshot": {"name": product["name"], "slug": product["slug"]},
                    "quantity": item.quantity,
                    "customization": item.customization.model_dump()
                    if item.customization is not None
                    else None,
                }
            )

        document = build_order_document(
            customer_id=customer_id,
            idempotency_key_hash=key_hash,
            request_hash=request_hash,
            items=items,
            special_instructions=payload.special_instructions,
        )
        created = await insert_order(database, document)
        if created.get("request_hash") != request_hash:
            raise IdempotencyConflict
        return serialize_order(created)
    except IdempotencyConflict as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Idempotency-Key was already used with a different request",
        ) from exc
    except HTTPException:
        raise
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _unavailable() from exc


@router.get("", response_model=OrderList)
async def get_order_requests(
    context: AuthContextDep,
    _customer: CustomerDep,
    database: DatabaseDep,
    limit: int = Query(default=10, ge=1, le=50),
    cursor: str | None = Query(default=None, min_length=1, max_length=512),
) -> dict[str, Any]:
    customer_id = context["user"].get("_id")
    if not isinstance(customer_id, ObjectId):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        if cursor:
            decode_cursor(cursor)
        documents, next_cursor = await list_customer_orders(
            database, customer_id=customer_id, limit=limit, cursor=cursor
        )
        return {"items": [serialize_order(document) for document in documents], "limit": limit, "next_cursor": next_cursor}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid pagination cursor") from exc
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _unavailable() from exc


@router.get("/fixtures", response_model=TestOrderFixtureList)
async def get_test_order_fixtures(
    _customer: CustomerDep,
    database: DatabaseDep,
) -> dict[str, Any]:
    """Return eligible fixture choices without exposing internal flags or prices."""
    try:
        documents = await database["products"].find(
            {
                "is_demo": True,
                "order_test_fixture": True,
                "availability": {"$in": ["available", "quote_required"]},
            }
        ).sort("name", 1).to_list(length=100)
        fixtures: list[dict[str, str]] = []
        for product in documents:
            if not product.get("name") or not product.get("slug"):
                continue
            category = await database["categories"].find_one(
                {"_id": product.get("category_id"), "is_demo": True, "is_active": True},
                {"_id": 1},
            )
            if category is not None:
                fixtures.append(
                    {"id": str(product["_id"]), "slug": product["slug"], "name": product["name"]}
                )
        return {"items": fixtures}
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _unavailable() from exc


@router.get("/{order_id}", response_model=OrderResponse)
async def get_order_request(
    context: AuthContextDep,
    _customer: CustomerDep,
    database: DatabaseDep,
    order_id: Annotated[str, Path(pattern=r"^[0-9a-fA-F]{24}$")],
) -> dict[str, Any]:
    customer_id = context["user"].get("_id")
    if not isinstance(customer_id, ObjectId):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        document = await get_customer_order(database, customer_id=customer_id, order_id=ObjectId(order_id))
    except (PyMongoError, TimeoutError, OSError) as exc:
        raise _unavailable() from exc
    if document is None:
        raise HTTPException(status_code=404, detail="Order request not found")
    return serialize_order(document)


def _unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Order request service is temporarily unavailable",
        headers={"Retry-After": "5"},
    )
