const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";

export class CatalogApiError extends Error {
  constructor(message, { status = null, cause = null } = {}) {
    super(message, { cause });
    this.name = "CatalogApiError";
    this.status = status;
  }
}

function getApiBaseUrl() {
  const configuredUrl = process.env.PINCAKES_API_BASE_URL || DEFAULT_API_BASE_URL;
  return configuredUrl.replace(/\/+$/, "");
}

async function getJson(path) {
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
  } catch (cause) {
    throw new CatalogApiError("No fue posible conectar con el catálogo.", { cause });
  }

  if (!response.ok) {
    throw new CatalogApiError("La API no pudo completar la consulta del catálogo.", {
      status: response.status,
    });
  }

  try {
    return await response.json();
  } catch (cause) {
    throw new CatalogApiError("La API devolvió una respuesta de catálogo inválida.", {
      status: response.status,
      cause,
    });
  }
}

export function normalizeCategory(category) {
  return {
    id: category.id,
    slug: category.slug,
    name: category.name,
    isActive: category.is_active,
    isDemo: category.is_demo,
  };
}

export function normalizeProduct(product) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    categoryId: product.category_id,
    priceAmount: product.price_amount,
    currency: product.currency,
    availability: product.availability,
    createdAt: product.created_at,
    popularityScore: product.popularity_score,
    image: product.image,
    isDemo: product.is_demo,
  };
}

export async function getCatalogCategories() {
  const categories = await getJson("/api/categories");
  if (!Array.isArray(categories)) {
    throw new CatalogApiError("La API devolvió categorías con un formato inválido.");
  }
  return categories.map(normalizeCategory);
}

export async function getCatalogProducts({ category, limit = 100 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (category) params.set("category", category);
  const result = await getJson(`/api/products?${params.toString()}`);
  if (!result || !Array.isArray(result.items)) {
    throw new CatalogApiError("La API devolvió productos con un formato inválido.");
  }
  return result.items.map(normalizeProduct);
}

export async function getCatalogProduct(slug) {
  const product = await getJson(`/api/products/${encodeURIComponent(slug)}`);
  if (!product || typeof product !== "object" || Array.isArray(product)) {
    throw new CatalogApiError("La API devolvió un producto con un formato inválido.");
  }
  return normalizeProduct(product);
}

export function getCatalogErrorMessage(error) {
  if (!(error instanceof CatalogApiError)) {
    return "No fue posible cargar el catálogo en este momento.";
  }
  if (error.status === 503) {
    return "El catálogo está temporalmente no disponible. Inténtalo de nuevo en unos momentos.";
  }
  if (error.status === 404) {
    return "No encontramos este producto en el catálogo.";
  }
  if (error.status !== null) {
    return "La API no pudo cargar el catálogo. Inténtalo de nuevo más tarde.";
  }
  if (error.cause) {
    return "No se pudo establecer conexión con la API del catálogo. Comprueba que FastAPI esté ejecutándose e inténtalo de nuevo.";
  }
  return "La API devolvió datos de catálogo no válidos. Inténtalo de nuevo más tarde.";
}