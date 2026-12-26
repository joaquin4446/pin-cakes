import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthApiError,
  getCurrentUser,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
} from "./auth-api.js";
import { getAuthErrorMessage } from "./auth-messages.js";

const identity = {
  id: "507f1f77bcf86cd799439011",
  first_name: "Luz",
  last_name: "Ejemplo",
  email: "luz@example.test",
  role: "customer",
  email_verified: false,
  is_active: true,
  csrf_token: "csrf-temporal-de-prueba",
};

function withMockedFetch(implementation, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return Promise.resolve().then(callback).finally(() => { globalThis.fetch = originalFetch; });
}

test("autentica con cookie incluida y separa token CSRF de la identidad", async () => {
  await withMockedFetch(async (url, options) => {
    assert.equal(String(url), "http://localhost:8000/api/auth/login");
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "include");
    assert.equal(options.cache, "no-store");
    assert.deepEqual(JSON.parse(options.body), { email: "luz@example.test", password: "Contraseña-larga" });
    assert.equal(options.headers.Origin, undefined);
    return Response.json(identity);
  }, async () => {
    const result = await loginCustomer({ email: "luz@example.test", password: "Contraseña-larga" });
    assert.deepEqual(result, {
      user: { id: identity.id, first_name: identity.first_name, last_name: identity.last_name, email: identity.email, role: identity.role, email_verified: identity.email_verified, is_active: identity.is_active },
      csrfToken: identity.csrf_token,
    });
    assert.equal("csrf_token" in result.user, false);
  });
});

test("el marcador de cookie TEST solo se agrega en desarrollo y se envía en /auth", async () => {
  const original = process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION;
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION = "true";
  process.env.NODE_ENV = "development";
  try {
    await withMockedFetch(async (_url, options) => {
      assert.equal(options.headers["X-PinCakes-Test-Session"], "true");
      assert.equal(String(_url), "http://127.0.0.1:8001/api/auth/me");
      return Response.json(identity);
    }, async () => { await getCurrentUser(); });
    await withMockedFetch(async (_url, options) => {
      assert.equal(options.headers["X-PinCakes-Test-Session"], "true");
      assert.equal(String(_url), "http://127.0.0.1:8001/api/auth/login");
      return Response.json(identity);
    }, async () => { await loginCustomer({ email: identity.email, password: "Contraseña-larga" }); });
    await withMockedFetch(async (_url, options) => {
      assert.equal(options.headers["X-PinCakes-Test-Session"], "true");
      assert.equal(String(_url), "http://127.0.0.1:8001/api/auth/logout");
      return new Response(null, { status: 204 });
    }, async () => { await logoutCustomer(identity.csrf_token); });
    await withMockedFetch(async (_url, options) => {
      assert.equal(options.headers["X-PinCakes-Test-Session"], "true");
      assert.equal(String(_url), "http://127.0.0.1:8001/api/auth/register");
      return Response.json({});
    }, async () => { await registerCustomer({}); });
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION;
    else process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION = original;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
});

test("registro publica solo los campos esperados sin incluir credenciales en URL", async () => {
  const payload = { first_name: "Luz", last_name: "Ejemplo", email: "luz@example.test", password: "Contraseña-larga", confirm_password: "Contraseña-larga" };
  await withMockedFetch(async (url, options) => {
    assert.equal(String(url), "http://localhost:8000/api/auth/register");
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "include");
    assert.deepEqual(JSON.parse(options.body), payload);
    return new Response(null, { status: 201 });
  }, async () => assert.equal(await registerCustomer(payload), null));
});

test("/me devuelve identidad y logout lleva CSRF por header y cookie incluida", async () => {
  await withMockedFetch(async (url, options) => {
    assert.equal(String(url), "http://localhost:8000/api/auth/me");
    assert.equal(options.credentials, "include");
    return Response.json(identity);
  }, async () => assert.equal((await getCurrentUser()).csrfToken, identity.csrf_token));

  await withMockedFetch(async (url, options) => {
    assert.equal(String(url), "http://localhost:8000/api/auth/logout");
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "include");
    assert.equal(options.headers["X-CSRF-Token"], identity.csrf_token);
    return new Response(null, { status: 204 });
  }, async () => assert.equal(await logoutCustomer(identity.csrf_token), null));
});

test("diferencia sesión inválida, saturación, indisponibilidad y error de transporte", async () => {
  for (const status of [401, 403, 409, 422, 429, 503]) {
    await withMockedFetch(async () => new Response(JSON.stringify({ detail: [] }), { status, headers: { "Content-Type": "application/json", "Retry-After": "120" } }), async () => {
      await assert.rejects(getCurrentUser(), (error) => error instanceof AuthApiError && error.status === status);
    });
  }
  await withMockedFetch(async () => { throw new Error("hidden transport detail"); }, async () => {
    await assert.rejects(getCurrentUser(), (error) => error instanceof AuthApiError && error.status === null && !error.message.includes("hidden"));
  });
  assert.match(getAuthErrorMessage(new AuthApiError("", { status: 401 })), /no son correctos/);
  assert.match(getAuthErrorMessage(new AuthApiError("", { status: 429, retryAfter: "120" })), /2 min/);
  assert.match(getAuthErrorMessage(new AuthApiError("", { status: 503 })), /temporalmente/);
});

test("mapea errores de validación sin revelar respuesta backend", async () => {
  await withMockedFetch(async () => Response.json({ detail: [{ loc: ["body", "password"], msg: "secret backend text" }, { loc: ["body", "email"], msg: "bad" }] }, { status: 422 }), async () => {
    await assert.rejects(registerCustomer({}), (error) => {
      assert.equal(error.fieldErrors.password, "La contraseña debe tener entre 12 y 128 caracteres.");
      assert.equal(error.fieldErrors.email, "Escribe un correo electrónico válido.");
      assert.doesNotMatch(JSON.stringify(error.fieldErrors), /secret backend text/);
      return true;
    });
  });
});

test("rechaza identidad incompleta del API", async () => {
  await withMockedFetch(async () => Response.json({ ...identity, csrf_token: undefined }), async () => {
    await assert.rejects(getCurrentUser(), /identidad no válida/);
  });
});
