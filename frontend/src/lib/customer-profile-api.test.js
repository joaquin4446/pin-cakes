import assert from "node:assert/strict";
import test from "node:test";
import {
  CustomerProfileApiError,
  getCustomerProfile,
  getCustomerProfileErrorMessage,
  updateCustomerProfile,
} from "./customer-profile-api.js";

const profile = {
  phone: "+52 (55) 1234-5678",
  created_at: "2026-06-10T10:00:00Z",
  updated_at: "2026-06-10T10:00:00Z",
};

function withMockedFetch(implementation, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return Promise.resolve().then(callback).finally(() => { globalThis.fetch = originalFetch; });
}

test("consulta el perfil propio sin caché, con cookie y cancelación", async () => {
  const controller = new AbortController();
  await withMockedFetch(async (url, options) => {
    assert.equal(String(url), "http://localhost:8000/api/customers/me/profile");
    assert.equal(options.method, "GET");
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers.Accept, "application/json");
    assert.equal(options.signal, controller.signal);
    return Response.json(profile);
  }, async () => assert.deepEqual(await getCustomerProfile({ signal: controller.signal }), profile));
});

test("actualiza únicamente phone y envía CSRF por header", async () => {
  await withMockedFetch(async (url, options) => {
    assert.equal(String(url), "http://localhost:8000/api/customers/me/profile");
    assert.equal(options.method, "PATCH");
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers["Content-Type"], "application/json");
    assert.equal(options.headers["X-CSRF-Token"], "csrf-en-memoria");
    assert.deepEqual(JSON.parse(options.body), { phone: null });
    return Response.json({ ...profile, phone: null });
  }, async () => assert.equal((await updateCustomerProfile(null, "csrf-en-memoria")).phone, null));
});

test("mapea validación y estados HTTP sin exponer detalles internos", async () => {
  for (const status of [401, 403, 422, 503]) {
    await withMockedFetch(async () => Response.json({ detail: [{ loc: ["body", "phone"], msg: "backend-secret" }] }, { status }), async () => {
      await assert.rejects(getCustomerProfile(), (error) => {
        assert.ok(error instanceof CustomerProfileApiError);
        assert.equal(error.status, status);
        assert.doesNotMatch(error.message, /backend-secret/);
        if (status === 422) assert.match(error.fieldErrors.phone, /7 a 15 dígitos/);
        return true;
      });
    });
  }
  assert.match(getCustomerProfileErrorMessage(new CustomerProfileApiError("", { status: 503 })), /temporalmente/);
  assert.match(getCustomerProfileErrorMessage(new Error("hidden")), /No pudimos completar/);
});

test("rechaza respuestas inválidas y oculta errores de red", async () => {
  await withMockedFetch(async () => Response.json({ phone: 123, created_at: null, updated_at: null }), async () => {
    await assert.rejects(getCustomerProfile(), /perfil no válido/);
  });
  await withMockedFetch(async () => { throw new Error("secret network detail"); }, async () => {
    await assert.rejects(getCustomerProfile(), (error) => {
      assert.ok(error instanceof CustomerProfileApiError);
      assert.doesNotMatch(error.message, /secret network detail/);
      return true;
    });
  });
});

test("propaga AbortError sin convertirlo en error visible", async () => {
  const aborted = new DOMException("aborted", "AbortError");
  await withMockedFetch(async () => { throw aborted; }, async () => {
    await assert.rejects(getCustomerProfile(), (error) => error === aborted);
  });
});
