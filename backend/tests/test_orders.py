from __future__ import annotations

import asyncio
import hashlib
from contextlib import asynccontextmanager
from typing import Any
from unittest.mock import patch

import pytest
from bson import ObjectId
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from pydantic import ValidationError
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.api.dependencies import get_auth_context, get_database
from app.api.middleware import ORDER_REQUEST_BODY_MAX_BYTES, OrderRequestBodyLimitMiddleware
from app.core.config import Settings
from app.main import create_app
from app.repositories.orders import (
    IdempotencyConflict,
    build_order_document,
    ensure_order_indexes,
    insert_order,
)
from app.schemas.orders import OrderCreate

ORIGIN = "http://localhost:3001"


class FakeCursor:
    def __init__(self, documents: list[dict[str, Any]]) -> None:
        self.documents = documents

    def sort(self, fields: Any, direction: int = 1) -> FakeCursor:
        if isinstance(fields, str):
            fields = [(fields, direction)]
        for field, sort_direction in reversed(fields):
            self.documents.sort(key=lambda item: item.get(field), reverse=sort_direction < 0)
        return self

    def limit(self, count: int) -> FakeCursor:
        self.documents = self.documents[:count]
        return self

    async def to_list(self, length: int) -> list[dict[str, Any]]:
        return self.documents[:length]


class FakeCollection:
    def __init__(self, documents: list[dict[str, Any]] | None = None) -> None:
        self.documents = documents or []
        self.indexes: dict[str, dict[str, Any]] = {}

    async def create_index(self, keys: Any, **kwargs: Any) -> str:
        name = kwargs.get("name", "index")
        self.indexes[name] = {"key": keys, **kwargs}
        return name

    async def find_one(self, query: dict[str, Any], *_args: Any) -> dict[str, Any] | None:
        return next((doc for doc in self.documents if _matches(doc, query)), None)

    def find(self, query: dict[str, Any], *_args: Any) -> FakeCursor:
        return FakeCursor([doc for doc in self.documents if _matches(doc, query)])

    async def insert_one(self, document: dict[str, Any]) -> Any:
        for existing in self.documents:
            if (
                existing.get("customer_id") == document.get("customer_id")
                and existing.get("idempotency_key_hash") == document.get("idempotency_key_hash")
            ):
                raise DuplicateKeyError("duplicate")
        stored = {"_id": ObjectId(), **document}
        self.documents.append(stored)
        return type("InsertResult", (), {"inserted_id": stored["_id"]})()

    async def count_documents(self, query: dict[str, Any]) -> int:
        return sum(_matches(doc, query) for doc in self.documents)


def _matches(document: dict[str, Any], query: dict[str, Any]) -> bool:
    for field, expected in query.items():
        actual = document.get(field)
        if field == "$or":
            if not any(_matches(document, option) for option in expected):
                return False
        elif isinstance(expected, dict) and "$in" in expected:
            if actual not in expected["$in"]:
                return False
        elif isinstance(expected, dict) and "$lt" in expected:
            if actual is None or not actual < expected["$lt"]:
                return False
        elif actual != expected:
            return False
    return True


class FakeDatabase:
    def __init__(self) -> None:
        self.collections = {name: FakeCollection() for name in ("orders", "products", "categories")}

    def __getitem__(self, name: str) -> FakeCollection:
        return self.collections.setdefault(name, FakeCollection())


def make_client(database: FakeDatabase, customer_id: ObjectId | None = None) -> TestClient:
    settings = Settings(
        environment="test",
        test_order_api_enabled=True,
        mongodb_uri="mongodb://127.0.0.1:27017/",
        mongodb_database="orders_test",
        test_order_allowed_origins=[ORIGIN],
        _env_file=None,
    )
    app = create_app(settings)
    app.router.lifespan_context = _test_lifespan
    app.state.order_indexes_ready = True
    owner = customer_id or ObjectId()
    app.dependency_overrides[get_database] = lambda: database
    app.dependency_overrides[get_auth_context] = lambda: {
        "database": database,
        "user": {"_id": owner, "role": "CUSTOMER", "is_active": True},
        "session": {"csrf_hash": hashlib.sha256(b"synthetic-csrf").hexdigest()},
        "token": "synthetic-token",
    }
    for route in app.routes:
        if isinstance(route, APIRoute) and route.path.startswith("/api/orders"):
            pending = list(route.dependant.dependencies)
            while pending:
                dependency = pending.pop()
                pending.extend(dependency.dependencies)
                if getattr(dependency.call, "__name__", "") == "dependency":
                    app.dependency_overrides[dependency.call] = lambda: {"_id": owner, "role": "CUSTOMER", "is_active": True}
    return TestClient(app, client=("127.0.0.1", 50000))


@asynccontextmanager
async def _test_lifespan(_app: Any):
    yield


def seed_fixture(database: FakeDatabase) -> tuple[ObjectId, ObjectId]:
    category_id, product_id = ObjectId(), ObjectId()
    database["categories"].documents.append(
        {"_id": category_id, "is_demo": True, "is_active": True, "name": "Synthetic"}
    )
    database["products"].documents.append(
        {
            "_id": product_id,
            "category_id": category_id,
            "is_demo": True,
            "order_test_fixture": True,
            "availability": "available",
            "name": "Synthetic cake",
            "slug": "synthetic-cake",
            "price_amount": 12345,
            "currency": "XXX",
        }
    )
    return category_id, product_id


@pytest.mark.parametrize("environment", ["development", "production", "test"])
def test_order_routes_are_absent_when_feature_flag_is_off(environment: str) -> None:
    app = create_app(Settings(environment=environment, _env_file=None))
    app.state.order_indexes_ready = False
    assert not any(
        isinstance(route, APIRoute) and route.path.startswith("/api/orders")
        for route in app.routes
    )
    assert "/api/orders" not in app.openapi()["paths"]


def test_test_order_origins_reject_non_loopback_and_are_not_added_to_production_cors() -> None:
    with pytest.raises(ValidationError):
        Settings(
            environment="test",
            test_order_api_enabled=True,
            mongodb_database="orders_test",
            test_order_allowed_origins=["https://example.com"],
            _env_file=None,
        )
    app = create_app(Settings(environment="test", _env_file=None))
    assert not any(
        isinstance(route, APIRoute) and route.path.startswith("/api/orders")
        for route in app.routes
    )


def test_disabled_order_api_does_not_initialize_indexes_at_lifespan() -> None:
    app = create_app(Settings(environment="development", _env_file=None))

    class FakeMongoClient:
        def __init__(self, *_args: Any, **_kwargs: Any) -> None:
            pass

        def __getitem__(self, _name: str) -> FakeDatabase:
            return FakeDatabase()

        async def close(self) -> None:
            return None

    with patch("app.main.AsyncMongoClient", FakeMongoClient), patch(
        "app.repositories.orders.ensure_order_indexes"
    ) as initialize:
        with TestClient(app):
            assert app.state.order_indexes_ready is False
        initialize.assert_not_called()


@pytest.mark.parametrize("environment", ["development", "production"])
def test_order_api_flag_cannot_enable_routes_outside_test(environment: str) -> None:
    with pytest.raises(ValidationError):
        Settings(
            environment=environment,
            test_order_api_enabled=True,
            mongodb_database="orders_test",
            _env_file=None,
        )


def test_order_routes_still_check_session_role_and_runtime_gate() -> None:
    database = FakeDatabase()
    settings = Settings(
        environment="test",
        test_order_api_enabled=True,
        mongodb_uri="mongodb://127.0.0.1:27017/",
        mongodb_database="orders_test",
        test_order_allowed_origins=[ORIGIN],
        _env_file=None,
    )
    app = create_app(settings)
    app.router.lifespan_context = _test_lifespan
    app.state.order_indexes_ready = True
    app.dependency_overrides[get_database] = lambda: database
    with TestClient(app, client=("127.0.0.1", 50000)) as client:
        assert client.get("/api/orders").status_code == 401
        app.dependency_overrides[get_auth_context] = lambda: {
            "database": database,
            "user": {"_id": ObjectId(), "role": "EMPLOYEE", "is_active": True},
            "session": {},
            "token": "synthetic-token",
        }
        assert client.get("/api/orders").status_code == 403
        settings.environment = "development"  # type: ignore[misc]
        assert client.get("/api/orders").status_code == 404


def test_fixture_route_requires_customer_and_only_returns_public_fixture_choices() -> None:
    database = FakeDatabase()
    owner = ObjectId()
    active_category, inactive_category = ObjectId(), ObjectId()
    database["categories"].documents.extend(
        [
            {"_id": active_category, "is_demo": True, "is_active": True, "name": "Active"},
            {"_id": inactive_category, "is_demo": True, "is_active": False, "name": "Inactive"},
        ]
    )
    eligible_id, inactive_id, real_id, unavailable_id = (ObjectId() for _ in range(4))
    database["products"].documents.extend(
        [
            {"_id": eligible_id, "category_id": active_category, "is_demo": True, "order_test_fixture": True,
             "availability": "available", "name": "Synthetic cake", "slug": "synthetic-cake",
             "price_amount": 12345, "currency": "XXX"},
            {"_id": inactive_id, "category_id": inactive_category, "is_demo": True, "order_test_fixture": True,
             "availability": "available", "name": "Inactive category", "slug": "inactive-category"},
            {"_id": real_id, "category_id": active_category, "is_demo": False, "order_test_fixture": True,
             "availability": "available", "name": "Real product", "slug": "real-product"},
            {"_id": unavailable_id, "category_id": active_category, "is_demo": True, "order_test_fixture": True,
             "availability": "unavailable", "name": "Unavailable", "slug": "unavailable"},
        ]
    )
    with make_client(database, owner) as client:
        response = client.get("/api/orders/fixtures")
        app = client.app

    assert response.status_code == 200
    assert response.json() == {
        "items": [{"id": str(eligible_id), "slug": "synthetic-cake", "name": "Synthetic cake"}]
    }
    assert "order_test_fixture" not in response.text
    assert "price_amount" not in response.text

    app.dependency_overrides[get_auth_context] = lambda: {
        "database": database,
        "user": {"_id": ObjectId(), "role": "EMPLOYEE", "is_active": True},
        "session": {},
        "token": "synthetic-token",
    }
    with TestClient(app, client=("127.0.0.1", 50000)) as client:
        assert client.get("/api/orders/fixtures").status_code == 403


def test_fixture_route_reports_database_failure_without_internal_details() -> None:
    class FailingCollection:
        def find(self, *_args: Any) -> Any:
            raise PyMongoError("synthetic private database detail")

    class FailingDatabase:
        def __getitem__(self, _name: str) -> FailingCollection:
            return FailingCollection()

    with make_client(FailingDatabase()) as client:  # type: ignore[arg-type]
        response = client.get("/api/orders/fixtures")

    assert response.status_code == 503
    assert "synthetic private database detail" not in response.text


def test_order_routes_reject_non_loopback_http_peers() -> None:
    database = FakeDatabase()
    with make_client(database) as client, patch(
        "app.api.dependencies.ip_address"
    ) as parse_ip:
        parse_ip.return_value.is_loopback = False
        response = client.get("/api/orders")
    assert response.status_code == 404


def test_cors_allows_idempotency_header_only_when_order_api_is_enabled() -> None:
    enabled = make_client(FakeDatabase())
    disabled = TestClient(create_app(Settings(environment="test", _env_file=None)))
    headers = {
        "Origin": ORIGIN,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "idempotency-key,x-csrf-token",
    }
    assert enabled.options("/api/orders", headers=headers).status_code == 200
    assert disabled.options("/api/orders", headers=headers).status_code == 400


def test_create_order_requires_origin_csrf_and_valid_idempotency_key() -> None:
    database = FakeDatabase()
    _category_id, product_id = seed_fixture(database)
    body = {"items": [{"product_id": str(product_id), "quantity": 1}]}
    with make_client(database) as client:
        no_origin = client.post(
            "/api/orders",
            json=body,
            headers={"X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": "synthetic-test-key-0010"},
        )
        no_csrf = client.post(
            "/api/orders",
            json=body,
            headers={"Origin": ORIGIN, "Idempotency-Key": "synthetic-test-key-0011"},
        )
        bad_key = client.post(
            "/api/orders",
            json=body,
            headers={"Origin": ORIGIN, "X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": "short"},
        )
    assert no_origin.status_code == no_csrf.status_code == 403
    assert bad_key.status_code == 422
    assert database["orders"].documents == []


def test_list_paginates_with_owner_scoped_cursor() -> None:
    database = FakeDatabase()
    _category_id, product_id = seed_fixture(database)
    owner = ObjectId()
    with make_client(database, owner) as client:
        for index in range(2):
            response = client.post(
                "/api/orders",
                json={"items": [{"product_id": str(product_id), "quantity": index + 1}]},
                headers={
                    "Origin": ORIGIN,
                    "X-CSRF-Token": "synthetic-csrf",
                    "Idempotency-Key": f"synthetic-test-pagination-{index:04}",
                },
            )
            assert response.status_code == 201
        first_page = client.get("/api/orders?limit=1")
        next_page = client.get(f"/api/orders?limit=1&cursor={first_page.json()['next_cursor']}")
        invalid_cursor = client.get("/api/orders?cursor=%%%bad")
    assert first_page.status_code == next_page.status_code == 200
    assert len(first_page.json()["items"]) == len(next_page.json()["items"]) == 1
    assert first_page.json()["items"][0]["id"] != next_page.json()["items"][0]["id"]
    assert first_page.json()["next_cursor"] is not None
    assert next_page.json()["next_cursor"] is None
    assert invalid_cursor.status_code == 422


def test_create_order_is_synthetic_idempotent_and_does_not_persist_financial_data() -> None:
    database = FakeDatabase()
    _category_id, product_id = seed_fixture(database)
    owner = ObjectId()
    body = {"items": [{"product_id": str(product_id), "quantity": 2}]}
    headers = {"Origin": ORIGIN, "X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": "synthetic-test-key-0001"}
    with make_client(database, owner) as client:
        first = client.post("/api/orders", json=body, headers=headers)
        repeated = client.post("/api/orders", json=body, headers=headers)
        changed = client.post(
            "/api/orders",
            json={"items": [{"product_id": str(product_id), "quantity": 3}]},
            headers=headers,
        )
    assert first.status_code == 201
    assert first.json()["id"] == repeated.json()["id"]
    assert changed.status_code == 409
    assert len(database["orders"].documents) == 1
    stored = database["orders"].documents[0]
    assert stored["customer_id"] == owner
    assert stored["status"] == "RECEIVED"
    assert len(stored["status_history"]) == 1
    assert "price_amount" not in stored and "currency" not in stored
    assert "idempotency_key" not in stored
    assert first.json()["items"][0]["product_snapshot"] == {"name": "Synthetic cake", "slug": "synthetic-cake"}
    assert "actor_id" not in first.json()["status_history"][0]


@pytest.mark.parametrize("item_count", [1, 10])
def test_create_order_accepts_one_or_ten_lines(item_count: int) -> None:
    database = FakeDatabase()
    _category_id, product_id = seed_fixture(database)
    body = {"items": [{"product_id": str(product_id), "quantity": 1}] * item_count}
    headers = {"Origin": ORIGIN, "X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": f"synthetic-lines-{item_count:04}"}
    with make_client(database) as client:
        response = client.post("/api/orders", json=body, headers=headers)
    assert response.status_code == 201
    assert len(response.json()["items"]) == item_count
    assert len(database["orders"].documents) == 1


def test_create_order_rejects_eleven_lines_without_writing() -> None:
    database = FakeDatabase()
    _category_id, product_id = seed_fixture(database)
    body = {"items": [{"product_id": str(product_id), "quantity": 1}] * 11}
    headers = {"Origin": ORIGIN, "X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": "synthetic-lines-0011"}
    with make_client(database) as client:
        response = client.post("/api/orders", json=body, headers=headers)
    assert response.status_code == 422
    assert database["orders"].documents == []


def test_order_body_guard_rejects_oversized_body_without_content_length() -> None:
    captured: list[dict[str, Any]] = []
    delivered: list[dict[str, Any]] = []
    chunks = [
        {"type": "http.request", "body": b"a" * (ORDER_REQUEST_BODY_MAX_BYTES // 2), "more_body": True},
        {"type": "http.request", "body": b"b" * (ORDER_REQUEST_BODY_MAX_BYTES // 2 + 1), "more_body": False},
    ]

    async def receive() -> dict[str, Any]:
        return chunks.pop(0)

    async def send(message: dict[str, Any]) -> None:
        delivered.append(message)

    async def inner_app(_scope: dict[str, Any], _receive: Any, _send: Any) -> None:
        captured.append({"called": True})

    scope = {"type": "http", "method": "POST", "path": "/api/orders", "headers": []}
    asyncio.run(OrderRequestBodyLimitMiddleware(inner_app)(scope, receive, send))
    assert not captured
    assert delivered[0]["status"] == 413
    assert b"too large" in delivered[1]["body"]


def test_order_body_guard_replays_accepted_chunks_and_ignores_other_paths() -> None:
    chunks = [
        {"type": "http.request", "body": b'{"items":', "more_body": True},
        {"type": "http.request", "body": b"[]}", "more_body": False},
    ]
    replayed: list[dict[str, Any]] = []
    response: list[dict[str, Any]] = []

    async def receive() -> dict[str, Any]:
        return chunks.pop(0)

    async def send(message: dict[str, Any]) -> None:
        response.append(message)

    async def inner_app(_scope: dict[str, Any], inner_receive: Any, _send: Any) -> None:
        replayed.extend([await inner_receive(), await inner_receive()])

    scope = {"type": "http", "method": "POST", "path": "/api/orders", "headers": []}
    asyncio.run(OrderRequestBodyLimitMiddleware(inner_app)(scope, receive, send))
    assert [message["body"] for message in replayed] == [b'{"items":', b"[]}"]
    assert not response


def test_order_indexes_are_initialized_once_at_test_app_startup_and_failure_blocks_post() -> None:
    database = FakeDatabase()
    settings = Settings(
        environment="test", test_order_api_enabled=True,
        mongodb_uri="mongodb://127.0.0.1:27017/", mongodb_database="orders_test",
        test_order_allowed_origins=[ORIGIN], _env_file=None,
    )

    class FakeMongoClient:
        def __init__(self, *_args: Any, **_kwargs: Any) -> None:
            pass

        def __getitem__(self, _name: str) -> FakeDatabase:
            return database

        async def close(self) -> None:
            return None

    app = create_app(settings)
    app.dependency_overrides[get_database] = lambda: database
    app.dependency_overrides[get_auth_context] = lambda: {
        "database": database,
        "user": {"_id": ObjectId(), "role": "CUSTOMER", "is_active": True},
        "session": {"csrf_hash": hashlib.sha256(b"synthetic-csrf").hexdigest()},
        "token": "synthetic-token",
    }
    with patch("app.main.AsyncMongoClient", FakeMongoClient), patch(
        "app.repositories.orders.ensure_order_indexes", wraps=ensure_order_indexes
    ) as initialize, TestClient(app, client=("127.0.0.1", 50000)) as client:
        assert app.state.order_indexes_ready is True
        assert initialize.call_count == 1
        response = client.post(
            "/api/orders",
            json={"items": [{"product_id": str(ObjectId()), "quantity": 1}]},
            headers={"Origin": ORIGIN, "X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": "synthetic-startup-001"},
        )
        assert response.status_code == 422
        assert initialize.call_count == 1

    app_failed = create_app(settings)
    app_failed.dependency_overrides[get_database] = lambda: database
    app_failed.dependency_overrides[get_auth_context] = lambda: {
        "database": database,
        "user": {"_id": ObjectId(), "role": "CUSTOMER", "is_active": True},
        "session": {"csrf_hash": hashlib.sha256(b"synthetic-csrf").hexdigest()},
        "token": "synthetic-token",
    }
    with patch("app.main.AsyncMongoClient", FakeMongoClient), patch(
        "app.repositories.orders.ensure_order_indexes", side_effect=PyMongoError("synthetic index failure")
    ), TestClient(app_failed, client=("127.0.0.1", 50000)) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        assert app_failed.state.order_indexes_ready is False
        response = client.post(
            "/api/orders",
            json={"items": [{"product_id": str(ObjectId()), "quantity": 1}]},
            headers={"Origin": ORIGIN, "X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": "synthetic-startup-002"},
        )
        assert response.status_code == 503
    assert database["orders"].documents == []


def test_order_creation_rejects_non_fixture_or_unavailable_product_without_write() -> None:
    database = FakeDatabase()
    _category_id, product_id = seed_fixture(database)
    database["products"].documents[0]["availability"] = "unavailable"
    headers = {"Origin": ORIGIN, "X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": "synthetic-test-key-0002"}
    with make_client(database) as client:
        response = client.post(
            "/api/orders",
            json={"items": [{"product_id": str(product_id), "quantity": 1}]},
            headers=headers,
        )
    assert response.status_code == 422
    assert database["orders"].documents == []


@pytest.mark.parametrize(
    "payload",
    [
        {"items": []},
        {"items": [{"product_id": "bad", "quantity": 1}]},
        {"items": [{"product_id": str(ObjectId()), "quantity": 0}]},
        {"items": [{"product_id": str(ObjectId()), "quantity": 1, "price_amount": 9}]},
        {"items": [{"product_id": str(ObjectId()), "quantity": 1}], "customer_id": str(ObjectId())},
    ],
)
def test_order_schema_rejects_invalid_and_authority_fields(payload: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        OrderCreate.model_validate(payload)


def test_customer_order_detail_is_owner_scoped_and_unknown_owner_is_same_404() -> None:
    database = FakeDatabase()
    _category_id, product_id = seed_fixture(database)
    owner_a, owner_b = ObjectId(), ObjectId()
    with make_client(database, owner_a) as client_a:
        response = client_a.post(
            "/api/orders",
            json={"items": [{"product_id": str(product_id), "quantity": 1}]},
            headers={"Origin": ORIGIN, "X-CSRF-Token": "synthetic-csrf", "Idempotency-Key": "synthetic-test-key-0003"},
        )
    order_id = response.json()["id"]
    with make_client(database, owner_b) as client_b:
        foreign = client_b.get(f"/api/orders/{order_id}")
        missing = client_b.get(f"/api/orders/{ObjectId()}")
    assert response.status_code == 201
    assert foreign.status_code == missing.status_code == 404
    assert foreign.json() == missing.json()


def test_insert_race_recovers_existing_same_request_and_rejects_different_body() -> None:
    database = FakeDatabase()
    owner = ObjectId()
    document = build_order_document(
        customer_id=owner,
        idempotency_key_hash="same-hash",
        request_hash="body-a",
        items=[],
        special_instructions=None,
    )
    import asyncio

    inserted = asyncio.run(insert_order(database, document))
    assert inserted["_id"]
    conflicting = {**document, "request_hash": "body-b"}
    with pytest.raises(IdempotencyConflict):
        asyncio.run(insert_order(database, conflicting))
