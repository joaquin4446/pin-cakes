"""Print a content fingerprint for products in the pinned local 8A.6 TEST database."""

from __future__ import annotations

import argparse
import asyncio
import hashlib

from bson import BSON
from pymongo import AsyncMongoClient

from app.core.config import Settings

TARGET_DATABASE = "pin_cakes_admin_8a6_test"
TARGET_URI = "mongodb://127.0.0.1:27017/"
TARGET_ORIGIN = "http://127.0.0.1:3000"


def validate_target(settings: Settings, authorize: bool, database_name: str) -> None:
    if not authorize or database_name != TARGET_DATABASE:
        raise SystemExit("Refusing to inspect: explicit authorization and exact 8A.6 database are required")
    if (
        settings.environment != "test"
        or settings.test_order_api_enabled is not False
        or settings.admin_product_drafts_enabled is not True
        or settings.resolved_mongodb_database != TARGET_DATABASE
        or settings.resolved_mongodb_uri.get_secret_value() != TARGET_URI
        or settings.mongodb_uri_alias is not None
        or settings.mongodb_database_alias is not None
        or {str(origin).rstrip("/") for origin in settings.cors_origins} != {TARGET_ORIGIN}
    ):
        raise SystemExit("Refusing to inspect: effective settings do not match isolated 8A.6 TEST target")


async def fingerprint_products() -> tuple[int, str]:
    settings = Settings(_env_file=None)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", required=True)
    parser.add_argument("--authorize-test-database", action="store_true")
    args = parser.parse_args()
    validate_target(settings, args.authorize_test_database, args.database)
    client = AsyncMongoClient(
        TARGET_URI,
        tz_aware=True,
        timeoutMS=settings.mongodb_timeout_ms,
        serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
    )
    try:
        await client.admin.command("ping")
        documents = await client[TARGET_DATABASE]["products"].find({}).sort("_id", 1).to_list(length=10001)
        if len(documents) > 10000:
            raise SystemExit("Refusing to fingerprint: products exceeds the safety limit")
        digest = hashlib.sha256()
        for document in documents:
            digest.update(BSON.encode(document))
        return len(documents), digest.hexdigest()
    finally:
        await client.close()


async def run() -> int:
    count, digest = await fingerprint_products()
    print(f"products_count={count} sha256={digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run()))
