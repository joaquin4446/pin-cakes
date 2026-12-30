export const APPROVED_EDITORIAL_PRODUCT_IDS = new Set([
  "product-imperial", "product-tres-leches", "product-quesitorta",
  "product-brazo-gitano", "product-torta-de-parchita", "product-vainilla",
  "product-chocolate", "product-marmoleada", "product-red-velvet",
  "product-torta-de-pina", "product-torta-de-limon", "product-galletas-new-york",
  "product-pasta-seca", "product-quesillo", "product-tartaleta-de-frutas",
  "product-gelatina-mosaico", "product-gelatina-arcoiris", "product-gelatina-sencilla",
]);

export const APPROVED_EDITORIAL_PRODUCT_TOTAL = APPROVED_EDITORIAL_PRODUCT_IDS.size;

function collectApprovedEditorialProducts(categories) {
  return categories.flatMap((category) => {
    const direct = category.products.map((product) => ({ ...product, categoryName: category.name, subcategoryName: null }));
    const nested = category.subcategories.flatMap((subcategory) => subcategory.products.map((product) => ({
      ...product,
      categoryName: category.name,
      subcategoryName: subcategory.name,
    })));
    return [...direct, ...nested];
  }).filter((product) => APPROVED_EDITORIAL_PRODUCT_IDS.has(product.source_id));
}

export function inspectApprovedEditorialCatalog(categories) {
  const approvedProducts = collectApprovedEditorialProducts(categories);
  const occurrences = new Map();
  approvedProducts.forEach((product) => occurrences.set(product.source_id, (occurrences.get(product.source_id) || 0) + 1));
  const missingIds = [...APPROVED_EDITORIAL_PRODUCT_IDS].filter((sourceId) => !occurrences.has(sourceId));
  const duplicateIds = [...occurrences].filter(([, count]) => count > 1).map(([sourceId]) => sourceId);
  const seen = new Set();
  const products = approvedProducts.filter((product) => {
    if (seen.has(product.source_id)) return false;
    seen.add(product.source_id);
    return true;
  }).map((product) => ({ ...product, integrityAmbiguous: occurrences.get(product.source_id) > 1 }));

  return {
    products,
    integrity: {
      isComplete: missingIds.length === 0 && duplicateIds.length === 0 && products.length === APPROVED_EDITORIAL_PRODUCT_TOTAL,
      expectedTotal: APPROVED_EDITORIAL_PRODUCT_TOTAL,
      observedUniqueTotal: products.length,
      missingIds,
      duplicateIds,
    },
  };
}

export function flattenApprovedEditorialProducts(categories) {
  return inspectApprovedEditorialCatalog(categories).products;
}

export function normalizeEditorialDescription(value) {
  if (typeof value !== "string") return null;
  return value.trim() || null;
}

export function normalizeEditorialSearch(value) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
}

export function hasUnsavedEditorialChanges(formValue, persistedValue) {
  return normalizeEditorialDescription(formValue) !== normalizeEditorialDescription(persistedValue);
}

export function canDiscardEditorialChanges(formValue, persistedValue, confirmDiscard) {
  return !hasUnsavedEditorialChanges(formValue, persistedValue) || confirmDiscard();
}

export function resolveEditorialProductSelection({ currentProductId, requestedProductId, formValue, persistedValue, confirmDiscard }) {
  if (currentProductId === requestedProductId) return { changed: false, productId: currentProductId };
  if (!canDiscardEditorialChanges(formValue, persistedValue, confirmDiscard)) return { changed: false, productId: currentProductId };
  return { changed: true, productId: requestedProductId };
}

export function getEditorialSaveValue(formValue, persistedValue) {
  const value = normalizeEditorialDescription(formValue);
  return { changed: value !== normalizeEditorialDescription(persistedValue), value };
}

export async function persistEditorialDescriptionIfChanged({ formValue, persistedValue, persist }) {
  const save = getEditorialSaveValue(formValue, persistedValue);
  if (!save.changed) return { changed: false, result: null };
  return { changed: true, result: await persist(save.value) };
}

function hasEditorialDescription(product) {
  return normalizeEditorialDescription(product.editorial_description_draft) !== null;
}

export function filterEditorialProducts(products, { category = "all", status = "all", search = "" } = {}) {
  const query = normalizeEditorialSearch(search);
  return products.filter((product) => {
    const hasDescription = hasEditorialDescription(product);
    return (category === "all" || product.categoryName === category)
      && (status === "all" || (status === "with-description" ? hasDescription : !hasDescription))
      && (!query || normalizeEditorialSearch(product.name).includes(query));
  });
}

export function summarizeEditorialProgress(products) {
  const uniqueProducts = [...new Map(products.map((product, index) => [product.source_id ?? product.id ?? `unidentified-${index}`, product])).values()];
  const withDescription = uniqueProducts.filter(hasEditorialDescription).length;
  return { total: uniqueProducts.length, withDescription, drafted: withDescription, pending: uniqueProducts.length - withDescription };
}

export function updateEditorialProduct(categories, productId, description) {
  return categories.map((category) => ({
    ...category,
    products: category.products.map((product) => product.id === productId ? { ...product, editorial_description_draft: description } : product),
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
      products: subcategory.products.map((product) => product.id === productId ? { ...product, editorial_description_draft: description } : product),
    })),
  }));
}

export function isCurrentEditorialRequest({ controller, ownerId, currentOwnerId, request, currentRequest, selectedProductId }) {
  return !controller.signal.aborted
    && ownerId === currentOwnerId
    && request === currentRequest
    && selectedProductId === request.productId;
}
