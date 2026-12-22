"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { demoProducts } from "@/data/demo-catalog";
import { MAX_QUANTITY } from "@/lib/customization";
import { useCart } from "@/context/cart-context";

function formatPrice(amount, currency = "MXN") {
  if (amount == null) return "Precio por confirmar";
  return new Intl.NumberFormat("es-MX", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount / 100);
}

function CartReferencePreview({ file }) {
  const imageRef = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = imageRef.current;
    image.src = url;
    return () => {
      URL.revokeObjectURL(url);
      image.removeAttribute("src");
    };
  }, [file]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={`Referencia ${file.name}`} className="h-20 w-24 rounded-xl border border-brand-ink/10 bg-white object-contain" ref={imageRef} />
  );
}

function CartReferenceImages({ files, itemId }) {
  if (!files.length) return null;
  return <ul aria-label={`Imágenes de referencia de la línea ${itemId}`} className="mt-4 flex flex-wrap gap-3">{files.map((file, index) => <li key={`${itemId}-${index}`}><CartReferencePreview file={file} /></li>)}</ul>;
}

export default function CartPageContent() {
  const { items, unitCount, summary, updateQuantity, removeItem, clear } = useCart();

  function confirmClear() {
    if (window.confirm("¿Vaciar toda la selección temporal del carrito?")) clear();
  }

  if (!items.length) {
    return (
      <section aria-labelledby="cart-empty-title" className="mt-8 rounded-4xl border border-dashed border-brand-ink/20 bg-white/80 px-6 py-14 text-center">
        <span aria-hidden="true" className="text-5xl text-brand-rose-700">♡</span>
        <h2 className="mt-4 font-serif text-2xl font-semibold text-brand-ink" id="cart-empty-title">Tu carrito está vacío</h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-brand-ink/75">Explora el catálogo de demostración y añade productos con distintas personalizaciones.</p>
        <Link className="button-primary mt-6" href="/productos">Explorar productos</Link>
      </section>
    );
  }

  return (
    <div className="mt-8 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-label={`${items.length} líneas y ${unitCount} unidades`} className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="text-sm font-semibold text-brand-ink">{items.length} {items.length === 1 ? "producto personalizado" : "productos personalizados"} · {unitCount} {unitCount === 1 ? "unidad" : "unidades"}</p>
          <button className="button-secondary min-h-10 px-4 py-2 text-sm" onClick={confirmClear} type="button">Vaciar carrito</button>
        </div>
        <ul className="grid gap-4">
          {items.map((item, index) => {
            const product = demoProducts.find(({ id }) => id === item.productId);
            if (!product) return null;
            const quantityId = `cart-quantity-${item.itemId}`;
            return (
              <li className="rounded-3xl border border-brand-ink/10 bg-white/85 p-5 shadow-[0_10px_30px_rgba(109,64,81,0.05)] sm:p-6" key={item.itemId}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-rose-700">Línea {index + 1}</p>
                    <h2 className="mt-1 font-serif text-xl font-semibold text-brand-ink">{product.name}</h2>
                    <p className="mt-2 font-semibold text-brand-ink">{formatPrice(product.priceAmount, product.currency)}</p>
                  </div>
                  <button aria-label={`Eliminar ${product.name} del carrito`} className="button-secondary min-h-10 px-3 py-2 text-sm" onClick={() => removeItem(item.itemId)} type="button">Eliminar</button>
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <label className="text-sm font-semibold text-brand-ink" htmlFor={quantityId}>Cantidad</label>
                  <input aria-label={`Cantidad de ${product.name}`} className="min-h-11 w-24 rounded-xl border border-brand-ink/20 bg-white px-3 text-center text-sm font-semibold text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-ink" id={quantityId} max={MAX_QUANTITY} min="1" onChange={(event) => { if (event.target.value !== "") updateQuantity(item.itemId, event.target.value); }} type="number" value={item.quantity} />
                  <span className="text-sm text-brand-ink/70">Importe referencial: {formatPrice(product.priceAmount == null ? null : product.priceAmount * item.quantity, product.currency)}</span>
                </div>
                {item.specialInstructions ? <div className="mt-4 rounded-2xl bg-brand-cream/70 p-4"><h3 className="text-sm font-semibold text-brand-ink">Indicaciones</h3><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-brand-ink/80">{item.specialInstructions}</p></div> : <p className="mt-4 text-sm text-brand-ink/70">Sin indicaciones especiales.</p>}
                <CartReferenceImages files={item.referenceFiles} itemId={item.itemId} />
              </li>
            );
          })}
        </ul>
        <Link className="mt-6 inline-flex text-link" href="/productos">← Seguir explorando productos</Link>
      </section>

      <aside aria-labelledby="cart-summary-title" className="rounded-3xl border border-brand-ink/10 bg-brand-pink/25 p-5 sm:p-6 lg:sticky lg:top-28">
        <h2 className="font-serif text-xl font-semibold text-brand-ink" id="cart-summary-title">Resumen de demostración</h2>
        <dl className="mt-5 space-y-3 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-brand-ink/75">Unidades</dt><dd className="font-semibold text-brand-ink">{summary.unitCount}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-brand-ink/75">Subtotal con precio de muestra</dt><dd className="font-semibold text-brand-ink">{formatPrice(summary.subtotalAmount)}</dd></div>
          {summary.quoteLineCount ? <div className="flex justify-between gap-4"><dt className="text-brand-ink/75">Líneas por cotizar</dt><dd className="font-semibold text-brand-ink">{summary.quoteLineCount}</dd></div> : null}
        </dl>
        <p className="mt-5 border-t border-brand-ink/10 pt-4 text-xs leading-5 text-brand-ink/75">El subtotal solo suma líneas con precio numérico ficticio. Los productos por cotizar no se incluyen. No hay impuestos, envío ni pago.</p>
        <p className="mt-4 rounded-2xl bg-white/75 px-4 py-3 text-sm font-semibold leading-5 text-brand-ink" role="note">Esta es una vista previa local, no una compra ni un pedido.</p>
      </aside>
    </div>
  );
}