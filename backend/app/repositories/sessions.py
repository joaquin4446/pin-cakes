"""Mongo-backed, revocable authentication sessions and login throttling."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from base64 import urlsafe_b64encode
from datetime import UTC, datetime, timedelta
from typing import Any

from pymongo import ASCENDING, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


async def create_session(
    database: AsyncDatabase, user_id: Any, lifetime: timedelta
) -> tuple[str, str, dict[str, Any]]:
    """Persist only digests of random session and CSRF tokens."""
    sessions = database["sessions"]
    await sessions.create_index(
        [("token_hash", ASCENDING)], unique=True, name="session_token_hash_unique"
    )
    await sessions.create_index(
        [("expires_at", ASCENDING)], expireAfterSeconds=0, name="session_expiry_ttl"
    )
    token = secrets.token_urlsafe(32)
    csrf_token = csrf_token_for_session(token)
    now = datetime.now(UTC)
    document = {
        "token_hash": _digest(token),
        "csrf_hash": _digest(csrf_token),
        "user_id": user_id,
        "created_at": now,
        "expires_at": now + lifetime,
    }
    await sessions.insert_one(document)
    return token, csrf_token, document


async def find_valid_session(database: AsyncDatabase, token: str) -> dict[str, Any] | None:
    """Look up a session while enforcing expiry and revocation server-side."""
    return await database["sessions"].find_one(
        {"token_hash": _digest(token), "expires_at": {"$gt": datetime.now(UTC)}}
    )


async def revoke_session(database: AsyncDatabase, token: str) -> None:
    await database["sessions"].delete_one({"token_hash": _digest(token)})


def csrf_token_for_session(session_token: str) -> str:
    """Derive a stable, session-bound CSRF token without persisting it in plaintext."""
    digest = hmac.digest(
        session_token.encode("utf-8"), b"pin-cakes:csrf-token:v1", "sha256"
    )
    return urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def csrf_token_matches(session: dict[str, Any], token: str) -> bool:
    return hmac.compare_digest(session.get("csrf_hash", ""), _digest(token))


def login_rate_key(kind: str, value: str) -> str:
    """Return a non-plaintext, deterministic key for a rate-limit dimension."""
    return f"{kind}:{_digest(value)}"


WINDOW = timedelta(minutes=15)
MAX_FAILURES = 5


async def get_login_failure_count(database: AsyncDatabase, key: str) -> tuple[int, datetime | None]:
    await database["auth_rate_limits"].create_index(
        [("expires_at", ASCENDING)], expireAfterSeconds=0, name="auth_rate_limit_ttl"
    )
    record = await database["auth_rate_limits"].find_one({"_id": key})
    if not record:
        return 0, None
    now = datetime.now(UTC)
    started = record.get("window_started_at", now)
    if started + WINDOW <= now:
        return 0, None
    return int(record.get("count", 0)), started


async def record_login_failure(database: AsyncDatabase, key: str) -> tuple[int, datetime]:
    """Atomically increment/reset a fixed window shared by API processes."""
    now = datetime.now(UTC)
    cutoff = now - WINDOW
    within_window = {"$gt": ["$window_started_at", cutoff]}
    await database["auth_rate_limits"].create_index(
        [("expires_at", ASCENDING)], expireAfterSeconds=0, name="auth_rate_limit_ttl"
    )
    record = await database["auth_rate_limits"].find_one_and_update(
        {"_id": key},
        [
            {
                "$set": {
                    "count": {
                        "$cond": [
                            within_window,
                            {"$add": [{"$ifNull": ["$count", 0]}, 1]},
                            1,
                        ]
                    },
                    "window_started_at": {
                        "$cond": [within_window, "$window_started_at", now]
                    },
                    "expires_at": {
                        "$cond": [within_window, "$expires_at", now + WINDOW]
                    },
                }
            }
        ],
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    if record is None:
        raise RuntimeError("MongoDB did not return the updated rate-limit record")
    return int(record["count"]), record["window_started_at"]


async def increment_login_failure(database: AsyncDatabase, key: str) -> tuple[int, datetime]:
    """Increment a key atomically and return its count and window start."""
    return await record_login_failure(database, key)


async def clear_login_failures(database: AsyncDatabase, keys: list[str]) -> None:
    await database["auth_rate_limits"].delete_many({"_id": {"$in": keys}})