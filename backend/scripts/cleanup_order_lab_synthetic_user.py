"""Remove one explicitly named synthetic TEST customer and owned records."""

from __future__ import annotations

import argparse
import asyncio
import os
import sys

from bson import ObjectId
from pymongo import AsyncMongoClient

TEST_DATABASE = "pin_cakes_orders_7c2_test"
TEST_URI = "mongodb://127.0.0.1:27017/"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True)
    parser.add_argument("--database", required=True)
    parser.add_argument("--authorize-test-database", action="store_true")
    return parser.parse_args()


def validate_target(args: argparse.Namespace) -> None:
    if not args.authorize_test_database or args.database != TEST_DATABASE:
        raise SystemExit("Refusing cleanup: explicit authorization and exact TEST database are required.")
    if os.environ.get("PINCAKES_ENVIRONMENT") != "test":
        raise SystemExit("Refusing cleanup: PINCAKES_ENVIRONMENT must equal test.")
    if os.environ.get("PINCAKES_MONGODB_URI") != TEST_URI:
        raise SystemExit("Refusing cleanup: effective TEST URI must be the pinned loopback URI.")
    if os.environ.get("PINCAKES_MONGODB_DATABASE") != TEST_DATABASE:
        raise SystemExit("Refusing cleanup: effective TEST database is not the pinned database.")
    if os.environ.get("MONGODB_URI") or os.environ.get("MONGODB_DATABASE"):
        raise SystemExit("Refusing cleanup: Mongo aliases must be absent.")
    if not args.email.startswith("order-lab-") or not args.email.endswith("@example.com"):
        raise SystemExit("Refusing cleanup: email is not in the synthetic lab namespace.")


async def cleanup(email: str) -> None:
    client = AsyncMongoClient(TEST_URI, serverSelectionTimeoutMS=3000)
    try:
        database = client[TEST_DATABASE]
        user = await database.users.find_one({"email": email}, {"_id": 1})
        if user is None:
            print("No matching synthetic user; no provably owned records found.")
            return
        user_id = user["_id"]
        if not isinstance(user_id, ObjectId):
            raise SystemExit("Refusing cleanup: user identifier is not an ObjectId.")
        orders = database.orders
        await orders.delete_many({"customer_id": user_id})
        await database.sessions.delete_many({"user_id": user_id})
        await database.users.delete_one({"_id": user_id, "email": email})
        remaining = {
            "users": await database.users.count_documents({"email": email}),
            "sessions": await database.sessions.count_documents({"user_id": user_id}),
            "orders": await orders.count_documents({"customer_id": user_id}),
        }
        if any(remaining.values()):
            raise SystemExit(f"Cleanup verification failed: {remaining}")
        print(f"Removed exact synthetic account and owner records; verified {remaining}.")
    finally:
        await client.close()


def main() -> int:
    args = parse_args()
    validate_target(args)
    asyncio.run(cleanup(args.email))
    return 0


if __name__ == "__main__":
    sys.exit(main())
