import assert from "node:assert/strict";
import test from "node:test";
import {
  CatalogApiError,
  getCatalogCategories,
  getCatalogErrorMessage,
  getCatalogProduct,
  getCatalogProducts,
  normalizeProduct,
} from "./catalog-api.js";

const productResponse = {
  id: "65abcdef0123456789abcdef",
  slug: "torta-demo",
  name: "Torta demo",
  description: "Descripción demo",
  category_id: "65abcdef0123456789abcdee",
  price_amount: 12345,
  currency: "MXN",
  availability: "available",
  created_at: "2026-12-17T12:00:00Z",
  popularity_score: 45,
  image: null,
  is_demo: true,
};

function withMockedFetch(implementation, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return Promise.resolve()
    .then(callback)
    .finally(() => { globalThis.fetch = originalFetch; });
}

test("normaliza campos del producto API al modelo de interfaz", () => {
  assert.deepEqual(normalizeProduct(productResponse), {
    id: productResponse.id,
    slug: productResponse.slug,
    name: productResponse.name,
    description: productResponse.description,
    categoryId: productResponse.category_id,
    priceAmount: productResponse.price_amount,
    currency: productResponse.currency,
    availability: productResponse.availability,
    createdAt: productResponse.created_at,
    popularityScore: productResponse.popularity_score,
    image: null,
    isDemo: true,
  });
});

test("consulta categorías, listado y detalle sin caché con el contrato FastAPI", async () => {
  const calls = [];
  await withMockedFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith("/api/categories")) {
      return Response.json([{ id: "65abcdef0123456789abcdee", slug: "tortas", name: "Tortas", is_active: true, is_demo: true }]);
    }
    if (String(url).includes("/api/products?")) {
      return Response.json({ items: [productResponse], limit: 100 });
    }
    return Response.json(productResponse);
  }, async () => {
    assert.equal((await getCatalogCategories())[0].isActive, true);
    assert.equal((await getCatalogProducts())[0].categoryId, productResponse.category_id);
    assert.equal((await getCatalogProduct("torta-demo")).id, productResponse.id);
  });

  assert.equal(calls.length, 3);
  assert.ok(calls.every(({ options }) => options.cache === "no-store"));
  assert.ok(calls[1].url.endsWith("/api/products?limit=100"));
  assert.ok(calls.every(({ options }) => options.headers.Accept === "application/json"));

  await withMockedFetch(async (url) => {
    assert.equal(String(url), "http://127.0.0.1:8000/api/products?limit=12&category=tortas");
    return Response.json({ items: [productResponse], limit: 12 });
  }, async () => {
    assert.equal((await getCatalogProducts({ category: "tortas", limit: 12 })).length, 1);
  });
});

test("codifica slug y reporta 404 separado de 503 y falla de conexión", async () => {
  await withMockedFetch(async (url) => {
    assert.ok(String(url).endsWith("/api/products/un%20producto"));
    return new Response("not found", { status: 404 });
  }, async () => {
    await assert.rejects(getCatalogProduct("un producto"), (error) => {
      assert.ok(error instanceof CatalogApiError);
      assert.equal(error.status, 404);
      return true;
    });
  });

  assert.match(getCatalogErrorMessage(new CatalogApiError("error", { status: 503 })), /temporalmente/);
  assert.match(getCatalogErrorMessage(new CatalogApiError("error", { status: 404 })), /No encontramos/);
  assert.match(getCatalogErrorMessage(new CatalogApiError("error", { cause: new Error("offline") })), /FastAPI/);

  await withMockedFetch(async () => new Response("unavailable", { status: 503 }), async () => {
    await assert.rejects(getCatalogCategories(), (error) => {
      assert.ok(error instanceof CatalogApiError);
      assert.equal(error.status, 503);
      return true;
    });
  });
});

test("rechaza respuestas JSON con estructura de catálogo incorrecta", async () => {
  await withMockedFetch(async () => Response.json({ items: "not-an-array" }), async () => {
    await assert.rejects(getCatalogProducts(), /formato inválido/);
  });

  await withMockedFetch(async () => new Response("not-json", { status: 200 }), async () => {
    await assert.rejects(getCatalogCategories(), (error) => {
      assert.ok(error instanceof CatalogApiError);
      assert.equal(error.status, 200);
      assert.match(error.message, /inválida/);
      return true;
    });
  });

  await withMockedFetch(async () => { throw new Error("offline"); }, async () => {
    await assert.rejects(getCatalogCategories(), (error) => {
      assert.ok(error instanceof CatalogApiError);
      assert.equal(error.status, null);
      return true;
    });
  });
});