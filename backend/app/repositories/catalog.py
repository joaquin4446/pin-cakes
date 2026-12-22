from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase


async def list_categories(database: AsyncDatabase) -> list[dict[str, Any]]:
    cursor = database["categories"].find(
        {"is_active": True, "is_demo": True}
    ).sort("name", 1)
    documents = await cursor.to_list(length=100)
    return [_serialize(document) for document in documents]


async def list_products(
    database: AsyncDatabase, *, category_slug: str | None, limit: int
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {"availability": "available", "is_demo": True}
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
        {"slug": slug, "availability": "available", "is_demo": True}
    )
    return _serialize(document) if document is not None else None


def _serialize(document: dict[str, Any]) -> dict[str, Any]:
    """Map BSON document fields explicitly to the public API schema."""
    return {
        "id": str(document["_id"]),
        "slug": document["slug"],
        "name": document["name"],
        "is_demo": True,
        **{
            key: (str(value) if key == "category_id" and isinstance(value, ObjectId) else value)
            for key, value in document.items()
            if key not in {"_id", "id", "is_demo"}
        },
    }
