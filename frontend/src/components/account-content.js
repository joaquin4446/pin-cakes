"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/context/auth-context";
import { getAuthErrorMessage } from "@/lib/auth-messages";

export default function AccountContent() {
  const { user, status, sessionError, refresh } = useAuth();
  const router = useRouter();

  async function retrySessionCheck() {
    try {
      await refresh({ preserveOnError: true });
    } catch {
      // El error se mantiene en AuthProvider y se presenta en esta vista.
    }
  }

  useEffect(() => {
    if (status === "anonymous") router.replace("/iniciar-sesion");
  }, [status, router]);

  if (status === "loading" && !user) {
    return <p aria-live="polite" className="mt-6 text-brand-ink/75" role="status">Consultando tu sesión…</p>;
  }
  if (status === "loading" && user) {
    return (
      <div className="mt-6 rounded-3xl border border-amber-900/20 bg-amber-50 p-5 text-amber-950">
        <p aria-live="polite" role="status">Verificando tu sesión…</p>
        <p className="mt-2 text-sm">Estos datos son la última información confirmada y todavía no se han revalidado.</p>
      </div>
    );
  }
  if (status === "indeterminate" && !user) {
    return (
      <div className="mt-6 rounded-3xl border border-amber-900/20 bg-amber-50 p-5 text-amber-950">
        <p role="alert">No pudimos confirmar tu sesión. Tu cuenta no se considera cerrada.</p>
        <p className="mt-2 text-sm">{getAuthErrorMessage(sessionError)}</p>
        <button className="button-secondary mt-4" onClick={() => refresh().catch(() => {})} type="button">Reintentar</button>
      </div>
    );
  }
  if (status === "indeterminate" && user) {
    return (
      <div className="mt-6 rounded-3xl border border-amber-900/20 bg-amber-50 p-5 text-amber-950">
        <p role="alert">No pudimos verificar tu sesión. Estos datos son la última información confirmada y podrían estar desactualizados.</p>
        <p className="mt-2 text-sm">{getAuthErrorMessage(sessionError)}</p>
        <button className="button-secondary mt-4" onClick={retrySessionCheck} type="button">Reintentar</button>
      </div>
    );
  }
  if (!user) {
    return <p aria-live="polite" className="mt-6 text-brand-ink/75" role="status">Redirigiendo a iniciar sesión…</p>;
  }

  return (
    <section aria-labelledby="account-heading" className="mt-7 rounded-3xl border border-brand-ink/10 bg-white/90 p-5 shadow-[0_16px_45px_rgba(109,64,81,0.06)] sm:p-8">
      <h2 className="font-serif text-2xl font-semibold text-brand-ink" id="account-heading">Tus datos</h2>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-brand-ink/65">Nombre</dt><dd className="mt-1 wrap-break-word text-brand-ink">{user.first_name} {user.last_name}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-brand-ink/65">Correo electrónico</dt><dd className="mt-1 break-all text-brand-ink">{user.email}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-wide text-brand-ink/65">Correo verificado</dt><dd className="mt-1 text-brand-ink">{user.email_verified ? "Sí" : "No"}</dd></div>
      </dl>
      <p className="mt-6 rounded-2xl bg-brand-cream px-4 py-3 text-sm leading-6 text-brand-ink/80">Esta vista solo muestra la sesión y los datos básicos de tu cuenta. Los pedidos aún no están disponibles.</p>
      <Link className="button-secondary mt-5" href="/productos">Explorar productos</Link>
    </section>
  );
}
