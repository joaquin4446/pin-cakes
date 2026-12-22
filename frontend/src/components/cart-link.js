"use client";

import Link from "next/link";
import { useCart } from "@/context/cart-context";

export default function CartLink({ mobile = false }) {
  const { unitCount } = useCart();
  return (
    <Link aria-label={`Carrito temporal, ${unitCount} ${unitCount === 1 ? "unidad" : "unidades"}`} className={mobile ? "mobile-nav-link" : "nav-link inline-flex items-center gap-2"} href="/carrito">
      Carrito <span aria-hidden="true" className="rounded-full bg-brand-rose-700 px-2 py-0.5 text-xs font-bold text-white">{unitCount}</span>
    </Link>
  );
}