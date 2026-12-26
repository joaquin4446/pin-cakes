const DEFAULT_TEST_API_BASE_URL = "http://localhost:8001";

export class TestOrdersApiError extends Error {
  constructor(message, { status = null, retryAfter = null } = {}) {
    super(message);
    this.name = "TestOrdersApiError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function getApiBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_PINCAKES_TEST_API_BASE_URL || DEFAULT_TEST_API_BASE_URL;
  try {
    const url = new URL(configured);
    if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname.toLowerCase())) {
      throw new Error("TEST API must be loopback HTTP.");
    }
    return configured.replace(/\/+$/, "");
  } catch {
    throw new TestOrdersApiError("La configuración del servicio TEST no es local.");
  }
}

async function request(path, { method = "GET", body, csrfToken, idempotencyKey, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      signal,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new TestOrdersApiError("No pudimos conectar con el servicio TEST.");
  }

  if (!response.ok) {
    throw new TestOrdersApiError("La solicitud TEST no pudo completarse.", {
      status: response.status,
      retryAfter: response.headers.get("Retry-After"),
    });
  }

  try {
    return await response.json();
  } catch {
    throw new TestOrdersApiError("El servicio TEST devolvió una respuesta no válida.", {
      status: response.status,
    });
  }
}

function validateFixtureList(payload) {
  if (!payload || !Array.isArray(payload.items) || !payload.items.every((item) => (
    item && typeof item.id === "string" && typeof item.slug === "string" && typeof item.name === "string"
  ))) {
    throw new TestOrdersApiError("El catálogo TEST devolvió datos no válidos.");
  }
  return payload.items;
}

function validateOrder(payload) {
  if (
    !payload || typeof payload !== "object" || typeof payload.id !== "string" ||
    payload.status !== "RECEIVED" || !Array.isArray(payload.items) ||
    typeof payload.created_at !== "string" || typeof payload.updated_at !== "string" ||
    typeof payload.message !== "string"
  ) {
    throw new TestOrdersApiError("El servicio TEST devolvió una solicitud no válida.");
  }
  return payload;
}

function validateOrderList(payload) {
  if (
    !payload || !Array.isArray(payload.items) || !Number.isInteger(payload.limit) ||
    !(payload.next_cursor === null || typeof payload.next_cursor === "string")
  ) {
    throw new TestOrdersApiError("El servicio TEST devolvió una lista no válida.");
  }
  return { ...payload, items: payload.items.map(validateOrder) };
}

export function listTestOrderFixtures({ signal } = {}) {
  return request("/api/orders/fixtures", { signal }).then(validateFixtureList);
}

export function createTestOrder(payload, { csrfToken, idempotencyKey, signal } = {}) {
  return request("/api/orders", {
    method: "POST",
    body: payload,
    csrfToken,
    idempotencyKey,
    signal,
  }).then(validateOrder);
}

export function listTestOrders({ cursor, limit = 10, signal } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  return request(`/api/orders?${params}`, { signal }).then(validateOrderList);
}

export function getTestOrder(orderId, { signal } = {}) {
  if (!/^[0-9a-f]{24}$/i.test(orderId || "")) {
    throw new TestOrdersApiError("La solicitud indicada no es válida.", { status: 404 });
  }
  return request(`/api/orders/${encodeURIComponent(orderId)}`, { signal }).then(validateOrder);
}

export function getTestOrderErrorMessage(error, operation = "read") {
  if (!(error instanceof TestOrdersApiError)) {
    return "No pudimos completar la solicitud TEST. Inténtalo de nuevo.";
  }
  if (!error.status) return "No pudimos conectar con FastAPI TEST. Comprueba el servicio e inténtalo de nuevo.";
  if (error.status === 401) return "Tu sesión no está activa. Inicia sesión para continuar.";
  if (error.status === 403) return "No se pudo validar tu sesión u origen. Actualiza la sesión e inténtalo de nuevo.";
  if (error.status === 404) return operation === "detail" ? "No se encontró esa solicitud en tu cuenta." : "El laboratorio TEST no está disponible.";
  if (error.status === 409) return "La clave de este intento ya se usó con datos distintos. Cambia los datos para crear un nuevo intento.";
  if (error.status === 413) return "La solicitud excede el tamaño permitido.";
  if (error.status === 422) return "Revisa los productos, cantidades e instrucciones.";
  if (error.status === 503) return "La base o el servicio TEST no está disponible temporalmente. No se confirmó ningún resultado.";
  return "La solicitud TEST no pudo completarse. Inténtalo más tarde.";
}
