export const APPROVED_EDITORIAL_PRODUCT_IDS = new Set([
  "product-imperial", "product-tres-leches", "product-quesitorta",
  "product-brazo-gitano", "product-torta-de-parchita", "product-vainilla",
  "product-chocolate", "product-marmoleada", "product-red-velvet",
  "product-torta-de-pina", "product-torta-de-limon", "product-galletas-new-york",
  "product-pasta-seca", "product-quesillo", "product-tartaleta-de-frutas",
  "product-gelatina-mosaico", "product-gelatina-arcoiris", "product-gelatina-sencilla",
]);

export function flattenApprovedEditorialProducts(categories) {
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

export function filterEditorialProducts(products, { category = "all", status = "all", search = "" } = {}) {
  const query = search.trim().toLocaleLowerCase();
  return products.filter((product) => {
    const hasDescription = typeof product.editorial_description_draft === "string" && product.editorial_description_draft.trim().length > 0;
    return (category === "all" || product.categoryName === category)
      && (status === "all" || (status === "with-description" ? hasDescription : !hasDescription))
      && (!query || product.name.toLocaleLowerCase().includes(query));
  });
}

export function summarizeEditorialProgress(products) {
  const withDescription = products.filter((product) => typeof product.editorial_description_draft === "string" && product.editorial_description_draft.trim().length > 0).length;
  return { total: products.length, withDescription, pending: products.length - withDescription };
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
