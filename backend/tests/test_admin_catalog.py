from __future__ import annotations

import hashlib
import re
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError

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
        self.unique_fields: set[str] = set()

    async def create_index(self, keys: Any, *, unique: bool = False, name: str | None = None) -> str:
        del name
        if unique:
            self.unique_fields.update(field for field, _direction in keys)
        return "synthetic_index"

    def find(self, query: dict[str, Any]) -> Cursor:
        return Cursor([doc.copy() for doc in self.documents if _matches(doc, query)])

    async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        if getattr(self, "fail_find_one", False):
            raise ServerSelectionTimeoutError("synthetic database outage")
        return next((doc.copy() for doc in self.documents if _matches(doc, query)), None)

    async def insert_one(self, document: dict[str, Any]) -> Any:
        for field in self.unique_fields:
            if any(existing.get(field) == document.get(field) for existing in self.documents):
                raise DuplicateKeyError("synthetic duplicate key")
        stored = {"_id": ObjectId(), **document}
        self.documents.append(stored)
        return type("InsertResult", (), {"inserted_id": stored["_id"]})()

    async def find_one_and_update(
        self, query: dict[str, Any], update: dict[str, Any], *, return_document: Any
    ) -> dict[str, Any] | None:
        document = next((doc for doc in self.documents if _matches(doc, query)), None)
        if document is None:
            return None
        updated = {**document, **update["$set"]}
        for field in self.unique_fields:
            if any(existing is not document and existing.get(field) == updated.get(field) for existing in self.documents):
                raise DuplicateKeyError("synthetic duplicate key")
        document.update(update["$set"])
        return document.copy()

    async def count_documents(self, query: dict[str, Any]) -> int:
        return sum(_matches(doc, query) for doc in self.documents)

    async def delete_one(self, query: dict[str, Any]) -> Any:
        for index, document in enumerate(self.documents):
            if _matches(document, query):
                del self.documents[index]
                return type("DeleteResult", (), {"deleted_count": 1})()
        return type("DeleteResult", (), {"deleted_count": 0})()


class Database:
    def __init__(self, products: list[dict[str, Any]] | None = None,
                 categories: list[dict[str, Any]] | None = None) -> None:
        self.collections = {
            "products": Collection(products),
            "categories": Collection(categories),
            "catalog_product_drafts": Collection(),
            "catalog_category_drafts": Collection(),
            "catalog_subcategory_drafts": Collection(),
        }

    def __getitem__(self, name: str) -> Collection:
        return self.collections[name]


def _matches(document: dict[str, Any], query: dict[str, Any]) -> bool:
    for key, value in query.items():
        if isinstance(value, dict) and "$ne" in value:
            if document.get(key) == value["$ne"]:
                return False
        elif isinstance(value, dict) and "$in" in value:
            if document.get(key) not in value["$in"]:
                return False
        elif isinstance(value, dict) and "$regex" in value:
            options = re.IGNORECASE if value.get("$options") == "i" else 0
            if not re.search(value["$regex"], str(document.get(key, "")), options):
                return False
        elif document.get(key) != value:
            return False
    return True


def _draft(name: str, created_at: datetime, *, draft_id: ObjectId | None = None) -> dict[str, Any]:
    return {
        "_id": draft_id or ObjectId(),
        "name": name,
        "description": "Private synthetic idea",
        "category_id": None,
        "category_draft_id": None,
        "status": "draft",
        "created_at": created_at,
        "updated_at": created_at,
    }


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


def _client(role: str | None, database: Any, *, drafts_enabled: bool = False) -> TestClient:
    app = create_app(Settings(
        environment="development",
        admin_product_drafts_enabled=drafts_enabled,
        mongodb_uri="mongodb://127.0.0.1:27017/",
        mongodb_uri_alias=None,
        mongodb_database="pin_cakes_catalog_demo",
        mongodb_database_alias=None,
        _env_file=None,
    ))
    app.dependency_overrides[get_database] = lambda: database
    if role is not None:
        app.dependency_overrides[get_auth_context] = lambda: {
            "database": database,
            "user": {"_id": ObjectId(), "role": role, "is_active": True},
            "session": {"csrf_hash": hashlib.sha256(b"synthetic-csrf").hexdigest()},
            "token": "synthetic-session-token",
        }
    return TestClient(app, client=("127.0.0.1", 12345))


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
        product_delete = client.delete("/api/admin/catalog/products")
    assert products.status_code == 200
    assert products.json()["items"] == []
    assert products.json()["total"] == 0
    assert categories.status_code == 200
    assert categories.json()["items"] == []
    assert categories.json()["total"] == 0
    assert product_mutation.status_code == 405
    assert category_mutation.status_code == 405
    assert product_delete.status_code == 405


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


def test_category_drafts_are_private_normalized_and_isolated() -> None:
    public_product = _product("Public cake")
    public_category = _category("Demo category")
    database = Database(products=[public_product], categories=[public_category])
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client(None, database, drafts_enabled=True) as anonymous, _client(
        "CUSTOMER", database, drafts_enabled=True
    ) as customer, _client("ADMIN", database, drafts_enabled=False) as disabled, _client(
        "ADMIN", database, drafts_enabled=True
    ) as admin:
        assert anonymous.get("/api/admin/catalog/category-drafts").status_code == 401
        assert customer.get("/api/admin/catalog/category-drafts").status_code == 403
        assert disabled.get("/api/admin/catalog/category-drafts").status_code == 404
        assert admin.post(
            "/api/admin/catalog/category-drafts", json={"name": "Private cakes"},
            headers={"Origin": "http://localhost:3000"},
        ).status_code == 403
        assert admin.post(
            "/api/admin/catalog/category-drafts", json={"name": "Private cakes"},
            headers={**headers, "Origin": "https://untrusted.example"},
        ).status_code == 403
        created = admin.post(
            "/api/admin/catalog/category-drafts",
            json={"name": "  Chocolate   Cakes ", "description": "  Private idea  "},
            headers=headers,
        )
        duplicate = admin.post(
            "/api/admin/catalog/category-drafts", json={"name": "chocolate cakes"}, headers=headers
        )
        listed = admin.get("/api/admin/catalog/category-drafts")

    assert created.status_code == 201
    assert created.json()["name"] == "Chocolate Cakes"
    assert created.json()["description"] == "Private idea"
    assert created.json()["status"] == "draft"
    assert set(created.json()) == {"id", "name", "description", "status", "created_at", "updated_at"}
    assert created.json()["created_at"] == created.json()["updated_at"]
    assert duplicate.status_code == 409
    assert listed.status_code == 200 and len(listed.json()) == 1
    stored = database["catalog_category_drafts"].documents[0]
    assert stored["normalized_name"] == "chocolate cakes"
    assert len(database["catalog_product_drafts"].documents) == 0
    assert database["products"].documents == [public_product]
    assert database["categories"].documents == [public_category]


def test_category_draft_patch_validation_conflict_and_timestamps() -> None:
    database = Database()
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as client:
        first = client.post("/api/admin/catalog/category-drafts", json={"name": "First category"}, headers=headers)
        second = client.post("/api/admin/catalog/category-drafts", json={"name": "Second category"}, headers=headers)
        first_id = first.json()["id"]
        assert client.patch(f"/api/admin/catalog/category-drafts/{first_id}", json={"name": "second   CATEGORY"}, headers=headers).status_code == 409
        changed = client.patch(
            f"/api/admin/catalog/category-drafts/{first_id}",
            json={"name": " Updated   category ", "description": "  New note  "},
            headers=headers,
        )
        invalid_id = client.patch("/api/admin/catalog/category-drafts/not-an-id", json={"name": "Changed"}, headers=headers)
        missing = client.patch(f"/api/admin/catalog/category-drafts/{ObjectId()}", json={"name": "Changed"}, headers=headers)
        empty = client.patch(f"/api/admin/catalog/category-drafts/{first_id}", json={}, headers=headers)
        null_name = client.patch(f"/api/admin/catalog/category-drafts/{first_id}", json={"name": None}, headers=headers)
        extra = client.patch(f"/api/admin/catalog/category-drafts/{first_id}", json={"status": "published"}, headers=headers)
    assert second.status_code == 201
    assert changed.status_code == 200
    assert changed.json()["name"] == "Updated category"
    assert changed.json()["description"] == "New note"
    assert changed.json()["updated_at"] >= first.json()["updated_at"]
    assert changed.json()["status"] == "draft"
    assert invalid_id.status_code == 422
    assert missing.status_code == 404
    assert empty.status_code == null_name.status_code == extra.status_code == 422


def test_category_draft_create_validation_and_mongo_failure_are_safe() -> None:
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", Database(), drafts_enabled=True) as client:
        assert client.post("/api/admin/catalog/category-drafts", json={"name": "ab"}, headers=headers).status_code == 422
        assert client.post("/api/admin/catalog/category-drafts", json={"name": "Valid category", "price": 10}, headers=headers).status_code == 422

    class FailingCategoryCollection:
        def find(self, _query: dict[str, Any]) -> Any:
            raise ServerSelectionTimeoutError("private mongo connection detail")

    class FailingDatabase:
        def __getitem__(self, _name: str) -> FailingCategoryCollection:
            return FailingCategoryCollection()

    with _client("ADMIN", FailingDatabase(), drafts_enabled=True) as client:
        failed = client.get("/api/admin/catalog/category-drafts")
    assert failed.status_code == 503
    assert "private mongo connection detail" not in failed.text


def test_admin_catalog_pagination_bounds_are_validated() -> None:
    with _client("ADMIN", Database()) as client:
        assert client.get("/api/admin/catalog/products?page=0").status_code == 422
        assert client.get("/api/admin/catalog/products?page_size=101").status_code == 422


def test_admin_product_drafts_are_private_and_separate_from_public_products() -> None:
    category = _category("tortas")
    database = Database(products=[_product("Public cake")], categories=[category])
    payload = {"name": "  New cake  ", "description": "  Private idea  ", "category_id": str(category["_id"])}
    with _client(None, database, drafts_enabled=True) as anonymous, _client(
        "CUSTOMER", database, drafts_enabled=True
    ) as customer, _client("ADMIN", database, drafts_enabled=True) as admin:
        assert anonymous.get("/api/admin/catalog/drafts").status_code == 401
        assert customer.get("/api/admin/catalog/drafts").status_code == 403
        forbidden_post = customer.post("/api/admin/catalog/drafts", json=payload)
        assert forbidden_post.status_code == 403
        missing_csrf = admin.post("/api/admin/catalog/drafts", json=payload, headers={"Origin": "http://localhost:3000"})
        wrong_origin = admin.post(
            "/api/admin/catalog/drafts", json=payload,
            headers={"Origin": "https://untrusted.example", "X-CSRF-Token": "synthetic-csrf"},
        )
        created = admin.post(
            "/api/admin/catalog/drafts", json=payload,
            headers={"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"},
        )
        listed = admin.get("/api/admin/catalog/drafts")
        public = admin.get("/api/catalog/products")

    assert missing_csrf.status_code == 403
    assert wrong_origin.status_code == 403
    assert created.status_code == 201
    result = created.json()
    assert result["name"] == "New cake"
    assert result["description"] == "Private idea"
    assert result["category_id"] == str(category["_id"])
    assert result["status"] == "draft"
    assert result["category_draft_id"] is None
    assert set(result) == {
        "id", "name", "description", "category_id", "category_draft_id", "subcategory_draft_id",
        "aliases", "option_groups", "source_id", "editorial_description_draft", "status", "created_at", "updated_at",
    }
    assert result["subcategory_draft_id"] is None
    assert result["aliases"] == [] and result["option_groups"] == [] and result["source_id"] is None
    assert listed.status_code == 200 and listed.json()["total"] == 1
    assert len(database["catalog_product_drafts"].documents) == 1
    assert len(database["products"].documents) == 1
    assert "New cake" not in public.text


def test_private_hierarchy_endpoint_is_allowlisted_and_admin_gated() -> None:
    category = {"_id": ObjectId(), "name": "Tortas", "status": "draft", "internal_note": "private"}
    subcategory = {"_id": ObjectId(), "name": "Ponqués", "category_draft_id": category["_id"], "status": "draft"}
    product = {
        "_id": ObjectId(), "name": "Vainilla", "description": "", "category_draft_id": None,
        "subcategory_draft_id": subcategory["_id"], "option_groups": [{"name": "Rellenos", "options": ["Sin relleno"]}],
        "aliases": [], "presentations": [{"type": "round", "diameter_cm": 15, "portions_min": 10, "portions_max": 14}],
        "status": "draft", "internal_note": "must not leak",
    }
    database = Database()
    database["catalog_category_drafts"].documents.append(category)
    database["catalog_subcategory_drafts"].documents.append(subcategory)
    database["catalog_product_drafts"].documents.append(product)
    with _client("ADMIN", database, drafts_enabled=True) as admin, _client("CUSTOMER", database, drafts_enabled=True) as customer:
        response = admin.get("/api/admin/catalog/draft-hierarchy")
        forbidden = customer.get("/api/admin/catalog/draft-hierarchy")
    assert response.status_code == 200
    tree = response.json()
    assert tree[0]["subcategories"][0]["products"][0]["option_groups"][0]["name"] == "Rellenos"
    product_view = tree[0]["subcategories"][0]["products"][0]
    assert product_view["presentations"][0]["diameter_cm"] == 15
    assert product_view["portion_counts_are_estimates"] is True
    assert product_view["portion_notice"] == "Porciones estimadas; no constituyen garantía."
    product["presentations"] = [{"type": "units", "quantity_units": 6}]
    units_response = admin.get("/api/admin/catalog/draft-hierarchy").json()
    units_view = units_response[0]["subcategories"][0]["products"][0]
    assert units_view["portion_counts_are_estimates"] is False
    assert units_view["portion_notice"] is None
    assert tree[0]["subcategories"][0]["products"][0]["editorial_description_draft"] is None
    assert "internal_note" not in response.text
    assert forbidden.status_code == 403


def test_admin_product_drafts_search_and_paginate_filtered_mongo_results() -> None:
    timestamp = datetime(2026, 2, 1, tzinfo=UTC)
    matching_new = _draft("Chocolate (especial)", timestamp, draft_id=ObjectId("65abcdef0123456789abcdee"))
    matching_old = _draft("Chocolate clásico", timestamp, draft_id=ObjectId("65abcdef0123456789abcddd"))
    not_matching = _draft("Vainilla", datetime(2026, 3, 1, tzinfo=UTC))
    database = Database()
    database["catalog_product_drafts"].documents.extend([matching_old, not_matching, matching_new])
    with _client("ADMIN", database, drafts_enabled=True) as client:
        first = client.get("/api/admin/catalog/drafts?search=CHOCOLATE&page=1&page_size=1")
        second = client.get("/api/admin/catalog/drafts?search=chocolate&page=2&page_size=1")
        literal = client.get("/api/admin/catalog/drafts?search=(espe")

    assert first.status_code == 200
    assert first.json()["total"] == 2
    assert first.json()["page"] == 1 and first.json()["page_size"] == 1
    assert first.json()["items"][0]["id"] == str(matching_new["_id"])
    assert second.json()["total"] == 2
    assert second.json()["items"][0]["id"] == str(matching_old["_id"])
    assert literal.json()["total"] == 1
    assert literal.json()["items"][0]["name"] == "Chocolate (especial)"


def test_admin_product_draft_search_and_pagination_bounds_are_validated() -> None:
    with _client("ADMIN", Database(), drafts_enabled=True) as client:
        assert client.get("/api/admin/catalog/drafts?page=0").status_code == 422
        assert client.get("/api/admin/catalog/drafts?page_size=101").status_code == 422
        assert client.get("/api/admin/catalog/drafts?search=" + "x" * 81).status_code == 422
        empty_search = client.get("/api/admin/catalog/drafts?search=%20%20")
    assert empty_search.status_code == 200
    assert empty_search.json() == {"items": [], "total": 0, "page": 1, "page_size": 20}


def test_admin_product_draft_search_keeps_role_gate_and_database_errors() -> None:
    database = Database()
    with _client(None, database, drafts_enabled=True) as anonymous, _client(
        "CUSTOMER", database, drafts_enabled=True
    ) as customer, _client("EMPLOYEE", database, drafts_enabled=True) as employee, _client(
        "ADMIN", database, drafts_enabled=False
    ) as disabled:
        assert anonymous.get("/api/admin/catalog/drafts?search=cake").status_code == 401
        assert customer.get("/api/admin/catalog/drafts?search=cake").status_code == 403
        assert employee.get("/api/admin/catalog/drafts?search=cake").status_code == 403
        assert disabled.get("/api/admin/catalog/drafts?search=cake").status_code == 404

    class FailingCollection(Collection):
        async def count_documents(self, _query: dict[str, Any]) -> int:
            raise ServerSelectionTimeoutError("synthetic private search failure")

    class FailingDatabase(Database):
        def __getitem__(self, name: str) -> Collection:
            if name == "catalog_product_drafts":
                return FailingCollection()
            return super().__getitem__(name)

    with _client("ADMIN", FailingDatabase(), drafts_enabled=True) as admin:
        response = admin.get("/api/admin/catalog/drafts?search=cake")
    assert response.status_code == 503
    assert "synthetic private search failure" not in response.text


def test_admin_product_draft_validation_and_feature_gate_do_not_write() -> None:
    database = Database(categories=[_category("tortas")])
    with _client("ADMIN", database, drafts_enabled=False) as disabled:
        assert disabled.get("/api/admin/catalog/drafts").status_code == 404
    with _client("ADMIN", database, drafts_enabled=True) as client:
        headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
        short_name = client.post("/api/admin/catalog/drafts", json={"name": "x"}, headers=headers)
        extra_field = client.post("/api/admin/catalog/drafts", json={"name": "Valid name", "price": 100}, headers=headers)
        bad_category = client.post("/api/admin/catalog/drafts", json={"name": "Valid name", "category_id": "invalid"}, headers=headers)
    assert short_name.status_code == 422
    assert extra_field.status_code == 422
    assert bad_category.status_code == 422
    assert database["catalog_product_drafts"].documents == []


def test_admin_product_draft_database_failure_is_generic() -> None:
    class FailingCollection(Collection):
        async def insert_one(self, _document: dict[str, Any]) -> Any:
            raise ServerSelectionTimeoutError("synthetic private failure")

    class FailingDatabase(Database):
        def __getitem__(self, name: str) -> Collection:
            if name == "catalog_product_drafts":
                return FailingCollection()
            return super().__getitem__(name)

    with _client("ADMIN", FailingDatabase(), drafts_enabled=True) as client:
        response = client.post(
            "/api/admin/catalog/drafts", json={"name": "Valid draft"},
            headers={"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"},
        )
    assert response.status_code == 503
    assert response.json()["detail"] == "Catalog service is temporarily unavailable"
    assert "synthetic private failure" not in response.text


def test_admin_product_draft_patch_updates_only_private_draft_and_preserves_identity_and_created_at() -> None:
    category = _category("tortas")
    public_product = _product("Public cake")
    database = Database(products=[public_product], categories=[category])
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as client:
        created = client.post(
            "/api/admin/catalog/drafts",
            json={"name": "Original cake", "description": "Original idea"},
            headers=headers,
        )
        draft_id = created.json()["id"]
        stored = database["catalog_product_drafts"].documents[0]
        original_created_at = stored["created_at"]
        stored["updated_at"] = datetime(2020, 1, 1, tzinfo=UTC)

        updated = client.patch(
            f"/api/admin/catalog/drafts/{draft_id}",
            json={"name": "Updated cake", "description": "Updated idea", "category_id": str(category["_id"])},
            headers=headers,
        )
        persisted = client.get("/api/admin/catalog/drafts")
        public = client.get("/api/catalog/products")

    assert updated.status_code == 200
    result = updated.json()
    assert result["id"] == draft_id
    assert result["created_at"] == original_created_at.isoformat().replace("+00:00", "Z")
    assert result["updated_at"] != "2020-01-01T00:00:00Z"
    assert result["updated_at"] >= result["created_at"]
    assert result["name"] == "Updated cake"
    assert result["description"] == "Updated idea"
    assert result["category_id"] == str(category["_id"])
    assert result["category_draft_id"] is None
    assert result["status"] == "draft"
    assert persisted.json()["items"][0] == result
    assert len(database["catalog_product_drafts"].documents) == 1
    assert database["catalog_product_drafts"].documents[0]["created_at"] == original_created_at
    assert database["products"].documents == [public_product]
    assert "Updated cake" not in public.text


def test_admin_product_draft_patch_validation_and_missing_ids_do_not_modify_draft() -> None:
    category = _category("tortas")
    inactive = _category("inactiva", is_active=False)
    database = Database(categories=[category, inactive])
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as client:
        created = client.post("/api/admin/catalog/drafts", json={"name": "Original name"}, headers=headers)
        draft_id = created.json()["id"]
        original = database["catalog_product_drafts"].documents[0].copy()
        invalid_id = client.patch("/api/admin/catalog/drafts/not-an-object-id", json={"name": "Changed"}, headers=headers)
        missing_id = client.patch(f"/api/admin/catalog/drafts/{ObjectId()}", json={"name": "Changed"}, headers=headers)
        extra = client.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"status": "published"}, headers=headers)
        invalid_category = client.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"category_id": str(ObjectId())}, headers=headers)
        inactive_category = client.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"category_id": str(inactive["_id"])}, headers=headers)
        empty = client.patch(f"/api/admin/catalog/drafts/{draft_id}", json={}, headers=headers)
        null_name = client.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"name": None}, headers=headers)

    assert invalid_id.status_code == 422
    assert missing_id.status_code == 404
    assert extra.status_code == 422
    assert invalid_category.status_code == 422
    assert inactive_category.status_code == 422
    assert empty.status_code == 422
    assert null_name.status_code == 422
    assert database["catalog_product_drafts"].documents[0] == original
    assert database["products"].documents == []


def test_approved_product_editorial_patch_isolated_and_generic_mutations_are_blocked() -> None:
    original = {
        "_id": ObjectId(), "source_id": "product-vainilla", "name": "Vainilla",
        "description": "Base manifest description", "aliases": ["Vanilla"],
        "option_groups": [{"name": "Rellenos", "options": ["Sin relleno"]}],
        "category_draft_id": None, "subcategory_draft_id": None, "status": "draft",
        "created_at": datetime(2026, 1, 1, tzinfo=UTC), "updated_at": datetime(2026, 1, 1, tzinfo=UTC),
    }
    manual = _draft("Manual draft", datetime(2026, 1, 1, tzinfo=UTC))
    database = Database()
    database["catalog_product_drafts"].documents.extend([original.copy(), manual.copy()])
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as client:
        saved = client.patch(f"/api/admin/catalog/drafts/{original['_id']}/editorial-description", json={"editorial_description_draft": "  Texto preliminar  "}, headers=headers)
        stored = next(item for item in database["catalog_product_drafts"].documents if item["_id"] == original["_id"])
        generic_patch = client.patch(f"/api/admin/catalog/drafts/{original['_id']}", json={"name": "Renamed"}, headers=headers)
        generic_delete = client.delete(f"/api/admin/catalog/drafts/{original['_id']}", headers=headers)
        cleared = client.patch(f"/api/admin/catalog/drafts/{original['_id']}/editorial-description", json={"editorial_description_draft": None}, headers=headers)
        manual_patch = client.patch(f"/api/admin/catalog/drafts/{manual['_id']}", json={"name": "Manual updated"}, headers=headers)

    assert saved.status_code == 200 and saved.json()["editorial_description_draft"] == "Texto preliminar"
    assert stored["name"] == original["name"] and stored["description"] == original["description"]
    assert stored["aliases"] == original["aliases"] and stored["option_groups"] == original["option_groups"]
    assert stored["created_at"] == original["created_at"]
    assert generic_patch.status_code == 409 and generic_delete.status_code == 409
    assert cleared.status_code == 200 and cleared.json()["editorial_description_draft"] is None
    assert manual_patch.status_code == 200 and manual_patch.json()["name"] == "Manual updated"
    assert len(database["catalog_product_drafts"].documents) == 2
    assert database["products"].documents == []


def test_editorial_patch_schema_auth_and_source_id_allowlist() -> None:
    approved = {"_id": ObjectId(), "source_id": "product-vainilla", "name": "Approved", "description": "", "status": "draft", "created_at": datetime.now(UTC), "updated_at": datetime.now(UTC)}
    fake_owned = {"_id": ObjectId(), "source_id": "product-not-in-manifest", "name": "Not approved", "description": "", "status": "draft", "created_at": datetime.now(UTC), "updated_at": datetime.now(UTC)}
    database = Database()
    database["catalog_product_drafts"].documents.extend([approved, fake_owned])
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as admin, _client(None, database, drafts_enabled=True) as anonymous:
        missing = admin.patch(f"/api/admin/catalog/drafts/{approved['_id']}/editorial-description", json={}, headers=headers)
        extra = admin.patch(f"/api/admin/catalog/drafts/{approved['_id']}/editorial-description", json={"editorial_description_draft": "Text", "description": "Mutate"}, headers=headers)
        invalid = admin.patch(f"/api/admin/catalog/drafts/{approved['_id']}/editorial-description", json={"editorial_description_draft": "x" * 1001}, headers=headers)
        denied = anonymous.patch(f"/api/admin/catalog/drafts/{approved['_id']}/editorial-description", json={"editorial_description_draft": "Text"}, headers=headers)
        not_approved = admin.patch(f"/api/admin/catalog/drafts/{fake_owned['_id']}/editorial-description", json={"editorial_description_draft": "Text"}, headers=headers)
    assert missing.status_code == 422 and extra.status_code == 422 and invalid.status_code == 422
    assert denied.status_code == 401 and not_approved.status_code == 404
    assert all("editorial_description_draft" not in item for item in database["catalog_product_drafts"].documents)


def test_protected_product_conflict_lookup_database_error_is_generic_503() -> None:
    approved = {
        "_id": ObjectId(), "source_id": "product-vainilla", "name": "Approved",
        "description": "", "status": "draft", "created_at": datetime.now(UTC),
        "updated_at": datetime.now(UTC),
    }
    database = Database()
    database["catalog_product_drafts"].documents.append(approved)
    database["catalog_product_drafts"].fail_find_one = True
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}

    with _client("ADMIN", database, drafts_enabled=True) as client:
        response = client.patch(
            f"/api/admin/catalog/drafts/{approved['_id']}",
            json={"name": "Changed"},
            headers=headers,
        )

    assert response.status_code == 503
    assert response.json() == {"detail": "Catalog service is temporarily unavailable"}


def test_product_drafts_link_private_category_drafts_exclusively_and_switch_or_clear_links() -> None:
    demo_category = _category("tortas")
    private_category = {
        "_id": ObjectId(), "name": "Pasteles de temporada", "description": "Idea",
        "status": "draft", "created_at": datetime.now(UTC), "updated_at": datetime.now(UTC),
    }
    public_product = _product("Unchanged public product")
    database = Database(products=[public_product], categories=[demo_category])
    database["catalog_category_drafts"].documents.append(private_category)
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}

    with _client("ADMIN", database, drafts_enabled=True) as client:
        created = client.post(
            "/api/admin/catalog/drafts",
            json={"name": "Private seasonal cake", "category_draft_id": str(private_category["_id"])},
            headers=headers,
        )
        invalid = client.post(
            "/api/admin/catalog/drafts",
            json={"name": "Invalid category draft", "category_draft_id": "invalid"},
            headers=headers,
        )
        missing = client.post(
            "/api/admin/catalog/drafts",
            json={"name": "Missing category draft", "category_draft_id": str(ObjectId())},
            headers=headers,
        )
        both = client.post(
            "/api/admin/catalog/drafts",
            json={"name": "Two references", "category_id": str(demo_category["_id"]), "category_draft_id": str(private_category["_id"])},
            headers=headers,
        )
        draft_id = created.json()["id"]
        switched_demo = client.patch(
            f"/api/admin/catalog/drafts/{draft_id}",
            json={"category_id": str(demo_category["_id"]), "category_draft_id": None}, headers=headers,
        )
        switched_private = client.patch(
            f"/api/admin/catalog/drafts/{draft_id}",
            json={"category_id": None, "category_draft_id": str(private_category["_id"])}, headers=headers,
        )
        text_only = client.patch(
            f"/api/admin/catalog/drafts/{draft_id}", json={"name": "Renamed private cake"}, headers=headers,
        )
        cleared = client.patch(
            f"/api/admin/catalog/drafts/{draft_id}",
            json={"category_id": None, "category_draft_id": None}, headers=headers,
        )

    assert created.status_code == 201
    assert created.json()["category_id"] is None
    assert created.json()["category_draft_id"] == str(private_category["_id"])
    assert invalid.status_code == 422
    assert missing.status_code == 422
    assert both.status_code == 422
    assert switched_demo.status_code == 200
    assert switched_demo.json()["category_id"] == str(demo_category["_id"])
    assert switched_demo.json()["category_draft_id"] is None
    assert switched_private.status_code == 200
    assert switched_private.json()["category_id"] is None
    assert switched_private.json()["category_draft_id"] == str(private_category["_id"])
    assert text_only.status_code == 200
    assert text_only.json()["category_draft_id"] == str(private_category["_id"])
    assert cleared.status_code == 200
    assert cleared.json()["category_id"] is None and cleared.json()["category_draft_id"] is None
    assert len(database["catalog_product_drafts"].documents) == 1
    assert database["catalog_product_drafts"].documents[0]["category_id"] is None
    assert database["catalog_product_drafts"].documents[0]["category_draft_id"] is None
    assert database["catalog_category_drafts"].documents == [private_category]
    assert database["products"].documents == [public_product]
    assert database["categories"].documents == [demo_category]


def test_product_draft_patch_rejects_two_category_refs_and_non_draft_category_without_mutation() -> None:
    demo_category = _category("tortas")
    inactive_private_category = {
        "_id": ObjectId(), "name": "Already used", "description": "", "status": "archived",
        "created_at": datetime.now(UTC), "updated_at": datetime.now(UTC),
    }
    database = Database(categories=[demo_category])
    database["catalog_category_drafts"].documents.append(inactive_private_category)
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as client:
        created = client.post("/api/admin/catalog/drafts", json={"name": "Original"}, headers=headers)
        draft_id = created.json()["id"]
        original = database["catalog_product_drafts"].documents[0].copy()
        both = client.patch(
            f"/api/admin/catalog/drafts/{draft_id}",
            json={"category_id": str(demo_category["_id"]), "category_draft_id": str(inactive_private_category["_id"])},
            headers=headers,
        )
        archived = client.patch(
            f"/api/admin/catalog/drafts/{draft_id}",
            json={"category_draft_id": str(inactive_private_category["_id"])}, headers=headers,
        )
    assert both.status_code == 422
    assert archived.status_code == 422
    assert database["catalog_product_drafts"].documents[0] == original


def test_legacy_product_draft_without_category_draft_id_serializes_as_null() -> None:
    legacy = _draft("Legacy draft", datetime.now(UTC))
    del legacy["category_draft_id"]
    database = Database()
    database["catalog_product_drafts"].documents.append(legacy)
    with _client("ADMIN", database, drafts_enabled=True) as client:
        response = client.get("/api/admin/catalog/drafts")
    assert response.status_code == 200
    assert response.json()["items"][0]["category_draft_id"] is None


def test_admin_product_draft_patch_roles_origin_csrf_and_gate_are_enforced() -> None:
    database = Database()
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as admin:
        draft_id = admin.post("/api/admin/catalog/drafts", json={"name": "Original name"}, headers=headers).json()["id"]
    with _client(None, database, drafts_enabled=True) as anonymous, _client(
        "CUSTOMER", database, drafts_enabled=True
    ) as customer, _client("EMPLOYEE", database, drafts_enabled=True) as employee, _client(
        "ADMIN", database, drafts_enabled=True
    ) as admin, _client("ADMIN", database, drafts_enabled=False) as disabled:
        assert anonymous.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"name": "Changed"}, headers=headers).status_code == 401
        assert customer.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"name": "Changed"}, headers=headers).status_code == 403
        assert employee.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"name": "Changed"}, headers=headers).status_code == 403
        assert disabled.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"name": "Changed"}, headers=headers).status_code == 404
        missing_csrf = admin.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"name": "Changed"}, headers={"Origin": "http://localhost:3000"})
        wrong_origin = admin.patch(f"/api/admin/catalog/drafts/{draft_id}", json={"name": "Changed"}, headers={"Origin": "https://untrusted.example", "X-CSRF-Token": "synthetic-csrf"})
    assert missing_csrf.status_code == 403
    assert wrong_origin.status_code == 403
    assert len(database["catalog_product_drafts"].documents) == 1
    assert database["catalog_product_drafts"].documents[0]["name"] == "Original name"


def test_admin_product_draft_patch_database_failure_is_generic_503() -> None:
    class FailingCollection(Collection):
        async def find_one_and_update(
            self, _query: dict[str, Any], _update: dict[str, Any], *, return_document: Any
        ) -> dict[str, Any] | None:
            raise ServerSelectionTimeoutError("synthetic database failure secret")

    class FailingDatabase(Database):
        def __getitem__(self, name: str) -> Collection:
            if name == "catalog_product_drafts":
                return FailingCollection([{"_id": ObjectId(), "status": "draft"}])
            return super().__getitem__(name)

    database = FailingDatabase()
    with _client("ADMIN", database, drafts_enabled=True) as client:
        draft_id = ObjectId()
        response = client.patch(
            f"/api/admin/catalog/drafts/{draft_id}",
            json={"name": "Changed name"},
            headers={"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"},
        )
    assert response.status_code == 503
    assert response.json()["detail"] == "Catalog service is temporarily unavailable"
    assert "synthetic database failure secret" not in response.text


def test_admin_product_draft_delete_removes_only_draft_and_returns_empty_204() -> None:
    public_product = _product("Public cake")
    category = _category("tortas")
    database = Database(products=[public_product], categories=[category])
    now = datetime.now(UTC)
    published_record = {
        "_id": ObjectId(), "name": "Published record", "description": "Existing record",
        "category_id": None, "status": "published", "created_at": now, "updated_at": now,
    }
    database["catalog_product_drafts"].documents.append(published_record.copy())
    original_categories = database["categories"].documents.copy()
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as client:
        created = client.post("/api/admin/catalog/drafts", json={"name": "Private idea"}, headers=headers)
        draft_id = created.json()["id"]
        deleted = client.delete(f"/api/admin/catalog/drafts/{draft_id}", headers=headers)
        published_delete = client.delete(
            f"/api/admin/catalog/drafts/{published_record['_id']}", headers=headers
        )
        repeated = client.delete(f"/api/admin/catalog/drafts/{draft_id}", headers=headers)
        public = client.get("/api/catalog/products")

    assert deleted.status_code == 204
    assert deleted.content == b""
    assert published_delete.status_code == 404
    assert repeated.status_code == 404
    assert database["catalog_product_drafts"].documents == [published_record]
    assert database["products"].documents == [public_product]
    assert database["categories"].documents == original_categories
    assert "Private idea" not in public.text


def test_admin_product_draft_delete_roles_origin_csrf_gate_and_invalid_id() -> None:
    database = Database()
    headers = {"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"}
    with _client("ADMIN", database, drafts_enabled=True) as admin:
        draft_id = admin.post("/api/admin/catalog/drafts", json={"name": "Private idea"}, headers=headers).json()["id"]
    with _client(None, database, drafts_enabled=True) as anonymous, _client(
        "CUSTOMER", database, drafts_enabled=True
    ) as customer, _client("EMPLOYEE", database, drafts_enabled=True) as employee, _client(
        "ADMIN", database, drafts_enabled=True
    ) as admin, _client("ADMIN", database, drafts_enabled=False) as disabled:
        assert anonymous.delete(f"/api/admin/catalog/drafts/{draft_id}", headers=headers).status_code == 401
        assert customer.delete(f"/api/admin/catalog/drafts/{draft_id}", headers=headers).status_code == 403
        assert employee.delete(f"/api/admin/catalog/drafts/{draft_id}", headers=headers).status_code == 403
        assert disabled.delete(f"/api/admin/catalog/drafts/{draft_id}", headers=headers).status_code == 404
        assert admin.delete("/api/admin/catalog/drafts/not-an-object-id", headers=headers).status_code == 422
        missing_csrf = admin.delete(f"/api/admin/catalog/drafts/{draft_id}", headers={"Origin": "http://localhost:3000"})
        wrong_origin = admin.delete(
            f"/api/admin/catalog/drafts/{draft_id}",
            headers={"Origin": "https://untrusted.example", "X-CSRF-Token": "synthetic-csrf"},
        )
    assert missing_csrf.status_code == 403
    assert wrong_origin.status_code == 403
    assert len(database["catalog_product_drafts"].documents) == 1


def test_admin_product_draft_delete_database_failure_is_generic_503() -> None:
    class FailingCollection(Collection):
        async def delete_one(self, _query: dict[str, Any]) -> Any:
            raise ServerSelectionTimeoutError("synthetic private database failure")

    class FailingDatabase(Database):
        def __getitem__(self, name: str) -> Collection:
            if name == "catalog_product_drafts":
                return FailingCollection([{"_id": ObjectId(), "status": "draft"}])
            return super().__getitem__(name)

    with _client("ADMIN", FailingDatabase(), drafts_enabled=True) as client:
        response = client.delete(
            f"/api/admin/catalog/drafts/{ObjectId()}",
            headers={"Origin": "http://localhost:3000", "X-CSRF-Token": "synthetic-csrf"},
        )
    assert response.status_code == 503
    assert response.json()["detail"] == "Catalog service is temporarily unavailable"
    assert "synthetic private database failure" not in response.text


def test_admin_catalog_cors_preflight_allows_delete_for_configured_origin() -> None:
    database = Database()
    settings = Settings(
        environment="development",
        admin_product_drafts_enabled=True,
        mongodb_uri="mongodb://127.0.0.1:27017/",
        mongodb_uri_alias=None,
        mongodb_database="pin_cakes_catalog_demo",
        mongodb_database_alias=None,
        _env_file=None,
    )
    app = create_app(settings)
    app.dependency_overrides[get_database] = lambda: database
    with TestClient(app) as client:
        response = client.options(
            "/api/admin/catalog/drafts/" + str(ObjectId()),
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "DELETE",
                "Access-Control-Request-Headers": "x-csrf-token",
            },
        )
    assert response.status_code == 200
    assert "DELETE" in response.headers["access-control-allow-methods"]
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
