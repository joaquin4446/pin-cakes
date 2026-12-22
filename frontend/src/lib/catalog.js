export const DEFAULT_SORT = "popularity";
export const SORT_OPTIONS = ["popularity", "price-asc", "price-desc", "newest"];

export function normalizeSearch(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("es");
}

function compareStableId(a, b) {
  return String(a.id).localeCompare(String(b.id), "en");
}

function comparePopularity(a, b) {
  const scoreA = Number.isFinite(a.popularityScore) ? a.popularityScore : -Infinity;
  const scoreB = Number.isFinite(b.popularityScore) ? b.popularityScore : -Infinity;
  return scoreB - scoreA || compareStableId(a, b);
}

function comparePrice(a, b, direction) {
  const hasPriceA = Number.isFinite(a.priceAmount);
  const hasPriceB = Number.isFinite(b.priceAmount);
  if (hasPriceA !== hasPriceB) return hasPriceA ? -1 : 1;
  if (!hasPriceA) return compareStableId(a, b);
  return (a.priceAmount - b.priceAmount) * direction || compareStableId(a, b);
}

function compareNewest(a, b) {
  const timeA = Date.parse(a.createdAt);
  const timeB = Date.parse(b.createdAt);
  const validA = Number.isFinite(timeA) ? timeA : -Infinity;
  const validB = Number.isFinite(timeB) ? timeB : -Infinity;
  return validB - validA || compareStableId(a, b);
}

export function filterAndSortProducts(products, { category = "all", search = "", sort = DEFAULT_SORT } = {}) {
  const normalizedSearch = normalizeSearch(search);
  const selectedSort = SORT_OPTIONS.includes(sort) ? sort : DEFAULT_SORT;

  const filtered = products.filter((product) => {
    const matchesCategory = category === "all" || product.categoryId === category;
    if (!matchesCategory) return false;
    if (!normalizedSearch) return true;
    const searchableText = normalizeSearch(`${product.name ?? ""} ${product.description ?? ""}`);
    return searchableText.includes(normalizedSearch);
  });

  const comparators = {
    popularity: comparePopularity,
    "price-asc": (a, b) => comparePrice(a, b, 1),
    "price-desc": (a, b) => comparePrice(a, b, -1),
    newest: compareNewest,
  };

  return filtered.toSorted(comparators[selectedSort]);
}

export function getProductBySlug(products, slug) {
  if (typeof slug !== "string" || !slug.trim()) return null;
  return products.find((product) => product.slug === slug) ?? null;
}

export function resolveCatalogState(searchParams, categories) {
  const get = (key) => searchParams.get(key) ?? "";
  const categoryValue = get("categoria");
  const searchValue = get("buscar");
  const sortValue = get("orden");
  const validCategory = categoryValue === "all"
    || categories.some((category) => category.id === categoryValue || category.slug === categoryValue);
  const category = validCategory
    ? categories.find((item) => item.id === categoryValue || item.slug === categoryValue)?.id ?? "all"
    : "all";
  const sort = SORT_OPTIONS.includes(sortValue) ? sortValue : DEFAULT_SORT;
  return {
    category,
    search: searchValue.trim().replace(/\s+/g, " "),
    sort,
  };
}
