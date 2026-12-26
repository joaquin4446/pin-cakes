"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/context/auth-context";
import { useCart } from "@/context/cart-context";
import { getAuthErrorMessage } from "@/lib/auth-messages";

function closeMenu(event) {
  event.currentTarget.closest("details")?.removeAttribute("open");
}

export default function AuthNavigation({ mobile = false }) {
  const { user, status, sessionError, logout, refresh } = useAuth();
  const { clear } = useCart();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const visibleError = status === "authenticated" ? error : "";
  const linkClass = mobile ? "mobile-nav-link" : "nav-link";

  async function retrySessionCheck() {
    setError("");
    try {
      await refresh({ preserveOnError: true });
    } catch (refreshError) {
      setError(getAuthErrorMessage(refreshError));
    }
  }

  async function handleLogout(event) {
    closeMenu(event);
    setBusy(true);
    setError("");
    let alreadyAnonymous = false;
    try {
      await logout({ onSessionMissing: () => { alreadyAnonymous = true; } });
      clear();
      router.push("/");
    } catch (logoutError) {
      if (alreadyAnonymous) {
        clear();
        router.push("/");
      } else {
        setError(getAuthErrorMessage(logoutError, "logout"));
      }
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading" && !user) {
    return (
      <>
        <li aria-live="polite" className={linkClass}>Consultando cuenta…</li>
        <li><Link className={linkClass} href="/iniciar-sesion" onClick={closeMenu}>Iniciar sesión</Link></li>
        <li><Link className={linkClass} href="/registro" onClick={closeMenu}>Registrarse</Link></li>
      </>
    );
  }
  if (status === "loading" && user) {
    return (
      <>
        <li aria-live="polite" className={mobile ? "grid gap-2 px-3 py-2" : "flex items-center gap-2"}>
          <span className={linkClass}>Verificando cuenta…</span>
          <button className="text-link cursor-pointer border-0 bg-transparent" onClick={retrySessionCheck} type="button">Reintentar</button>
        </li>
        <li><Link className={linkClass} href="/mi-cuenta" onClick={closeMenu}>Mi cuenta</Link></li>
        <li><button className={`${linkClass} cursor-pointer border-0 bg-transparent text-left disabled:opacity-60`} disabled={busy} onClick={handleLogout} type="button">{busy ? "Cerrando sesión…" : "Cerrar sesión"}</button></li>
      </>
    );
  }
  if (status === "authenticated" && user && sessionError) {
    return (
      <>
        <li className={mobile ? "grid gap-2 px-3 py-2" : "flex items-center gap-2"}>
          <span aria-live="polite" className="text-sm text-brand-ink/75">{getAuthErrorMessage(sessionError || error)}</span>
          <button className="text-link cursor-pointer border-0 bg-transparent" disabled={status === "loading"} onClick={retrySessionCheck} type="button">Reintentar</button>
        </li>
        <li><Link className={linkClass} href="/mi-cuenta" onClick={closeMenu}>Mi cuenta</Link></li>
        <li><button className={`${linkClass} cursor-pointer border-0 bg-transparent text-left disabled:opacity-60`} disabled={busy} onClick={handleLogout} type="button">{busy ? "Cerrando sesión…" : "Cerrar sesión"}</button></li>
      </>
    );
  }
  if (status === "indeterminate") {
    return (
      <>
        <li className={mobile ? "grid gap-2 px-3 py-2" : "flex items-center gap-2"}>
          <span className="text-sm text-brand-ink/75">{getAuthErrorMessage(sessionError)}</span>
          <button className="text-link cursor-pointer border-0 bg-transparent" onClick={() => refresh().catch(() => {})} type="button">Reintentar</button>
        </li>
        <li><Link className={linkClass} href="/iniciar-sesion" onClick={closeMenu}>Iniciar sesión</Link></li>
        <li><Link className={linkClass} href="/registro" onClick={closeMenu}>Registrarse</Link></li>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <li><Link className={linkClass} href="/iniciar-sesion" onClick={closeMenu}>Iniciar sesión</Link></li>
        <li><Link className={linkClass} href="/registro" onClick={closeMenu}>Registrarse</Link></li>
      </>
    );
  }

  return (
    <>
      {user.role?.toUpperCase() === "ADMIN" && !sessionError && <li><Link className={linkClass} href="/admin" onClick={closeMenu}>Panel de administración</Link></li>}
      <li><Link className={linkClass} href="/mi-cuenta" onClick={closeMenu}>Mi cuenta</Link></li>
      <li>
        <button
          className={`${linkClass} cursor-pointer border-0 bg-transparent text-left disabled:opacity-60`}
          disabled={busy}
          onClick={handleLogout}
          type="button"
        >
          {busy ? "Cerrando sesión…" : "Cerrar sesión"}
        </button>
        {visibleError && <p aria-live="assertive" className="max-w-56 text-xs text-brand-rose-700">{visibleError}</p>}
      </li>
    </>
  );
}
