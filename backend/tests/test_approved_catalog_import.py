from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest
from bson import ObjectId
from pydantic import SecretStr

from app.core.config import (
    Settings,
    validate_pin_cakes_catalog_import_configuration,
    validate_pin_cakes_catalog_validation_configuration,
)
from scripts.import_approved_catalog import (
    CatalogImportConflict,
    import_catalog,
    validate_presentations,
)
from scripts.manage_catalog_validation_admin import build_admin_user, validate_owned_user

ROOT = Path(__file__).resolve().parents[2]
MANIFEST_PATH = ROOT / "specs" / "PIN_CAKES_CATALOG_V1.json"
PRESENTATIONS_PATH = ROOT / "specs" / "PIN_CAKES_CAKE_PRESENTATIONS_V1.json"
DESSERT_PRESENTATIONS_PATH = ROOT / "specs" / "PIN_CAKES_DESSERT_GELATIN_PRESENTATIONS_V1.json"


def matches_query(document: dict[str, Any], query: dict[str, Any]) -> bool:
    for key, expected in query.items():
        if isinstance(expected, dict) and "$exists" in expected:
            if (key in document) != expected["$exists"]:
                return False
        elif expected is None:
            if document.get(key) is not None:
                return False
        elif document.get(key) != expected:
            return False
    return True


class FakeCollection:
    def __init__(self) -> None:
        self.documents: list[dict[str, Any]] = []
        self.index_calls: list[tuple[Any, dict[str, Any]]] = []

    async def create_index(self, keys: Any, **kwargs: Any) -> str:
        self.index_calls.append((keys, kwargs))
        return "source_id_unique"

    async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        return next(
            (
                doc.copy()
                for doc in self.documents
                if matches_query(doc, query)
            ),
            None,
        )

    def find(self, query: dict[str, Any]) -> Any:
        docs = [
            doc.copy()
            for doc in self.documents
            if matches_query(doc, query)
        ]
        class FakeCursor:
            async def to_list(self, length: int | None = None) -> list[dict[str, Any]]:
                return docs[:length]

        return FakeCursor()

    async def update_one(self, query: dict[str, Any], update: dict[str, Any]) -> Any:
        document = next(
            (
                doc
                for doc in self.documents
                if matches_query(doc, query)
            ),
            None,
        )
        if document is not None:
            document.update(update.get("$set", {}))
        return type("UpdateResult", (), {"matched_count": int(document is not None)})()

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


def presentation_definition() -> dict[str, Any]:
    return json.loads(PRESENTATIONS_PATH.read_text(encoding="utf-8"))


def dessert_presentation_definition() -> dict[str, Any]:
    return json.loads(DESSERT_PRESENTATIONS_PATH.read_text(encoding="utf-8"))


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
    assert all(collection.index_calls == [] for collection in database.collections.values())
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
    assert len(vanilla["presentations"]) == 6
    assert vanilla["presentations"][0] == {"type": "round", "diameter_cm": 15, "portions_min": 10, "portions_max": 14}
    brazo = next(item for item in product_docs if item["source_id"] == "product-brazo-gitano")
    assert brazo["presentations"] == [
        {"type": "special", "name": "Pequeño", "portions_min": 6, "portions_max": 8},
        {"type": "special", "name": "Mediano", "portions_min": 8, "portions_max": 10},
        {"type": "special", "name": "Grande", "portions_min": 12, "portions_max": 15},
    ]
    cookies = next(item for item in product_docs if item["source_id"] == "product-galletas-new-york")
    assert cookies["presentations"] == [
        {"type": "units", "quantity_units": 6},
        {"type": "units", "quantity_units": 12},
        {"type": "units", "quantity_units": 24},
    ]
    assert cookies["option_groups"][0]["options"] == ["Pistacho", "Chocolate blanco", "Chocolate negro"]
    vanilla["editorial_description_draft"] = "Texto editorial de prueba"
    categories = database["catalog_category_drafts"].documents
    assert {item["normalized_name"] for item in categories} == {"tortas", "postres", "gelatinas"}
    category_name_index = next(
        options
        for keys, options in database["catalog_category_drafts"].index_calls
        if keys == [("normalized_name", 1)]
    )
    assert category_name_index == {
        "unique": True,
        "name": "category_draft_normalized_name_unique",
    }
    tortas = next(item for item in categories if item["source_id"] == "category-tortas")
    cold_subcategory = next(
        item
        for item in database["catalog_subcategory_drafts"].documents
        if item["source_id"] == "subcategory-tortas-frias"
    )
    assert cold_subcategory["category_draft_id"] == tortas["_id"]
    gelatina_product = next(
        item
        for item in product_docs
        if item["source_id"] == "product-gelatina-sencilla"
    )
    gelatinas = next(item for item in categories if item["source_id"] == "category-gelatinas")
    assert gelatina_product["category_draft_id"] == gelatinas["_id"]


def test_reimport_preserves_editorial_description_without_owning_it() -> None:
    database = FakeDatabase()
    source = manifest()
    asyncio.run(import_catalog(database, source, apply=True))
    vanilla = next(item for item in database["catalog_product_drafts"].documents if item["source_id"] == "product-vainilla")
    vanilla["editorial_description_draft"] = "Texto preliminar privado"
    before = vanilla.copy()
    result = asyncio.run(import_catalog(database, source, apply=True))
    assert result["products_inserted"] == 0
    assert vanilla == before
    assert vanilla["editorial_description_draft"] == "Texto preliminar privado"


def test_presentation_definition_is_exact_and_private() -> None:
    source = manifest()
    original = json.loads(json.dumps(source))
    definition = presentation_definition()
    expanded = validate_presentations(source, definition, dessert_presentation_definition())
    assert len(expanded) == 18
    assert len([item for item in expanded if len(expanded[item]) == 6]) == 10
    assert source == original
    assert definition["publication_authorized"] is False
    assert definition["sales_authorized"] is False
    for invalid in (
        {**definition, "publication_authorized": True},
        {**definition, "round_product_ids": [*definition["round_product_ids"], "product-quesillo"]},
        {**definition, "special_dimensions_status": "defined"},
    ):
        with pytest.raises(CatalogImportConflict):
            validate_presentations(source, invalid)


def test_dessert_presentation_definition_has_exact_products_and_shapes() -> None:
    expanded = validate_presentations(manifest(), presentation_definition(), dessert_presentation_definition())
    dessert_ids = {
        "product-galletas-new-york", "product-pasta-seca", "product-quesillo",
        "product-tartaleta-de-frutas", "product-gelatina-mosaico",
        "product-gelatina-arcoiris", "product-gelatina-sencilla",
    }
    assert dessert_ids.issubset(expanded)
    assert len(expanded["product-galletas-new-york"]) == 3
    assert expanded["product-pasta-seca"] == [
        {"type": "weight", "weight_grams": 500},
        {"type": "weight", "weight_grams": 1000},
        {"type": "weight", "weight_grams": 2000},
    ]
    assert [item["diameter_cm"] for item in expanded["product-quesillo"]] == [15, 18, 20, 24]
    assert len(expanded["product-tartaleta-de-frutas"]) == 3
    for source_id in ("product-gelatina-mosaico", "product-gelatina-arcoiris", "product-gelatina-sencilla"):
        assert [item["diameter_cm"] for item in expanded[source_id]] == [15, 18, 20]
    assert all("portions_min" not in item and "portions_max" not in item
               for source_id in ("product-galletas-new-york", "product-pasta-seca", "product-tartaleta-de-frutas")
               for item in expanded[source_id])
    assert all(item["diameter_cm"] <= 24 for item in expanded["product-quesillo"])
    assert all(item["diameter_cm"] <= 22 for source_id in dessert_ids - {"product-quesillo"}
               for item in expanded[source_id] if item["type"] == "round")


def test_dessert_definition_rejects_unauthorized_shapes_or_ids() -> None:
    definition = dessert_presentation_definition()
    for invalid in (
        {**definition, "publication_authorized": True},
        {**definition, "sales_authorized": True},
        {**definition, "prices_authorized": True},
        {**definition, "maximum_authorized_diameter_cm": {**definition["maximum_authorized_diameter_cm"], "product-gelatina-sencilla": 30}},
        {**definition, "products": {**definition["products"], "product-gelatina-sencilla": [*definition["products"]["product-gelatina-sencilla"], {"type": "round", "diameter_cm": 24, "portions_min": 25, "portions_max": 30}]}},
        {**definition, "products": {**definition["products"], "product-extra": []}},
        {**definition, "products": {**definition["products"], "product-pasta-seca": [{"type": "weight", "weight_grams": 500, "portions_min": 2}]}},
    ):
        with pytest.raises(CatalogImportConflict):
            validate_presentations(manifest(), presentation_definition(), invalid)


def test_dessert_migration_is_dry_run_idempotent_and_conflict_safe() -> None:
    database = FakeDatabase()
    asyncio.run(import_catalog(database, manifest(), apply=True))
    products = database["catalog_product_drafts"].documents
    for product in products:
        product.pop("presentations", None)
    cookies = next(item for item in products if item["source_id"] == "product-galletas-new-york")
    editorial = "Texto que debe preservarse"
    cookies["editorial_description_draft"] = editorial
    original_options = json.loads(json.dumps(cookies["option_groups"]))

    dry_run = asyncio.run(import_catalog(database, manifest(), apply=False))
    assert dry_run["products_to_insert"] == 0
    assert "presentations" not in cookies

    applied = asyncio.run(import_catalog(database, manifest(), apply=True))
    assert applied["products_inserted"] == 0
    assert cookies["presentations"] == [
        {"type": "units", "quantity_units": 6},
        {"type": "units", "quantity_units": 12},
        {"type": "units", "quantity_units": 24},
    ]
    assert cookies["editorial_description_draft"] == editorial
    assert cookies["option_groups"] == original_options
    snapshots = {item["source_id"]: item.copy() for item in products}
    repeated = asyncio.run(import_catalog(database, manifest(), apply=True))
    assert repeated["products_inserted"] == 0
    assert all(item["updated_at"] == snapshots[item["source_id"]].get("updated_at") for item in products)

    pasta = next(item for item in products if item["source_id"] == "product-pasta-seca")
    pasta["presentations"] = [{"type": "weight", "weight_grams": 999}]
    with pytest.raises(CatalogImportConflict, match="source ID conflict"):
        asyncio.run(import_catalog(database, manifest(), apply=True))
    assert pasta["presentations"] == [{"type": "weight", "weight_grams": 999}]


def test_existing_private_catalog_migrates_only_approved_additions() -> None:
    database = FakeDatabase()
    asyncio.run(import_catalog(database, manifest(), apply=True))
    products = database["catalog_product_drafts"].documents
    for product in products:
        product.pop("presentations", None)
    vanilla = next(item for item in products if item["source_id"] == "product-vainilla")
    vanilla["option_groups"] = next(
        item for category in manifest()["categories"]
        for item in [*category.get("products", []), *(p for sub in category.get("subcategories", []) for p in sub.get("products", []))]
        if item["id"] == "product-vainilla"
    )["option_groups"]
    old_vanilla = json.loads(json.dumps(vanilla["option_groups"]))
    result = asyncio.run(import_catalog(database, manifest(), apply=True))
    assert result["products_inserted"] == 0
    assert len(vanilla["presentations"]) == 6
    assert vanilla["option_groups"] != old_vanilla
    assert len(next(item for item in products if item["source_id"] == "product-galletas-new-york")["option_groups"]) == 1


def test_import_refuses_overwriting_unrelated_private_product_change() -> None:
    database = FakeDatabase()
    asyncio.run(import_catalog(database, manifest(), apply=True))
    vanilla = next(item for item in database["catalog_product_drafts"].documents if item["source_id"] == "product-vainilla")
    vanilla["presentations"] = [{"type": "round", "diameter_cm": 99, "portions_min": 1, "portions_max": 1}]
    with pytest.raises(CatalogImportConflict, match="source ID conflict"):
        asyncio.run(import_catalog(database, manifest(), apply=True))
    assert vanilla["presentations"][0]["diameter_cm"] == 99


def test_reimport_after_normalized_name_repair_is_idempotent() -> None:
    database = FakeDatabase()
    database["catalog_category_drafts"].documents.append(
        {
            "_id": ObjectId(),
            "source_id": "category-tortas",
            "name": "Tortas",
            "description": "",
            "aliases": [],
            "option_groups": [],
            "category_draft_id": None,
            "status": "draft",
            "created_at": "keep-created",
            "updated_at": "keep-updated",
        }
    )
    source = manifest()
    first = asyncio.run(import_catalog(database, source, apply=True))
    second = asyncio.run(import_catalog(database, source, apply=True))
    category = next(
        item
        for item in database["catalog_category_drafts"].documents
        if item["source_id"] == "category-tortas"
    )
    assert first["categories_normalized_name_repaired"] == 1
    assert second["categories_inserted"] == 0
    assert second["products_inserted"] == 0
    assert category["created_at"] == "keep-created"
    assert category["updated_at"] == "keep-updated"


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


def test_manual_category_name_conflict_is_detected_before_any_write() -> None:
    database = FakeDatabase()
    database["catalog_category_drafts"].documents.append(
        {
            "_id": ObjectId(),
            "name": "  TORTAS  ",
            "description": "Manual admin category",
            "status": "draft",
        }
    )
    with pytest.raises(CatalogImportConflict, match="normalized category name"):
        asyncio.run(import_catalog(database, manifest(), apply=True))
    assert len(database["catalog_category_drafts"].documents) == 1
    assert database["catalog_subcategory_drafts"].documents == []
    assert database["catalog_product_drafts"].documents == []


def test_matching_name_never_claims_manual_category_as_manifest_owned() -> None:
    database = FakeDatabase()
    manual_id = ObjectId()
    database["catalog_category_drafts"].documents.append(
        {
            "_id": manual_id,
            "name": "Tortas",
            "description": "",
            "aliases": [],
            "option_groups": [],
            "status": "draft",
        }
    )
    with pytest.raises(CatalogImportConflict, match="another draft"):
        asyncio.run(import_catalog(database, manifest(), apply=False))
    assert database["catalog_category_drafts"].documents[0]["_id"] == manual_id
    assert "source_id" not in database["catalog_category_drafts"].documents[0]
    assert database["catalog_subcategory_drafts"].documents == []


def test_partial_owned_category_missing_normalized_name_is_repaired() -> None:
    database = FakeDatabase()
    owned_category_id = ObjectId()
    database["catalog_category_drafts"].documents.append(
        {
            "_id": owned_category_id,
            "source_id": "category-tortas",
            "name": "Tortas",
            "description": "",
            "aliases": [],
            "option_groups": [],
            "category_draft_id": None,
            "status": "draft",
        }
    )
    result = asyncio.run(import_catalog(database, manifest(), apply=True))
    repaired = database["catalog_category_drafts"].find_one({"source_id": "category-tortas"})
    assert asyncio.run(repaired)["normalized_name"] == "tortas"
    assert result["categories_normalized_name_repaired"] == 1
    assert result["categories_normalized_name_repair_planned"] == 1
    assert result["categories_inserted"] == 2
    assert result["subcategories_inserted"] == 2
    assert result["products_inserted"] == 18


def test_partial_owned_category_with_modified_content_is_not_repaired_or_overwritten() -> None:
    database = FakeDatabase()
    database["catalog_category_drafts"].documents.append(
        {
            "_id": ObjectId(),
            "source_id": "category-tortas",
            "name": "Tortas",
            "description": "Edited manually",
            "status": "draft",
        }
    )
    with pytest.raises(CatalogImportConflict, match="source ID conflict"):
        asyncio.run(import_catalog(database, manifest(), apply=True))
    assert database["catalog_category_drafts"].documents[0]["description"] == "Edited manually"
    assert "normalized_name" not in database["catalog_category_drafts"].documents[0]
    assert database["catalog_subcategory_drafts"].documents == []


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


def test_temporary_admin_account_is_unique_and_strictly_marked() -> None:
    run_id = "a" * 32
    user = build_admin_user(run_id, "opaque-hash")
    assert user["email"] == f"admin-catalog-8c4-{run_id}@example.com"
    assert user["role"] == "ADMIN"
    assert user["catalog_validation_run_id"] == run_id
    validate_owned_user(user, run_id)
    user["role"] = "CUSTOMER"
    with pytest.raises(RuntimeError, match="ownership markers changed"):
        validate_owned_user(user, run_id)


def test_validation_configuration_requires_exact_target_with_admin_gate() -> None:
    safe = Settings(
        environment="test",
        test_order_api_enabled=False,
        admin_product_drafts_enabled=True,
        mongodb_uri="mongodb://127.0.0.1:27017/",
        mongodb_uri_alias=None,
        mongodb_database="pin_cakes_catalog_8c3_test",
        mongodb_database_alias=None,
        cors_origins=["http://127.0.0.1:3000"],
        _env_file=None,
    )
    validate_pin_cakes_catalog_validation_configuration(safe)
    for unsafe in (
        safe.model_copy(update={"mongodb_database": "other_test"}),
        safe.model_copy(update={"test_order_api_enabled": True}),
        safe.model_copy(update={"environment": "production"}),
        safe.model_copy(update={"mongodb_uri_alias": SecretStr("mongodb://remote.example/")}),
    ):
        with pytest.raises(ValueError):
            validate_pin_cakes_catalog_validation_configuration(unsafe)
