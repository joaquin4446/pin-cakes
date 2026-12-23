"""Explicit real-HTTP/Mongo integration check for customer profile ownership.

Run only against a local MongoDB and an explicitly authorized ``_test`` database:
``python -m scripts.verify_profile_ownership --database pin_cakes_profile_6d3_test --authorize-test-database``
The script starts an in-process Uvicorn server on an ephemeral loopback port,
uses independent HTTP sessions, verifies persistence, then deletes only records
whose generated emails and ObjectIds belong to this execution.
"""

from __future__ import annotations

import argparse
import asyncio
import secrets
import socket
import string
import threading
import uuid
from datetime import UTC
from typing import Any
from urllib.parse import urlsplit

import httpx
import uvicorn
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.main import create_app

LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}
PHONE_A = "+1 202 555 0141"
PHONE_B = "+1 202 555 0142"
PHONE_A_UPDATED = "+1 202 555 0143"
PHONE_B_UPDATED = "+1 202 555 0144"


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", required=True, help="Explicit local Mongo _test database")
    parser.add_argument(
        "--authorize-test-database",
        action="store_true",
        help="Required explicit acknowledgement that this _test DB is disposable test scope",
    )
    return parser.parse_args()


def _validate_target(settings: Settings, args: argparse.Namespace) -> None:
    if not args.authorize_test_database:
        raise SystemExit("Refusing to run without --authorize-test-database")
    if args.database != settings.resolved_mongodb_database:
        raise SystemExit("Requested database does not match effective API configuration")
    if not args.database.endswith("_test"):
        raise SystemExit("Refusing to run: database name must end exactly in _test")
    parsed = urlsplit(settings.resolved_mongodb_uri.get_secret_value())
    if parsed.scheme != "mongodb" or not parsed.hostname:
        raise SystemExit("Refusing to run: unsupported MongoDB URI")
    if parsed.hostname.lower() not in LOCAL_HOSTS or parsed.port not in {None, 27017}:
        raise SystemExit("Refusing to run: MongoDB must be local on the default port")
    if parsed.path not in {"", "/"}:
        raise SystemExit("Refusing to run: Mongo URI must not select another database")
    if parsed.query or parsed.username or parsed.password:
        raise SystemExit("Refusing to run: Mongo URI credentials/options are not permitted")
    if settings.environment != "test":
        raise SystemExit("Refusing to run: effective API environment must be test")


def _password() -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%"
    return "T6d3!" + "".join(secrets.choice(alphabet) for _ in range(32))


def _reserve_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", 0))
        return int(listener.getsockname()[1])


async def _wait_ready(server: uvicorn.Server) -> None:
    for _ in range(200):
        if server.started:
            return
        if not server.should_exit:
            await asyncio.sleep(0.025)
        else:
            break
    raise RuntimeError("In-process FastAPI server did not start")


async def _expect(response: httpx.Response, status_code: int, label: str) -> None:
    if response.status_code != status_code:
        raise AssertionError(f"{label}: expected HTTP {status_code}, got {response.status_code}")


async def run() -> int:
    args = _parse_args()
    settings = Settings()
    _validate_target(settings, args)

    database_name = args.database
    execution_id = uuid.uuid4().hex
    email_a = f"profile-ownership-a-{execution_id}@example.com"
    email_b = f"profile-ownership-b-{execution_id}@example.com"
    password_a = _password()
    password_b = _password()
    origin = "http://127.0.0.1:8765"
    test_settings = settings.model_copy(update={"cors_origins": [origin]})
    uri = settings.resolved_mongodb_uri.get_secret_value()
    client = AsyncMongoClient(
        uri, serverSelectionTimeoutMS=2000, connectTimeoutMS=2000, tz_aware=True
    )
    api_client = AsyncMongoClient(
        uri, serverSelectionTimeoutMS=2000, connectTimeoutMS=2000, tz_aware=True
    )
    database: AsyncDatabase = client[database_name]
    independent_database: AsyncDatabase = api_client[database_name]
    user_ids: list[Any] = []
    outcome = "FAILED"
    verification_error: Exception | None = None
    server_thread: threading.Thread | None = None
    server: uvicorn.Server | None = None
    try:
        await client.admin.command("ping")
        app = create_app(settings=test_settings)
        port = _reserve_port()
        config = uvicorn.Config(
            app,
            host="127.0.0.1",
            port=port,
            log_level="critical",
            access_log=False,
            lifespan="on",
        )
        server = uvicorn.Server(config)
        server_thread = threading.Thread(target=server.run, name="profile-isolation-api", daemon=True)
        server_thread.start()
        await _wait_ready(server)
        base_url = f"http://127.0.0.1:{port}"

        async with (
            httpx.AsyncClient(base_url=base_url, headers={"Origin": origin}) as session_a,
            httpx.AsyncClient(base_url=base_url, headers={"Origin": origin}) as session_b,
        ):
            # Preparation: register both, then log in both, then confirm both sessions.
            for email, password, label in (
                (email_a, password_a, "register A"),
                (email_b, password_b, "register B"),
            ):
                response = await session_a.post(
                    "/api/auth/register",
                    json={
                        "first_name": f"Synthetic{label[-1]}",
                        "last_name": "OwnershipCheck",
                        "email": email,
                        "password": password,
                        "confirm_password": password,
                    },
                )
                await _expect(response, 201, label)
            response_a = await session_a.post(
                "/api/auth/login", json={"email": email_a, "password": password_a}
            )
            await _expect(response_a, 200, "login A")
            csrf_a = response_a.json()["csrf_token"]
            response_b = await session_b.post(
                "/api/auth/login", json={"email": email_b, "password": password_b}
            )
            await _expect(response_b, 200, "login B")
            csrf_b = response_b.json()["csrf_token"]
            await _expect(await session_a.get("/api/auth/me"), 200, "session A")
            await _expect(await session_b.get("/api/auth/me"), 200, "session B")

            # Save both profiles before asserting simultaneous persistence.
            await _expect(
                await session_a.patch(
                    "/api/customers/me/profile",
                    json={"phone": PHONE_A},
                    headers={"X-CSRF-Token": csrf_a},
                ),
                200,
                "save A",
            )
            await _expect(
                await session_b.patch(
                    "/api/customers/me/profile",
                    json={"phone": PHONE_B},
                    headers={"X-CSRF-Token": csrf_b},
                ),
                200,
                "save B",
            )
            users = await database["users"].find({"email": {"$in": [email_a, email_b]}}).to_list(3)
            if len(users) != 2:
                raise AssertionError("Both generated user documents were not present simultaneously")
            user_by_email = {user["email"]: user for user in users}
            user_ids = [user_by_email[email_a]["_id"], user_by_email[email_b]["_id"]]
            if any(user.get("role") != "CUSTOMER" for user in users):
                raise AssertionError("A generated user did not have CUSTOMER role")
            profiles = await database["customer_profiles"].find(
                {"user_id": {"$in": user_ids}}
            ).to_list(3)
            if len(profiles) != 2:
                raise AssertionError("Mongo did not contain both profile documents simultaneously")
            profile_by_owner = {profile["user_id"]: profile for profile in profiles}
            if profile_by_owner[user_ids[0]].get("phone") != PHONE_A:
                raise AssertionError("Mongo profile A did not persist its submitted phone")
            if profile_by_owner[user_ids[1]].get("phone") != PHONE_B:
                raise AssertionError("Mongo profile B did not persist its submitted phone")
            print("simultaneous persistence: 2 synthetic CUSTOMER users and 2 profiles present")

            # Cross-account reads and alternating updates.
            read_a = await session_a.get("/api/customers/me/profile")
            await _expect(read_a, 200, "read A")
            if read_a.json()["phone"] != PHONE_A:
                raise AssertionError("Session A read another value than its own profile")
            read_b = await session_b.get("/api/customers/me/profile")
            await _expect(read_b, 200, "read B")
            if read_b.json()["phone"] != PHONE_B:
                raise AssertionError("Session B read another value than its own profile")

            await _expect(
                await session_a.patch(
                    "/api/customers/me/profile",
                    json={"phone": PHONE_A_UPDATED},
                    headers={"X-CSRF-Token": csrf_a},
                ),
                200,
                "update A",
            )
            if (await session_b.get("/api/customers/me/profile")).json()["phone"] != PHONE_B:
                raise AssertionError("Updating A changed B's profile")
            await _expect(
                await session_b.patch(
                    "/api/customers/me/profile",
                    json={"phone": PHONE_B_UPDATED},
                    headers={"X-CSRF-Token": csrf_b},
                ),
                200,
                "update B",
            )
            if (await session_a.get("/api/customers/me/profile")).json()["phone"] != PHONE_A_UPDATED:
                raise AssertionError("Updating B changed A's profile")
            duplicate_count = await database["customer_profiles"].count_documents(
                {"user_id": {"$in": user_ids}}
            )
            if duplicate_count != 2:
                raise AssertionError("A duplicate profile was created")

            # Attempt field injection from A; assert B and all relevant documents remain unchanged.
            before_users = await database["users"].find(
                {"_id": {"$in": user_ids}}
            ).to_list(3)
            before_profiles = await database["customer_profiles"].find(
                {"user_id": {"$in": user_ids}}
            ).to_list(3)
            before_sessions = await database["sessions"].find(
                {"user_id": {"$in": user_ids}}
            ).to_list(20)
            before_snapshot = tuple(
                tuple(sorted(items, key=lambda item: str(item["_id"])))
                for items in (before_users, before_profiles, before_sessions)
            )
            response = await session_a.patch(
                "/api/customers/me/profile",
                json={"phone": "+1 202 555 0199", "user_id": str(user_ids[1])},
                headers={"X-CSRF-Token": csrf_a},
            )
            await _expect(response, 422, "reject user_id injection")
            if (await session_b.get("/api/customers/me/profile")).json()["phone"] != PHONE_B_UPDATED:
                raise AssertionError("B changed after rejected user_id injection")
            response = await session_a.patch(
                "/api/customers/me/profile",
                json={"phone": "+1 202 555 0188", "role": "ADMIN"},
                headers={"X-CSRF-Token": csrf_a},
            )
            await _expect(response, 422, "reject role injection")
            after_users = await database["users"].find({"_id": {"$in": user_ids}}).to_list(3)
            after_profiles = await database["customer_profiles"].find(
                {"user_id": {"$in": user_ids}}
            ).to_list(3)
            after_sessions = await database["sessions"].find(
                {"user_id": {"$in": user_ids}}
            ).to_list(20)
            after_snapshot = tuple(
                tuple(sorted(items, key=lambda item: str(item["_id"])))
                for items in (after_users, after_profiles, after_sessions)
            )
            if before_snapshot != after_snapshot:
                raise AssertionError("Rejected field injection altered user/profile/session documents")

            # Re-read both records using a distinct Mongo client, then validate index/date semantics.
            persisted = await independent_database["customer_profiles"].find(
                {"user_id": {"$in": user_ids}}
            ).to_list(3)
            if len(persisted) != 2:
                raise AssertionError("Independent Mongo client did not find both profiles")
            persisted_by_owner = {item["user_id"]: item for item in persisted}
            if persisted_by_owner[user_ids[0]].get("phone") != PHONE_A_UPDATED:
                raise AssertionError("Independent Mongo read found incorrect A ownership/value")
            if persisted_by_owner[user_ids[1]].get("phone") != PHONE_B_UPDATED:
                raise AssertionError("Independent Mongo read found incorrect B ownership/value")
            indexes = await independent_database["customer_profiles"].index_information()
            owner_index = indexes.get("customer_profile_user_unique")
            if not owner_index or owner_index.get("unique") is not True:
                raise AssertionError("Unique customer profile owner index is missing")
            for owner_id, initial, updated in (
                (user_ids[0], profile_by_owner[user_ids[0]], PHONE_A_UPDATED),
                (user_ids[1], profile_by_owner[user_ids[1]], PHONE_B_UPDATED),
            ):
                item = persisted_by_owner[owner_id]
                if item["created_at"].tzinfo is None or item["updated_at"].tzinfo is None:
                    raise AssertionError("Profile timestamps are not timezone-aware")
                if item["created_at"] != initial["created_at"]:
                    raise AssertionError("Profile created_at changed during updates")
                if item["updated_at"] <= initial["updated_at"]:
                    raise AssertionError("Profile updated_at did not advance")
                if item["updated_at"] < item["created_at"]:
                    raise AssertionError("Profile updated_at predates created_at")
            if persisted_by_owner[user_ids[0]]["created_at"].astimezone(UTC) > persisted_by_owner[user_ids[0]]["updated_at"].astimezone(UTC):
                raise AssertionError("A timestamp ordering failed")

            print("cross-account isolation: PASS (A/B reads and alternating updates stayed separate)")
            print("ownership payload rejection: PASS (user_id and role each returned 422; Mongo snapshot unchanged)")
            print("independent Mongo persistence: PASS (both ObjectId owners, unique index, timestamps)")
            print("summary: users=2, profiles=2, sessions=" + str(len(before_sessions)) + ", duplicates=0")
            outcome = "PASS"
    except (AssertionError, OSError, RuntimeError, TimeoutError, ValueError) as exc:
        verification_error = exc
    except (httpx.HTTPError, PyMongoError) as exc:
        verification_error = RuntimeError(f"Integration dependency failed ({type(exc).__name__})")
    finally:
        if server is not None:
            server.should_exit = True
        if server_thread is not None:
            server_thread.join(timeout=10)
            if server_thread.is_alive() and verification_error is None:
                verification_error = RuntimeError("In-process FastAPI server did not stop cleanly")
                outcome = "FAILED"

    # A failed verification is not a passing/cleanable test run. Leave its records for diagnosis.
    if outcome == "PASS":
        current_users = await database["users"].find(
            {"email": {"$in": [email_a, email_b]}}
        ).to_list(3)
        if len(current_users) != 2 or {item["_id"] for item in current_users} != set(user_ids):
            outcome = "FAILED"
            verification_error = AssertionError(
                "Generated test users disappeared or changed before selective cleanup"
            )
        else:
            current_profiles = await database["customer_profiles"].find(
                {"user_id": {"$in": user_ids}}
            ).to_list(3)
            current_sessions = await database["sessions"].find(
                {"user_id": {"$in": user_ids}}
            ).to_list(20)
            if len(current_profiles) != 2 or not current_sessions:
                outcome = "FAILED"
                verification_error = AssertionError(
                    "Generated profiles or sessions disappeared before cleanup"
                )
            else:
                print(
                    "pre-cleanup summary: users=2, profiles=2, sessions="
                    + str(len(current_sessions))
                    + ", isolation=PASS, duplicates=0"
                )
                deleted_profiles = await database["customer_profiles"].delete_many(
                    {"user_id": {"$in": user_ids}}
                )
                deleted_sessions = await database["sessions"].delete_many(
                    {"user_id": {"$in": user_ids}}
                )
                deleted_users = await database["users"].delete_many(
                    {"_id": {"$in": user_ids}, "email": {"$in": [email_a, email_b]}}
                )
                if (deleted_users.deleted_count, deleted_profiles.deleted_count) != (2, 2):
                    outcome = "FAILED"
                    verification_error = AssertionError("Selective cleanup deleted unexpected counts")
                else:
                    print(
                        "selective cleanup: PASS (deleted users=2, profiles=2, sessions="
                        + str(deleted_sessions.deleted_count)
                        + "; remaining matching records=0)"
                    )
    await client.close()
    await api_client.close()
    if verification_error is not None:
        raise verification_error
    print("integration verification: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run()))