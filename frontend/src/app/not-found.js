import Link from "next/link";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="page-shell grid min-h-[60vh] place-items-center py-16 text-center" id="contenido">
      <div className="max-w-xl">
        <p className="eyebrow">404 · Página no encontrada</p>
        <h1 className="mt-4 font-serif text-4xl font-semibold text-brand-ink">No encontramos ese producto</h1>
        <p className="mt-4 text-base leading-7 text-brand-ink/75">Es posible que el enlace haya cambiado o que el producto no esté en este catálogo de demostración.</p>
        <Link className="button-primary mt-7" href="/productos">Volver al catálogo</Link>
      </div>
    </main>
    <SiteFooter />
    </>
  );
}
