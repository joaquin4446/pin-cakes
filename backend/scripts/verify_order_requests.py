"""Explicitly authorized synthetic order API + local Mongo integration check.

Example (only after setting PINCAKES_ENVIRONMENT=test, PINCAKES_TEST_ORDER_API_ENABLED=true,
PINCAKES_MONGODB_URI=mongodb://127.0.0.1:27017/ and a fresh *_test database):
python -m scripts.verify_order_requests --database pin_cakes_orders_test --authorize-test-database
"""

from __future__ import annotations

import argparse
import asyncio
import secrets
import socket
import string
import threading
import uuid
from ipaddress import ip_address
from urllib.parse import urlsplit

import httpx
import uvicorn
from bson import ObjectId
from pymongo import AsyncMongoClient
from pymongo.errors import PyMongoError

from app.core.config import Settings, validate_test_order_configuration
from app.main import create_app

LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", required=True)
    parser.add_argument("--authorize-test-database", action="store_true")
    return parser.parse_args()


def validate_target(settings: Settings, args: argparse.Namespace) -> None:
    if not args.authorize_test_database:
        raise SystemExit("Refusing to run without --authorize-test-database")
    try:
        validate_test_order_configuration(settings)
    except ValueError as exc:
        raise SystemExit("Refusing to run: order API isolation gate failed") from exc
    if args.database != settings.resolved_mongodb_database:
        raise SystemExit("Refusing to run: requested database differs from API configuration")
    if not args.database.endswith("_test"):
        raise SystemExit("Refusing to run: database name must end exactly in _test")
    parsed = urlsplit(settings.resolved_mongodb_uri.get_secret_value())
    if (
        parsed.scheme != "mongodb"
        or (parsed.hostname or "").lower() not in LOCAL_HOSTS
        or parsed.port not in {None, 27017}
        or parsed.path not in {"", "/"}
        or parsed.query
        or parsed.username
        or parsed.password
    ):
        raise SystemExit("Refusing to run: only plain local MongoDB is permitted")


def password() -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%"
    return "T6d3!" + "".join(secrets.choice(alphabet) for _ in range(32))


def reserve_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", 0))
        return int(listener.getsockname()[1])


async def wait_ready(server: uvicorn.Server) -> None:
    for _ in range(200):
        if server.started:
            return
        if server.should_exit:
            break
        await asyncio.sleep(0.025)
    raise RuntimeError("Loopback API server did not start")


async def expect(response: httpx.Response, expected: int, label: str) -> None:
    if response.status_code != expected:
        raise AssertionError(f"{label}: expected HTTP {expected}, got {response.status_code}")


async def run() -> int:
    args = parse_args()
    settings = Settings()
    validate_target(settings, args)
    database_name = args.database
    run_id = uuid.uuid4().hex
    email_a = f"order-test-a-{run_id}@example.com"
    email_b = f"order-test-b-{run_id}@example.com"
    password_a, password_b = password(), password()
    origin = "http://127.0.0.1:8765"
    # The ephemeral HTTP port is intentionally chosen at runtime. Keep both
    # TEST and ordinary CORS allowlists aligned with the exact synthetic Origin.
    test_settings = settings.model_copy(
        update={"cors_origins": [origin], "test_order_allowed_origins": [origin]}
    )
    uri = settings.resolved_mongodb_uri.get_secret_value()
    client = AsyncMongoClient(uri, tz_aware=True, serverSelectionTimeoutMS=2000)
    independent = AsyncMongoClient(uri, tz_aware=True, serverSelectionTimeoutMS=2000)
    database = client[database_name]
    independent_db = independent[database_name]
    user_ids: list[ObjectId] = []
    product_ids: list[ObjectId] = []
    order_ids: list[ObjectId] = []
    verification_error: Exception | None = None
    passed = False
    server: uvicorn.Server | None = None
    server_thread: threading.Thread | None = None
    try:
        await client.admin.command("ping")
        app = create_app(test_settings)
        port = reserve_port()
        server = uvicorn.Server(
            uvicorn.Config(
                app,
                host="127.0.0.1",
                port=port,
                log_level="critical",
                access_log=False,
                lifespan="on",
            )
        )
        server_thread = threading.Thread(target=server.run, name="synthetic-orders-api", daemon=True)
        server_thread.start()
        await wait_ready(server)
        listeners = [
            sock.getsockname()[0]
            for running_server in (server.servers or [])
            for sock in running_server.sockets
        ]
        if not listeners or any(not ip_address(address).is_loopback for address in listeners):
            raise AssertionError("Integration server is not bound exclusively to loopback")
        base_url = f"http://127.0.0.1:{port}"
        test_headers = {
            "Origin": origin,
            "X-PinCakes-Test-Session": "true",
        }
        async with (
            httpx.AsyncClient(base_url=base_url, headers=test_headers) as session_a,
            httpx.AsyncClient(base_url=base_url, headers=test_headers) as session_b,
        ):
            for session, email, pw, label in (
                (session_a, email_a, password_a, "A"),
                (session_b, email_b, password_b, "B"),
            ):
                response = await session.post(
                    "/api/auth/register",
                    json={
                        "first_name": f"Synthetic{label}",
                        "last_name": "OrderTest",
                        "email": email,
                        "password": pw,
                        "confirm_password": pw,
                    },
                )
                await expect(response, 201, f"register {label}")
                if "pin_cakes_test_session=" in response.headers.get("set-cookie", ""):
                    raise AssertionError("Registration unexpectedly set a TEST session cookie")
            login_a = await session_a.post("/api/auth/login", json={"email": email_a, "password": password_a})
            login_b = await session_b.post("/api/auth/login", json={"email": email_b, "password": password_b})
            await expect(login_a, 200, "login A")
            await expect(login_b, 200, "login B")
            for login, session, label in (
                (login_a, session_a, "A"),
                (login_b, session_b, "B"),
            ):
                set_cookie = login.headers.get("set-cookie", "")
                if "pin_cakes_test_session=" not in set_cookie:
                    raise AssertionError(f"Login {label} did not set the TEST-only session cookie")
                if "pin_cakes_session=" in set_cookie:
                    raise AssertionError(f"Login {label} set a regular session cookie")
                current = await session.get("/api/auth/me")
                await expect(current, 200, f"TEST session /me {label}")
                if current.json().get("email") != (email_a if label == "A" else email_b):
                    raise AssertionError(f"TEST session /me returned the wrong owner for {label}")
            csrf_a = login_a.json()["csrf_token"]
            users = await database["users"].find({"email": {"$in": [email_a, email_b]}}).to_list(3)
            if len(users) != 2 or any(item.get("role") != "CUSTOMER" for item in users):
                raise AssertionError("Synthetic CUSTOMER users are missing")
            by_email = {item["email"]: item["_id"] for item in users}
            user_ids = [by_email[email_a], by_email[email_b]]

            category_id, product_id = ObjectId(), ObjectId()
            product_ids = [product_id]
            await database["categories"].insert_one(
                {"_id": category_id, "slug": f"order-test-{run_id}", "name": "Synthetic category", "is_active": True, "is_demo": True}
            )
            await database["products"].insert_one(
                {
                    "_id": product_id,
                    "slug": f"order-test-product-{run_id}",
                    "name": "Synthetic test product",
                    "category_id": category_id,
                    "availability": "available",
                    "is_demo": True,
                    "order_test_fixture": True,
                    "description": "Synthetic integration fixture only.",
                }
            )
            fixtures = await session_a.get("/api/orders/fixtures")
            await expect(fixtures, 200, "list synthetic fixtures")
            if not any(item.get("id") == str(product_id) for item in fixtures.json()["items"]):
                raise AssertionError("Synthetic fixture is missing from the TEST fixture API")

            body = {"items": [{"product_id": str(product_id), "quantity": 2, "customization": {"special_instructions": "synthetic"}}]}
            headers = {"X-CSRF-Token": csrf_a, "Idempotency-Key": f"run-{run_id}-same-key"}
            first, other_customer = await asyncio.gather(
                session_a.post("/api/orders", json=body, headers=headers),
                session_b.post(
                    "/api/orders",
                    json=body,
                    headers={
                        "X-CSRF-Token": login_b.json()["csrf_token"],
                        "Idempotency-Key": f"run-{run_id}-customer-b-key",
                    },
                ),
            )
            await expect(first, 201, "create order A")
            await expect(other_customer, 201, "create simultaneous order B")
            order_id = first.json()["id"]
            order_b_id = other_customer.json()["id"]
            order_ids = [ObjectId(order_id), ObjectId(order_b_id)]
            concurrent_a, concurrent_b = await asyncio.gather(
                session_a.post("/api/orders", json=body, headers=headers),
                session_a.post("/api/orders", json=body, headers=headers),
            )
            await expect(concurrent_a, 201, "concurrent idempotent request A")
            await expect(concurrent_b, 201, "concurrent idempotent request B")
            if concurrent_a.json()["id"] != order_id or concurrent_b.json()["id"] != order_id:
                raise AssertionError("Concurrent idempotent requests returned a different order ID")
            conflict = await session_a.post(
                "/api/orders",
                json={"items": [{"product_id": str(product_id), "quantity": 3}]},
                headers=headers,
            )
            await expect(conflict, 409, "idempotency conflict")
            own_list = await session_a.get("/api/orders")
            await expect(own_list, 200, "list own orders")
            if len(own_list.json()["items"]) != 1:
                raise AssertionError("Order list has duplicate or missing record")
            own_detail = await session_a.get(f"/api/orders/{order_id}")
            await expect(own_detail, 200, "read own order")
            foreign_detail = await session_b.get(f"/api/orders/{order_id}")
            missing_detail = await session_b.get(f"/api/orders/{ObjectId()}")
            await expect(foreign_detail, 404, "foreign order")
            await expect(missing_detail, 404, "missing order")
            if foreign_detail.json() != missing_detail.json():
                raise AssertionError("Foreign and missing orders are distinguishable")
            if first.json()["status"] != "RECEIVED" or "no es una aceptación comercial" not in first.json()["message"].lower():
                raise AssertionError("Receipt response does not clearly distinguish non-acceptance")

            stored = await independent_db["orders"].find_one({"_id": order_ids[0], "customer_id": user_ids[0]})
            if stored is None or stored.get("status") != "RECEIVED" or len(stored.get("status_history", [])) != 1:
                raise AssertionError("Independent Mongo read did not verify owner/status/history")
            if any(field in stored for field in ("price_amount", "currency", "total", "idempotency_key")):
                raise AssertionError("Financial or raw idempotency key data was persisted")
            indexes = await independent_db["orders"].index_information()
            if not indexes.get("order_customer_idempotency_unique", {}).get("unique"):
                raise AssertionError("Unique idempotency index missing")
            if await database["orders"].count_documents({"customer_id": user_ids[1]}) != 1:
                raise AssertionError("Customer B order missing from its isolated ownership scope")
            stored_b = await independent_db["orders"].find_one({"_id": order_ids[1], "customer_id": user_ids[1]})
            if (
                stored_b is None
                or stored_b.get("status") != "RECEIVED"
                or len(stored_b.get("status_history", [])) != 1
            ):
                raise AssertionError("Independent Mongo read did not verify customer B persistence")
            print("synthetic HTTP + Mongo verification: loopback, concurrent owners, idempotency, 404 privacy, indexes: PASS")
            passed = True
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
                verification_error = RuntimeError("Loopback API server did not stop cleanly")
                passed = False

    # Only remove records from this run after all assertions passed and ownership is re-confirmed.
    if passed:
        users_now = await database["users"].find({"_id": {"$in": user_ids}, "email": {"$in": [email_a, email_b]}}).to_list(3)
        orders_now = await database["orders"].find({"_id": {"$in": order_ids}}).to_list(3)
        products_now = await database["products"].find({"_id": {"$in": product_ids}, "order_test_fixture": True}).to_list(2)
        orders_by_id = {item["_id"]: item for item in orders_now}
        user_id_set = set(user_ids)
        if (
            len(users_now) != 2
            or len(orders_now) != 2
            or len(products_now) != 1
            or set(orders_by_id) != set(order_ids)
            or any(item.get("customer_id") not in user_id_set for item in orders_now)
            or len({item.get("customer_id") for item in orders_now}) != 2
        ):
            verification_error = AssertionError("Run-owned records changed before selective cleanup")
        else:
            deleted_orders = await database["orders"].delete_many(
                {"_id": {"$in": order_ids}, "customer_id": {"$in": user_ids}}
            )
            if deleted_orders.deleted_count != 2:
                verification_error = AssertionError("Selective order cleanup did not delete exactly two run-owned records")
            else:
                await database["products"].delete_many({"_id": {"$in": product_ids}, "order_test_fixture": True})
                category_ids = [item["category_id"] for item in products_now]
                await database["categories"].delete_many({"_id": {"$in": category_ids}, "is_demo": True})
                sessions = await database["sessions"].find({"user_id": {"$in": user_ids}}).to_list(50)
                await database["sessions"].delete_many({"user_id": {"$in": user_ids}})
                await database["users"].delete_many({"_id": {"$in": user_ids}, "email": {"$in": [email_a, email_b]}})
                print(f"selective cleanup: PASS (users=2, orders=2, products=1, sessions={len(sessions)})")
    await client.close()
    await independent.close()
    if verification_error is not None:
        raise verification_error
    if not passed:
        raise RuntimeError("Synthetic order verification did not pass")
    print("integration verification: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run()))
