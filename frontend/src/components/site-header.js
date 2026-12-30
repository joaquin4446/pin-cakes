import Image from "next/image";
import Link from "next/link";
import { navigationLinks } from "./navigation";
import CartLink from "@/components/cart-link";
import AuthNavigation from "@/components/auth-navigation";

const TEST_LABORATORY = process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-brand-ink/10 bg-brand-cream/95 backdrop-blur-md">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <div className="page-shell flex min-h-20 items-center justify-between gap-6">
        <Link
          aria-label="Pin Cakes — ir al inicio"
          className="flex shrink-0 items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-ink"
          href={TEST_LABORATORY ? "/laboratorio/solicitudes" : "/#inicio"}
        >
          <Image
            alt=""
            className="h-12 w-12 object-contain"
            height={512}
            priority
            src="/brand/pincakes-logo.png"
            width={512}
          />
          <span className="font-serif text-xl font-semibold tracking-tight text-brand-ink">
            Pin Cakes
          </span>
        </Link>

        <nav aria-label="Navegación principal" className="hidden lg:block">
          <ul className="flex items-center gap-5 lg:gap-7">
            {!TEST_LABORATORY && navigationLinks.map(({ href, label }) => (
              <li key={href}>
                <a className="nav-link" href={href}>
                  {label}
                </a>
              </li>
            ))}
            {!TEST_LABORATORY && <li><CartLink />
            </li>}
            {!TEST_LABORATORY && <AuthNavigation />}
          </ul>
        </nav>

        <details className="group relative lg:hidden">
          <summary
            aria-label="Abrir menú de navegación"
            className="menu-toggle"
          >
            <span
              aria-hidden="true"
              className="relative flex h-4 w-5 flex-col justify-center gap-1.5 group-open:gap-0"
            >
              <span className="h-0.5 w-5 rounded bg-brand-ink" />
              <span className="h-0.5 w-5 rounded bg-brand-ink" />
              <span className="h-0.5 w-5 rounded bg-brand-ink" />
            </span>
          </summary>
          <nav
            aria-label="Navegación móvil"
            className="absolute right-0 top-14 hidden w-64 rounded-3xl border border-brand-ink/10 bg-white p-3 shadow-[0_20px_50px_rgba(109,64,81,0.15)] group-open:block"
          >
            <ul className="grid gap-1">
              {!TEST_LABORATORY && navigationLinks.map(({ href, label }) => (
                <li key={href}>
                  <a className="mobile-nav-link" href={href}>
                    {label}
                  </a>
                </li>
              ))}
              {!TEST_LABORATORY && <li><CartLink mobile /></li>}
              {!TEST_LABORATORY && <AuthNavigation mobile />}
            </ul>
          </nav>
        </details>
      </div>
    </header>
  );
}
