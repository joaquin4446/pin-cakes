from datetime import UTC, datetime

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pydantic import ValidationError
from pymongo.errors import ServerSelectionTimeoutError

from app.api.dependencies import get_database
from app.core.config import Settings
from app.main import create_app
from app.schemas.catalog import CatalogProduct

OID = str(ObjectId())


class Cursor:
    def __init__(self, documents):
        self.documents = documents

    def sort(self, *_args):
        return self

    def limit(self, *_args):
        return self

    async def to_list(self, length):
        return self.documents[:length]


class FakeCollection:
    def __init__(self, docs):
        self.docs = docs

    def find(self, query, *_args):
        return Cursor([doc for doc in self.docs if _matches(doc, query)])

    async def find_one(self, query, *_args):
        return next((doc for doc in self.docs if _matches(doc, query)), None)


class FakeDatabase:
    def __init__(self, categories=None, products=None):
        self.collections = {
            "categories": FakeCollection(categories or []),
            "products": FakeCollection(products or []),
        }

    def __getitem__(self, name):
        return self.collections[name]


def _matches(document, query):
    return all(document.get(key) == value for key, value in query.items())


def make_client(database):
    app = create_app(Settings(environment="test", _env_file=None))
    app.dependency_overrides[get_database] = lambda: database
    return TestClient(app)


def sample_product(**overrides):
    product = {
        "id": OID,
        "slug": "torta-demo",
        "name": "Torta demostrativa",
        "description": "Contenido completamente sintético.",
        "category_id": OID,
        "price_amount": 420000,
        "currency": "MXN",
        "availability": "available",
        "created_at": datetime(2026, 12, 1, tzinfo=UTC),
        "popularity_score": 4,
        "image": None,
        "is_demo": True,
    }
    return {**product, **overrides}


def test_catalog_product_schema_rejects_inconsistent_price_and_currency():
    with pytest.raises(ValidationError):
        CatalogProduct.model_validate(sample_product(currency=None))


def test_catalog_product_schema_requires_timezone_and_quote_has_no_price():
    with pytest.raises(ValidationError):
        CatalogProduct.model_validate(sample_product(created_at=datetime(2026, 1, 1)))
    with pytest.raises(ValidationError):
        CatalogProduct.model_validate(sample_product(availability="quote_required"))


def test_categories_and_available_products_are_serialized_without_bson():
    category_id = ObjectId()
    product_id = ObjectId()
    database = FakeDatabase(
        categories=[{"_id": category_id, "slug": "tortas", "name": "Tortas", "is_active": True, "is_demo": True}],
        products=[{**sample_product(), "_id": product_id, "category_id": category_id}],
    )
    with make_client(database) as client:
        categories = client.get("/api/categories")
        products = client.get("/api/products")

    assert categories.status_code == 200
    assert categories.json()[0]["id"] == str(category_id)
    assert "_id" not in categories.json()[0]
    assert products.status_code == 200
    assert products.json()["items"][0]["id"] == str(product_id)
    assert products.json()["items"][0]["category_id"] == str(category_id)
    assert "_id" not in products.json()["items"][0]


def test_product_slug_returns_404_when_absent():
    with make_client(FakeDatabase()) as client:
        response = client.get("/api/products/missing")
    assert response.status_code == 404
    assert response.json()["detail"] == "Product not found"


def test_product_detail_only_returns_available_catalog_items():
    database = FakeDatabase(
        products=[sample_product(availability="unavailable"), sample_product(is_demo=False)]
    )
    with make_client(database) as client:
        response = client.get("/api/products/torta-demo")
    assert response.status_code == 404


def test_public_categories_and_products_exclude_non_demo_records():
    category_id = ObjectId()
    database = FakeDatabase(
        categories=[
            {"_id": ObjectId(), "slug": "real", "name": "No pública", "is_active": True},
            {"_id": category_id, "slug": "demo", "name": "Demo", "is_active": True, "is_demo": True},
        ],
        products=[
            {**sample_product(is_demo=False), "_id": ObjectId(), "category_id": category_id}
        ],
    )
    with make_client(database) as client:
        categories = client.get("/api/categories")
        products = client.get("/api/products")

    assert [item["slug"] for item in categories.json()] == ["demo"]
    assert products.json()["items"] == []


def test_product_slug_is_validated():
    with make_client(FakeDatabase()) as client:
        assert client.get("/api/products/INVALID!").status_code == 422


def test_category_filter_and_limit_are_validated():
    database = FakeDatabase()
    with make_client(database) as client:
        assert client.get("/api/products?category=INVALID!").status_code == 422
        assert client.get("/api/products?limit=101").status_code == 422


def test_database_failure_returns_controlled_503_and_health_stays_up():
    class FailingCollection:
        def find(self, *_args):
            raise ServerSelectionTimeoutError("private internal error")

    class FailingDatabase:
        def __getitem__(self, _name):
            return FailingCollection()

    database = FailingDatabase()
    with make_client(database) as client:
        response = client.get("/api/categories")
        health = client.get("/api/health")

    assert response.status_code == 503
    assert response.json()["detail"] == "Catalog service is temporarily unavailable"
    assert "private internal error" not in response.text
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "service": "pin-cakes-api"}
