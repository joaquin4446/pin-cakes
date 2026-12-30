import assert from "node:assert/strict";
import test from "node:test";
import { AdminCatalogApiError, createAdminCategoryDraft, createAdminProductDraft, deleteAdminPrimaryPhoto, deleteAdminProductDraft, getAdminActiveCategories, getAdminCategoryDrafts, getAdminCatalogErrorMessage, getAdminCatalogPage, getAdminDashboardCounts, getAdminDraftHierarchy, getAdminPrimaryPhoto, getAdminPrimaryPhotoBlob, getAdminProductDrafts, updateAdminCategoryDraft, updateAdminEditorialDescription, updateAdminProductDraft, uploadAdminPrimaryPhoto } from "./admin-catalog-api.js";
import { ADMIN_CATALOG_LOGIN_PATH, ADMIN_HOME_LOGIN_PATH, getAdminCatalogAccess } from "./admin-catalog-ui.js";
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

test("el inicio administrativo consulta solo la primera página y combina los totales reales", async () => {
  const calls = [];
  const controller = new AbortController();
  const drafts = [1, 2].map((number) => ({
    id: `65abcdef0123456789abcde${number}`,
    name: `Borrador ${number}`,
    description: "",
    category_id: null,
    status: "draft",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  }));
  await withMockedFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("/products?")) return Response.json({ ...page([], 17), page_size: 1 });
    if (String(url).includes("/categories?")) return Response.json({ ...page([], 4), page_size: 1 });
    return Response.json({ items: drafts.slice(0, 1), total: 2, page: 1, page_size: 1 });
  }, async () => {
    assert.deepEqual(await getAdminDashboardCounts({ signal: controller.signal }), { products: 17, categories: 4, drafts: 2 });
  });
  assert.equal(calls.length, 3);
  assert.ok(calls.some(({ url }) => url.endsWith("/products?page=1&page_size=1")));
  assert.ok(calls.some(({ url }) => url.endsWith("/categories?page=1&page_size=1")));
  assert.ok(calls.some(({ url }) => url.endsWith("/drafts?page=1&page_size=1")));
  assert.ok(calls.every(({ options }) => options.credentials === "include" && options.cache === "no-store" && options.signal === controller.signal));
});

test("el inicio administrativo no disimula fallos de autorización del API", async () => {
  for (const status of [401, 403]) {
    await withMockedFetch(async () => new Response("{}", { status }), async () => {
      await assert.rejects(getAdminDashboardCounts(), (error) => error instanceof AdminCatalogApiError && error.status === status);
    });
  }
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

test("lista privada y crea borrador con cookie, CSRF, no-store y payload allowlist", async () => {
  const draft = {
    id: "65abcdef0123456789abcdef", name: "Pastel privado", description: "Idea", category_id: null,
    status: "draft", created_at: "2026-02-01T12:00:00Z", updated_at: "2026-02-01T12:00:00Z",
  };
  const calls = [];
  await withMockedFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    return Response.json(calls.length === 1 ? { items: [draft], total: 1, page: 1, page_size: 20 } : draft, { status: calls.length === 1 ? 200 : 201 });
  }, async () => {
    assert.equal((await getAdminProductDrafts()).items[0].status, "draft");
    assert.equal((await createAdminProductDraft({ name: draft.name, description: draft.description, category_id: null }, "csrf-secret")).id, draft.id);
  });
  assert.equal(calls[0].url, "http://localhost:8000/api/admin/catalog/drafts?page=1&page_size=20");
  assert.equal(calls[0].options.credentials, "include");
  assert.equal(calls[0].options.cache, "no-store");
  assert.equal(calls[1].options.method, "POST");
  assert.equal(calls[1].options.headers["X-CSRF-Token"], "csrf-secret");
  assert.deepEqual(JSON.parse(calls[1].options.body), { name: draft.name, description: draft.description, category_id: null });
});

test("rechaza borradores inválidos y no expone errores del servidor", async () => {
  await withMockedFetch(async () => Response.json({ items: [{ id: "x", status: "published" }], total: 1, page: 1, page_size: 20 }), async () => {
    await assert.rejects(getAdminProductDrafts(), (error) => error instanceof AdminCatalogApiError && error.kind === "invalid-payload");
  });
  await withMockedFetch(async () => Response.json({ detail: "database secret" }, { status: 503 }), async () => {
    await assert.rejects(createAdminProductDraft({ name: "Valid", description: "", category_id: null }, "csrf"), (error) => {
      assert.equal(error.kind, "unavailable");
      assert.equal(getAdminCatalogErrorMessage(error).includes("database secret"), false);
      return true;
    });
  });
});

test("consulta, crea y edita categorías preliminares con contrato privado y CSRF", async () => {
  const draft = {
    id: "65abcdef0123456789abcdef", name: "Pasteles de temporada", description: "Idea privada",
    status: "draft", created_at: "2026-03-01T12:00:00Z", updated_at: "2026-03-01T12:00:00Z",
  };
  const calls = [];
  await withMockedFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    if (calls.length === 1) return Response.json([draft]);
    if (calls.length === 2) return Response.json(draft, { status: 201 });
    return Response.json({ ...draft, name: "Pasteles especiales" });
  }, async () => {
    assert.equal((await getAdminCategoryDrafts()).length, 1);
    assert.equal((await createAdminCategoryDraft({ name: draft.name, description: draft.description }, "csrf-private")).status, "draft");
    assert.equal((await updateAdminCategoryDraft(draft.id, { name: "Pasteles especiales" }, "csrf-private")).name, "Pasteles especiales");
  });
  assert.equal(calls[0].url, "http://localhost:8000/api/admin/catalog/category-drafts");
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[0].options.credentials, "include");
  assert.equal(calls[0].options.cache, "no-store");
  assert.equal(calls[1].options.method, "POST");
  assert.equal(calls[1].options.headers["X-CSRF-Token"], "csrf-private");
  assert.deepEqual(JSON.parse(calls[1].options.body), { name: draft.name, description: draft.description });
  assert.equal(calls[2].url, `http://localhost:8000/api/admin/catalog/category-drafts/${draft.id}`);
  assert.equal(calls[2].options.method, "PATCH");
  assert.equal(calls[2].options.headers["X-CSRF-Token"], "csrf-private");
  assert.deepEqual(JSON.parse(calls[2].options.body), { name: "Pasteles especiales" });
});

test("obtiene y valida jerarquía privada con opciones y presentaciones allowlisted", async () => {
  const payload = [{
    id: "cat", name: "Tortas", status: "draft", products: [],
    subcategories: [{ id: "sub", name: "Tradicionales", status: "draft", products: [{
      id: "prod", name: "Vainilla", description: "", source_id: "product-vainilla", editorial_description_draft: null, aliases: [], status: "draft",
      option_groups: [{ name: "Rellenos", options: ["Sin relleno"] }],
      presentations: [{ type: "round", diameter_cm: 15, portions_min: 10, portions_max: 14 }],
      portion_counts_are_estimates: true, portion_notice: "Porciones estimadas; no constituyen garantía.", special_dimensions_status: null,
    }] }],
  }];
  const dessertPresentations = [
    { type: "units", quantity_units: 6 },
    { type: "weight", weight_grams: 500 },
    { type: "round", diameter_cm: 24, portions_min: 25, portions_max: 30 },
    { type: "special", name: "Pequeño", portions_min: 6, portions_max: 8 },
  ];
  let call;
  await withMockedFetch(async (url, options) => {
    call = { url: String(url), options };
    return Response.json(payload);
  }, async () => {
    assert.deepEqual(await getAdminDraftHierarchy(), payload);
  });
  assert.equal(call.url, "http://localhost:8000/api/admin/catalog/draft-hierarchy");
  assert.equal(call.options.credentials, "include");
  assert.equal(call.options.cache, "no-store");
  await withMockedFetch(async () => Response.json([{ ...payload[0], status: "published" }]), async () => {
    await assert.rejects(getAdminDraftHierarchy(), (error) => error instanceof AdminCatalogApiError && error.kind === "invalid-payload");
  });
  const validMultiTypePayload = structuredClone(payload);
  validMultiTypePayload[0].subcategories[0].products[0].presentations = dessertPresentations;
  await withMockedFetch(async () => Response.json(validMultiTypePayload), async () => {
    assert.deepEqual(await getAdminDraftHierarchy(), validMultiTypePayload);
  });
  for (const invalidPresentation of [
    { type: "round", diameter_cm: 15, portions_min: 10, portions_max: 9 },
    { type: "round", diameter_cm: 15, portions_min: 10, portions_max: 14, name: "Inesperado" },
    { type: "unknown", name: "Grande", portions_min: 1, portions_max: 2 },
    { type: "units", quantity_units: 6, portions_min: 2, portions_max: 3 },
    { type: "units", quantity_units: 0 },
    { type: "weight", weight_grams: 500, diameter_cm: 20 },
    { type: "weight", weight_grams: -1 },
    { type: "special", name: "", portions_min: 1, portions_max: 2 },
    { type: "round", diameter_cm: 15, portions_min: 10, portions_max: 14, extra: true },
  ]) {
    const invalidPayload = structuredClone(payload);
    invalidPayload[0].subcategories[0].products[0].presentations = [invalidPresentation];
    await withMockedFetch(async () => Response.json(invalidPayload), async () => {
      await assert.rejects(getAdminDraftHierarchy(), (error) => error instanceof AdminCatalogApiError && error.kind === "invalid-payload");
    });
  }
  const noPortionClaim = structuredClone(payload);
  noPortionClaim[0].subcategories[0].products[0].presentations = [
    { type: "units", quantity_units: 6 }, { type: "weight", weight_grams: 500 },
  ];
  noPortionClaim[0].subcategories[0].products[0].portion_counts_are_estimates = false;
  noPortionClaim[0].subcategories[0].products[0].portion_notice = null;
  await withMockedFetch(async () => Response.json(noPortionClaim), async () => {
    assert.deepEqual(await getAdminDraftHierarchy(), noPortionClaim);
  });
});

test("guarda descripción editorial solo mediante PATCH privado y valida el resultado", async () => {
  let call;
  await withMockedFetch(async (url, options) => {
    call = { url: String(url), options };
    return Response.json({ id: "product-object-id", editorial_description_draft: "Texto preliminar" });
  }, async () => {
    await updateAdminEditorialDescription("product-object-id", "Texto preliminar", "csrf-token");
  });
  assert.match(call.url, /\/drafts\/product-object-id\/editorial-description$/);
  assert.equal(call.options.method, "PATCH");
  assert.equal(call.options.credentials, "include");
  assert.equal(call.options.cache, "no-store");
  assert.equal(call.options.headers["X-CSRF-Token"], "csrf-token");
  assert.deepEqual(JSON.parse(call.options.body), { editorial_description_draft: "Texto preliminar" });
  await assert.rejects(updateAdminEditorialDescription("id", "x".repeat(1001), "csrf"), TypeError);
});

test("el panel separa porciones estimadas de unidades y pesos", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../components/admin-catalog-dashboard.js", import.meta.url), "utf8"));
  assert.match(source, /portion_counts_are_estimates &&/);
  assert.match(source, /Paquete/);
  assert.match(source, /weight_grams \/ 1000/);
  assert.match(source, /Diámetro \$\{presentation\.diameter_cm\} cm/);
  assert.match(source, /presentation\.name/);
});

test("gestiona una foto principal con cookie, CSRF, no-store y contenido binario autenticado", async () => {
  const sourceId = "product-vainilla";
  const metadata = { source_id: sourceId, content_type: "image/png", byte_length: 4, width: 2, height: 2, updated_at: "2026-04-02T00:00:00Z" };
  const file = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/png" });
  const calls = [];
  await withMockedFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    if (options.method === "PUT") return Response.json(metadata);
    if (options.method === "DELETE") return new Response(null, { status: 204 });
    if (String(url).endsWith("/content")) return new Response(file, { status: 200, headers: { "Content-Type": "image/png" } });
    return Response.json(metadata);
  }, async () => {
    assert.deepEqual(await getAdminPrimaryPhoto(sourceId), metadata);
    assert.equal((await getAdminPrimaryPhotoBlob(sourceId)).type, "image/png");
    assert.deepEqual(await uploadAdminPrimaryPhoto(sourceId, file, "csrf-photo"), metadata);
    assert.equal(await deleteAdminPrimaryPhoto(sourceId, "csrf-photo"), undefined);
  });
  assert.equal(calls[0].url, `http://localhost:8000/api/admin/catalog/approved-products/${sourceId}/primary-photo`);
  assert.equal(calls[1].url, `${calls[0].url}/content`);
  assert.equal(calls[1].options.credentials, "include");
  assert.equal(calls[1].options.cache, "no-store");
  assert.equal(calls[2].options.method, "PUT");
  assert.equal(calls[2].options.headers["Content-Type"], "image/png");
  assert.equal(calls[2].options.headers["X-CSRF-Token"], "csrf-photo");
  assert.equal(calls[2].options.body, file);
  assert.equal(calls[3].options.method, "DELETE");
  assert.equal(calls[3].options.headers["X-CSRF-Token"], "csrf-photo");
});

test("trata la foto ausente como vacío, rechaza metadatos inválidos y limita formatos/tamaño", async () => {
  await withMockedFetch(async () => new Response(null, { status: 404 }), async () => {
    assert.equal(await getAdminPrimaryPhoto("product-vainilla"), null);
  });
  await withMockedFetch(async () => Response.json({ source_id: "other", file_id: "internal" }), async () => {
    await assert.rejects(getAdminPrimaryPhoto("product-vainilla"), (error) => error instanceof AdminCatalogApiError && error.kind === "invalid-payload");
  });
  await assert.rejects(uploadAdminPrimaryPhoto("product-vainilla", new Blob(["x"], { type: "image/svg+xml" }), "csrf"), TypeError);
  await assert.rejects(uploadAdminPrimaryPhoto("product-vainilla", new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" }), "csrf"), TypeError);
});

test("valida estrictamente categoría preliminar y convierte errores HTTP en mensajes neutros", async () => {
  const invalidDrafts = [
    [{ id: "x", name: "Name", description: "", status: "published", created_at: "bad", updated_at: "bad" }],
    [{ id: "x", name: "Name", description: "", status: "draft", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", normalized_name: "secret" }],
  ];
  for (const invalid of invalidDrafts) {
    await withMockedFetch(async () => Response.json(invalid), async () => {
      await assert.rejects(getAdminCategoryDrafts(), (error) => error instanceof AdminCatalogApiError && error.kind === "invalid-payload");
    });
  }
  await withMockedFetch(async () => new Response("{}", { status: 409 }), async () => {
    await assert.rejects(createAdminCategoryDraft({ name: "Existing", description: "" }, "csrf"), (error) => {
      assert.equal(error instanceof AdminCatalogApiError, true);
      assert.equal(error.status, 409);
      assert.match(getAdminCatalogErrorMessage(error), /Ya existe una categoría preliminar/);
      return true;
    });
  });
  await assert.rejects(createAdminCategoryDraft({ name: "valid", normalized_name: "valid", description: "" }, "csrf"), TypeError);
  await assert.rejects(updateAdminCategoryDraft("id", { status: "published" }, "csrf"), TypeError);
});

test("búsqueda de borradores manda paginación, URL encoding y signal, valida límites y contrato de página", async () => {
  const draft = {
    id: "65abcdef0123456789abcdef", name: "Chocolate (especial)", description: "Idea", category_id: null,
    status: "draft", created_at: "2026-02-01T12:00:00Z", updated_at: "2026-02-01T12:00:00Z",
  };
  let call;
  const controller = new AbortController();
  await withMockedFetch(async (url, options) => {
    call = { url: String(url), options };
    return Response.json({ items: [draft], total: 21, page: 2, page_size: 20 });
  }, async () => {
    const result = await getAdminProductDrafts({ page: 2, pageSize: 20, search: "  chocolate (x)  ", signal: controller.signal });
    assert.equal(result.page, 2);
  });
  assert.equal(call.url, "http://localhost:8000/api/admin/catalog/drafts?page=2&page_size=20&search=chocolate+%28x%29");
  assert.equal(call.options.signal, controller.signal);
  for (const options of [
    { page: 0 }, { pageSize: 101 }, { search: "x".repeat(81) },
  ]) {
    await assert.rejects(getAdminProductDrafts(options), TypeError);
  }
  await withMockedFetch(async () => Response.json({ items: [draft], total: 21, page: 1, page_size: 1 }), async () => {
    await assert.rejects(getAdminProductDrafts({ page: 2, pageSize: 1 }), (error) => error instanceof AdminCatalogApiError && error.kind === "invalid-payload");
  });
});

test("carga todas las páginas de categorías y filtra solo categorías activas", async () => {
  const calls = [];
  const inactive = { ...category, id: "inactive", is_active: false };
  await withMockedFetch(async (url) => {
    calls.push(String(url));
    const pageNumber = Number(new URL(String(url)).searchParams.get("page"));
    return Response.json(page(pageNumber === 1 ? [category] : [inactive], 101, pageNumber));
  }, async () => {
    assert.deepEqual(await getAdminActiveCategories(), [category]);
  });
  assert.equal(calls.length, 2);
  assert.match(calls[0], /page=1&page_size=100$/);
  assert.match(calls[1], /page=2&page_size=100$/);
});

test("actualiza un borrador con PATCH, cookie, CSRF, no-store y payload estricto", async () => {
  const draft = {
    id: "65abcdef0123456789abcdef", name: "Updated name", description: "Updated description", category_id: category.id,
    status: "draft", created_at: "2026-02-01T12:00:00Z", updated_at: "2026-02-02T12:00:00Z",
  };
  let call;
  await withMockedFetch(async (url, options) => {
    call = { url: String(url), options };
    return Response.json(draft);
  }, async () => {
    assert.equal((await updateAdminProductDraft(draft.id, { name: draft.name, description: draft.description, category_id: category.id }, "csrf-secret")).updated_at, draft.updated_at);
  });
  assert.equal(call.url, `http://localhost:8000/api/admin/catalog/drafts/${draft.id}`);
  assert.equal(call.options.method, "PATCH");
  assert.equal(call.options.credentials, "include");
  assert.equal(call.options.cache, "no-store");
  assert.equal(call.options.headers["X-CSRF-Token"], "csrf-secret");
  assert.deepEqual(JSON.parse(call.options.body), { name: draft.name, description: draft.description, category_id: category.id });
  await assert.rejects(updateAdminProductDraft(draft.id, { status: "published" }, "csrf"), TypeError);
});

test("product drafts admiten asociación preliminar exclusiva y mantienen compatibilidad de lectura antigua", async () => {
  const draft = {
    id: "65abcdef0123456789abcdef", name: "Seasonal cake", description: "Idea",
    category_id: null, category_draft_id: "65abcdef0123456789abcdee", status: "draft",
    created_at: "2026-02-01T12:00:00Z", updated_at: "2026-02-01T12:00:00Z",
  };
  let call;
  await withMockedFetch(async (url, options) => {
    call = { url: String(url), options };
    return Response.json(draft, { status: 201 });
  }, async () => {
    const created = await createAdminProductDraft({
      name: draft.name, description: draft.description, category_id: null, category_draft_id: draft.category_draft_id,
    }, "csrf-secret");
    assert.equal(created.category_draft_id, draft.category_draft_id);
  });
  assert.equal(call.options.method, "POST");
  assert.deepEqual(JSON.parse(call.options.body), {
    name: draft.name, description: draft.description, category_id: null, category_draft_id: draft.category_draft_id,
  });

  await withMockedFetch(async () => Response.json({ ...draft, category_id: "65abcdef0123456789abcddd", category_draft_id: null }), async () => {
    const changed = await updateAdminProductDraft(draft.id, {
      category_id: "65abcdef0123456789abcddd", category_draft_id: null,
    }, "csrf-secret");
    assert.equal(changed.category_draft_id, null);
  });
  await assert.rejects(createAdminProductDraft({ name: "Invalid", description: "", category_id: "demo", category_draft_id: "private" }, "csrf"), TypeError);
  await assert.rejects(updateAdminProductDraft(draft.id, { category_id: "demo", category_draft_id: "private" }, "csrf"), TypeError);

  const legacy = { ...draft };
  delete legacy.category_draft_id;
  await withMockedFetch(async () => Response.json({ items: [legacy], total: 1, page: 1, page_size: 20 }), async () => {
    assert.equal((await getAdminProductDrafts()).items[0].category_draft_id, null);
  });
});

test("elimina borrador con DELETE y solo acepta HTTP 204", async () => {
  let call;
  const id = "65abcdef0123456789abcdef";
  await withMockedFetch(async (url, options) => {
    call = { url: String(url), options };
    return new Response(null, { status: 204 });
  }, async () => {
    assert.equal(await deleteAdminProductDraft(id, "csrf-delete"), undefined);
  });
  assert.equal(call.url, `http://localhost:8000/api/admin/catalog/drafts/${id}`);
  assert.equal(call.options.method, "DELETE");
  assert.equal(call.options.credentials, "include");
  assert.equal(call.options.cache, "no-store");
  assert.equal(call.options.headers["X-CSRF-Token"], "csrf-delete");

  for (const [status, kind] of [[401, "unauthorized"], [403, "forbidden"], [404, "http"], [503, "unavailable"]]) {
    await withMockedFetch(async () => new Response(null, { status }), async () => {
      await assert.rejects(deleteAdminProductDraft(id, "csrf"), (error) => error instanceof AdminCatalogApiError && error.status === status && error.kind === kind);
    });
  }
  await withMockedFetch(async () => new Response(null, { status: 200 }), async () => {
    await assert.rejects(deleteAdminProductDraft(id, "csrf"), (error) => error.kind === "invalid-payload");
  });
});

test("el dashboard vuelve a cargar borradores tras cambiar la pestaña y conserva el formulario en fallo", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../components/admin-catalog-dashboard.js", import.meta.url), "utf8"));
  assert.match(source, /resource !== "drafts"\) return undefined/);
  assert.match(source, /Conservamos el contenido del formulario/);
  assert.match(source, /setDraftForm\(\{ name: "", description: "", category_id: "", category_draft_id: "" \}\)/);
  assert.match(source, /updateAdminProductDraft\(editingDraftId, update, csrfToken\)/);
  assert.match(source, /function cancelDraftEdit\(\)/);
  assert.match(source, /onClick=\{cancelDraftEdit\}/);
  assert.match(source, /Borrador actualizado\./);
  assert.match(source, /Categoría demostrativa \(opcional\)/);
  assert.match(source, /Categoría preliminar \(opcional\)/);
  assert.match(source, /Categoría preliminar: \$\{categoryDrafts\.find/);
  assert.match(source, /update\.category_draft_id = draftForm\.category_draft_id \|\| null/);
  assert.match(source, /getAdminActiveCategories\(\{ signal: controller\.signal \}\)/);
  assert.match(source, /!\["category-drafts", "drafts"\]\.includes\(resource\)/);
  assert.match(source, /getAdminProductDrafts\(\{ page: draftPage, pageSize: PAGE_SIZE, search: draftSearchTerm, signal: controller\.signal \}\)/);
  assert.match(source, /Buscar borradores por nombre/);
  assert.match(source, /Paginación de borradores/);
  assert.match(source, /No hay borradores que coincidan con la búsqueda/);
  assert.doesNotMatch(source, /máximo 100 mostrados/);
  assert.doesNotMatch(source, /useEffect\(\(\) => \{[\s\S]{0,250}?setDraftState\(\{ status: "loading"/);
  assert.match(source, /catch \(error\) \{[\s\S]*?setDraftError/);
});

test("la pestaña de categorías preliminares crea/edita/cancela sin reemplazar categorías demo", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../components/admin-catalog-dashboard.js", import.meta.url), "utf8"));
  assert.match(source, /resource === "category-drafts"/);
  assert.match(source, /Categorías preliminares/);
  assert.match(source, /getAdminCategoryDrafts\(\{ signal: controller\.signal \}\)/);
  assert.match(source, /createAdminCategoryDraft\(\{ name, description \}, csrfToken\)/);
  assert.match(source, /updateAdminCategoryDraft\(editingCategoryDraftId, \{ name, description \}, csrfToken\)/);
  assert.match(source, /function cancelCategoryDraftEdit\(\)/);
  assert.match(source, /onClick=\{cancelCategoryDraftEdit\}/);
  assert.match(source, /categoryDraftForm\.name \|\| categoryDraftForm\.description/);
  assert.match(source, /Conservamos el contenido del formulario/);
  assert.match(source, /Borrador · No publicado/);
  assert.match(source, /getAdminActiveCategories\(\{ signal: controller\.signal \}\)/);
});

test("la bandeja editorial mantiene un único editor y conserva campos aprobados como solo lectura", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../components/admin-catalog-dashboard.js", import.meta.url), "utf8"));
  assert.match(source, /inspectApprovedEditorialCatalog\(hierarchyState\.items\)/);
  assert.match(source, /Clasificación privada · \{selectedEditorialProduct\.categoryName\}/);
  assert.match(source, /Descripción original aprobada \(solo lectura\)/);
  assert.match(source, /Alias aprobado \(solo lectura\)/);
  assert.match(source, /aprobados \(solo lectura\)/);
  assert.match(source, /Cancelar<\/button>/);
  assert.match(source, /Limpiar descripción preliminar/);
  assert.match(source, /updateAdminEditorialDescription\(product\.id, value, csrfToken/);
  assert.doesNotMatch(source, /renderProductCard/);
});

test("la confirmación de borrado no llama DELETE al cancelar y bloquea repetición", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../components/admin-catalog-dashboard.js", import.meta.url), "utf8"));
  assert.match(source, /role="alertdialog"/);
  assert.match(source, /¿Confirmas que deseas eliminar «\{drafts\.items\.find\(\(draft\) => draft\.id === activeDeletingDraftId\)\?\.name\}»/);
  assert.match(source, /onClick=\{\(\) => setDeletingDraftOwnerId\(null\)\} type="button">Cancelar/);
  assert.match(source, /if \(!activeDeletingDraftId \|\| deleteInFlight\.current \|\| !userId/);
  assert.match(source, /setDeleteErrorState\(\{ ownerId, error: null \}\)/);
  assert.match(source, /setDeleteSuccessState\(\{ ownerId, message: "Borrador eliminado\." \}\)/);
  assert.match(source, /await deleteAdminProductDraft\(targetId, csrfToken\)/);
  assert.match(source, /deleteOwnerId\.current !== ownerId \|\| accountEpoch\.current\.value !== ownerEpoch/);
  assert.match(source, /deleteError \? "Reintentar eliminación" : "Confirmar eliminación"/);
});

test("el guard oculta dashboard para anónimo/no ADMIN y permite solo ADMIN", () => {
  assert.equal(ADMIN_CATALOG_LOGIN_PATH, "/iniciar-sesion?next=%2Fadmin%2Fcatalogo");
  assert.equal(ADMIN_HOME_LOGIN_PATH, "/iniciar-sesion?next=%2Fadmin");
  assert.equal(getAdminCatalogAccess("loading", null), "loading");
  assert.equal(getAdminCatalogAccess("anonymous", null), "anonymous");
  assert.equal(getAdminCatalogAccess("authenticated", { role: "CUSTOMER" }), "forbidden");
  assert.equal(getAdminCatalogAccess("authenticated", { role: "EMPLOYEE" }), "forbidden");
  assert.equal(getAdminCatalogAccess("authenticated", { role: "admin" }), "allowed");
  assert.equal(getAdminCatalogAccess("indeterminate", null), "indeterminate");
});

test("el retorno tras login admite rutas locales de admin solo para ADMIN", () => {
  assert.equal(getPostLoginDestination({ role: "CUSTOMER" }, "/admin/catalogo"), "/mi-cuenta");
  assert.equal(getPostLoginDestination({ role: "CUSTOMER" }, "/admin"), "/mi-cuenta");
  assert.equal(getPostLoginDestination({ role: "EMPLOYEE" }, "/admin/catalogo"), "/mi-cuenta");
  assert.equal(getPostLoginDestination({ role: "EMPLOYEE" }, "/admin"), "/mi-cuenta");
  assert.equal(getPostLoginDestination({ role: "ADMIN" }, "https://evil.example"), "/admin");
  assert.equal(getPostLoginDestination({ role: "ADMIN" }, "/admin"), "/admin");
  assert.equal(getPostLoginDestination({ role: "ADMIN" }, "/admin/catalogo"), "/admin/catalogo");
  assert.equal(getPostLoginDestination({ role: "ADMIN" }, null), "/admin");
  assert.equal(getPostLoginDestination({ role: "CUSTOMER" }, null, { testLaboratory: true }), "/laboratorio/solicitudes");
});

test("solo la navegación de ADMIN ofrece el nuevo panel y el guard retrasa fetch hasta confirmar acceso", async () => {
  const { readFile } = await import("node:fs/promises");
  const navigation = await readFile(new URL("../components/auth-navigation.js", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("../components/admin-home-dashboard.js", import.meta.url), "utf8");
  const loginPage = await readFile(new URL("../app/iniciar-sesion/page.js", import.meta.url), "utf8");
  assert.match(navigation, /user\.role\?\.toUpperCase\(\) === "ADMIN" && !sessionError[\s\S]*href="\/admin"/);
  assert.match(dashboard, /status !== "authenticated" \|\| sessionError \|\| !userId \|\| !isAdmin/);
  assert.match(dashboard, /access === "anonymous"/);
  assert.match(dashboard, /!isAdmin/);
  assert.match(loginPage, /\["\/admin", "\/admin\/catalogo"\]\.includes\(params\?\.next\)/);
});
