const DEFAULT_ADMIN_API_BASE_URL = "http://localhost:8000";

export class AdminCatalogApiError extends Error {
  constructor(message, { status = null, kind = "unknown" } = {}) {
    super(message);
    this.name = "AdminCatalogApiError";
    this.status = status;
    this.kind = kind;
  }
}

function getApiBaseUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL || DEFAULT_ADMIN_API_BASE_URL;
  return configuredUrl.replace(/\/+$/, "");
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validatePage(payload, resource) {
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !Number.isInteger(payload.total) || payload.total < 0 ||
    !Number.isInteger(payload.page) || payload.page < 1 ||
    !Number.isInteger(payload.page_size) || payload.page_size < 1 || payload.page_size > 100 ||
    payload.items.length > payload.page_size ||
    payload.page * payload.page_size > payload.total + payload.page_size
  ) {
    throw new AdminCatalogApiError("El servicio devolvió un formato de catálogo no válido.", { kind: "invalid-payload" });
  }

  for (const item of payload.items) {
    if (!isRecord(item) || typeof item.id !== "string" || !item.id || typeof item.name !== "string" || !item.name || item.is_demo !== true) {
      throw new AdminCatalogApiError("El servicio devolvió un formato de catálogo no válido.", { kind: "invalid-payload" });
    }
    if (resource === "products" && (
      typeof item.category_id !== "string" ||
      !["available", "unavailable", "quote_required"].includes(item.availability)
    )) {
      throw new AdminCatalogApiError("El servicio devolvió un formato de catálogo no válido.", { kind: "invalid-payload" });
    }
    if (resource === "categories" && typeof item.is_active !== "boolean") {
      throw new AdminCatalogApiError("El servicio devolvió un formato de catálogo no válido.", { kind: "invalid-payload" });
    }
  }
  return payload;
}

export async function getAdminCatalogPage(resource, { page = 1, pageSize = 20, signal } = {}) {
  if (!["products", "categories"].includes(resource)) {
    throw new TypeError("Recurso de catálogo no válido.");
  }
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/admin/catalog/${resource}?${params}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      credentials: "include",
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new AdminCatalogApiError("No se pudo conectar con el servicio de catálogo.", { kind: "network" });
  }

  if (!response.ok) {
    const kind = response.status === 401 ? "unauthorized"
      : response.status === 403 ? "forbidden"
        : response.status === 422 ? "invalid-request"
          : response.status === 503 ? "unavailable" : "http";
    throw new AdminCatalogApiError("No fue posible consultar el catálogo administrativo.", {
      status: response.status,
      kind,
    });
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", {
      status: response.status,
      kind: "invalid-payload",
    });
  }
  return validatePage(payload, resource);
}

export function getAdminCatalogErrorMessage(error) {
  if (!(error instanceof AdminCatalogApiError)) return "No fue posible cargar el catálogo administrativo.";
  if (error.kind === "unauthorized") return "La sesión ya no está activa. Inicia sesión nuevamente para continuar.";
  if (error.kind === "forbidden") return "Esta cuenta no tiene permiso para consultar el catálogo administrativo.";
  if (error.kind === "invalid-request") return "La consulta no fue aceptada. Revisa la página solicitada e inténtalo de nuevo.";
  if (error.kind === "unavailable") return "El catálogo administrativo no está disponible temporalmente. Inténtalo de nuevo.";
  if (error.kind === "network") return "No se pudo conectar con el servicio. Comprueba la conexión e inténtalo de nuevo.";
  if (error.kind === "invalid-payload") return "El servicio devolvió datos no válidos. Inténtalo de nuevo más tarde.";
  return "No fue posible consultar el catálogo administrativo. Inténtalo de nuevo.";
}
