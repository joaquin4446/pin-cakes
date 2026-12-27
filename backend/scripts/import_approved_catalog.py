"""Dry-run-first importer for the approved private catalog manifest."""

from __future__ import annotations

import argparse
import asyncio
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from bson import ObjectId
from pymongo import AsyncMongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core.config import Settings, validate_pin_cakes_catalog_import_configuration

MANIFEST_PATH = Path(__file__).resolve().parents[2] / "specs" / "PIN_CAKES_CATALOG_V1.json"
COLLECTIONS = ("catalog_category_drafts", "catalog_subcategory_drafts", "catalog_product_drafts")


class CatalogImportConflict(RuntimeError):
    """Raised when an existing source identity does not match approved content."""


def load_manifest(path: Path = MANIFEST_PATH) -> dict[str, Any]:
    with path.open(encoding="utf-8") as source:
        manifest = json.load(source)
    return manifest


def expected_records(manifest: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
    categories: list[dict[str, Any]] = []
    subcategories: list[dict[str, Any]] = []
    products: list[dict[str, Any]] = []
    for category in manifest["categories"]:
        categories.append(_record(category, category_draft_id=None))
        for product in category.get("products", []):
            products.append(_record(product, category_source_id=category["id"], subcategory_source_id=None))
        for subcategory in category.get("subcategories", []):
            subcategories.append(_record(subcategory, category_source_id=category["id"]))
            for product in subcategory.get("products", []):
                products.append(_record(product, category_source_id=category["id"], subcategory_source_id=subcategory["id"]))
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


async def import_catalog(database: Any, manifest: dict[str, Any], *, apply: bool = False) -> dict[str, int]:
    """Preflight all source records, then create only owned records without overwriting."""
    records = expected_records(manifest)
    category_collection = database["catalog_category_drafts"]
    subcategory_collection = database["catalog_subcategory_drafts"]
    product_collection = database["catalog_product_drafts"]
    collections = {
        "categories": category_collection,
        "subcategories": subcategory_collection,
        "products": product_collection,
    }
    source_to_id: dict[str, Any] = {}
    planned: dict[str, list[tuple[dict[str, Any], dict[str, Any], bool]]] = {
        kind: [] for kind in records
    }
    summaries = {kind: {"existing": 0, "to_insert": 0, "inserted": 0} for kind in records}

    # Complete the read-only comparison first. A conflict in any record therefore
    # cannot leave earlier records from this manifest partially imported.
    for kind in ("categories", "subcategories", "products"):
        collection = collections[kind]
        for record in records[kind]:
            relations = dict(record)
            if kind == "categories":
                relations.pop("category_source_id", None)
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
            if current is not None:
                source_to_id[record["source_id"]] = current["_id"]
                if any(current.get(key) != value for key, value in expected.items()):
                    raise CatalogImportConflict(f"source ID conflict: {record['source_id']}")
                summaries[kind]["existing"] += 1
            else:
                source_to_id[record["source_id"]] = ObjectId()
                summaries[kind]["to_insert"] += 1
            planned[kind].append((record, expected, current is None))

    if apply:
        for collection in collections.values():
            await collection.create_index(
                [("source_id", 1)], unique=True, sparse=True, name="approved_source_id_unique"
            )
        for kind in ("categories", "subcategories", "products"):
            collection = collections[kind]
            for record, preflight_expected, needs_insert in planned[kind]:
                if not needs_insert:
                    continue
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
                    if raced is None or any(raced.get(key) != value for key, value in expected.items()):
                        raise CatalogImportConflict(f"concurrent source ID conflict: {record['source_id']}")
                    source_to_id[record["source_id"]] = raced["_id"]
                    summaries[kind]["existing"] += 1
    if not apply:
        return {kind: sum(values.values()) for kind, values in summaries.items()} | {
            f"{kind}_{key}": value for kind, values in summaries.items() for key, value in values.items()
        }
    return {kind: sum(values.values()) for kind, values in summaries.items()} | {
        f"{kind}_{key}": value for kind, values in summaries.items() for key, value in values.items()
    }


async def run(*, apply: bool) -> None:
    settings = Settings()
    validate_pin_cakes_catalog_import_configuration(settings)
    client = AsyncMongoClient(
        settings.resolved_mongodb_uri.get_secret_value(),
        tz_aware=True,
        timeoutMS=settings.mongodb_timeout_ms,
        serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
    )
    try:
        result = await import_catalog(client[settings.resolved_mongodb_database], load_manifest(), apply=apply)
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
