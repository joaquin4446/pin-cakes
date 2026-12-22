import Link from "next/link";
import ProductCard from "@/components/product-card";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import CatalogControls from "@/components/catalog-controls";
import { filterAndSortProducts, resolveCatalogState } from "@/lib/catalog";
import { getCatalogCategories, getCatalogErrorMessage, getCatalogProducts } from "@/lib/catalog-api";

export const metadata = {
  title: "Nuestros productos | Pin Cakes",
  description:
    "Explora una demostración interactiva del catálogo de Pin Cakes. Productos, categorías, precios y disponibilidad son datos ficticios.",
  robots: { index: false, follow: false },
};

export default async function ProductsPage({ searchParams }) {
  const params = await searchParams;
  let categories = [];
  let products = [];
  let catalogError = null;
  try {
    [categories, products] = await Promise.all([
      getCatalogCategories(),
      getCatalogProducts(),
    ]);
  } catch (error) {
    catalogError = getCatalogErrorMessage(error);
  }
  const state = resolveCatalogState(new URLSearchParams(params), categories);
  const visibleProducts = catalogError ? [] : filterAndSortProducts(products, state);
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));

  return (
    <>
      <SiteHeader />
      <main className="page-shell py-10 sm:py-14" id="contenido">
        <nav aria-label="Ruta de navegación" className="text-sm text-brand-ink/70">
          <Link className="rounded-sm underline decoration-brand-rose-700/40 underline-offset-4 hover:text-brand-rose-700" href="/">
            Inicio
          </Link>
          <span aria-hidden="true" className="px-2">/</span>
          <span aria-current="page" className="font-medium text-brand-ink">Productos</span>
        </nav>

        <header className="mt-8 max-w-3xl">
          <p className="eyebrow">Colección de demostración</p>
          <h1 className="section-title mt-4">Nuestros productos</h1>
          <p className="section-copy mt-5">
            Explora cómo funcionará el catálogo de Pin Cakes. Esta muestra usa
            datos completamente ficticios y no representa ofertas comerciales.
          </p>
        </header>

        <aside aria-label="Aviso sobre el catálogo de demostración" className="mt-8 rounded-3xl border border-amber-900/15 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-950 sm:px-6">
          <strong>Catálogo de demostración.</strong> Todos los nombres, categorías,
          precios, popularidad y disponibilidad de esta API son demostrativos. Los importes no
          constituyen ofertas comerciales. Las imágenes se sustituyeron por
          ilustraciones neutras; la página no vende ni recibe pedidos.
        </aside>

        <div className="mt-8 md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:items-start md:gap-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
          <CatalogControls categories={categories} state={state} />

        <section aria-labelledby="results-title" className="mt-10 min-w-0 md:mt-0">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-brand-ink/10 pb-4">
            <h2 className="font-serif text-2xl font-semibold text-brand-ink" id="results-title">
              Resultados
            </h2>
            <p aria-live="polite" aria-atomic="true" className="text-sm font-medium text-brand-ink/75" data-testid="result-count">
              {visibleProducts.length} {visibleProducts.length === 1 ? "producto" : "productos"}
            </p>
          </div>

          {catalogError ? (
            <div aria-live="polite" className="rounded-4xl border border-amber-900/20 bg-amber-50 px-6 py-10 text-center text-amber-950" role="alert">
              <h3 className="font-serif text-2xl font-semibold">No se pudo cargar el catálogo</h3>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-6">{catalogError}</p>
            </div>
          ) : visibleProducts.length > 0 ? (
            <ul className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visibleProducts.map((product) => (
                <li key={product.id}>
                  <ProductCard product={product} categoryName={categoryNames.get(product.categoryId) ?? "Categoría demo"} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-4xl border border-dashed border-brand-ink/20 bg-white/70 px-6 py-14 text-center" role="status">
              <span aria-hidden="true" className="text-4xl text-brand-rose-700">⌕</span>
              <h3 className="mt-4 font-serif text-2xl font-semibold text-brand-ink">No encontramos coincidencias</h3>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-brand-ink/75">
                Prueba otra búsqueda, elige una categoría diferente o limpia los filtros para volver a ver los productos de demostración.
              </p>
              <Link className="button-secondary mt-6" href="/productos">
                Limpiar filtros
              </Link>
            </div>
          )}
        </section>
        </div>

        <div className="mt-14 border-t border-brand-ink/10 pt-8">
          <Link className="text-link" href="/">
            <span aria-hidden="true">←</span> Volver al inicio
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
