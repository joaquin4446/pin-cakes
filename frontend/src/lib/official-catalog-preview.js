import { normalizeEditorialSearch } from "./editorial-workflow.js";

export function filterOfficialCatalogProducts(products, { category = "all", subcategory = "all", search = "" } = {}) {
  const query = normalizeEditorialSearch(search);
  return products.filter((product) => (
    (category === "all" || product.categoryName === category)
    && (subcategory === "all" || product.subcategoryName === subcategory)
    && (!query || normalizeEditorialSearch(product.name).includes(query))
  ));
}

export function getOfficialCatalogSubcategories(products, category = "all") {
  return [...new Set(products
    .filter((product) => category === "all" || product.categoryName === category)
    .map((product) => product.subcategoryName)
    .filter(Boolean))].sort((left, right) => left.localeCompare(right, "es"));
}

export function getOfficialCatalogCategories(products) {
  return [...new Set(products.map((product) => product.categoryName).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, "es"));
}

export function formatOfficialPresentation(presentation) {
  if (presentation.type === "round") return `Diámetro ${presentation.diameter_cm} cm · ${presentation.portions_min}–${presentation.portions_max} porciones estimadas`;
  if (presentation.type === "special") return `${presentation.name} · ${presentation.portions_min}–${presentation.portions_max} porciones estimadas`;
  if (presentation.type === "units") return `${presentation.quantity_units} ${presentation.quantity_units === 1 ? "unidad" : "unidades"}`;
  if (presentation.type === "weight") return presentation.weight_grams >= 1000
    ? `${presentation.weight_grams / 1000} kg`
    : `${presentation.weight_grams} g`;
  return "Presentación no disponible";
}

export function resolveOfficialCatalogDescription(product) {
  return typeof product?.editorial_description_draft === "string" && product.editorial_description_draft.trim()
    ? product.editorial_description_draft.trim()
    : product?.description || "";
}
