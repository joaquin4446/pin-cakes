from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from pymongo import DESCENDING, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase

APPROVED_PRODUCT_SOURCE_IDS = frozenset({
    "product-imperial", "product-tres-leches", "product-quesitorta",
    "product-brazo-gitano", "product-torta-de-parchita", "product-vainilla",
    "product-chocolate", "product-marmoleada", "product-red-velvet",
    "product-torta-de-pina", "product-torta-de-limon", "product-galletas-new-york",
    "product-pasta-seca", "product-quesillo", "product-tartaleta-de-frutas",
    "product-gelatina-mosaico", "product-gelatina-arcoiris", "product-gelatina-sencilla",
})


def is_approved_product_source(source_id: Any) -> bool:
    return source_id in APPROVED_PRODUCT_SOURCE_IDS


class InvalidDraftCategoryError(ValueError):
    """Raised when a draft references an unavailable demo or private category."""


async def create_product_draft(
    database: AsyncDatabase,
    *,
    name: str,
    description: str,
    category_id: ObjectId | None,
    category_draft_id: ObjectId | None = None,
) -> dict[str, Any] | None:
    if category_id is not None and category_draft_id is not None:
        return None
    if category_id is not None:
        category = await database["categories"].find_one(
            {"_id": category_id, "is_demo": True, "is_active": True}
        )
        if category is None:
            return None
    if category_draft_id is not None:
        category_draft = await database["catalog_category_drafts"].find_one(
            {"_id": category_draft_id, "status": "draft"}
        )
        if category_draft is None:
            return None

    now = datetime.now(UTC)
    document = {
        "name": name,
        "description": description,
        "category_id": category_id,
        "category_draft_id": category_draft_id,
        "subcategory_draft_id": None,
        "aliases": [],
        "option_groups": [],
        "source_id": None,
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
    category_fields = {"category_id", "category_draft_id"}
    if updates.get("category_id") is not None and updates.get("category_draft_id") is not None:
        raise InvalidDraftCategoryError

    if updates.get("category_id") is not None:
        category = await database["categories"].find_one(
            {"_id": updates["category_id"], "is_demo": True, "is_active": True}
        )
        if category is None:
            raise InvalidDraftCategoryError
    if updates.get("category_draft_id") is not None:
        category_draft = await database["catalog_category_drafts"].find_one(
            {"_id": updates["category_draft_id"], "status": "draft"}
        )
        if category_draft is None:
            raise InvalidDraftCategoryError

    update_fields = {key: value for key, value in updates.items() if key in {"name", "description", *category_fields}}
    if category_fields.intersection(updates):
        if updates.get("category_draft_id") is not None:
            update_fields["category_id"] = None
        elif updates.get("category_id") is not None:
            update_fields["category_draft_id"] = None
        else:
            update_fields["category_id"] = None
            update_fields["category_draft_id"] = None
    update_fields["updated_at"] = datetime.now(UTC)
    return await database["catalog_product_drafts"].find_one_and_update(
        {"_id": draft_id, "status": "draft", "source_id": None},
        {"$set": update_fields},
        return_document=ReturnDocument.AFTER,
    )


async def delete_product_draft(database: AsyncDatabase, *, draft_id: ObjectId) -> bool:
    result = await database["catalog_product_drafts"].delete_one(
        {"_id": draft_id, "status": "draft", "source_id": None}
    )
    return result.deleted_count == 1


async def update_editorial_description_draft(
    database: AsyncDatabase,
    *,
    draft_id: ObjectId,
    description: str | None,
) -> dict[str, Any] | None:
    return await database["catalog_product_drafts"].find_one_and_update(
        {
            "_id": draft_id,
            "status": "draft",
            "source_id": {"$in": list(APPROVED_PRODUCT_SOURCE_IDS)},
        },
        {"$set": {
            "editorial_description_draft": description,
            "updated_at": datetime.now(UTC),
        }},
        return_document=ReturnDocument.AFTER,
    )


def serialize_product_draft(document: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(document["_id"]),
        "name": document["name"],
        "description": document["description"],
        "category_id": str(document["category_id"]) if document.get("category_id") else None,
        "category_draft_id": str(document["category_draft_id"]) if document.get("category_draft_id") else None,
        "subcategory_draft_id": str(document["subcategory_draft_id"]) if document.get("subcategory_draft_id") else None,
        "aliases": document.get("aliases", []),
        "option_groups": document.get("option_groups", []),
        "source_id": document.get("source_id"),
        "editorial_description_draft": document.get("editorial_description_draft"),
        "status": "draft",
        "created_at": document["created_at"],
        "updated_at": document["updated_at"],
    }