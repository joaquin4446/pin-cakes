import Image from "next/image";
import Link from "next/link";
import { navigationLinks } from "./navigation";

export default function SiteFooter() {
  return (
    <footer className="border-t border-brand-ink/10 bg-white/70">
      <div className="page-shell grid gap-10 py-12 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <Link
            aria-label="Pin Cakes — volver al inicio"
            className="inline-flex items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-ink"
            href="/#inicio"
          >
            <Image
              alt=""
              className="h-14 w-14 object-contain"
              height={512}
              src="/brand/pincakes-logo.png"
              width={512}
            />
            <span>
              <span className="block font-serif text-xl font-semibold text-brand-ink">
                Pin Cakes
              </span>
              <span className="text-xs uppercase tracking-[0.2em] text-brand-ink/65">
                Cakes &amp; Desserts
              </span>
            </span>
          </Link>
          <p className="mt-4 max-w-md text-sm leading-6 text-brand-ink/70">
            Repostería para imaginar, compartir y disfrutar. La experiencia
            digital de pedidos se encuentra en desarrollo.
          </p>
        </div>

        <nav aria-label="Navegación del pie de página">
          <ul className="flex flex-wrap gap-x-5 gap-y-3 sm:justify-end">
            {navigationLinks.map(({ href, label }) => (
              <li key={href}>
                <a className="nav-link" href={href}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <p className="border-t border-brand-ink/10 pt-5 text-xs text-brand-ink/65 sm:col-span-2">
          © {new Date().getFullYear()} Pin Cakes. Todos los derechos
          reservados.
        </p>
      </div>
    </footer>
  );
}
