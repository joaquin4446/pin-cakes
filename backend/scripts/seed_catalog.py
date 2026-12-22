"""Seed the synthetic catalog into an explicitly local development MongoDB only."""

import asyncio
from datetime import datetime
from ipaddress import ip_address
from urllib.parse import urlparse

from pymongo import AsyncMongoClient
from pymongo.errors import PyMongoError

from app.core.config import Settings

CATEGORIES = [
    {"slug": "tortas", "name": "Tortas", "is_active": True},
    {"slug": "postres", "name": "Postres", "is_active": True},
    {"slug": "gelatinas", "name": "Gelatinas", "is_active": True},
]

# Synthetic-only values aligned with frontend/src/data/demo-catalog.js.
PRODUCTS = [
    ("torta-cacao-demo", "Torta de cacao demostrativa", "Ejemplo de torta con cacao y relleno cremoso.", "tortas", 420000, "MXN", "available", "2026-11-08T12:00:00+00:00", 91),
    ("torta-frutos-demo", "Torta de frutos rojos demostrativa", "Una muestra de descripción con fresas y frutos del bosque.", "tortas", 560000, "MXN", "available", "2026-12-01T12:00:00+00:00", 76),
    ("torta-disenada-demo", "Torta personalizada demostrativa", "Ejemplo de producto cuyo precio requeriría cotización.", "tortas", None, None, "quote_required", "2026-11-22T12:00:00+00:00", 88),
    ("postre-vainilla-demo", "Postre de vainilla demostrativo", "Muestra de postre suave con vainilla.", "postres", 85000, "MXN", "available", "2026-12-12T12:00:00+00:00", 69),
    ("postre-limon-demo", "Postre de limón demostrativo", "Ejemplo cítrico con crema ligera y limón.", "postres", 92000, "MXN", "unavailable", "2026-10-19T12:00:00+00:00", 83),
    ("gelatina-frambuesa-demo", "Gelatina de frambuesa demostrativa", "Ejemplo de gelatina con sabor a frambuesa.", "gelatinas", 48000, "MXN", "available", "2026-12-17T12:00:00+00:00", 58),
    ("gelatina-durazno-demo", "Gelatina de durazno demostrativa", "Muestra de gelatina de melocotón en capas.", "gelatinas", 52000, "MXN", "unavailable", "2026-12-17T12:00:00+00:00", 58),
]


def require_local_nonproduction(settings: Settings) -> None:
    """Fail closed unless this is a named dev/test database on loopback."""
    parsed = urlparse(settings.resolved_mongodb_uri.get_secret_value())
    hostname = (parsed.hostname or "").lower()
    try:
        is_loopback = ip_address(hostname).is_loopback
    except ValueError:
        is_loopback = hostname == "localhost"
    database = settings.resolved_mongodb_database.lower()
    if settings.environment == "production":
        raise SystemExit("Refusing to seed in production environment.")
    if not is_loopback:
        raise SystemExit("Refusing to seed a non-local MongoDB host.")
    if not database.endswith(("_demo", "_test", "_dev")):
        raise SystemExit("Refusing to seed a database without a _demo, _test, or _dev suffix.")
    if any(marker in database for marker in ("prod", "live")):
        raise SystemExit("Refusing to seed a production-like database name.")


async def seed() -> tuple[int, int]:
    settings = Settings()
    require_local_nonproduction(settings)
    client = AsyncMongoClient(
        settings.resolved_mongodb_uri.get_secret_value(),
        tz_aware=True,
        timeoutMS=settings.mongodb_timeout_ms,
        serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
    )
    try:
        database = client[settings.resolved_mongodb_database]
        categories = database["categories"]
        products = database["products"]
        await categories.create_index("slug", unique=True, name="category_slug_unique")
        await products.create_index("slug", unique=True, name="product_slug_unique")
        await products.create_index([("category_id", 1), ("availability", 1), ("name", 1)], name="public_catalog_lookup")

        inserted_categories = updated_categories = 0
        category_ids: dict[str, object] = {}
        for item in CATEGORIES:
            record = {**item, "is_demo": True}
            result = await categories.update_one(
                {"slug": item["slug"]}, {"$set": record}, upsert=True
            )
            inserted_categories += int(result.upserted_id is not None)
            updated_categories += int(result.upserted_id is None and result.modified_count > 0)
            existing = await categories.find_one({"slug": item["slug"]}, {"_id": 1})
            assert existing is not None
            category_ids[item["slug"]] = existing["_id"]

        inserted_products = updated_products = 0
        for slug, name, description, category_slug, price, currency, availability, created_at, popularity in PRODUCTS:
            record = {
                "slug": slug,
                "name": name,
                "description": description,
                "category_id": category_ids[category_slug],
                "price_amount": price,
                "currency": currency,
                "availability": availability,
                "created_at": datetime.fromisoformat(created_at),
                "popularity_score": popularity,
                "image": None,
                "is_demo": True,
            }
            result = await products.update_one({"slug": slug}, {"$set": record}, upsert=True)
            inserted_products += int(result.upserted_id is not None)
            updated_products += int(result.upserted_id is None and result.modified_count > 0)
        return inserted_categories + inserted_products, updated_categories + updated_products
    finally:
        await client.close()


async def main() -> None:
    try:
        inserted, updated = await seed()
    except PyMongoError as exc:
        raise SystemExit("Seed failed: MongoDB operation unavailable or unsuccessful.") from exc
    print(f"Seed complete: {inserted} inserted, {updated} updated.")


if __name__ == "__main__":
    asyncio.run(main())
