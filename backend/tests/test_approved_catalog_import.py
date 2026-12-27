from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest
from bson import ObjectId
from pydantic import SecretStr

from app.core.config import Settings, validate_pin_cakes_catalog_import_configuration
from scripts.import_approved_catalog import CatalogImportConflict, import_catalog

ROOT = Path(__file__).resolve().parents[2]
MANIFEST_PATH = ROOT / "specs" / "PIN_CAKES_CATALOG_V1.json"


class FakeCollection:
    def __init__(self) -> None:
        self.documents: list[dict[str, Any]] = []
        self.index_calls = 0

    async def create_index(self, *_args: Any, **_kwargs: Any) -> str:
        self.index_calls += 1
        return "source_id_unique"

    async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        return next((doc.copy() for doc in self.documents if all(doc.get(k) == v for k, v in query.items())), None)

    async def insert_one(self, document: dict[str, Any]) -> Any:
        stored = {"_id": ObjectId(), **document}
        self.documents.append(stored)
        return type("Result", (), {"inserted_id": stored["_id"]})()


class FakeDatabase:
    def __init__(self) -> None:
        self.collections = {name: FakeCollection() for name in (
            "catalog_category_drafts", "catalog_subcategory_drafts", "catalog_product_drafts",
            "products", "categories",
        )}

    def __getitem__(self, name: str) -> FakeCollection:
        return self.collections[name]


def manifest() -> dict[str, Any]:
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def test_manifest_matches_exact_approved_inventory_and_option_scope() -> None:
    source = manifest()
    categories = source["categories"]
    subcategories = [sub for category in categories for sub in category.get("subcategories", [])]
    products = [
        product
        for category in categories
        for product in category.get("products", [])
    ] + [product for subcategory in subcategories for product in subcategory["products"]]
    assert [category["name"] for category in categories] == ["Tortas", "Postres", "Gelatinas"]
    assert len(subcategories) == 2
    assert len(products) == 18
    assert source["expected_counts"]["products_by_category"] == {"Tortas": 11, "Postres": 4, "Gelatinas": 3}
    customizable = {product["name"]: product.get("option_groups", []) for product in products if product.get("option_groups")}
    assert set(customizable) == {"Vainilla", "Chocolate", "Marmoleada", "Galletas New York"}
    assert len(customizable["Vainilla"][0]["options"]) == 4
    assert len(customizable["Vainilla"][1]["options"]) == 6
    assert customizable["Galletas New York"][0]["options"] == ["Pistacho", "Chocolate blanco", "Chocolate negro"]
    assert "description" not in next(product for product in products if product["name"] == "Tres leches")


def test_import_is_read_only_by_default_then_idempotent_and_private() -> None:
    database = FakeDatabase()
    source = manifest()
    dry = asyncio.run(import_catalog(database, source, apply=False))
    assert dry["categories_to_insert"] == 3
    assert dry["subcategories_to_insert"] == 2
    assert dry["products_to_insert"] == 18
    assert all(collection.index_calls == 0 for collection in database.collections.values())
    assert all(not database[name].documents for name in ("catalog_category_drafts", "catalog_subcategory_drafts", "catalog_product_drafts", "products", "categories"))

    applied = asyncio.run(import_catalog(database, source, apply=True))
    repeated = asyncio.run(import_catalog(database, source, apply=True))
    assert applied["categories_inserted"] == 3
    assert applied["subcategories_inserted"] == 2
    assert applied["products_inserted"] == 18
    assert all(repeated[f"{kind}_inserted"] == 0 for kind in ("categories", "subcategories", "products"))
    assert all(len(database[name].documents) == 0 for name in ("products", "categories"))
    product_docs = database["catalog_product_drafts"].documents
    assert len(product_docs) == 18
    vanilla = next(item for item in product_docs if item["source_id"] == "product-vainilla")
    assert vanilla["subcategory_draft_id"] is not None
    assert vanilla["category_draft_id"] is None
    assert vanilla["option_groups"][0]["name"] == "Rellenos"


def test_import_refuses_conflicting_source_id_without_overwrite() -> None:
    database = FakeDatabase()
    database["catalog_category_drafts"].documents.append({
        "_id": ObjectId(), "source_id": "category-tortas", "name": "Changed by operator",
        "description": "", "aliases": [], "option_groups": [], "status": "draft",
    })
    with pytest.raises(CatalogImportConflict):
        asyncio.run(import_catalog(database, manifest(), apply=True))
    assert database["catalog_category_drafts"].documents[0]["name"] == "Changed by operator"
    assert database["catalog_category_drafts"].documents == [{
        "_id": database["catalog_category_drafts"].documents[0]["_id"],
        "source_id": "category-tortas", "name": "Changed by operator", "description": "",
        "aliases": [], "option_groups": [], "status": "draft",
    }]
    assert database["catalog_subcategory_drafts"].documents == []
    assert database["catalog_product_drafts"].documents == []
    assert database["products"].documents == []


def test_late_manifest_conflict_is_preflighted_before_any_write() -> None:
    database = FakeDatabase()
    database["catalog_product_drafts"].documents.append({
        "_id": ObjectId(), "source_id": "product-gelatina-sencilla", "name": "Unexpected",
        "description": "", "aliases": [], "option_groups": [], "category_draft_id": ObjectId(),
        "subcategory_draft_id": None, "status": "draft",
    })
    with pytest.raises(CatalogImportConflict):
        asyncio.run(import_catalog(database, manifest(), apply=True))
    assert database["catalog_category_drafts"].documents == []
    assert database["catalog_subcategory_drafts"].documents == []
    assert len(database["catalog_product_drafts"].documents) == 1


def test_import_gate_requires_exact_local_test_target_and_orders_disabled() -> None:
    safe = Settings(
        environment="test", test_order_api_enabled=False,
        mongodb_uri="mongodb://127.0.0.1:27017/", mongodb_uri_alias=None,
        mongodb_database="pin_cakes_catalog_8c3_test", mongodb_database_alias=None, _env_file=None,
    )
    validate_pin_cakes_catalog_import_configuration(safe)
    unsafe = [
        safe.model_copy(update={"mongodb_database": "other_test"}),
        safe.model_copy(update={"environment": "development"}),
        safe.model_copy(update={"test_order_api_enabled": True}),
        safe.model_copy(update={"mongodb_uri": SecretStr("mongodb://remote.example:27017/")}),
    ]
    for settings in unsafe:
        with pytest.raises(ValueError):
            validate_pin_cakes_catalog_import_configuration(settings)
