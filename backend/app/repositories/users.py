from datetime import UTC, datetime
from typing import Any

from pymongo import ASCENDING
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError


class EmailAlreadyRegistered(Exception):
    """Raised when MongoDB's unique email index rejects a duplicate."""


async def create_customer(
    database: AsyncDatabase,
    *,
    first_name: str,
    last_name: str,
    email: str,
    password_hash: str,
) -> dict[str, Any]:
    users = database["users"]
    # Idempotent and lazy: MongoDB outages must not prevent app/health startup.
    await users.create_index(
        [("email", ASCENDING)], unique=True, name="user_email_unique"
    )
    now = datetime.now(UTC)
    document = {
        "first_name": first_name,
        "last_name": last_name,
        "email": email,
        "password_hash": password_hash,
        "role": "CUSTOMER",
        "email_verified": False,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    try:
        result = await users.insert_one(document)
    except DuplicateKeyError as exc:
        raise EmailAlreadyRegistered from exc
    return {"id": str(result.inserted_id), **document}


def public_customer(document: dict[str, Any]) -> dict[str, Any]:
    """Allowlist public fields; never serialize Mongo internals or password hashes."""
    return {
        "id": str(document["_id"]) if "_id" in document else document["id"],
        "first_name": document["first_name"],
        "last_name": document["last_name"],
        "email": document["email"],
        "role": "CUSTOMER",
        "email_verified": False,
        "is_active": True,
        "created_at": document["created_at"],
    }