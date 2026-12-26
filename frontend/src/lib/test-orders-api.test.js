import assert from "node:assert/strict";
import test from "node:test";
import {
  createTestOrder,
  getTestOrder,
  getTestOrderErrorMessage,
  listTestOrderFixtures,
  listTestOrders,
  TestOrdersApiError,
} from "./test-orders-api.js";

function withMockedFetch(implementation, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return Promise.resolve().then(callback).finally(() => { globalThis.fetch = originalFetch; });
}

const order = {
  id: "65abcdef0123456789abcdef",
  status: "RECEIVED",
  items: [{ product_id: "65abcdef0123456789abcdee", product_snapshot: { name: "Torta ficticia", slug: "torta-ficticia" }, quantity: 2, customization: null }],
  special_instructions: null,
  created_at: "2026-12-17T12:00:00Z",
  updated_at: "2026-12-17T12:00:00Z",
  version: 1,
  status_history: [],
  message: "Solicitud sintética recibida.",
};

test("consulta opciones, páginas y detalle con credenciales y sin caché", async () => {
  const paths = [];
  await withMockedFetch(async (url, options) => {
    paths.push(String(url));
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    if (String(url).endsWith("/fixtures")) return Response.json({ items: [{ id: order.items[0].product_id, slug: "torta-ficticia", name: "Torta ficticia" }] });
    if (String(url).includes("/api/orders?")) return Response.json({ items: [order], limit: 10, next_cursor: "opaque-cursor" });
    return Response.json(order);
  }, async () => {
    assert.equal((await listTestOrderFixtures()).length, 1);
    assert.equal((await listTestOrders()).next_cursor, "opaque-cursor");
    assert.equal((await getTestOrder(order.id)).id, order.id);
  });
  assert.deepEqual(paths, [
    "http://localhost:8001/api/orders/fixtures",
    "http://localhost:8001/api/orders?limit=10",
    `http://localhost:8001/api/orders/${order.id}`,
  ]);
});

test("POST contiene solo payload estricto y encabezados CSRF e idempotencia", async () => {
  const payload = {
    items: [{ product_id: order.items[0].product_id, quantity: 2, customization: { special_instructions: "con fruta" } }],
    special_instructions: "prueba solamente",
  };
  await withMockedFetch(async (url, options) => {
    assert.equal(String(url), "http://localhost:8001/api/orders");
    assert.equal(options.method, "POST");
    assert.equal(options.headers["X-CSRF-Token"], "csrf-memory-only");
    assert.equal(options.headers["Idempotency-Key"], "test-logical-attempt-0001");
    assert.deepEqual(JSON.parse(options.body), payload);
    assert.doesNotMatch(options.body, /price|currency|file|address|cart/i);
    return Response.json(order, { status: 201 });
  }, async () => assert.equal((await createTestOrder(payload, { csrfToken: "csrf-memory-only", idempotencyKey: "test-logical-attempt-0001" })).id, order.id));
});

test("mapea 401/403/404/409/413/422/503 y no revela detalles del servidor", async () => {
  for (const status of [401, 403, 404, 409, 413, 422, 503]) {
    await withMockedFetch(async () => Response.json({ detail: "private backend stack" }, { status }), async () => {
      await assert.rejects(listTestOrders(), (error) => {
        assert.ok(error instanceof TestOrdersApiError);
        assert.equal(error.status, status);
        assert.doesNotMatch(error.message, /private backend stack/);
        return true;
      });
    });
  }
  assert.match(getTestOrderErrorMessage(new TestOrdersApiError("", { status: 503 })), /No se confirmó/);
});

test("rechaza detalle con id inválido antes de llamar fetch y abort propaga cancelación", async () => {
  let called = false;
  await withMockedFetch(async () => { called = true; return Response.json(order); }, async () => {
    assert.throws(() => getTestOrder("not-an-id"), TestOrdersApiError);
    assert.equal(called, false);
  });
  const abort = new Error("abort");
  abort.name = "AbortError";
  await withMockedFetch(async () => { throw abort; }, async () => {
    await assert.rejects(listTestOrders(), (error) => error === abort);
  });
});
