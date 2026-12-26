from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from pymongo import DESCENDING
from pymongo.asynchronous.database import AsyncDatabase


async def create_product_draft(
    database: AsyncDatabase,
    *,
    name: str,
    description: str,
    category_id: ObjectId | None,
) -> dict[str, Any] | None:
    if category_id is not None:
        category = await database["categories"].find_one(
            {"_id": category_id, "is_demo": True, "is_active": True}
        )
        if category is None:
            return None

    now = datetime.now(UTC)
    document = {
        "name": name,
        "description": description,
        "category_id": category_id,
        "status": "draft",
        "created_at": now,
        "updated_at": now,
    }
    result = await database["catalog_product_drafts"].insert_one(document)
    return {"_id": result.inserted_id, **document}


async def list_product_drafts(
    database: AsyncDatabase, *, limit: int = 100
) -> tuple[list[dict[str, Any]], int]:
    collection = database["catalog_product_drafts"]
    total = await collection.count_documents({})
    documents = await collection.find({}).sort(
        [("created_at", DESCENDING), ("_id", DESCENDING)]
    ).limit(limit).to_list(length=limit)
    return documents, total


def serialize_product_draft(document: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(document["_id"]),
        "name": document["name"],
        "description": document["description"],
        "category_id": str(document["category_id"]) if document.get("category_id") else None,
        "status": "draft",
        "created_at": document["created_at"],
        "updated_at": document["updated_at"],
    }