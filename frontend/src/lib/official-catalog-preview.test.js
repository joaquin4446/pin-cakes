import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { APPROVED_EDITORIAL_PRODUCT_IDS, APPROVED_EDITORIAL_PRODUCT_TOTAL } from "./editorial-workflow.js";
import { filterOfficialCatalogProducts, formatOfficialPresentation, getOfficialCatalogCategories, getOfficialCatalogSubcategories, resolveOfficialCatalogDescription } from "./official-catalog-preview.js";

const component = await readFile(new URL("../components/official-catalog-preview.js", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../components/admin-catalog-dashboard.js", import.meta.url), "utf8");

const products = [
  { id: "a", source_id: "product-imperial", name: "Torta Imperial", categoryName: "Tortas", subcategoryName: "Tortas frías" },
  { id: "b", source_id: "product-tres-leches", name: "Tres Leches", categoryName: "Tortas", subcategoryName: "Tortas frías" },
  { id: "c", source_id: "product-gelatina-mosaico", name: "Gelatina Mosaico", categoryName: "Gelatinas", subcategoryName: null },
];

test("fuente oficial usa el allowlist de 18 identificadores ya aprobado", () => {
  assert.equal(APPROVED_EDITORIAL_PRODUCT_TOTAL, 18);
  assert.equal(APPROVED_EDITORIAL_PRODUCT_IDS.size, 18);
  assert.match(component, /inspectApprovedEditorialCatalog\(catalog\.items\)/);
  assert.match(component, /!inspected\.integrity\.isComplete/);
  assert.match(component, /No se muestra un catálogo sustituto/);
  assert.match(component, /getAdminDraftHierarchy\(\{ signal: controller\.signal \}\)/);
});

test("filtros de categoría, subcategoría y búsqueda sin acentos son combinables", () => {
  assert.deepEqual(filterOfficialCatalogProducts(products, { category: "Tortas", subcategory: "Tortas frías", search: "imperial" }).map(({ id }) => id), ["a"]);
  assert.deepEqual(filterOfficialCatalogProducts(products, { category: "Gelatinas", search: "mosaico" }).map(({ id }) => id), ["c"]);
  assert.deepEqual(getOfficialCatalogSubcategories(products, "Tortas"), ["Tortas frías"]);
  assert.deepEqual(getOfficialCatalogCategories(products), ["Gelatinas", "Tortas"]);
  assert.deepEqual(filterOfficialCatalogProducts(products, { search: "gelatina mosaíco" }).map(({ id }) => id), ["c"]);
  assert.deepEqual(filterOfficialCatalogProducts(products, { search: "no existe" }), []);
});

test("presentaciones conservan unidades y peso sin inventar porciones", () => {
  assert.equal(formatOfficialPresentation({ type: "round", diameter_cm: 20, portions_min: 12, portions_max: 16 }), "Diámetro 20 cm · 12–16 porciones estimadas");
  assert.equal(formatOfficialPresentation({ type: "special", name: "Mediano", portions_min: 8, portions_max: 10 }), "Mediano · 8–10 porciones estimadas");
  assert.equal(formatOfficialPresentation({ type: "units", quantity_units: 6 }), "6 unidades");
  assert.equal(formatOfficialPresentation({ type: "weight", weight_grams: 500 }), "500 g");
  assert.equal(formatOfficialPresentation({ type: "weight", weight_grams: 1500 }), "1.5 kg");
  assert.doesNotMatch(formatOfficialPresentation({ type: "units", quantity_units: 6 }), /porciones/i);
});

test("la vista prefiere descripción editorial no vacía y declara el contenido IA provisional", () => {
  assert.equal(resolveOfficialCatalogDescription({ editorial_description_draft: "  Texto editorial  ", description: "Texto base" }), "Texto editorial");
  assert.equal(resolveOfficialCatalogDescription({ editorial_description_draft: "  ", description: "Texto base" }), "Texto base");
  assert.equal(resolveOfficialCatalogDescription({ editorial_description_draft: null, description: null }), "");
  assert.match(component, /generados con IA; provisionales y no publicados/i);
});

test("vista de solo lectura presenta errores, fotos ausentes y opciones aprobadas sin operaciones comerciales", () => {
  assert.match(component, /Fotografía pendiente/);
  assert.match(component, /Fotografía privada no disponible/);
  assert.match(component, /URL\.revokeObjectURL\(objectUrl\)/);
  assert.match(component, /getAdminPrimaryPhoto\(product\.source_id/);
  assert.match(component, /getAdminPrimaryPhotoBlob\(product\.source_id/);
  assert.match(component, /product\.option_groups\?\.length > 0/);
  assert.match(component, /role="alert"/);
  assert.match(component, /Reintentar lectura/);
  assert.doesNotMatch(component, /uploadAdminPrimaryPhoto|deleteAdminPrimaryPhoto|updateAdmin|createAdmin|availability|price|checkout|cart/i);
  assert.match(dashboard, /if \(!isAdmin\)/);
  assert.match(dashboard, /resource === "preview" \? <OfficialCatalogPreview/);
  assert.doesNotMatch(component, /fetch\(|method:\s*["'](POST|PUT|PATCH|DELETE)["']/);
});
