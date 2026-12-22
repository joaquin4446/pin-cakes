import Link from "next/link";

const availabilityLabels = {
  available: "Disponible · demostración",
  unavailable: "No disponible · demostración",
  quote_required: "Precio por cotizar · demostración",
};

const availabilityStyles = {
  available: "bg-emerald-50 text-emerald-800",
  unavailable: "bg-slate-100 text-slate-700",
  quote_required: "bg-amber-50 text-amber-900",
};

function formatDemoPrice(amount, currency) {
  if (!Number.isSafeInteger(amount) || !currency) return null;
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: amount % 100 === 0 ? 0 : 2,
  }).format(amount / 100);
}

export default function ProductCard({ product, categoryName }) {
  const price = formatDemoPrice(product.priceAmount, product.currency);

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-4xl border border-brand-ink/10 bg-white shadow-[0_16px_45px_rgba(109,64,81,0.06)] transition-transform duration-200 hover:-translate-y-1">
      <div className="relative grid aspect-4/3 place-items-center overflow-hidden bg-linear-to-br from-brand-pink/55 via-brand-cream to-brand-rose/35 p-6">
        <div aria-hidden="true" className="absolute inset-4 rounded-[1.8rem] border border-white/80" />
        <div className="relative grid h-20 w-20 place-items-center rounded-full bg-white/75 text-3xl text-brand-rose-700 shadow-sm" aria-hidden="true">
          ✿
        </div>
        <span className="absolute left-4 top-4 rounded-full border border-brand-ink/10 bg-white/90 px-3 py-1 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-brand-ink">
          Demo
        </span>
      </div>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-brand-rose-700">
          {categoryName}
        </p>
        <h2 className="mt-2 font-serif text-xl font-semibold leading-snug text-brand-ink">
          <Link className="rounded-sm underline decoration-transparent underline-offset-4 transition-colors hover:text-brand-rose-700 hover:decoration-current focus-visible:outline-2 focus-visible:outline-brand-ink" href={`/productos/${product.slug}`}>
            {product.name}
          </Link>
        </h2>
        <p className="mt-3 flex-1 text-sm leading-6 text-brand-ink/75">
          {product.description}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-brand-ink/10 pt-4">
          <p className="font-semibold text-brand-ink" aria-label={price ? `Precio demostrativo: ${price}` : "Precio demostrativo: requiere cotización"}>
            {price ? <><span aria-hidden="true">≈ </span>{price}</> : "Requiere cotización"}
          </p>
          <span className={`rounded-full px-3 py-1.5 text-[0.7rem] font-medium ${availabilityStyles[product.availability] ?? "bg-slate-100 text-slate-700"}`}>
            {availabilityLabels[product.availability] ?? "Estado demo"}
          </span>
        </div>
      </div>
    </article>
  );
}
