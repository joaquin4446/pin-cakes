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

export async function getAdminDashboardCounts({ signal } = {}) {
  const [products, categories, drafts] = await Promise.all([
    getAdminCatalogPage("products", { page: 1, pageSize: 1, signal }),
    getAdminCatalogPage("categories", { page: 1, pageSize: 1, signal }),
    getAdminProductDrafts({ page: 1, pageSize: 1, signal }),
  ]);
  return {
    products: products.total,
    categories: categories.total,
    drafts: drafts.total,
  };
}

export async function getAdminActiveCategories({ signal } = {}) {
  const pageSize = 100;
  const firstPage = await getAdminCatalogPage("categories", { page: 1, pageSize, signal });
  const pages = [firstPage];
  const pageCount = Math.ceil(firstPage.total / pageSize);
  for (let page = 2; page <= pageCount; page += 1) {
    pages.push(await getAdminCatalogPage("categories", { page, pageSize, signal }));
  }
  const items = pages.flatMap((page) => page.items).filter((category) => category.is_active);
  if (items.length > firstPage.total || pages.some((page) => page.total !== firstPage.total)) {
    throw new AdminCatalogApiError("El servicio devolvió categorías inconsistentes.", { kind: "invalid-payload" });
  }
  return items;
}

function validateDraft(item) {
  if (
    !isRecord(item) || typeof item.id !== "string" || !item.id ||
    typeof item.name !== "string" || typeof item.description !== "string" ||
    !(item.category_id === null || typeof item.category_id === "string") ||
    !(item.category_draft_id === undefined || item.category_draft_id === null || typeof item.category_draft_id === "string") ||
    !(item.subcategory_draft_id === undefined || item.subcategory_draft_id === null || typeof item.subcategory_draft_id === "string") ||
    !(item.aliases === undefined || (Array.isArray(item.aliases) && item.aliases.every((alias) => typeof alias === "string"))) ||
    !(item.option_groups === undefined || (Array.isArray(item.option_groups) && item.option_groups.every((group) => isRecord(group) && typeof group.name === "string" && Array.isArray(group.options) && group.options.every((option) => typeof option === "string")))) ||
    (item.category_id != null && item.category_draft_id != null) ||
    item.status !== "draft" || typeof item.created_at !== "string" || typeof item.updated_at !== "string"
  ) {
    throw new AdminCatalogApiError("El servicio devolvió un borrador no válido.", { kind: "invalid-payload" });
  }
  return { ...item, category_draft_id: item.category_draft_id ?? null, subcategory_draft_id: item.subcategory_draft_id ?? null, aliases: item.aliases ?? [], option_groups: item.option_groups ?? [], source_id: item.source_id ?? null };
}

export async function getAdminDraftHierarchy({ signal } = {}) {
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/admin/catalog/draft-hierarchy`, {
      method: "GET", headers: { Accept: "application/json" }, credentials: "include", cache: "no-store", signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new AdminCatalogApiError("No se pudo conectar con el servicio de catálogo.", { kind: "network" });
  }
  if (!response.ok) throw makeHttpError(response.status);
  let payload;
  try { payload = await response.json(); } catch {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { status: response.status, kind: "invalid-payload" });
  }
  const hasOnlyKeys = (value, keys) => Object.keys(value).every((key) => keys.includes(key));
  const validPresentations = (item) => Array.isArray(item.presentations) && item.presentations.every((presentation) => {
    if (!isRecord(presentation)) return false;
    if (presentation.type === "round") return hasOnlyKeys(presentation, ["type", "diameter_cm", "portions_min", "portions_max"]) && Number.isInteger(presentation.diameter_cm) && presentation.diameter_cm > 0 && Number.isInteger(presentation.portions_min) && presentation.portions_min > 0 && Number.isInteger(presentation.portions_max) && presentation.portions_max >= presentation.portions_min;
    if (presentation.type === "special") return hasOnlyKeys(presentation, ["type", "name", "portions_min", "portions_max"]) && typeof presentation.name === "string" && presentation.name.length > 0 && Number.isInteger(presentation.portions_min) && presentation.portions_min > 0 && Number.isInteger(presentation.portions_max) && presentation.portions_max >= presentation.portions_min;
    if (presentation.type === "units") return hasOnlyKeys(presentation, ["type", "quantity_units"]) && Number.isInteger(presentation.quantity_units) && presentation.quantity_units > 0;
    if (presentation.type === "weight") return hasOnlyKeys(presentation, ["type", "weight_grams"]) && Number.isInteger(presentation.weight_grams) && presentation.weight_grams > 0;
    return false;
  });
  const validProducts = (items) => Array.isArray(items) && items.every((item) => isRecord(item) && typeof item.id === "string" && typeof item.name === "string" && item.status === "draft" && typeof item.description === "string" && (item.source_id === null || typeof item.source_id === "string") && (item.editorial_description_draft === null || typeof item.editorial_description_draft === "string") && Array.isArray(item.aliases) && item.aliases.every((value) => typeof value === "string") && Array.isArray(item.option_groups) && item.option_groups.every((group) => isRecord(group) && typeof group.name === "string" && Array.isArray(group.options) && group.options.every((value) => typeof value === "string")) && validPresentations(item) && typeof item.portion_counts_are_estimates === "boolean" && (item.portion_notice === null || typeof item.portion_notice === "string") && (item.special_dimensions_status === null || item.special_dimensions_status === "pending"));
  if (!Array.isArray(payload) || !payload.every((category) => isRecord(category) && typeof category.id === "string" && typeof category.name === "string" && category.status === "draft" && Array.isArray(category.subcategories) && category.subcategories.every((subcategory) => isRecord(subcategory) && typeof subcategory.id === "string" && typeof subcategory.name === "string" && subcategory.status === "draft" && validProducts(subcategory.products)) && validProducts(category.products))) {
    throw new AdminCatalogApiError("El servicio devolvió una jerarquía privada no válida.", { kind: "invalid-payload" });
  }
  return payload;
}

export async function updateAdminEditorialDescription(draftId, description, csrfToken, { signal } = {}) {
  if (typeof draftId !== "string" || !draftId || !(description === null || (typeof description === "string" && description.length <= 1000))) {
    throw new TypeError("Descripción preliminar no válida.");
  }
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/admin/catalog/drafts/${encodeURIComponent(draftId)}/editorial-description`, {
      method: "PATCH",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": csrfToken || "" },
      credentials: "include", cache: "no-store", body: JSON.stringify({ editorial_description_draft: description }), signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new AdminCatalogApiError("No se pudo conectar con el servicio de catálogo.", { kind: "network" });
  }
  if (!response.ok) throw makeHttpError(response.status);
  let result;
  try { result = await response.json(); } catch {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { status: response.status, kind: "invalid-payload" });
  }
  if (!isRecord(result) || result.id !== draftId || result.editorial_description_draft !== description) {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { status: response.status, kind: "invalid-payload" });
  }
  return result;
}

const PRIMARY_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PRIMARY_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function primaryPhotoPath(sourceId, suffix = "") {
  if (typeof sourceId !== "string" || !sourceId) throw new TypeError("Identificador de producto no válido.");
  return `/api/admin/catalog/approved-products/${encodeURIComponent(sourceId)}/primary-photo${suffix}`;
}

function validatePrimaryPhotoMetadata(payload, sourceId) {
  if (!isRecord(payload) || payload.source_id !== sourceId || !PRIMARY_PHOTO_TYPES.has(payload.content_type) ||
    !Number.isInteger(payload.byte_length) || payload.byte_length < 1 || payload.byte_length > PRIMARY_PHOTO_MAX_BYTES ||
    !Number.isInteger(payload.width) || payload.width < 1 || !Number.isInteger(payload.height) || payload.height < 1 ||
    typeof payload.updated_at !== "string" || Number.isNaN(Date.parse(payload.updated_at)) || Object.keys(payload).some((key) => !["source_id", "content_type", "byte_length", "width", "height", "updated_at"].includes(key))) {
    throw new AdminCatalogApiError("El servicio devolvió metadatos de foto no válidos.", { kind: "invalid-payload" });
  }
  return payload;
}

async function primaryPhotoRequest(sourceId, suffix = "", options = {}) {
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}${primaryPhotoPath(sourceId, suffix)}`, {
      method: options.method || "GET",
      headers: {
        Accept: options.binary ? "image/jpeg, image/png, image/webp" : "application/json",
        ...(options.file ? { "Content-Type": options.file.type } : {}),
        ...(options.method === "PUT" || options.method === "DELETE" ? { "X-CSRF-Token": options.csrfToken || "" } : {}),
      },
      credentials: "include",
      cache: "no-store",
      ...(options.file ? { body: options.file } : {}),
      signal: options.signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new AdminCatalogApiError("No se pudo conectar con el servicio de fotos privadas.", { kind: "network" });
  }
  if (options.allowMissing && response.status === 404) return null;
  if (!response.ok) throw makeHttpError(response.status);
  if (options.noContent) {
    if (response.status !== 204) throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { kind: "invalid-payload" });
    return;
  }
  if (options.binary) {
    const blob = await response.blob();
    if (!PRIMARY_PHOTO_TYPES.has(blob.type) || blob.size < 1 || blob.size > PRIMARY_PHOTO_MAX_BYTES) {
      throw new AdminCatalogApiError("El servicio devolvió una imagen no válida.", { kind: "invalid-payload" });
    }
    return blob;
  }
  let payload;
  try { payload = await response.json(); } catch {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { status: response.status, kind: "invalid-payload" });
  }
  return validatePrimaryPhotoMetadata(payload, sourceId);
}

export async function getAdminPrimaryPhoto(sourceId, { signal } = {}) {
  return primaryPhotoRequest(sourceId, "", { allowMissing: true, signal });
}

export async function getAdminPrimaryPhotoBlob(sourceId, { signal } = {}) {
  return primaryPhotoRequest(sourceId, "/content", { binary: true, signal });
}

export async function uploadAdminPrimaryPhoto(sourceId, file, csrfToken, { signal } = {}) {
  if (!(file instanceof Blob) || file.size < 1 || file.size > PRIMARY_PHOTO_MAX_BYTES || !PRIMARY_PHOTO_TYPES.has(file.type)) {
    throw new TypeError("Selecciona una imagen JPEG, PNG o WebP de hasta 5 MiB.");
  }
  return primaryPhotoRequest(sourceId, "", { method: "PUT", file, csrfToken, signal });
}

export async function deleteAdminPrimaryPhoto(sourceId, csrfToken, { signal } = {}) {
  return primaryPhotoRequest(sourceId, "", { method: "DELETE", csrfToken, noContent: true, signal });
}

function validateCategoryDraft(item) {
  if (
    !isRecord(item) || typeof item.id !== "string" || !item.id ||
    typeof item.name !== "string" || !item.name || typeof item.description !== "string" ||
    item.status !== "draft" || typeof item.created_at !== "string" || Number.isNaN(Date.parse(item.created_at)) ||
    typeof item.updated_at !== "string" || Number.isNaN(Date.parse(item.updated_at)) ||
    Object.keys(item).some((key) => !["id", "name", "description", "status", "created_at", "updated_at"].includes(key))
  ) {
    throw new AdminCatalogApiError("El servicio devolvió una categoría preliminar no válida.", { kind: "invalid-payload" });
  }
  return item;
}

async function categoryDraftRequest(path, { method = "GET", payload, csrfToken, signal } = {}) {
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/admin/catalog/category-drafts${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(payload ? { "Content-Type": "application/json" } : {}),
        ...(method === "POST" || method === "PATCH" ? { "X-CSRF-Token": csrfToken || "" } : {}),
      },
      credentials: "include",
      cache: "no-store",
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new AdminCatalogApiError("No se pudo conectar con el servicio de catálogo.", { kind: "network" });
  }
  if (!response.ok) throw makeHttpError(response.status);
  let result;
  try { result = await response.json(); } catch {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { status: response.status, kind: "invalid-payload" });
  }
  if (method === "GET") {
    if (!Array.isArray(result)) throw new AdminCatalogApiError("La lista de categorías preliminares no es válida.", { kind: "invalid-payload" });
    return result.map(validateCategoryDraft);
  }
  return validateCategoryDraft(result);
}

export async function getAdminCategoryDrafts({ signal } = {}) {
  return categoryDraftRequest("", { signal });
}

export async function createAdminCategoryDraft(draft, csrfToken) {
  if (!isRecord(draft) || Object.keys(draft).some((key) => !["name", "description"].includes(key)) ||
    typeof draft.name !== "string" || typeof draft.description !== "string") {
    throw new TypeError("Categoría preliminar no válida.");
  }
  return categoryDraftRequest("", { method: "POST", payload: draft, csrfToken });
}

export async function updateAdminCategoryDraft(draftId, updates, csrfToken) {
  if (typeof draftId !== "string" || !draftId || !isRecord(updates) || !Object.keys(updates).length ||
    Object.keys(updates).some((key) => !["name", "description"].includes(key)) ||
    ("name" in updates && typeof updates.name !== "string") ||
    ("description" in updates && typeof updates.description !== "string")) {
    throw new TypeError("Actualización de categoría preliminar no válida.");
  }
  return categoryDraftRequest(`/${encodeURIComponent(draftId)}`, { method: "PATCH", payload: updates, csrfToken });
}

export async function getAdminProductDrafts({ page = 1, pageSize = 20, search = "", signal } = {}) {
  const normalizedSearch = typeof search === "string" ? search.trim() : "";
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100 || normalizedSearch.length > 80) {
    throw new TypeError("Parámetros de borradores no válidos.");
  }
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  if (normalizedSearch) params.set("search", normalizedSearch);
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/admin/catalog/drafts?${params}`, {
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
  if (!response.ok) throw makeHttpError(response.status);
  let payload;
  try { payload = await response.json(); } catch {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { status: response.status, kind: "invalid-payload" });
  }
  if (!isRecord(payload) || !Array.isArray(payload.items) || !Number.isInteger(payload.total) || payload.total < payload.items.length ||
    !Number.isInteger(payload.page) || payload.page !== page || !Number.isInteger(payload.page_size) || payload.page_size !== pageSize || payload.page_size > 100 ||
    payload.items.length > payload.page_size || payload.page * payload.page_size > payload.total + payload.page_size) {
    throw new AdminCatalogApiError("El servicio devolvió una lista de borradores no válida.", { kind: "invalid-payload" });
  }
  return { ...payload, items: payload.items.map(validateDraft) };
}

export async function createAdminProductDraft(draft, csrfToken) {
  if (!isRecord(draft) || Object.keys(draft).some((key) => !["name", "description", "category_id", "category_draft_id"].includes(key)) ||
    typeof draft.name !== "string" || typeof draft.description !== "string" ||
    ("category_id" in draft && !(draft.category_id === null || typeof draft.category_id === "string")) ||
    ("category_draft_id" in draft && !(draft.category_draft_id === null || typeof draft.category_draft_id === "string")) ||
    (draft.category_id != null && draft.category_draft_id != null)) {
    throw new TypeError("Borrador no válido.");
  }
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/admin/catalog/drafts`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": csrfToken || "" },
      credentials: "include",
      cache: "no-store",
      body: JSON.stringify(draft),
    });
  } catch {
    throw new AdminCatalogApiError("No se pudo conectar con el servicio de catálogo.", { kind: "network" });
  }
  if (!response.ok) throw makeHttpError(response.status);
  let payload;
  try { payload = await response.json(); } catch {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { status: response.status, kind: "invalid-payload" });
  }
  return validateDraft(payload);
}

export async function updateAdminProductDraft(draftId, updates, csrfToken) {
  if (typeof draftId !== "string" || !draftId || !isRecord(updates) ||
    Object.keys(updates).some((key) => !["name", "description", "category_id", "category_draft_id"].includes(key)) ||
    !Object.keys(updates).length ||
    ("name" in updates && typeof updates.name !== "string") ||
    ("description" in updates && typeof updates.description !== "string") ||
    ("category_id" in updates && !(updates.category_id === null || typeof updates.category_id === "string")) ||
    ("category_draft_id" in updates && !(updates.category_draft_id === null || typeof updates.category_draft_id === "string")) ||
    (updates.category_id != null && updates.category_draft_id != null)) {
    throw new TypeError("Actualización de borrador no válida.");
  }
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/admin/catalog/drafts/${encodeURIComponent(draftId)}`, {
      method: "PATCH",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": csrfToken || "" },
      credentials: "include",
      cache: "no-store",
      body: JSON.stringify(updates),
    });
  } catch {
    throw new AdminCatalogApiError("No se pudo conectar con el servicio de catálogo.", { kind: "network" });
  }
  if (!response.ok) throw makeHttpError(response.status);
  let payload;
  try { payload = await response.json(); } catch {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", { status: response.status, kind: "invalid-payload" });
  }
  return validateDraft(payload);
}

export async function deleteAdminProductDraft(draftId, csrfToken) {
  if (typeof draftId !== "string" || !draftId) throw new TypeError("Identificador de borrador no válido.");
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/admin/catalog/drafts/${encodeURIComponent(draftId)}`, {
      method: "DELETE",
      headers: { Accept: "application/json", "X-CSRF-Token": csrfToken || "" },
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new AdminCatalogApiError("No se pudo conectar con el servicio de catálogo.", { kind: "network" });
  }
  if (!response.ok) throw makeHttpError(response.status);
  if (response.status !== 204) {
    throw new AdminCatalogApiError("El servicio devolvió una respuesta no válida.", {
      status: response.status,
      kind: "invalid-payload",
    });
  }
}

function makeHttpError(status) {
  const kind = status === 401 ? "unauthorized" : status === 403 ? "forbidden" : status === 409 ? "conflict" : status === 422 ? "invalid-request" : status === 503 ? "unavailable" : "http";
  return new AdminCatalogApiError("No fue posible completar la solicitud de catálogo.", { status, kind });
}

export function getAdminCatalogErrorMessage(error) {
  if (!(error instanceof AdminCatalogApiError)) return "No fue posible cargar el catálogo administrativo.";
  if (error.kind === "unauthorized") return "La sesión ya no está activa. Inicia sesión nuevamente para continuar.";
  if (error.kind === "forbidden") return "Esta cuenta no tiene permiso para completar esta operación administrativa.";
  if (error.kind === "conflict") return "Ya existe una categoría preliminar con ese nombre. Cambia el nombre e inténtalo de nuevo.";
  if (error.kind === "invalid-request") return "La consulta o solicitud administrativa no fue aceptada. Revisa los datos e inténtalo de nuevo.";
  if (error.kind === "unavailable") return "El servicio administrativo no está disponible temporalmente. Inténtalo de nuevo.";
  if (error.kind === "network") return "No se pudo conectar con el servicio. Comprueba la conexión e inténtalo de nuevo.";
  if (error.kind === "invalid-payload") return "El servicio devolvió datos no válidos. Inténtalo de nuevo más tarde.";
  return "No fue posible completar la operación administrativa. Inténtalo de nuevo.";
}
