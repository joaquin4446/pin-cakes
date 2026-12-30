import assert from "node:assert/strict";
import test from "node:test";
import approvedCatalog from "../../../specs/PIN_CAKES_CATALOG_V1.json" with { type: "json" };
import {
  APPROVED_EDITORIAL_PRODUCT_IDS,
  filterEditorialProducts,
  flattenApprovedEditorialProducts,
  getEditorialSaveValue,
  hasUnsavedEditorialChanges,
  inspectApprovedEditorialCatalog,
  isCurrentEditorialRequest,
  persistEditorialDescriptionIfChanged,
  resolveEditorialProductSelection,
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
  assert.deepEqual(summarizeEditorialProgress(products), { total: 18, withDescription: 0, drafted: 0, pending: 18 });
  assert.equal(products.filter((product) => product.categoryName === "Tortas").length, 11);
  assert.equal(products.filter((product) => product.categoryName === "Postres").length, 4);
  assert.equal(products.filter((product) => product.categoryName === "Gelatinas").length, 3);
});

test("integridad distingue catálogo completo y uno de 17, sin contar borradores manuales", () => {
  const complete = hierarchyFromManifest();
  complete[0].products.push({ id: "manual", source_id: null, name: "Borrador manual", status: "draft" });
  assert.equal(inspectApprovedEditorialCatalog(complete).integrity.isComplete, true);
  const incomplete = hierarchyFromManifest();
  const missingSourceId = flattenApprovedEditorialProducts(incomplete)[0].source_id;
  incomplete[0].products = incomplete[0].products.filter((product) => product.source_id !== missingSourceId);
  incomplete.forEach((category) => {
    category.subcategories.forEach((subcategory) => {
      subcategory.products = subcategory.products.filter((product) => product.source_id !== missingSourceId);
    });
  });
  incomplete.forEach((category) => {
    category.products = category.products.filter((product) => product.source_id !== missingSourceId);
  });
  const result = inspectApprovedEditorialCatalog(incomplete);
  assert.equal(result.integrity.isComplete, false);
  assert.equal(result.integrity.observedUniqueTotal, 17);
  assert.deepEqual(result.integrity.missingIds, [missingSourceId]);
  assert.equal(result.products.some((product) => product.source_id === null), false);
});

test("integridad identifica duplicados, deduplica el resumen y marca la coincidencia ambigua", () => {
  const categories = hierarchyFromManifest();
  const duplicateSourceId = flattenApprovedEditorialProducts(categories)[0].source_id;
  const duplicate = flattenApprovedEditorialProducts(categories).find((product) => product.source_id === duplicateSourceId);
  categories[0].products.push({ ...duplicate, id: "duplicate-draft" });
  const result = inspectApprovedEditorialCatalog(categories);
  assert.equal(result.integrity.isComplete, false);
  assert.deepEqual(result.integrity.duplicateIds, [duplicateSourceId]);
  assert.equal(result.products.length, 18);
  assert.equal(result.products.find((product) => product.source_id === duplicateSourceId).integrityAmbiguous, true);
  assert.equal(summarizeEditorialProgress([...result.products, result.products[0]]).total, 18);
});

test("resumen reconoce solo texto editorial no vacío y no implica aprobación", () => {
  const products = [
    { name: "A", categoryName: "Tortas", editorial_description_draft: "  Texto  " },
    { name: "B", categoryName: "Tortas", editorial_description_draft: "  " },
    { name: "C", categoryName: "Postres", editorial_description_draft: null },
  ];
  assert.deepEqual(summarizeEditorialProgress(products), { total: 3, withDescription: 1, drafted: 1, pending: 2 });
});

test("regla pending/drafted normaliza null, vacíos y espacios contra texto persistido", () => {
  assert.deepEqual(summarizeEditorialProgress([
    { id: "a", editorial_description_draft: null },
    { id: "b", editorial_description_draft: "" },
    { id: "c", editorial_description_draft: " \t " },
    { id: "d", editorial_description_draft: " Texto " },
  ]), { total: 4, withDescription: 1, drafted: 1, pending: 3 });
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

test("la búsqueda parcial ignora acentos sin alterar nombres visibles", () => {
  const products = [
    { id: "arco", name: "Gelatina Arcoíris", categoryName: "Gelatinas", editorial_description_draft: null },
    { id: "pina", name: "Torta de piña", categoryName: "Tortas", editorial_description_draft: null },
    { id: "choco", name: "Chocolate", categoryName: "Tortas", editorial_description_draft: null },
  ];
  assert.deepEqual(filterEditorialProducts(products, { search: "arcoiris" }).map(({ id }) => id), ["arco"]);
  assert.deepEqual(filterEditorialProducts(products, { search: "pina" }).map(({ id }) => id), ["pina"]);
  assert.deepEqual(filterEditorialProducts(products, { search: "CHOCOLATE" }).map(({ id }) => id), ["choco"]);
  assert.equal(products[0].name, "Gelatina Arcoíris");
});

test("cambio de producto confirma descarte y cancela sin cambiar selección", () => {
  const cancel = resolveEditorialProductSelection({ currentProductId: "a", requestedProductId: "b", formValue: "nuevo", persistedValue: null, confirmDiscard: () => false });
  assert.deepEqual(cancel, { changed: false, productId: "a" });
  const confirm = resolveEditorialProductSelection({ currentProductId: "a", requestedProductId: "b", formValue: "nuevo", persistedValue: null, confirmDiscard: () => true });
  assert.deepEqual(confirm, { changed: true, productId: "b" });
  let confirmations = 0;
  const noChange = resolveEditorialProductSelection({ currentProductId: "a", requestedProductId: "a", formValue: "nuevo", persistedValue: null, confirmDiscard: () => { confirmations += 1; return false; } });
  assert.deepEqual(noChange, { changed: false, productId: "a" });
  assert.equal(confirmations, 0);
});

test("cambiar filtros conserva producto seleccionado y texto local", () => {
  const selected = { id: "a", name: "Torta", categoryName: "Tortas", editorial_description_draft: null };
  const localForm = "sin guardar";
  const filtered = filterEditorialProducts([selected], { category: "Gelatinas", search: "no match" });
  assert.equal(filtered.length, 0);
  assert.equal(selected.id, "a");
  assert.equal(localForm, "sin guardar");
  assert.equal(hasUnsavedEditorialChanges(localForm, selected.editorial_description_draft), true);
});

test("guardado idéntico no invoca persistencia y cambio persiste antes de reportar éxito", async () => {
  let patches = 0;
  const same = await persistEditorialDescriptionIfChanged({ formValue: " texto ", persistedValue: "texto", persist: async () => { patches += 1; } });
  assert.deepEqual(same, { changed: false, result: null });
  assert.equal(patches, 0);
  const changed = await persistEditorialDescriptionIfChanged({ formValue: " nuevo ", persistedValue: null, persist: async (value) => { patches += 1; return { editorial_description_draft: value }; } });
  assert.equal(patches, 1);
  assert.equal(changed.changed, true);
  assert.deepEqual(changed.result, { editorial_description_draft: "nuevo" });
  assert.deepEqual(getEditorialSaveValue("   ", "texto"), { changed: true, value: null });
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
