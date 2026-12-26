"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { AdminCatalogApiError, createAdminProductDraft, getAdminActiveCategories, getAdminCatalogErrorMessage, getAdminCatalogPage, getAdminProductDrafts, updateAdminProductDraft } from "@/lib/admin-catalog-api";
import { ADMIN_CATALOG_LOGIN_PATH, getAdminCatalogAccess } from "@/lib/admin-catalog-ui";

const PAGE_SIZE = 20;
const initialState = { status: "loading", data: null, error: null };

function availabilityLabel(value) {
  if (value === "available") return "Disponible (demo)";
  if (value === "unavailable") return "No disponible (demo)";
  return "Requiere cotización (demo)";
}

export default function AdminCatalogDashboard() {
  const { user, csrfToken, status, sessionError, refresh } = useAuth();
  const userId = user?.id;
  const [resource, setResource] = useState("products");
  const [page, setPage] = useState(1);
  const [requestState, setRequestState] = useState(initialState);
  const [retry, setRetry] = useState(0);
  const [draftState, setDraftState] = useState({ status: "loading", data: null, error: null });
  const [draftRetry, setDraftRetry] = useState(0);
  const [draftForm, setDraftForm] = useState({ name: "", description: "", category_id: "" });
  const [editingDraftId, setEditingDraftId] = useState(null);
  const [editingOriginalCategoryId, setEditingOriginalCategoryId] = useState("");
  const [draftSubmitting, setDraftSubmitting] = useState(false);
  const [draftSuccess, setDraftSuccess] = useState(false);
  const [draftError, setDraftError] = useState(null);
  const [categoriesState, setCategoriesState] = useState({ status: "loading", items: [], error: null });
  const [categoriesRetry, setCategoriesRetry] = useState(0);
  const access = getAdminCatalogAccess(status, user);
  const isAdmin = access === "allowed";

  useEffect(() => {
    if (status !== "authenticated" || sessionError || !userId || !isAdmin || resource === "drafts") return undefined;

    const controller = new AbortController();
    let current = true;
    getAdminCatalogPage(resource, { page, pageSize: PAGE_SIZE, signal: controller.signal })
      .then((data) => {
        if (current) setRequestState({ status: "success", data, error: null, ownerId: userId, resource, page, retry });
      })
      .catch((error) => {
        if (!current || error?.name === "AbortError") return;
        setRequestState({ status: "error", data: null, error, ownerId: userId, resource, page, retry });
      });

    return () => {
      current = false;
      controller.abort();
    };
  }, [isAdmin, page, resource, retry, sessionError, status, userId]);

  useEffect(() => {
    if (status !== "authenticated" || sessionError || !userId || !isAdmin || resource !== "drafts") return undefined;
    const controller = new AbortController();
    let current = true;
    getAdminProductDrafts({ signal: controller.signal })
      .then((data) => { if (current) setDraftState({ status: "success", data, error: null, ownerId: userId, retry: draftRetry }); })
      .catch((error) => { if (current && error?.name !== "AbortError") setDraftState({ status: "error", data: null, error, ownerId: userId, retry: draftRetry }); });
    return () => { current = false; controller.abort(); };
  }, [draftRetry, isAdmin, resource, sessionError, status, userId]);

  useEffect(() => {
    if (status !== "authenticated" || sessionError || !userId || !isAdmin || resource !== "drafts") return undefined;
    const controller = new AbortController();
    let current = true;
    getAdminActiveCategories({ signal: controller.signal })
      .then((items) => { if (current) setCategoriesState({ status: "success", items, error: null, ownerId: userId, retry: categoriesRetry }); })
      .catch((error) => { if (current && error?.name !== "AbortError") setCategoriesState({ status: "error", items: [], error, ownerId: userId, retry: categoriesRetry }); });
    return () => { current = false; controller.abort(); };
  }, [categoriesRetry, isAdmin, resource, sessionError, status, userId]);

  const chooseResource = useCallback((nextResource) => {
    if (nextResource === resource) return;
    setResource(nextResource);
    setPage(1);
    if (nextResource === "drafts") {
      setDraftState({ status: "loading", data: null, error: null, ownerId: userId, retry: draftRetry });
      setCategoriesState({ status: "loading", items: [], error: null, ownerId: userId, retry: categoriesRetry });
    }
  }, [categoriesRetry, draftRetry, resource, userId]);

  const retryDrafts = useCallback(() => {
    const nextRetry = draftRetry + 1;
    setDraftState({ status: "loading", data: null, error: null, ownerId: userId, retry: nextRetry });
    setDraftRetry(nextRetry);
  }, [draftRetry, userId]);

  const retryCategories = useCallback(() => {
    const nextRetry = categoriesRetry + 1;
    setCategoriesState({ status: "loading", items: [], error: null, ownerId: userId, retry: nextRetry });
    setCategoriesRetry(nextRetry);
  }, [categoriesRetry, userId]);

  if (status === "loading" || (status === "authenticated" && sessionError)) {
    return (
      <section className="page-shell py-12" aria-labelledby="admin-title">
        <h1 id="admin-title" className="font-serif text-3xl font-semibold text-brand-ink">Catálogo administrativo</h1>
        <p className="mt-4" role="status">{sessionError ? "No pudimos confirmar la sesión." : "Verificando la sesión…"}</p>
        {sessionError && <button className="mt-3 text-link underline" onClick={() => refresh().catch(() => {})} type="button">Reintentar verificación</button>}
      </section>
    );
  }

  if (status === "indeterminate") {
    return (
      <section className="page-shell py-12" aria-labelledby="admin-title">
        <h1 id="admin-title" className="font-serif text-3xl font-semibold text-brand-ink">Catálogo administrativo</h1>
        <p className="mt-4" role="alert">No se pudo verificar tu sesión; el contenido privado permanece oculto.</p>
        <button className="mt-3 text-link underline" onClick={() => refresh().catch(() => {})} type="button">Reintentar</button>
      </section>
    );
  }

  if (status === "anonymous" || !user) {
    return (
      <section className="page-shell py-12" aria-labelledby="admin-title">
        <h1 id="admin-title" className="font-serif text-3xl font-semibold text-brand-ink">Catálogo administrativo</h1>
        <p className="mt-4">Inicia sesión con una cuenta autorizada para consultar esta vista.</p>
        <Link className="button-primary mt-5 inline-flex" href={ADMIN_CATALOG_LOGIN_PATH}>Iniciar sesión</Link>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="page-shell py-12" aria-labelledby="admin-title">
        <h1 id="admin-title" className="font-serif text-3xl font-semibold text-brand-ink">Catálogo administrativo</h1>
        <p className="mt-4 rounded-2xl border border-amber-900/20 bg-amber-50 p-4 text-amber-950" role="alert">Esta cuenta no tiene permiso para ver el catálogo administrativo.</p>
        <Link className="mt-5 inline-flex font-semibold text-link underline" href="/">Volver al inicio</Link>
      </section>
    );
  }

  const requestMatchesView = requestState.ownerId === userId && requestState.resource === resource && requestState.page === page && requestState.retry === retry;
  const viewStatus = requestMatchesView ? requestState.status : "loading";
  const data = requestMatchesView ? requestState.data : null;
  const canGoNext = data ? data.page * data.page_size < data.total : false;
  const errorStatus = requestState.error instanceof AdminCatalogApiError ? requestState.error.status : null;
  const draftsMatch = draftState.ownerId === userId && draftState.retry === draftRetry;
  const draftsStatus = draftsMatch ? draftState.status : "loading";
  const drafts = draftsMatch ? draftState.data : null;
  const categoriesMatch = categoriesState.ownerId === userId && categoriesState.retry === categoriesRetry;
  const categoriesStatus = categoriesMatch ? categoriesState.status : "loading";
  const activeCategories = categoriesMatch ? categoriesState.items : [];

  function beginDraftEdit(draft) {
    setEditingDraftId(draft.id);
    const categoryId = draft.category_id || "";
    setEditingOriginalCategoryId(categoryId);
    setDraftForm({ name: draft.name, description: draft.description, category_id: categoryId });
    setDraftError(null);
    setDraftSuccess(false);
  }

  function cancelDraftEdit() {
    setEditingDraftId(null);
    setEditingOriginalCategoryId("");
    setDraftForm({ name: "", description: "", category_id: "" });
    setDraftError(null);
    setDraftSuccess(false);
  }

  async function submitDraft(event) {
    event.preventDefault();
    setDraftSuccess(false);
    setDraftError(null);
    const name = draftForm.name.trim();
    const description = draftForm.description.trim();
    if (name.length < 3 || name.length > 120) {
      setDraftError("El nombre debe tener entre 3 y 120 caracteres.");
      return;
    }
    if (description.length > 1000) {
      setDraftError("La descripción no puede superar 1000 caracteres.");
      return;
    }
    setDraftSubmitting(true);
    try {
      if (editingDraftId) {
        const update = { name, description };
        if (draftForm.category_id !== editingOriginalCategoryId) update.category_id = draftForm.category_id || null;
        await updateAdminProductDraft(editingDraftId, update, csrfToken);
      } else {
        await createAdminProductDraft({ name, description, category_id: draftForm.category_id || null }, csrfToken);
      }
      const wasEditing = Boolean(editingDraftId);
      setEditingDraftId(null);
      setEditingOriginalCategoryId("");
      setDraftForm({ name: "", description: "", category_id: "" });
      setDraftSuccess(wasEditing ? "updated" : true);
      retryDrafts();
    } catch (error) {
      setDraftError(error instanceof AdminCatalogApiError ? getAdminCatalogErrorMessage(error) : "No fue posible guardar el borrador. Conservamos el contenido del formulario.");
    } finally {
      setDraftSubmitting(false);
    }
  }

  return (
    <main className="page-shell min-h-[65vh] py-10 sm:py-14" id="contenido">
      <header className="mb-7">
        <p className="eyebrow">Administración · catálogo y borradores privados</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl">Catálogo</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-brand-ink/75">Consulta productos y categorías, y crea borradores privados. Los borradores no se publican ni alteran el catálogo público.</p>
      </header>

      <aside className="mb-6 rounded-2xl border border-amber-900/20 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-950 sm:px-5" role="note">
        <strong className="block">Datos demostrativos</strong>
        <span>El contenido de este catálogo es sintético y no representa ofertas comerciales ni disponibilidad real.</span>
      </aside>

      <div className="mb-5 flex flex-wrap gap-3" aria-label="Sección del catálogo">
        <button aria-pressed={resource === "products"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "products" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("products")} type="button">Productos</button>
        <button aria-pressed={resource === "categories"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "categories" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("categories")} type="button">Categorías</button>
        <button aria-pressed={resource === "drafts"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "drafts" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("drafts")} type="button">Borradores</button>
      </div>

      {resource === "drafts" ? (
        <section aria-label="Borradores privados" aria-live="polite" aria-busy={draftsStatus === "loading"}>
          <form className="mb-8 grid gap-4 rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm" onSubmit={submitDraft}>
            <h2 className="font-serif text-2xl font-semibold text-brand-ink">{editingDraftId ? "Editar borrador privado" : "Crear borrador privado"}</h2>
            <label className="grid gap-1 text-sm font-semibold">Nombre
              <input className="min-h-11 rounded-xl border border-brand-ink/20 px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink" name="name" autoComplete="off" required minLength={3} maxLength={120} value={draftForm.name} onChange={(event) => setDraftForm((form) => ({ ...form, name: event.target.value }))} disabled={draftSubmitting} />
            </label>
            <label className="grid gap-1 text-sm font-semibold">Descripción
              <textarea className="min-h-24 rounded-xl border border-brand-ink/20 px-3 py-2 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink" name="description" maxLength={1000} value={draftForm.description} onChange={(event) => setDraftForm((form) => ({ ...form, description: event.target.value }))} disabled={draftSubmitting} />
            </label>
            <label className="grid gap-1 text-sm font-semibold">Categoría (opcional)
              <select className="min-h-11 rounded-xl border border-brand-ink/20 bg-white px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink" name="category_id" value={draftForm.category_id} onChange={(event) => setDraftForm((form) => ({ ...form, category_id: event.target.value }))} disabled={categoriesStatus !== "success" || draftSubmitting}>
                <option value="">Sin categoría</option>
                {draftForm.category_id && !activeCategories.some((category) => category.id === draftForm.category_id) && <option value={draftForm.category_id}>Categoría actual no disponible</option>}
                {activeCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            {categoriesStatus === "loading" && <p className="text-sm" role="status">Cargando categorías demo activas…</p>}
            {categoriesStatus === "error" && <div className="text-sm text-rose-900" role="alert"><p>{getAdminCatalogErrorMessage(categoriesState.error)}</p><button className="mt-1 underline" onClick={retryCategories} type="button">Reintentar categorías</button></div>}
            {draftError && <p className="text-sm text-rose-900" role="alert">{draftError}</p>}
            {draftSuccess === "updated" && <p className="text-sm text-emerald-900" role="status">Borrador actualizado.</p>}
            {draftSuccess === true && <p className="text-sm text-emerald-900" role="status">Borrador guardado. Aún no está publicado.</p>}
            <div className="flex flex-wrap gap-3">
              <button className="button-primary min-h-11 justify-self-start disabled:opacity-50" disabled={draftSubmitting || (categoriesStatus !== "success" && (editingDraftId ? draftForm.category_id !== editingOriginalCategoryId : Boolean(draftForm.category_id)))} type="submit">{draftSubmitting ? "Guardando…" : editingDraftId ? "Guardar cambios" : "Guardar borrador"}</button>
              {editingDraftId && <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold" disabled={draftSubmitting} onClick={cancelDraftEdit} type="button">Cancelar</button>}
            </div>
          </form>
          {draftsStatus === "loading" && <p className="rounded-2xl bg-white p-5" role="status">Cargando borradores…</p>}
          {draftsStatus === "error" && <div className="rounded-2xl border border-rose-900/15 bg-rose-50 p-5" role="alert"><p>{getAdminCatalogErrorMessage(draftsMatch ? draftState.error : null)}</p><button className="mt-3 underline" onClick={retryDrafts} type="button">Reintentar</button></div>}
          {draftsStatus === "success" && drafts && (drafts.items.length === 0 ? <p className="rounded-2xl border border-dashed border-brand-ink/20 bg-white/70 px-5 py-10 text-center">Todavía no hay borradores privados.</p> : <>
            <p className="mb-4 font-semibold">{drafts.total} borradores privados (máximo 100 mostrados)</p>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{drafts.items.map((draft) => <li className="rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm" key={draft.id}><h3 className="font-serif text-xl font-semibold">{draft.name}</h3><p className="mt-2 whitespace-pre-wrap text-sm">{draft.description || "Sin descripción"}</p><p className="mt-3 text-xs text-brand-ink/65">{draft.category_id ? `Categoría: ${activeCategories.find((category) => category.id === draft.category_id)?.name || "No disponible"}` : "Sin categoría"} · Borrador · No publicado</p><button className="mt-4 min-h-10 rounded-full border border-brand-ink/20 px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink disabled:opacity-50" type="button" disabled={draftSubmitting} onClick={() => beginDraftEdit(draft)}>Editar</button></li>)}</ul>
          </>)}
        </section>
      ) : (

      <section aria-label={resource === "products" ? "Productos" : "Categorías"} aria-live="polite" aria-busy={viewStatus === "loading"}>
        {viewStatus === "loading" && <p className="rounded-2xl bg-white p-5 text-brand-ink/75" role="status">Cargando {resource === "products" ? "productos" : "categorías"}…</p>}
        {viewStatus === "error" && (
          <div className="rounded-2xl border border-rose-900/15 bg-rose-50 p-5 text-rose-950" role="alert">
            <p>{getAdminCatalogErrorMessage(requestMatchesView ? requestState.error : null)}</p>
            {errorStatus === 401 && <Link className="mt-3 inline-flex font-semibold underline" href={ADMIN_CATALOG_LOGIN_PATH}>Iniciar sesión</Link>}
            {errorStatus === 403 && <p className="mt-2 text-sm">El servicio rechazó la consulta; no se muestran datos privados.</p>}
            <button className="mt-3 block min-h-11 rounded-full border border-current px-4 font-semibold" onClick={() => setRetry((value) => value + 1)} type="button">Reintentar</button>
          </div>
        )}
        {viewStatus === "success" && data && (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="font-semibold text-brand-ink">{data.total} {resource === "products" ? "productos" : "categorías"} demostrativos en total</p>
              <p className="text-sm text-brand-ink/70">Página {data.page} · {data.page_size} por página</p>
            </div>
            {data.items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-brand-ink/20 bg-white/70 px-5 py-10 text-center text-brand-ink/75">No hay {resource === "products" ? "productos" : "categorías"} demostrativos en esta página.</p>
            ) : resource === "products" ? (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data.items.map((product) => (
                  <li className="rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm" key={product.id}>
                    <h2 className="font-serif text-xl font-semibold text-brand-ink">{product.name}</h2>
                    <p className="mt-2 break-all text-xs text-brand-ink/65">Categoría ID: {product.category_id}</p>
                    <p className="mt-3 text-sm font-medium text-brand-ink/80">{availabilityLabel(product.availability)}</p>
                    <span className="mt-4 inline-flex rounded-full bg-brand-pink/35 px-3 py-1 text-xs font-semibold text-brand-ink">Demostrativo</span>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data.items.map((category) => (
                  <li className="rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm" key={category.id}>
                    <h2 className="font-serif text-xl font-semibold text-brand-ink">{category.name}</h2>
                    <p className="mt-3 text-sm font-medium text-brand-ink/80">{category.is_active ? "Activa (demo)" : "Inactiva (demo)"}</p>
                    <span className="mt-4 inline-flex rounded-full bg-brand-pink/35 px-3 py-1 text-xs font-semibold text-brand-ink">Demostrativa</span>
                  </li>
                ))}
              </ul>
            )}
            <nav aria-label="Paginación del catálogo" className="mt-7 flex flex-wrap items-center justify-between gap-3">
              <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold disabled:cursor-not-allowed disabled:opacity-50" disabled={data.page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} type="button">Anterior</button>
              <span className="text-sm text-brand-ink/70">Página {data.page}</span>
              <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold disabled:cursor-not-allowed disabled:opacity-50" disabled={!canGoNext} onClick={() => setPage((value) => value + 1)} type="button">Siguiente</button>
            </nav>
          </>
        )}
      </section>
      )}
    </main>
  );
}
