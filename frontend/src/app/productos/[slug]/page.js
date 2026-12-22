import Link from "next/link";
import Image from "next/image";
import ProductCustomizationForm from "@/components/product-customization-form";
import { notFound } from "next/navigation";
import { CatalogApiError, getCatalogCategories, getCatalogErrorMessage, getCatalogProduct } from "@/lib/catalog-api";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";

const siteName = "Pin Cakes";
const availabilityLabels = {
  available: "Disponible · demo",
  unavailable: "No disponible · demo",
  quote_required: "Sujeto a cotización · demo",
};

async function loadProduct(slug) {
  try {
    return { product: await getCatalogProduct(slug), error: null, notFound: false };
  } catch (error) {
    if (error instanceof CatalogApiError && error.status === 404) {
      return { product: null, error: null, notFound: true };
    }
    return { product: null, error: getCatalogErrorMessage(error), notFound: false };
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { product, notFound: missing } = await loadProduct(slug);
  if (missing) {
    return {
      title: "Producto no encontrado | Pin Cakes",
      robots: { index: false, follow: false },
    };
  }
  if (!product) {
    return {
      title: "Catálogo temporalmente no disponible | Pin Cakes",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: `${product.name} | ${siteName}`,
    description: product.description,
    robots: { index: false, follow: false },
  };
}

function formatPrice(product) {
  if (product.priceAmount == null) return "Solicita cotización";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: product.currency || "MXN",
    maximumFractionDigits: 2,
  }).format(product.priceAmount / 100);
}

export default async function ProductDetailPage({ params }) {
  const { slug } = await params;
  const { product, error, notFound: missing } = await loadProduct(slug);
  if (missing) notFound();
  let categoryName = "Categoría demo";
  if (product) {
    try {
      const categories = await getCatalogCategories();
      categoryName = categories.find(({ id }) => id === product.categoryId)?.name ?? categoryName;
    } catch {
      // A category lookup failure must not hide a successfully loaded product.
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="page-shell py-8 sm:py-12" id="contenido">
      <nav aria-label="Ruta de navegación" className="text-sm text-brand-ink/70">
        <Link className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand-ink" href="/productos">Productos</Link>
        <span aria-hidden="true" className="px-2">/</span>
        <span aria-current="page" className="font-medium text-brand-ink">{product?.name ?? "Detalle de producto"}</span>
      </nav>

      {error ? (
        <section aria-labelledby="product-error-title" className="mt-8 rounded-4xl border border-amber-900/20 bg-amber-50 px-6 py-10 text-amber-950" role="alert">
          <h1 className="font-serif text-2xl font-semibold" id="product-error-title">No se pudo cargar el producto</h1>
          <p className="mt-3 text-sm leading-6">{error}</p>
          <Link className="button-secondary mt-6" href="/productos">Volver al catálogo</Link>
        </section>
      ) : (

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(21rem,0.9fr)] lg:gap-12">
        <section aria-labelledby="product-title" className="min-w-0">
          <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-[2rem] border border-brand-ink/10 bg-gradient-to-br from-brand-pink/50 via-brand-cream to-white p-8 text-center">
            {product.image ? (
              // Demo catalog intentionally has no customer or production images.
              <Image alt={product.name} className="h-full w-full rounded-3xl object-cover" height={900} src={product.image} unoptimized width={1200} />
            ) : (
              <div>
                <span aria-hidden="true" className="text-6xl">✿</span>
                <p className="mt-3 font-serif text-xl font-semibold text-brand-ink">Imagen de demostración</p>
                <p className="mt-1 text-sm text-brand-ink/70">La fotografía del producto se añadirá próximamente.</p>
              </div>
            )}
          </div>
          <div className="mt-7">
            <p className="eyebrow">{categoryName}</p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl" id="product-title">{product.name}</h1>
            <p className="mt-4 text-base leading-7 text-brand-ink/80">{product.description}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <p className="font-serif text-2xl font-semibold text-brand-ink">{formatPrice(product)}</p>
              <span className="rounded-full bg-brand-pink/50 px-3 py-1 text-xs font-semibold text-brand-ink">{availabilityLabels[product.availability] ?? "Estado · demostración"}</span>
            </div>
          </div>
        </section>

        <div className="min-w-0">
          <aside className="mb-5 rounded-2xl border border-brand-rose-700/15 bg-brand-pink/25 px-4 py-3 text-sm leading-6 text-brand-ink" role="note">
            Catálogo de demostración: esta ficha y sus datos son ilustrativos; no se genera una compra ni un pedido real.
          </aside>
          <ProductCustomizationForm product={product} />
        </div>
      </div>
      )}
    </main>
    <SiteFooter />
    </>
  );
}
