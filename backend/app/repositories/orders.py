from __future__ import annotations

import base64
import hashlib
import json
import re
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

IDEMPOTENCY_INDEX = "order_customer_idempotency_unique"
OWNER_CREATED_INDEX = "order_customer_created_desc"


class IdempotencyConflict(Exception):
    """A customer reused an idempotency key with a different canonical request."""


def request_fingerprint(payload: dict[str, Any]) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def idempotency_digest(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


async def ensure_order_indexes(database: AsyncDatabase) -> None:
    collection = database["orders"]
    await collection.create_index(
        [("customer_id", ASCENDING), ("idempotency_key_hash", ASCENDING)],
        unique=True,
        name=IDEMPOTENCY_INDEX,
    )
    await collection.create_index(
        [("customer_id", ASCENDING), ("created_at", DESCENDING), ("_id", DESCENDING)],
        name=OWNER_CREATED_INDEX,
    )


def build_order_document(
    *,
    customer_id: ObjectId,
    idempotency_key_hash: str,
    request_hash: str,
    items: list[dict[str, Any]],
    special_instructions: str | None,
) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "customer_id": customer_id,
        "idempotency_key_hash": idempotency_key_hash,
        "request_hash": request_hash,
        "status": "RECEIVED",
        "items": items,
        "special_instructions": special_instructions,
        "created_at": now,
        "updated_at": now,
        "version": 1,
        "status_history": [
            {"from_status": None, "to_status": "RECEIVED", "actor_id": customer_id, "at": now}
        ],
    }


async def find_idempotent_order(
    database: AsyncDatabase,
    *,
    customer_id: ObjectId,
    key_hash: str,
    request_hash: str,
) -> dict[str, Any] | None:
    existing = await database["orders"].find_one(
        {"customer_id": customer_id, "idempotency_key_hash": key_hash}
    )
    if existing is not None and existing.get("request_hash") != request_hash:
        raise IdempotencyConflict
    return existing


async def insert_order(
    database: AsyncDatabase,
    document: dict[str, Any],
) -> dict[str, Any]:
    try:
        result = await database["orders"].insert_one(document)
    except DuplicateKeyError:
        existing = await find_idempotent_order(
            database,
            customer_id=document["customer_id"],
            key_hash=document["idempotency_key_hash"],
            request_hash=document["request_hash"],
        )
        if existing is None:
            raise
        return existing
    return {"_id": result.inserted_id, **document}


def encode_cursor(document: dict[str, Any]) -> str:
    payload = json.dumps(
        {"created_at": document["created_at"].astimezone(UTC).isoformat(), "id": str(document["_id"])},
        separators=(",", ":"),
    ).encode("utf-8")
    return base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")


def decode_cursor(cursor: str) -> tuple[datetime, ObjectId]:
    if len(cursor) > 512 or not re.fullmatch(r"[A-Za-z0-9_-]+", cursor):
        raise ValueError("Invalid pagination cursor")
    padded = cursor + "=" * (-len(cursor) % 4)
    try:
        data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")))
        timestamp = datetime.fromisoformat(data["created_at"])
        identifier = ObjectId(data["id"])
    except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        raise ValueError("Invalid pagination cursor") from exc
    if timestamp.tzinfo is None or timestamp.utcoffset() is None:
        raise ValueError("Invalid pagination cursor")
    return timestamp.astimezone(UTC), identifier


async def list_customer_orders(
    database: AsyncDatabase,
    *,
    customer_id: ObjectId,
    limit: int,
    cursor: str | None,
) -> tuple[list[dict[str, Any]], str | None]:
    query: dict[str, Any] = {"customer_id": customer_id}
    if cursor:
        created_at, identifier = decode_cursor(cursor)
        query["$or"] = [
            {"created_at": {"$lt": created_at}},
            {"created_at": created_at, "_id": {"$lt": identifier}},
        ]
    documents = await database["orders"].find(query).sort(
        [("created_at", DESCENDING), ("_id", DESCENDING)]
    ).limit(limit + 1).to_list(length=limit + 1)
    has_more = len(documents) > limit
    page = documents[:limit]
    return page, encode_cursor(page[-1]) if has_more and page else None


async def get_customer_order(
    database: AsyncDatabase, *, customer_id: ObjectId, order_id: ObjectId
) -> dict[str, Any] | None:
    return await database["orders"].find_one({"_id": order_id, "customer_id": customer_id})


def serialize_order(document: dict[str, Any]) -> dict[str, Any]:
    items = []
    for item in document["items"]:
        customization = item.get("customization")
        items.append(
            {
                "product_id": str(item["product_id"]),
                "product_snapshot": {
                    "name": item["product_snapshot"]["name"],
                    "slug": item["product_snapshot"]["slug"],
                },
                "quantity": item["quantity"],
                "customization": customization,
            }
        )
    history = [
        {
            "from_status": None,
            "to_status": event["to_status"],
            "at": event["at"],
        }
        for event in document["status_history"]
    ]
    return {
        "id": str(document["_id"]),
        "status": "RECEIVED",
        "items": items,
        "special_instructions": document.get("special_instructions"),
        "created_at": document["created_at"],
        "updated_at": document["updated_at"],
        "version": 1,
        "status_history": history,
        "message": "Solicitud sintética recibida en entorno de prueba; no es una aceptación comercial.",
    }
