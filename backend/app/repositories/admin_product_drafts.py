from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from pymongo import DESCENDING, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase


class InvalidDraftCategoryError(ValueError):
    """Raised when a draft references a category outside the active demo catalog."""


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
    database: AsyncDatabase,
    *,
    page: int = 1,
    page_size: int = 20,
    query: dict[str, Any] | None = None,
) -> tuple[list[dict[str, Any]], int]:
    collection = database["catalog_product_drafts"]
    filters = query or {}
    total = await collection.count_documents(filters)
    offset = (page - 1) * page_size
    documents = await collection.find(filters).sort(
        [("created_at", DESCENDING), ("_id", DESCENDING)]
    ).skip(offset).limit(page_size).to_list(length=page_size)
    return documents, total


async def update_product_draft(
    database: AsyncDatabase,
    *,
    draft_id: ObjectId,
    updates: dict[str, Any],
) -> dict[str, Any] | None:
    if "category_id" in updates and updates["category_id"] is not None:
        category = await database["categories"].find_one(
            {"_id": updates["category_id"], "is_demo": True, "is_active": True}
        )
        if category is None:
            raise InvalidDraftCategoryError

    update_fields = {key: value for key, value in updates.items() if key in {"name", "description", "category_id"}}
    update_fields["updated_at"] = datetime.now(UTC)
    return await database["catalog_product_drafts"].find_one_and_update(
        {"_id": draft_id, "status": "draft"},
        {"$set": update_fields},
        return_document=ReturnDocument.AFTER,
    )


async def delete_product_draft(database: AsyncDatabase, *, draft_id: ObjectId) -> bool:
    result = await database["catalog_product_drafts"].delete_one(
        {"_id": draft_id, "status": "draft"}
    )
    return result.deleted_count == 1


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