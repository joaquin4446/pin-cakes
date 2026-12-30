"""Dry-run-first importer for the approved private catalog manifest."""

from __future__ import annotations

import argparse
import asyncio
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from bson import ObjectId
from pymongo import ASCENDING, AsyncMongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core.config import Settings, validate_pin_cakes_catalog_import_configuration

MANIFEST_PATH = Path(__file__).resolve().parents[2] / "specs" / "PIN_CAKES_CATALOG_V1.json"
PRESENTATIONS_PATH = Path(__file__).resolve().parents[2] / "specs" / "PIN_CAKES_CAKE_PRESENTATIONS_V1.json"
DESSERT_PRESENTATIONS_PATH = Path(__file__).resolve().parents[2] / "specs" / "PIN_CAKES_DESSERT_GELATIN_PRESENTATIONS_V1.json"
COLLECTIONS = ("catalog_category_drafts", "catalog_subcategory_drafts", "catalog_product_drafts")


class CatalogImportConflict(RuntimeError):
    """Raised when an existing source identity does not match approved content."""


def load_manifest(path: Path = MANIFEST_PATH) -> dict[str, Any]:
    with path.open(encoding="utf-8") as source:
        manifest = json.load(source)
    return manifest


def load_presentations(path: Path = PRESENTATIONS_PATH) -> dict[str, Any]:
    """Load the separately versioned private cake presentation definition."""
    with path.open(encoding="utf-8-sig") as source:
        return json.load(source)


def load_dessert_presentations(path: Path = DESSERT_PRESENTATIONS_PATH) -> dict[str, Any]:
    """Load the separately versioned private dessert and gelatin definition."""
    with path.open(encoding="utf-8-sig") as source:
        return json.load(source)


def validate_presentations(
    manifest: dict[str, Any],
    definition: dict[str, Any],
    dessert_definition: dict[str, Any] | None = None,
) -> dict[str, list[dict[str, Any]]]:
    """Expand only explicitly authorized products and reject ambiguous definitions."""
    if (definition.get("version") != 1 or definition.get("publication_authorized") is not False
            or definition.get("sales_authorized") is not False
            or definition.get("portion_counts_are_estimates") is not True
            or definition.get("special_dimensions_status") != "pending"):
        raise CatalogImportConflict("private presentation definition has invalid authorization or status")

    products = {
        product["id"]: product
        for category in manifest["categories"]
        for product in [*category.get("products", []), *(
            item for subcategory in category.get("subcategories", []) for item in subcategory.get("products", [])
        )]
    }
    round_ids = definition.get("round_product_ids")
    sizes = definition.get("round_sizes")
    special_id = definition.get("special_product_id")
    special_items = definition.get("special_presentations")
    approved_round_ids = {
        "product-imperial", "product-tres-leches", "product-quesitorta", "product-torta-de-parchita",
        "product-vainilla", "product-chocolate", "product-marmoleada", "product-red-velvet",
        "product-torta-de-pina", "product-torta-de-limon",
    }
    if (not isinstance(round_ids, list) or len(round_ids) != 10 or len(set(round_ids)) != 10
            or set(round_ids) != approved_round_ids
            or not isinstance(sizes, list) or not isinstance(special_items, list)
            or special_id != "product-brazo-gitano" or special_id not in products
            or set(round_ids) & {special_id} or any(source_id not in products for source_id in round_ids)):
        raise CatalogImportConflict("private presentation product scope is invalid")

    def portions(item: dict[str, Any]) -> bool:
        low, high = item.get("portions_min"), item.get("portions_max")
        return (isinstance(low, int) and not isinstance(low, bool) and isinstance(high, int)
                and not isinstance(high, bool) and low > 0 and high >= low)

    expected_round_ranges = [(15, 10, 14), (18, 15, 18), (20, 18, 20), (24, 25, 30), (26, 30, 35), (30, 40, 45)]
    if ([(item.get("diameter_cm"), item.get("portions_min"), item.get("portions_max")) for item in sizes]
            != expected_round_ranges or not all(portions(item) for item in sizes)):
        raise CatalogImportConflict("round presentation sizes or portions are invalid")
    if ([(item.get("name"), item.get("portions_min"), item.get("portions_max")) for item in special_items]
            != [("Pequeño", 6, 8), ("Mediano", 8, 10), ("Grande", 12, 15)]
            or not all(portions(item) for item in special_items)):
        raise CatalogImportConflict("special presentation sizes or portions are invalid")

    presentations = {
        source_id: [{"type": "round", **size} for size in sizes]
        for source_id in round_ids
    }
    presentations[special_id] = [{"type": "special", **item} for item in special_items]

    if dessert_definition is not None:
        expected_dessert_products = {
            "product-galletas-new-york": [
                {"type": "units", "quantity_units": 6},
                {"type": "units", "quantity_units": 12},
                {"type": "units", "quantity_units": 24},
            ],
            "product-pasta-seca": [
                {"type": "weight", "weight_grams": 500},
                {"type": "weight", "weight_grams": 1000},
                {"type": "weight", "weight_grams": 2000},
            ],
            "product-quesillo": [
                {"type": "round", "diameter_cm": 15, "portions_min": 10, "portions_max": 14},
                {"type": "round", "diameter_cm": 18, "portions_min": 15, "portions_max": 18},
                {"type": "round", "diameter_cm": 20, "portions_min": 18, "portions_max": 20},
                {"type": "round", "diameter_cm": 24, "portions_min": 25, "portions_max": 30},
            ],
            "product-tartaleta-de-frutas": [
                {"type": "units", "quantity_units": 6},
                {"type": "units", "quantity_units": 12},
                {"type": "units", "quantity_units": 24},
            ],
        }
        gelatin_sizes = [
            {"type": "round", "diameter_cm": 15, "portions_min": 10, "portions_max": 14},
            {"type": "round", "diameter_cm": 18, "portions_min": 15, "portions_max": 18},
            {"type": "round", "diameter_cm": 20, "portions_min": 18, "portions_max": 20},
        ]
        for source_id in (
            "product-gelatina-mosaico", "product-gelatina-arcoiris", "product-gelatina-sencilla"
        ):
            expected_dessert_products[source_id] = gelatin_sizes
        expected_maximums = {
            "product-quesillo": 24,
            "product-gelatina-mosaico": 22,
            "product-gelatina-arcoiris": 22,
            "product-gelatina-sencilla": 22,
        }
        actual_dessert_ids = set(dessert_definition.get("products", {}))
        if (
            dessert_definition.get("version") != 1
            or dessert_definition.get("status") != "approved_private_definition"
            or dessert_definition.get("publication_authorized") is not False
            or dessert_definition.get("sales_authorized") is not False
            or dessert_definition.get("commercial_availability_authorized") is not False
            or dessert_definition.get("prices_authorized") is not False
            or dessert_definition.get("maximum_authorized_diameter_cm") != expected_maximums
            or dessert_definition.get("products") != expected_dessert_products
            or actual_dessert_ids != set(expected_dessert_products)
            or not set(expected_dessert_products).issubset(products)
            or set(expected_dessert_products) & set(presentations)
        ):
            raise CatalogImportConflict("private dessert/gelatin presentation definition is invalid")
        presentations.update(expected_dessert_products)
    groups = definition.get("option_groups")
    expected_group_ids = {"product-vainilla", "product-chocolate", "product-marmoleada"}
    if not isinstance(groups, dict) or set(groups) != expected_group_ids:
        raise CatalogImportConflict("private option-group scope is invalid")
    expected_options = [
        {"name": "Rellenos", "options": ["Sin relleno", "Chocolate", "Arequipe", "Cookies and Cream"]},
        {"name": "Coberturas", "options": ["Chantilly", "Ganache de chocolate blanco", "Ganache de chocolate oscuro", "Buttercream", "Arequipe", "Merengue suizo"]},
    ]
    for source_id, option_groups in groups.items():
        if (option_groups != expected_options
                or len(option_groups) != 2 or [group.get("name") for group in option_groups] != ["Rellenos", "Coberturas"]
                or not all(isinstance(group.get("options"), list) and all(isinstance(value, str) for value in group["options"])
                           for group in option_groups)):
            raise CatalogImportConflict(f"private option groups are invalid for {source_id}")
    return presentations


def expected_records(
    manifest: dict[str, Any],
    presentation_definition: dict[str, Any] | None = None,
    dessert_presentation_definition: dict[str, Any] | None = None,
) -> dict[str, list[dict[str, Any]]]:
    categories: list[dict[str, Any]] = []
    subcategories: list[dict[str, Any]] = []
    products: list[dict[str, Any]] = []
    definition = presentation_definition or load_presentations()
    dessert_definition = dessert_presentation_definition or load_dessert_presentations()
    presentations = validate_presentations(manifest, definition, dessert_definition)

    def product_record(product: dict[str, Any], **relations: Any) -> dict[str, Any]:
        effective = {
            **product,
            "option_groups": definition.get("option_groups", {}).get(
                product["id"], product.get("option_groups", [])
            ),
        }
        record = _record(effective, **relations)
        if product["id"] in presentations:
            record["presentations"] = presentations[product["id"]]
        return record

    for category in manifest["categories"]:
        categories.append(_record(category, category_draft_id=None))
        for product in category.get("products", []):
            products.append(product_record(product, category_source_id=category["id"], subcategory_source_id=None))
        for subcategory in category.get("subcategories", []):
            subcategories.append(_record(subcategory, category_source_id=category["id"]))
            for product in subcategory.get("products", []):
                products.append(product_record(
                    product, category_source_id=category["id"], subcategory_source_id=subcategory["id"]
                ))
    return {"categories": categories, "subcategories": subcategories, "products": products}


def _record(item: dict[str, Any], **relations: Any) -> dict[str, Any]:
    return {
        "source_id": item["id"],
        "name": item["name"],
        "description": item.get("description", ""),
        "aliases": item.get("aliases", []),
        "option_groups": item.get("option_groups", []),
        **relations,
    }


def normalize_category_name(name: str) -> str:
    """Keep private imported categories compatible with the admin category CRUD key."""
    return " ".join(name.split()).casefold()


def _same_expected(current: dict[str, Any], expected: dict[str, Any]) -> bool:
    """Compare fields owned by the manifest, not unrelated/internal document metadata."""
    return all(current.get(key) == value for key, value in expected.items())


async def import_catalog(
    database: Any,
    manifest: dict[str, Any],
    *,
    apply: bool = False,
    presentation_definition: dict[str, Any] | None = None,
    dessert_presentation_definition: dict[str, Any] | None = None,
) -> dict[str, int]:
    """Preflight all source records, then create only owned records without overwriting."""
    presentation_definition = presentation_definition or load_presentations()
    dessert_presentation_definition = dessert_presentation_definition or load_dessert_presentations()
    validate_presentations(manifest, presentation_definition, dessert_presentation_definition)
    records = expected_records(manifest, presentation_definition, dessert_presentation_definition)
    legacy_option_groups = {
        product["id"]: product.get("option_groups", [])
        for category in manifest["categories"]
        for product in [*category.get("products", []), *(
            item for subcategory in category.get("subcategories", []) for item in subcategory.get("products", [])
        )]
        if product.get("option_groups")
    }
    category_collection = database["catalog_category_drafts"]
    subcategory_collection = database["catalog_subcategory_drafts"]
    product_collection = database["catalog_product_drafts"]
    collections = {
        "categories": category_collection,
        "subcategories": subcategory_collection,
        "products": product_collection,
    }
    collection_documents: dict[str, list[dict[str, Any]]] = {}
    for kind, collection in collections.items():
        collection_documents[kind] = await collection.find({}).to_list(length=None)
    manifest_source_ids = {
        record["source_id"]
        for kind_records in records.values()
        for record in kind_records
    }
    for kind, documents in collection_documents.items():
        source_ids = [doc.get("source_id") for doc in documents if doc.get("source_id") is not None]
        if len(source_ids) != len(set(source_ids)):
            raise CatalogImportConflict(f"duplicate source_id values already exist in {kind} drafts")
        unexpected_sources = set(source_ids) - manifest_source_ids
        if unexpected_sources:
            raise CatalogImportConflict(
                f"unexpected source_id values already exist in {kind} drafts"
            )
    source_to_id: dict[str, Any] = {}
    planned: dict[str, list[tuple[dict[str, Any], dict[str, Any], bool, bool]]] = {
        kind: [] for kind in records
    }
    summaries = {
        kind: {"existing": 0, "to_insert": 0, "inserted": 0}
        for kind in records
    }
    summaries["categories"]["normalized_name_repair_planned"] = 0
    approved_product_updates: dict[str, dict[str, Any]] = {}
    category_name_keys: dict[str, str] = {}
    category_documents = collection_documents["categories"]
    category_ids_by_normalized_name: dict[str, list[Any]] = {}
    for category_document in category_documents:
        name = category_document.get("name")
        if isinstance(name, str):
            category_ids_by_normalized_name.setdefault(
                normalize_category_name(name), []
            ).append(category_document["_id"])

    # Complete the read-only comparison first. A conflict in any record therefore
    # cannot leave earlier records from this manifest partially imported.
    for kind in ("categories", "subcategories", "products"):
        collection = collections[kind]
        for record in records[kind]:
            relations = dict(record)
            if kind == "categories":
                relations.pop("category_source_id", None)
                normalized_name = normalize_category_name(relations["name"])
                prior_source_id = category_name_keys.get(normalized_name)
                if prior_source_id is not None and prior_source_id != record["source_id"]:
                    raise CatalogImportConflict(
                        f"approved categories share normalized name: {record['name']}"
                    )
                category_name_keys[normalized_name] = record["source_id"]
                relations["normalized_name"] = normalized_name
            elif kind == "subcategories":
                parent_source = relations.pop("category_source_id")
                parent_id = source_to_id.get(parent_source)
                if parent_id is None:
                    raise CatalogImportConflict("approved parent category is missing")
                relations["category_draft_id"] = parent_id
            else:
                parent_source = relations.pop("category_source_id")
                parent_id = source_to_id.get(parent_source)
                if parent_id is None:
                    raise CatalogImportConflict("approved parent category is missing")
                relations["category_draft_id"] = parent_id
                subcategory_source = relations.pop("subcategory_source_id")
                subcategory_id = source_to_id.get(subcategory_source) if subcategory_source else None
                relations["subcategory_draft_id"] = subcategory_id
                if subcategory_id is not None:
                    relations["category_draft_id"] = None
            expected = {**relations, "status": "draft"}
            current = await collection.find_one({"source_id": record["source_id"]})
            repair_normalized_name = False
            if kind == "categories":
                conflicting_ids = [
                    candidate_id
                    for candidate_id in category_ids_by_normalized_name.get(
                        expected["normalized_name"], []
                    )
                    if current is None or candidate_id != current["_id"]
                ]
                if conflicting_ids:
                    raise CatalogImportConflict(
                        "normalized category name already belongs to another draft "
                        f"(source ID: {record['source_id']})"
                    )
                matching_ids = category_ids_by_normalized_name.get(
                    expected["normalized_name"], []
                )
                if current is None and matching_ids:
                    raise CatalogImportConflict(
                        "normalized category name already belongs to a manual or legacy draft "
                        f"(source ID: {record['source_id']})"
                    )
            if current is not None:
                source_to_id[record["source_id"]] = current["_id"]
                compare_expected = dict(expected)
                if (
                    kind == "categories"
                    and current.get("normalized_name") is None
                    and current.get("name") == record["name"]
                ):
                    compare_expected.pop("normalized_name")
                    repair_normalized_name = True
                if not _same_expected(current, compare_expected):
                    compare_without_options = dict(compare_expected)
                    compare_without_options.pop("option_groups", None)
                    compare_without_private_additions = dict(compare_without_options)
                    compare_without_private_additions.pop("presentations", None)
                    allowed_updates: dict[str, Any] = {}
                    if (
                        kind == "products"
                        and record["source_id"] in legacy_option_groups
                        and current.get("option_groups") == legacy_option_groups[record["source_id"]]
                        and current.get("option_groups") != expected["option_groups"]
                    ):
                        allowed_updates["option_groups"] = expected["option_groups"]
                    if (
                        kind == "products"
                        and "presentations" in expected
                        and "presentations" not in current
                    ):
                        allowed_updates["presentations"] = expected["presentations"]
                    if (not allowed_updates
                            or not _same_expected(current, compare_without_private_additions)
                            or any(key not in {"option_groups", "presentations"} and current.get(key) != value
                                   for key, value in expected.items()
                                   if key in compare_without_private_additions)):
                        raise CatalogImportConflict(f"source ID conflict: {record['source_id']}")
                    approved_product_updates[record["source_id"]] = allowed_updates
                if repair_normalized_name:
                    summaries[kind]["normalized_name_repair_planned"] += 1
                summaries[kind]["existing"] += 1
            else:
                source_to_id[record["source_id"]] = ObjectId()
                summaries[kind]["to_insert"] += 1
            planned[kind].append((record, expected, current is None, repair_normalized_name))

    if apply:
        for source_id, updates in approved_product_updates.items():
            query: dict[str, Any] = {"source_id": source_id}
            if "option_groups" in updates:
                query["option_groups"] = legacy_option_groups[source_id]
            if "presentations" in updates:
                query["presentations"] = {"$exists": False}
            updated = await product_collection.update_one(
                query,
                {"$set": {**updates, "updated_at": datetime.now(UTC)}},
            )
            if updated.matched_count != 1:
                raise CatalogImportConflict(
                    f"owned product changed before approved option-group update: {source_id}"
                )
        planned_category_ids = {
            source_to_id[record["source_id"]]
            for record, _expected, _needs_insert, repair in planned["categories"]
            if repair
        }
        normalized_name_owners: dict[str | None, str] = {}
        for document in category_documents:
            document_id = document["_id"]
            normalized = document.get("normalized_name")
            if document_id in planned_category_ids:
                source_id = document.get("source_id")
                expected = next(
                    value
                    for record, value, _insert, repair in planned["categories"]
                    if repair and record["source_id"] == source_id
                )
                normalized = expected["normalized_name"]
            key = normalized if isinstance(normalized, str) else None
            prior = normalized_name_owners.get(key)
            if prior is not None:
                raise CatalogImportConflict(
                    "category normalized-name unique index cannot be created safely "
                    f"(duplicate key for {prior} and {document.get('source_id', 'manual/unknown')})"
                )
            normalized_name_owners[key] = document.get("source_id", "manual/unknown")
        for record, expected, needs_insert, _repair in planned["categories"]:
            if not needs_insert:
                continue
            key = expected["normalized_name"]
            prior = normalized_name_owners.get(key)
            if prior is not None:
                raise CatalogImportConflict(
                    "category normalized-name unique index conflict before write "
                    f"(approved {record['source_id']} versus {prior})"
                )
            normalized_name_owners[key] = record["source_id"]
        # Only repair rows proven to belong to this manifest. Do this before
        # building the category unique index so a partial 8C.3 run with multiple
        # legacy rows missing normalized_name can be recovered safely.
        for record, expected, _needs_insert, repair_normalized_name in planned["categories"]:
            if not repair_normalized_name:
                continue
            repaired = await category_collection.update_one(
                {
                    "_id": source_to_id[record["source_id"]],
                    "source_id": record["source_id"],
                    "name": record["name"],
                    "normalized_name": None,
                },
                {"$set": {"normalized_name": expected["normalized_name"]}},
            )
            if repaired.matched_count != 1:
                raise CatalogImportConflict(
                    f"owned category changed before normalized-name repair: {record['source_id']}"
                )
            summaries["categories"]["normalized_name_repaired"] = (
                summaries["categories"].get("normalized_name_repaired", 0) + 1
            )
        for collection in collections.values():
            await collection.create_index(
                [("source_id", ASCENDING)], unique=True, sparse=True, name="approved_source_id_unique"
            )
        await category_collection.create_index(
            [("normalized_name", ASCENDING)],
            unique=True,
            name="category_draft_normalized_name_unique",
        )
        for kind in ("categories", "subcategories", "products"):
            collection = collections[kind]
            for record, expected, needs_insert, repair_normalized_name in planned[kind]:
                if not needs_insert:
                    continue
                preflight_expected = expected
                # Resolve relation IDs again because another safe importer may have
                # won a source-ID insert race for a parent since preflight.
                expected = dict(preflight_expected)
                if kind == "subcategories":
                    expected["category_draft_id"] = source_to_id[record["category_source_id"]]
                elif kind == "products":
                    subcategory_source = record["subcategory_source_id"]
                    expected["subcategory_draft_id"] = (
                        source_to_id[subcategory_source] if subcategory_source else None
                    )
                    expected["category_draft_id"] = (
                        None if subcategory_source else source_to_id[record["category_source_id"]]
                    )
                now = datetime.now(UTC)
                document_id = source_to_id[record["source_id"]]
                document = {"_id": document_id, **expected, "created_at": now, "updated_at": now}
                try:
                    await collection.insert_one(document)
                    summaries[kind]["inserted"] += 1
                except DuplicateKeyError:
                    raced = await collection.find_one({"source_id": record["source_id"]})
                    if raced is None:
                        name_owner = (
                            await collection.find_one({"normalized_name": expected["normalized_name"]})
                            if kind == "categories"
                            else None
                        )
                        if name_owner is not None:
                            raise CatalogImportConflict(
                                "normalized category name was concurrently claimed by another draft"
                            )
                        raise CatalogImportConflict(
                            f"concurrent source ID conflict: {record['source_id']}"
                        )
                    if not _same_expected(raced, expected):
                        raise CatalogImportConflict(f"concurrent source ID conflict: {record['source_id']}")
                    source_to_id[record["source_id"]] = raced["_id"]
                    summaries[kind]["existing"] += 1
    return {kind: values["existing"] + values["to_insert"] for kind, values in summaries.items()} | {
        f"{kind}_{key}": value for kind, values in summaries.items() for key, value in values.items()
    }


async def run(*, apply: bool) -> None:
    # Import execution must not inherit an unrelated developer .env file.
    # The caller supplies explicit process environment variables for this target.
    settings = Settings(_env_file=None)
    validate_pin_cakes_catalog_import_configuration(settings)
    client = AsyncMongoClient(
        settings.resolved_mongodb_uri.get_secret_value(),
        tz_aware=True,
        timeoutMS=settings.mongodb_timeout_ms,
        serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
    )
    try:
        result = await import_catalog(
            client[settings.resolved_mongodb_database],
            load_manifest(),
            apply=apply,
            presentation_definition=load_presentations(),
            dessert_presentation_definition=load_dessert_presentations(),
        )
        print(("Applied" if apply else "Dry run") + ": " + json.dumps(result, sort_keys=True))
    finally:
        await client.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Write to the exact authorized local test database")
    args = parser.parse_args()
    try:
        asyncio.run(run(apply=args.apply))
    except (CatalogImportConflict, PyMongoError, TimeoutError, OSError, ValueError) as exc:
        raise SystemExit(f"Catalog import refused or failed: {exc}") from exc


if __name__ == "__main__":
    main()
