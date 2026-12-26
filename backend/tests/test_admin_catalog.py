from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.api.dependencies import get_auth_context, get_database
from app.core.config import Settings
from app.main import create_app


class Cursor:
    def __init__(self, documents: list[dict[str, Any]]) -> None:
        self.documents = documents

    def sort(self, fields: Any, direction: int = 1) -> Cursor:
        if isinstance(fields, str):
            fields = [(fields, direction)]
        for field, sort_direction in reversed(fields):
            self.documents.sort(key=lambda item: item.get(field), reverse=sort_direction < 0)
        return self

    def skip(self, count: int) -> Cursor:
        self.documents = self.documents[count:]
        return self

    def limit(self, count: int) -> Cursor:
        self.documents = self.documents[:count]
        return self

    async def to_list(self, length: int) -> list[dict[str, Any]]:
        return self.documents[:length]


class Collection:
    def __init__(self, documents: list[dict[str, Any]] | None = None) -> None:
        self.documents = documents or []

    def find(self, query: dict[str, Any]) -> Cursor:
        return Cursor([doc.copy() for doc in self.documents if _matches(doc, query)])

    async def count_documents(self, query: dict[str, Any]) -> int:
        return sum(_matches(doc, query) for doc in self.documents)


class Database:
    def __init__(self, products: list[dict[str, Any]] | None = None,
                 categories: list[dict[str, Any]] | None = None) -> None:
        self.collections = {
            "products": Collection(products),
            "categories": Collection(categories),
        }

    def __getitem__(self, name: str) -> Collection:
        return self.collections[name]


def _matches(document: dict[str, Any], query: dict[str, Any]) -> bool:
    return all(document.get(key) == value for key, value in query.items())


def _product(name: str, **extra: Any) -> dict[str, Any]:
    return {
        "_id": ObjectId(),
        "slug": name.lower().replace(" ", "-"),
        "name": name,
        "description": "Producto enteramente sintético.",
        "category_id": ObjectId(),
        "price_amount": 100,
        "currency": "XXX",
        "availability": "available",
        "created_at": datetime(2026, 1, 1, tzinfo=UTC),
        "popularity_score": 1,
        "is_demo": True,
        "order_test_fixture": True,
        "internal_note": "no debe salir",
        **extra,
    }


def _category(name: str, **extra: Any) -> dict[str, Any]:
    return {
        "_id": ObjectId(),
        "slug": name.lower(),
        "name": name,
        "is_active": True,
        "is_demo": True,
        "internal_note": "no debe salir",
        **extra,
    }


def _client(role: str | None, database: Any) -> TestClient:
    app = create_app(Settings(_env_file=None))
    app.dependency_overrides[get_database] = lambda: database
    if role is not None:
        app.dependency_overrides[get_auth_context] = lambda: {
            "database": database,
            "user": {"_id": ObjectId(), "role": role, "is_active": True},
            "session": {},
            "token": "synthetic-session-token",
        }
    return TestClient(app)


def test_admin_catalog_requires_authenticated_admin_role() -> None:
    database = Database()
    with _client(None, database) as anonymous, _client("CUSTOMER", database) as customer, _client(
        "EMPLOYEE", database
    ) as employee, _client("ADMIN", database) as admin:
        assert anonymous.get("/api/admin/catalog/products").status_code == 401
        assert customer.get("/api/admin/catalog/products").status_code == 403
        assert employee.get("/api/admin/catalog/products").status_code == 403
        assert admin.get("/api/admin/catalog/products").status_code == 200


def test_public_registration_cannot_assign_admin_role() -> None:
    database = Database()
    with _client(None, database) as client:
        response = client.post(
            "/api/auth/register",
            json={
                "first_name": "Synthetic",
                "last_name": "User",
                "email": "synthetic@example.test",
                "password": "synthetic-password-123",
                "confirm_password": "synthetic-password-123",
                "role": "ADMIN",
            },
        )
    assert response.status_code == 422


def test_admin_products_are_demo_only_paged_and_exclude_internal_fields() -> None:
    first, second = _product("alpha"), _product("beta")
    real = _product("real", is_demo=False)
    database = Database(products=[second, real, first])
    with _client("ADMIN", database) as client:
        response = client.get("/api/admin/catalog/products?page=1&page_size=1")
        next_page = client.get("/api/admin/catalog/products?page=2&page_size=1")
    assert response.status_code == 200
    assert response.json()["total"] == 2
    assert response.json()["page"] == 1
    assert response.json()["items"][0]["name"] == "alpha"
    assert response.json()["items"][0]["is_demo"] is True
    assert "order_test_fixture" not in response.text
    assert "internal_note" not in response.text
    assert next_page.json()["items"][0]["name"] == "beta"


def test_admin_categories_return_demo_allowlist_and_empty_page() -> None:
    database = Database(categories=[_category("tortas"), _category("real", is_demo=False)])
    with _client("ADMIN", database) as client:
        response = client.get("/api/admin/catalog/categories")
        empty = client.get("/api/admin/catalog/categories?page=2&page_size=1")
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["is_demo"] is True
    assert "internal_note" not in response.text
    assert empty.status_code == 200
    assert empty.json()["items"] == []
    assert empty.json()["total"] == 1


def test_admin_catalog_returns_empty_lists_and_exposes_only_get_routes() -> None:
    with _client("ADMIN", Database()) as client:
        products = client.get("/api/admin/catalog/products")
        categories = client.get("/api/admin/catalog/categories")
        product_mutation = client.post("/api/admin/catalog/products", json={})
        category_mutation = client.patch("/api/admin/catalog/categories", json={})
    assert products.status_code == 200
    assert products.json()["items"] == []
    assert products.json()["total"] == 0
    assert categories.status_code == 200
    assert categories.json()["items"] == []
    assert categories.json()["total"] == 0
    assert product_mutation.status_code == 405
    assert category_mutation.status_code == 405


def test_admin_catalog_database_failure_is_generic_503() -> None:
    class FailingCollection:
        async def count_documents(self, _query: dict[str, Any]) -> int:
            raise ServerSelectionTimeoutError("synthetic database failure secret")

    class FailingDatabase:
        def __getitem__(self, _name: str) -> FailingCollection:
            return FailingCollection()

    with _client("ADMIN", FailingDatabase()) as client:
        response = client.get("/api/admin/catalog/products")
    assert response.status_code == 503
    assert response.json()["detail"] == "Catalog service is temporarily unavailable"
    assert "synthetic database failure secret" not in response.text


def test_admin_catalog_pagination_bounds_are_validated() -> None:
    with _client("ADMIN", Database()) as client:
        assert client.get("/api/admin/catalog/products?page=0").status_code == 422
        assert client.get("/api/admin/catalog/products?page_size=101").status_code == 422
