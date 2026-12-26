import Link from "next/link";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import CartPageContent from "@/components/cart-page-content";
import { notFound } from "next/navigation";

const TEST_LABORATORY = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true";

export const metadata = {
  title: "Carrito temporal | Pin Cakes",
  description: "Vista previa temporal de productos personalizados de demostración.",
  robots: { index: false, follow: false },
};

export default function CartPage() {
  if (TEST_LABORATORY) notFound();
  return (
    <>
      <SiteHeader />
      <main className="page-shell py-10 sm:py-14" id="contenido">
        <nav aria-label="Ruta de navegación" className="text-sm text-brand-ink/70">
          <Link className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand-ink" href="/productos">Productos</Link>
          <span aria-hidden="true" className="px-2">/</span>
          <span aria-current="page" className="font-medium text-brand-ink">Carrito temporal</span>
        </nav>
        <header className="mt-8">
          <p className="eyebrow">Vista previa · no es una compra</p>
          <h1 className="mt-3 font-serif text-3xl font-semibold text-brand-ink sm:text-4xl">Tu carrito temporal</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-brand-ink/75">La selección existe solo en memoria mientras navegas. No se guarda, no se envía y no crea pedidos.</p>
        </header>
        <CartPageContent />
      </main>
      <SiteFooter />
    </>
  );
}
