const DEFAULT_AUTH_API_BASE_URL = "http://localhost:8000";

export class CustomerProfileApiError extends Error {
  constructor(message, { status = null, fieldErrors = {} } = {}) {
    super(message);
    this.name = "CustomerProfileApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function getApiBaseUrl() {
  return (process.env.NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL || DEFAULT_AUTH_API_BASE_URL)
    .replace(/\/+$/, "");
}

async function request(path, { method = "GET", phone, csrfToken, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (method === "PATCH") headers["Content-Type"] = "application/json";
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;

  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      signal,
      ...(method === "PATCH" ? { body: JSON.stringify({ phone }) } : {}),
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new CustomerProfileApiError("No pudimos conectar con el servicio de cuenta.");
  }

  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      // Nunca se exponen detalles internos de FastAPI.
    }
    throw new CustomerProfileApiError("No se pudo completar la solicitud del perfil.", {
      status: response.status,
      fieldErrors: response.status === 422 ? mapPhoneValidationError(payload?.detail) : {},
    });
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new CustomerProfileApiError("El servicio devolvió una respuesta no válida.", {
      status: response.status,
    });
  }
  return readCustomerProfile(payload);
}

function readCustomerProfile(payload) {
  if (
    !payload ||
    typeof payload !== "object" ||
    !(payload.phone === null || typeof payload.phone === "string") ||
    !isNullableTimestamp(payload.created_at) ||
    !isNullableTimestamp(payload.updated_at)
  ) {
    throw new CustomerProfileApiError("El servicio devolvió un perfil no válido.");
  }
  return {
    phone: payload.phone,
    created_at: payload.created_at,
    updated_at: payload.updated_at,
  };
}

function isNullableTimestamp(value) {
  return value === null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
}

function mapPhoneValidationError(detail) {
  if (!Array.isArray(detail)) return {};
  return detail.some((issue) => Array.isArray(issue?.loc) && issue.loc.at(-1) === "phone")
    ? { phone: "Escribe un teléfono válido con 7 a 15 dígitos (máximo 32 caracteres)." }
    : {};
}

export function getCustomerProfile({ signal } = {}) {
  return request("/api/customers/me/profile", { signal });
}

export function updateCustomerProfile(phone, csrfToken) {
  return request("/api/customers/me/profile", { method: "PATCH", phone, csrfToken });
}

export function getCustomerProfileErrorMessage(error) {
  if (!(error instanceof CustomerProfileApiError)) {
    return "No pudimos completar la solicitud. Inténtalo de nuevo.";
  }
  if (error.status === 401) return "Tu sesión ya no está activa. Inicia sesión de nuevo.";
  if (error.status === 403) return "No se pudo validar tu sesión para guardar. Vuelve a intentarlo.";
  if (error.status === 422) return "Revisa el teléfono indicado e inténtalo de nuevo.";
  if (error.status === 503) return "El servicio de cuenta no está disponible temporalmente. Inténtalo más tarde.";
  if (error.status) return "No se pudo completar la solicitud del perfil. Inténtalo más tarde.";
  return "No pudimos conectar con el servicio de cuenta. Comprueba tu conexión e inténtalo de nuevo.";
}