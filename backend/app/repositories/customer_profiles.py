from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from pymongo import ASCENDING, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase


async def ensure_customer_profile_index(database: AsyncDatabase) -> str:
    """Create the owner index lazily, without coupling startup or liveness to Mongo."""
    return await database["customer_profiles"].create_index(
        [("user_id", ASCENDING)], unique=True, name="customer_profile_user_unique"
    )


async def get_customer_profile(
    database: AsyncDatabase, user_id: ObjectId
) -> dict[str, Any] | None:
    return await database["customer_profiles"].find_one({"user_id": user_id})


async def update_customer_profile(
    database: AsyncDatabase, user_id: ObjectId, *, phone: str | None
) -> dict[str, Any]:
    now = datetime.now(UTC)
    return await database["customer_profiles"].find_one_and_update(
        {"user_id": user_id},
        {
            "$set": {"phone": phone, "updated_at": now},
            "$setOnInsert": {"created_at": now},
        },
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )