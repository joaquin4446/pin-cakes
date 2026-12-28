import assert from "node:assert/strict";
import test from "node:test";
import approvedCatalog from "../../../specs/PIN_CAKES_CATALOG_V1.json" with { type: "json" };
import {
  APPROVED_EDITORIAL_PRODUCT_IDS,
  filterEditorialProducts,
  flattenApprovedEditorialProducts,
  isCurrentEditorialRequest,
  summarizeEditorialProgress,
  updateEditorialProduct,
} from "./editorial-workflow.js";

function hierarchyFromManifest() {
  return approvedCatalog.categories.map((category) => ({
    ...category,
    id: `category-${category.id}`,
    products: (category.products || []).map((product) => ({ ...product, id: `draft-${product.id}`, source_id: product.id, editorial_description_draft: null })),
    subcategories: (category.subcategories || []).map((subcategory) => ({
      ...subcategory,
      id: `subcategory-${subcategory.id}`,
      products: (subcategory.products || []).map((product) => ({ ...product, id: `draft-${product.id}`, source_id: product.id, editorial_description_draft: null })),
    })),
  }));
}

test("allowlist flattening counts only the 18 approved products across direct/nested hierarchy", () => {
  const categories = hierarchyFromManifest();
  categories[0].products.push({ id: "untrusted", source_id: "product-unapproved", name: "No aprobado", aliases: [], option_groups: [] });
  const products = flattenApprovedEditorialProducts(categories);
  assert.equal(APPROVED_EDITORIAL_PRODUCT_IDS.size, 18);
  assert.equal(products.length, 18);
  assert.deepEqual(summarizeEditorialProgress(products), { total: 18, withDescription: 0, pending: 18 });
  assert.equal(products.filter((product) => product.categoryName === "Tortas").length, 11);
  assert.equal(products.filter((product) => product.categoryName === "Postres").length, 4);
  assert.equal(products.filter((product) => product.categoryName === "Gelatinas").length, 3);
});

test("resumen reconoce solo texto editorial no vacío y no implica aprobación", () => {
  const products = [
    { name: "A", categoryName: "Tortas", editorial_description_draft: "  Texto  " },
    { name: "B", categoryName: "Tortas", editorial_description_draft: "  " },
    { name: "C", categoryName: "Postres", editorial_description_draft: null },
  ];
  assert.deepEqual(summarizeEditorialProgress(products), { total: 3, withDescription: 1, pending: 2 });
});

test("combina categoría, estado y búsqueda de nombre sin distinguir mayúsculas", () => {
  const products = [
    { id: "1", name: "Torta Imperial", categoryName: "Tortas", editorial_description_draft: "Borrador" },
    { id: "2", name: "Torta de Limón", categoryName: "Tortas", editorial_description_draft: null },
    { id: "3", name: "Tartaleta de Frutas", categoryName: "Postres", editorial_description_draft: "Texto" },
  ];
  assert.deepEqual(filterEditorialProducts(products, { category: "Tortas", status: "pending", search: " TORTA " }).map(({ id }) => id), ["2"]);
  assert.deepEqual(filterEditorialProducts(products, { category: "Postres", status: "with-description", search: "frutas" }).map(({ id }) => id), ["3"]);
  assert.equal(filterEditorialProducts(products, { category: "Gelatinas", search: "torta" }).length, 0);
});

test("actualiza inmutablemente el producto después del guardado sin perder clasificación ni campos aprobados", () => {
  const before = hierarchyFromManifest();
  const originalCategory = before.find((category) => category.subcategories.some((subcategory) => subcategory.products.length));
  const originalProduct = originalCategory.subcategories.flatMap((subcategory) => subcategory.products)[0];
  const after = updateEditorialProduct(before, originalProduct.id, "Texto guardado");
  const updatedCategory = after.find((category) => category.id === originalCategory.id);
  const updatedProduct = updatedCategory.subcategories.flatMap((subcategory) => subcategory.products).find((product) => product.id === originalProduct.id);
  assert.notEqual(after, before);
  assert.notEqual(updatedCategory, originalCategory);
  assert.notEqual(updatedProduct, originalProduct);
  assert.equal(updatedProduct.editorial_description_draft, "Texto guardado");
  assert.equal(updatedProduct.source_id, originalProduct.source_id);
  assert.deepEqual(updatedProduct.aliases, originalProduct.aliases);
  assert.deepEqual(updatedProduct.option_groups, originalProduct.option_groups);
  assert.equal(updatedProduct.name, originalProduct.name);
  assert.equal(originalProduct.editorial_description_draft, null);
});

test("la edición busca en categorías directas y anidadas y permite limpiar con cadena vacía", () => {
  const before = hierarchyFromManifest();
  const product = flattenApprovedEditorialProducts(before)[0];
  const withText = updateEditorialProduct(before, product.id, "Privado");
  const cleared = updateEditorialProduct(withText, product.id, "");
  assert.equal(flattenApprovedEditorialProducts(withText).find(({ id }) => id === product.id).editorial_description_draft, "Privado");
  assert.equal(flattenApprovedEditorialProducts(cleared).find(({ id }) => id === product.id).editorial_description_draft, "");
});

test("descarta requests abortadas, de otro owner, de otra solicitud o de otro producto seleccionado", () => {
  const controller = new AbortController();
  const request = { productId: "product-a" };
  const args = { controller, ownerId: "admin-a", currentOwnerId: "admin-a", request, currentRequest: request, selectedProductId: "product-a" };
  assert.equal(isCurrentEditorialRequest(args), true);
  assert.equal(isCurrentEditorialRequest({ ...args, currentOwnerId: "admin-b" }), false);
  assert.equal(isCurrentEditorialRequest({ ...args, currentRequest: { productId: "product-a" } }), false);
  assert.equal(isCurrentEditorialRequest({ ...args, selectedProductId: "product-b" }), false);
  controller.abort();
  assert.equal(isCurrentEditorialRequest(args), false);
});
