from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase


async def list_categories(database: AsyncDatabase) -> list[dict[str, Any]]:
    cursor = database["categories"].find(
        {"is_active": True, "is_demo": True}
    ).sort("name", 1)
    documents = await cursor.to_list(length=100)
    return [_serialize_category(document) for document in documents]


async def list_products(
    database: AsyncDatabase, *, category_slug: str | None, limit: int
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {"is_demo": True}
    if category_slug is not None:
        category = await database["categories"].find_one(
            {"slug": category_slug, "is_active": True, "is_demo": True}, {"_id": 1}
        )
        if category is None:
            return []
        query["category_id"] = category["_id"]
    cursor = database["products"].find(query).sort("name", 1).limit(limit)
    return [_serialize(document) for document in await cursor.to_list(length=limit)]


async def get_product_by_slug(database: AsyncDatabase, slug: str) -> dict[str, Any] | None:
    document = await database["products"].find_one(
        {"slug": slug, "is_demo": True}
    )
    return _serialize(document) if document is not None else None


async def list_admin_products(
    database: AsyncDatabase, *, page: int, page_size: int
) -> tuple[list[dict[str, Any]], int]:
    """Page demo products for the private, read-only administration view."""
    collection = database["products"]
    query = {"is_demo": True}
    total = await collection.count_documents(query)
    cursor = (
        collection.find(query)
        .sort([("name", 1), ("_id", 1)])
        .skip((page - 1) * page_size)
        .limit(page_size)
    )
    documents = await cursor.to_list(length=page_size)
    return [_serialize(document) for document in documents], total


async def list_admin_categories(
    database: AsyncDatabase, *, page: int, page_size: int
) -> tuple[list[dict[str, Any]], int]:
    """Page demo categories for the private, read-only administration view."""
    collection = database["categories"]
    query = {"is_demo": True}
    total = await collection.count_documents(query)
    cursor = (
        collection.find(query)
        .sort([("name", 1), ("_id", 1)])
        .skip((page - 1) * page_size)
        .limit(page_size)
    )
    documents = await cursor.to_list(length=page_size)
    return [_serialize_category(document) for document in documents], total


def _serialize(document: dict[str, Any]) -> dict[str, Any]:
    """Map only public catalog fields; internal fixture markers never leave the API."""
    return {
        "id": str(document["_id"]),
        "slug": document["slug"],
        "name": document["name"],
        "description": document["description"],
        "category_id": str(document["category_id"])
        if isinstance(document["category_id"], ObjectId)
        else document["category_id"],
        "price_amount": document.get("price_amount"),
        "currency": document.get("currency"),
        "availability": document["availability"],
        "created_at": document["created_at"],
        "popularity_score": document["popularity_score"],
        "image": None,
        "is_demo": True,
    }


def _serialize_category(document: dict[str, Any]) -> dict[str, Any]:
    """Map only category fields allowed by the public catalog schema."""
    return {
        "id": str(document["_id"]),
        "slug": document["slug"],
        "name": document["name"],
        "is_active": document["is_active"],
        "is_demo": True,
    }
