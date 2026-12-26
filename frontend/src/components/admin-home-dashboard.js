"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { AdminCatalogApiError, getAdminCatalogErrorMessage, getAdminDashboardCounts } from "@/lib/admin-catalog-api";
import { ADMIN_HOME_LOGIN_PATH, getAdminCatalogAccess } from "@/lib/admin-catalog-ui";

const loadingState = { status: "loading", counts: null, error: null, ownerId: null, retry: 0 };

export default function AdminHomeDashboard() {
  const { user, status, sessionError, refresh } = useAuth();
  const userId = user?.id || null;
  const access = getAdminCatalogAccess(status, user);
  const isAdmin = access === "allowed";
  const [retry, setRetry] = useState(0);
  const [request, setRequest] = useState(loadingState);

  useEffect(() => {
    if (status !== "authenticated" || sessionError || !userId || !isAdmin) return undefined;
    const controller = new AbortController();
    let active = true;
    getAdminDashboardCounts({ signal: controller.signal })
      .then((counts) => {
        if (active) setRequest({ status: "success", counts, error: null, ownerId: userId, retry });
      })
      .catch((error) => {
        if (active && error?.name !== "AbortError") {
          setRequest({ status: "error", counts: null, error, ownerId: userId, retry });
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [isAdmin, retry, sessionError, status, userId]);

  const requestMatchesIdentity = request.ownerId === userId && request.retry === retry;
  const requestStatus = requestMatchesIdentity ? request.status : "loading";
  const counts = requestMatchesIdentity ? request.counts : null;
  const error = requestMatchesIdentity ? request.error : null;

  function retryCounts() {
    const nextRetry = retry + 1;
    setRequest({ status: "loading", counts: null, error: null, ownerId: userId, retry: nextRetry });
    setRetry(nextRetry);
  }

  let body;
  if (status === "loading" || (status === "authenticated" && sessionError)) {
    body = (
      <div className="rounded-3xl border border-brand-ink/10 bg-white p-6" aria-live="polite">
        <p role="status">{sessionError ? "No pudimos confirmar la sesión." : "Verificando la sesión…"}</p>
        {sessionError && <button className="mt-3 font-semibold text-link underline" onClick={() => refresh().catch(() => {})} type="button">Reintentar verificación</button>}
      </div>
    );
  } else if (status === "indeterminate") {
    body = (
      <div className="rounded-3xl border border-amber-900/20 bg-amber-50 p-6 text-amber-950">
        <p role="alert">No se pudo verificar tu sesión; el contenido administrativo permanece oculto.</p>
        <button className="mt-3 font-semibold underline" onClick={() => refresh().catch(() => {})} type="button">Reintentar</button>
      </div>
    );
  } else if (access === "anonymous") {
    body = (
      <div className="rounded-3xl border border-brand-ink/10 bg-white p-6">
        <p>Inicia sesión para consultar el panel administrativo.</p>
        <Link className="button-primary mt-4 inline-flex" href={ADMIN_HOME_LOGIN_PATH}>Iniciar sesión</Link>
      </div>
    );
  } else if (!isAdmin) {
    body = (
      <div className="rounded-3xl border border-amber-900/20 bg-amber-50 p-6 text-amber-950" role="alert">
        Esta cuenta no tiene permiso para ver el panel administrativo.
      </div>
    );
  } else if (requestStatus === "loading") {
    body = <p className="rounded-3xl border border-brand-ink/10 bg-white p-6" role="status">Cargando conteos administrativos…</p>;
  } else if (requestStatus === "error") {
    const isUnauthorized = error instanceof AdminCatalogApiError && error.status === 401;
    const message = isUnauthorized
      ? "La sesión ya no está activa. Inicia sesión nuevamente para continuar."
      : getAdminCatalogErrorMessage(error);
    body = (
      <div className="rounded-3xl border border-rose-900/20 bg-rose-50 p-6 text-brand-rose-700" role="alert">
        <p>{message}</p>
        <div className="mt-4 flex flex-wrap gap-4">
          <button className="font-semibold underline" onClick={retryCounts} type="button">Reintentar conteos</button>
          {isUnauthorized && <Link className="font-semibold underline" href={ADMIN_HOME_LOGIN_PATH}>Iniciar sesión</Link>}
        </div>
      </div>
    );
  } else {
    body = (
      <div>
        <section aria-label="Conteos del catálogo demostrativo" className="grid gap-4 sm:grid-cols-3">
          {[
            { label: "Productos demostrativos", count: counts.products },
            { label: "Categorías demostrativas", count: counts.categories },
            { label: "Borradores privados", count: counts.drafts },
          ].map(({ label, count }) => (
            <article className="rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-[0_14px_40px_rgba(109,64,81,0.07)] sm:p-6" key={label}>
              <h2 className="text-sm font-semibold leading-6 text-brand-ink/75">{label}</h2>
              <p className="mt-3 font-serif text-4xl font-semibold tabular-nums text-brand-rose-700" aria-label={`${count} ${label.toLowerCase()}`}>{count}</p>
            </article>
          ))}
        </section>
        {counts.products === 0 && counts.categories === 0 && (
          <p className="mt-4 rounded-2xl border border-brand-ink/10 bg-white px-4 py-3 text-sm leading-6 text-brand-ink/75" role="status">
            El catálogo demostrativo todavía no tiene productos ni categorías.
          </p>
        )}
      </div>
    );
  }

  return (
    <main className="page-shell min-h-[65vh] py-10 sm:py-14" id="contenido">
      <header className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Administración · resumen</p>
          <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl">Panel de administración</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-brand-ink/75">Resumen del catálogo demostrativo y acceso a su gestión privada.</p>
        </div>
        <Link className="button-primary inline-flex w-fit" href="/admin/catalogo">Abrir catálogo administrativo</Link>
      </header>

      <p className="mb-6 rounded-2xl border border-amber-900/15 bg-brand-cream px-4 py-3 text-sm leading-6 text-brand-ink" role="note">
        Entorno demostrativo: estas cifras describen registros de demostración y borradores privados, no ventas ni actividad comercial.
      </p>
      {body}
    </main>
  );
}
