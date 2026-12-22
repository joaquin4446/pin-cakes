import assert from "node:assert/strict";
import test from "node:test";
import { demoCategories, demoProducts } from "../data/demo-catalog.js";
import { filterAndSortProducts, getProductBySlug, resolveCatalogState } from "./catalog.js";

const run = (options = {}) => filterAndSortProducts(demoProducts, options);

 test("lista completa sin filtros y categoría vacía", async (t) => {
  await t.test("devuelve todos los productos de demostración", () => {
    assert.equal(run().length, demoProducts.length);
  });
  await t.test("una categoría válida sin productos queda vacía", () => {
    assert.deepEqual(run({ category: "missing-category" }), []);
  });
});

test("busca un producto por slug exacto y devuelve null si no existe", () => {
  assert.equal(getProductBySlug(demoProducts, "torta-cacao-demo"), demoProducts[0]);
  assert.equal(getProductBySlug(demoProducts, "TORTA-CACAO-DEMO"), null);
  assert.equal(getProductBySlug(demoProducts, "missing"), null);
  assert.equal(getProductBySlug(demoProducts, ""), null);
});

test("filtra categorías por identificador estable", () => {
  const cakes = run({ category: "demo-cakes" });
  assert.equal(cakes.length, 3);
  assert.ok(cakes.every((product) => product.categoryId === "demo-cakes"));
});

test("busca por nombre y descripción sin distinguir mayúsculas", () => {
  assert.equal(run({ search: "TORTA DE CACAO" }).length, 1);
  assert.equal(run({ search: "fresas" }).length, 1);
});

test("busca sin distinción de tildes y normaliza espacios", () => {
  assert.equal(run({ search: "  limon   " }).length, 1);
  assert.equal(run({ search: "limón" }).length, 1);
  assert.equal(run({ search: "DURAZNO" }).length, 1);
});

test("ordena por popularidad descendente con desempate determinista", () => {
  const sorted = run({ sort: "popularity" });
  assert.deepEqual(sorted.slice(0, 3).map((product) => product.id), [
    "demo-product-01",
    "demo-product-03",
    "demo-product-05",
  ]);
  const ties = sorted.filter((product) => product.popularityScore === 58).map((product) => product.id);
  assert.deepEqual(ties, ["demo-product-06", "demo-product-07"]);
});

test("ordena precios numéricamente y deja cotizaciones al final", () => {
  const ascending = run({ sort: "price-asc" });
  assert.deepEqual(ascending.filter((product) => Number.isFinite(product.priceAmount)).map((product) => product.priceAmount), [48000, 52000, 85000, 92000, 420000, 560000]);
  assert.deepEqual(ascending.slice(-1).map((product) => product.id), ["demo-product-03"]);
  const descending = run({ sort: "price-desc" });
  assert.deepEqual(descending.filter((product) => Number.isFinite(product.priceAmount)).map((product) => product.priceAmount), [560000, 420000, 92000, 85000, 52000, 48000]);
  assert.equal(descending.at(-1).priceAmount, null);
});

test("ordena por novedades con desempate determinista", () => {
  const sorted = run({ sort: "newest" });
  assert.deepEqual(sorted.slice(0, 2).map((product) => product.id), ["demo-product-06", "demo-product-07"]);
});

test("combina categoría, búsqueda y orden sin mutar el original", () => {
  const before = demoProducts.map((product) => product.id);
  const result = run({ category: "demo-cakes", search: "cacao", sort: "price-asc" });
  assert.deepEqual(result.map((product) => product.id), ["demo-product-01"]);
  assert.deepEqual(demoProducts.map((product) => product.id), before);
  assert.deepEqual(run({ category: "demo-cakes", search: "postre" }), []);
});

test("usa opciones seguras ante parámetros URL desconocidos", () => {
  const state = resolveCatalogState(new URLSearchParams("categoria=nope&orden=unexpected&buscar=%20%20choco%20%20%20fresa%20"), demoCategories);
  assert.deepEqual(state, { category: "all", search: "choco fresa", sort: "popularity" });
  const slugState = resolveCatalogState(new URLSearchParams("categoria=tortas&orden=price-desc"), demoCategories);
  assert.deepEqual(slugState, { category: "demo-cakes", search: "", sort: "price-desc" });
});
