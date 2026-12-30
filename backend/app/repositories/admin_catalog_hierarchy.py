from typing import Any

from pymongo.asynchronous.database import AsyncDatabase


async def get_private_catalog_hierarchy(database: AsyncDatabase) -> list[dict[str, Any]]:
    """Return only allowlisted private draft hierarchy fields for authorized admin UI."""
    categories = await database["catalog_category_drafts"].find({"status": "draft"}).sort(
        [("name", 1), ("_id", 1)]
    ).to_list(length=None)
    subcategories = await database["catalog_subcategory_drafts"].find(
        {"status": "draft"}
    ).sort([("name", 1), ("_id", 1)]).to_list(length=None)
    products = await database["catalog_product_drafts"].find({"status": "draft"}).sort(
        [("name", 1), ("_id", 1)]
    ).to_list(length=None)

    products_by_subcategory: dict[Any, list[dict[str, Any]]] = {}
    products_by_category: dict[Any, list[dict[str, Any]]] = {}
    for product in products:
        subcategory_id = product.get("subcategory_draft_id")
        category_id = product.get("category_draft_id")
        if subcategory_id is not None:
            products_by_subcategory.setdefault(subcategory_id, []).append(product)
        elif category_id is not None:
            products_by_category.setdefault(category_id, []).append(product)

    subcategories_by_category: dict[Any, list[dict[str, Any]]] = {}
    for subcategory in subcategories:
        subcategories_by_category.setdefault(subcategory["category_draft_id"], []).append(subcategory)

    def product_view(item: dict[str, Any]) -> dict[str, Any]:
        presentations = item.get("presentations", [])
        has_portion_estimates = bool(presentations) and all(
            presentation.get("type") in {"round", "special"}
            and isinstance(presentation.get("portions_min"), int)
            and isinstance(presentation.get("portions_max"), int)
            for presentation in presentations
        )
        return {
            "id": str(item["_id"]),
            "name": item["name"],
            "description": item.get("description", ""),
            "source_id": item.get("source_id"),
            "editorial_description_draft": item.get("editorial_description_draft"),
            "aliases": item.get("aliases", []),
            "option_groups": item.get("option_groups", []),
            "presentations": presentations,
            "portion_counts_are_estimates": has_portion_estimates,
            "portion_notice": "Porciones estimadas; no constituyen garantía." if has_portion_estimates else None,
            "special_dimensions_status": "pending" if item.get("source_id") == "product-brazo-gitano" else None,
            "status": "draft",
        }

    return [
        {
            "id": str(category["_id"]),
            "name": category["name"],
            "status": "draft",
            "subcategories": [
                {
                    "id": str(subcategory["_id"]),
                    "name": subcategory["name"],
                    "status": "draft",
                    "products": [product_view(product) for product in products_by_subcategory.get(subcategory["_id"], [])],
                }
                for subcategory in subcategories_by_category.get(category["_id"], [])
            ],
            "products": [product_view(product) for product in products_by_category.get(category["_id"], [])],
        }
        for category in categories
    ]
