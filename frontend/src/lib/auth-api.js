const DEFAULT_AUTH_API_BASE_URL = "http://localhost:8000";
const TEST_AUTH_API_BASE_URL = "http://127.0.0.1:8001";

export class AuthApiError extends Error {
  constructor(message, { status = null, retryAfter = null, fieldErrors = {} } = {}) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
    this.retryAfter = retryAfter;
    this.fieldErrors = fieldErrors;
  }
}

function getAuthApiBaseUrl(path) {
  const testSession = process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true" &&
    (path === "/api/auth/me" || path === "/api/auth/logout");
  const testAuthWrite = process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true" &&
    ["/api/auth/login", "/api/auth/register"].includes(path);
  const configuredUrl = testSession
    ? process.env.NEXT_PUBLIC_PINCAKES_TEST_AUTH_API_BASE_URL || TEST_AUTH_API_BASE_URL
    : testAuthWrite
      ? process.env.NEXT_PUBLIC_PINCAKES_TEST_AUTH_API_BASE_URL || TEST_AUTH_API_BASE_URL
      : process.env.NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL || DEFAULT_AUTH_API_BASE_URL;
  if (testSession || testAuthWrite) {
    try {
      const parsed = new URL(configuredUrl);
      if (parsed.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname.toLowerCase())) {
        throw new Error("Test API must be local HTTP.");
      }
    } catch {
      throw new AuthApiError("La configuración de sesión TEST no es local.");
    }
  }
  return configuredUrl.replace(/\/+$/, "");
}

async function request(path, { method = "GET", body, csrfToken } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  if (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true" && ["/api/auth/login", "/api/auth/register"].includes(path)) {
    headers["X-PinCakes-Test-Session"] = "true";
  }
  if (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true" && (path === "/api/auth/me" || path === "/api/auth/logout")) {
    headers["X-PinCakes-Test-Session"] = "true";
  }

  let response;
  try {
    response = await fetch(`${getAuthApiBaseUrl(path)}${path}`, {
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new AuthApiError("No pudimos conectar con el servicio de cuenta.");
  }

  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      // Error bodies are intentionally not surfaced; FastAPI may return no JSON.
    }
    throw new AuthApiError("La solicitud de cuenta no pudo completarse.", {
      status: response.status,
      retryAfter: response.headers.get("Retry-After"),
      fieldErrors: response.status === 422 ? mapValidationErrors(payload?.detail) : {},
    });
  }

  if (response.status === 204) return null;
  if (response.status === 201 || response.headers.get("Content-Length") === "0") {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  try {
    return await response.json();
  } catch {
    throw new AuthApiError("El servicio de cuenta devolvió una respuesta no válida.", {
      status: response.status,
    });
  }
}

function mapValidationErrors(detail) {
  if (!Array.isArray(detail)) return {};
  const fields = {};
  for (const issue of detail) {
    const field = Array.isArray(issue?.loc) ? issue.loc.at(-1) : null;
    if (typeof field !== "string") continue;
    if (field === "email") fields.email = "Escribe un correo electrónico válido.";
    else if (field === "first_name") fields.first_name = "Escribe tu nombre (máximo 80 caracteres).";
    else if (field === "last_name") fields.last_name = "Escribe tu apellido (máximo 80 caracteres).";
    else if (field === "password") fields.password = "La contraseña debe tener entre 12 y 128 caracteres.";
    else if (field === "confirm_password") fields.confirm_password = "La confirmación no coincide con la contraseña.";
    else if (field === "body") fields.confirm_password = "Revisa que ambas contraseñas coincidan.";
  }
  return fields;
}

function readIdentity(payload) {
  if (
    !payload ||
    typeof payload !== "object" ||
    typeof payload.id !== "string" ||
    typeof payload.first_name !== "string" ||
    typeof payload.last_name !== "string" ||
    typeof payload.email !== "string" ||
    typeof payload.role !== "string" ||
    typeof payload.email_verified !== "boolean" ||
    typeof payload.is_active !== "boolean" ||
    typeof payload.csrf_token !== "string"
  ) {
    throw new AuthApiError("El servicio de cuenta devolvió una identidad no válida.");
  }

  const { csrf_token: csrfToken, ...user } = payload;
  return { user, csrfToken };
}

export async function registerCustomer(customer) {
  return request("/api/auth/register", { method: "POST", body: customer });
}

export async function loginCustomer(credentials) {
  return readIdentity(await request("/api/auth/login", { method: "POST", body: credentials }));
}

export async function getCurrentUser() {
  return readIdentity(await request("/api/auth/me"));
}

export async function logoutCustomer(csrfToken) {
  return request("/api/auth/logout", {
    method: "POST",
    csrfToken,
  });
}
