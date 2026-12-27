from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError


class DuplicateCategoryDraftNameError(ValueError):
    """Raised when a normalized private category name already exists."""


async def list_category_drafts(database: AsyncDatabase) -> list[dict[str, Any]]:
    collection = database["catalog_category_drafts"]
    return await collection.find({}).sort([("created_at", -1), ("_id", -1)]).to_list(length=None)


async def create_category_draft(
    database: AsyncDatabase, *, name: str, description: str
) -> dict[str, Any]:
    normalized_name = " ".join(name.split()).casefold()
    collection = database["catalog_category_drafts"]
    try:
        await collection.create_index(
            [("normalized_name", 1)], unique=True, name="category_draft_normalized_name_unique"
        )
        existing = await collection.find_one({"normalized_name": normalized_name})
        if existing is not None:
            raise DuplicateCategoryDraftNameError
        now = datetime.now(UTC)
        document = {
            "name": name,
            "normalized_name": normalized_name,
            "description": description,
            "status": "draft",
            "created_at": now,
            "updated_at": now,
        }
        result = await collection.insert_one(document)
    except DuplicateKeyError as exc:
        raise DuplicateCategoryDraftNameError from exc
    return {"_id": result.inserted_id, **document}


async def update_category_draft(
    database: AsyncDatabase,
    *,
    draft_id: ObjectId,
    updates: dict[str, str],
) -> dict[str, Any] | None:
    collection = database["catalog_category_drafts"]
    update_fields = dict(updates)
    if "name" in update_fields:
        update_fields["normalized_name"] = " ".join(update_fields["name"].split()).casefold()
    update_fields["updated_at"] = datetime.now(UTC)
    try:
        await collection.create_index(
            [("normalized_name", 1)], unique=True, name="category_draft_normalized_name_unique"
        )
    except DuplicateKeyError as exc:
        raise DuplicateCategoryDraftNameError from exc
    current = await collection.find_one({"_id": draft_id, "status": "draft"})
    if current is None:
        return None
    if "normalized_name" in update_fields:
        existing = await collection.find_one(
            {"normalized_name": update_fields["normalized_name"], "_id": {"$ne": draft_id}}
        )
        if existing is not None:
            raise DuplicateCategoryDraftNameError
    try:
        updated = await collection.find_one_and_update(
            {"_id": draft_id, "status": "draft"},
            {"$set": update_fields},
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError as exc:
        raise DuplicateCategoryDraftNameError from exc
    return updated


def serialize_category_draft(document: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(document["_id"]),
        "name": document["name"],
        "description": document.get("description", ""),
        "status": "draft",
        "created_at": document["created_at"],
        "updated_at": document["updated_at"],
    }
