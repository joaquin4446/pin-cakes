import assert from "node:assert/strict";
import test from "node:test";
import { AdminCatalogApiError, getAdminCatalogErrorMessage, getAdminCatalogPage } from "./admin-catalog-api.js";
import { ADMIN_CATALOG_LOGIN_PATH, getAdminCatalogAccess } from "./admin-catalog-ui.js";
import { getPostLoginDestination } from "./auth-navigation.js";

const product = {
  id: "65abcdef0123456789abcdef",
  slug: "pastel-demo",
  name: "Pastel demostrativo",
  description: "Descripción sintética",
  category_id: "65abcdef0123456789abcdee",
  price_amount: 5000,
  currency: "MXN",
  availability: "available",
  created_at: "2026-01-01T00:00:00Z",
  popularity_score: 4,
  image: null,
  is_demo: true,
};
const category = {
  id: "65abcdef0123456789abcdee",
  slug: "pasteles",
  name: "Pasteles",
  is_active: true,
  is_demo: true,
};

function withMockedFetch(implementation, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return Promise.resolve().then(callback).finally(() => { globalThis.fetch = originalFetch; });
}

const page = (items, total = items.length, pageNumber = 1) => ({ items, total, page: pageNumber, page_size: 20 });

test("admin API pagina productos/categorías con cookie, no-store y señal de cancelación", async () => {
  const calls = [];
  const controller = new AbortController();
  await withMockedFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    return Response.json(page(calls.length === 1 ? [product] : [category], 23));
  }, async () => {
    assert.equal((await getAdminCatalogPage("products", { page: 2, signal: controller.signal })).items[0].name, product.name);
    assert.equal((await getAdminCatalogPage("categories")).items[0].is_active, true);
  });
  assert.equal(calls[0].url, "http://localhost:8000/api/admin/catalog/products?page=2&page_size=20");
  assert.equal(calls[0].options.credentials, "include");
  assert.equal(calls[0].options.cache, "no-store");
  assert.equal(calls[0].options.signal, controller.signal);
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[1].url, "http://localhost:8000/api/admin/catalog/categories?page=1&page_size=20");
});

test("maneja lista vacía y payload no válido, sin fixture de respaldo", async () => {
  await withMockedFetch(async () => Response.json(page([], 0)), async () => {
    assert.deepEqual(await getAdminCatalogPage("products"), page([], 0));
  });
  for (const invalid of [
    page([{ ...product, is_demo: false }]),
    { ...page([product]), page_size: 0 },
    { ...page([product]), items: [product, product, product], page_size: 2 },
    { ...page([]), page: 5, page_size: 20, total: 1 },
  ]) {
    await withMockedFetch(async () => Response.json(invalid), async () => {
      await assert.rejects(getAdminCatalogPage("products"), (error) => error instanceof AdminCatalogApiError && error.kind === "invalid-payload");
    });
  }
});

test("clasifica errores HTTP, red y JSON inválido en mensajes neutros", async () => {
  for (const [status, kind, messagePattern] of [
    [401, "unauthorized", /sesión/],
    [403, "forbidden", /permiso/],
    [422, "invalid-request", /consulta/],
    [503, "unavailable", /temporalmente/],
  ]) {
    await withMockedFetch(async () => new Response("{}", { status }), async () => {
      await assert.rejects(getAdminCatalogPage("categories"), (error) => {
        assert.equal(error.status, status);
        assert.equal(error.kind, kind);
        assert.match(getAdminCatalogErrorMessage(error), messagePattern);
        return true;
      });
    });
  }
  await withMockedFetch(async () => { throw new Error("private transport detail"); }, async () => {
    await assert.rejects(getAdminCatalogPage("products"), (error) => error.kind === "network" && !error.message.includes("private"));
  });
  await withMockedFetch(async () => new Response("not json", { status: 200 }), async () => {
    await assert.rejects(getAdminCatalogPage("products"), (error) => error.kind === "invalid-payload");
  });
});

test("el guard oculta dashboard para anónimo/no ADMIN y permite solo ADMIN", () => {
  assert.equal(ADMIN_CATALOG_LOGIN_PATH, "/iniciar-sesion?next=%2Fadmin%2Fcatalogo");
  assert.equal(getAdminCatalogAccess("loading", null), "loading");
  assert.equal(getAdminCatalogAccess("anonymous", null), "anonymous");
  assert.equal(getAdminCatalogAccess("authenticated", { role: "CUSTOMER" }), "forbidden");
  assert.equal(getAdminCatalogAccess("authenticated", { role: "EMPLOYEE" }), "forbidden");
  assert.equal(getAdminCatalogAccess("authenticated", { role: "admin" }), "allowed");
  assert.equal(getAdminCatalogAccess("indeterminate", null), "indeterminate");
});

test("el retorno tras login conserva destino de CUSTOMER y solo admite ruta administrativa local para ADMIN", () => {
  assert.equal(getPostLoginDestination({ role: "CUSTOMER" }, "/admin/catalogo"), "/mi-cuenta");
  assert.equal(getPostLoginDestination({ role: "EMPLOYEE" }, "/admin/catalogo"), "/mi-cuenta");
  assert.equal(getPostLoginDestination({ role: "ADMIN" }, "https://evil.example"), "/mi-cuenta");
  assert.equal(getPostLoginDestination({ role: "ADMIN" }, "/admin/catalogo"), "/admin/catalogo");
  assert.equal(getPostLoginDestination({ role: "CUSTOMER" }, null, { testLaboratory: true }), "/laboratorio/solicitudes");
});
