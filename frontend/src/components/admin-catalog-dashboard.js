"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@/context/auth-context";
import OfficialCatalogPreview from "@/components/official-catalog-preview";
import { AdminCatalogApiError, createAdminCategoryDraft, createAdminProductDraft, deleteAdminPrimaryPhoto, deleteAdminProductDraft, getAdminActiveCategories, getAdminCategoryDrafts, getAdminCatalogErrorMessage, getAdminCatalogPage, getAdminDraftHierarchy, getAdminPrimaryPhoto, getAdminPrimaryPhotoBlob, getAdminProductDrafts, updateAdminCategoryDraft, updateAdminEditorialDescription, updateAdminProductDraft, uploadAdminPrimaryPhoto } from "@/lib/admin-catalog-api";
import { ADMIN_CATALOG_LOGIN_PATH, getAdminCatalogAccess } from "@/lib/admin-catalog-ui";
import { filterEditorialProducts, hasUnsavedEditorialChanges, inspectApprovedEditorialCatalog, persistEditorialDescriptionIfChanged, resolveEditorialProductSelection, summarizeEditorialProgress, updateEditorialProduct } from "@/lib/editorial-workflow";

const PAGE_SIZE = 20;
const initialState = { status: "loading", data: null, error: null };

function availabilityLabel(value) {
  if (value === "available") return "Disponible (demo)";
  if (value === "unavailable") return "No disponible (demo)";
  return "Requiere cotización (demo)";
}

function AdminPrimaryPhotoPanel({ sourceId, productName, userId, csrfToken }) {
  const [photo, setPhoto] = useState({ status: "loading", metadata: null, url: "", error: "" });
  const [selection, setSelection] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const requestRef = useRef(null);
  const selectionUrlRef = useRef("");

  function discardSelection() {
    if (selectionUrlRef.current) URL.revokeObjectURL(selectionUrlRef.current);
    selectionUrlRef.current = "";
    setSelection(null);
  }

  const load = useCallback(async (signal) => {
    const metadata = await getAdminPrimaryPhoto(sourceId, { signal });
    if (!metadata) return { metadata: null, url: "" };
    const blob = await getAdminPrimaryPhotoBlob(sourceId, { signal });
    return { metadata, blob };
  }, [sourceId]);

  useEffect(() => {
    const controller = new AbortController();
    requestRef.current = controller;
    load(controller.signal).then((result) => {
      if (!controller.signal.aborted) setPhoto({ status: "success", metadata: result.metadata, url: result.blob ? URL.createObjectURL(result.blob) : "", error: "" });
    }).catch((error) => {
      if (!controller.signal.aborted) setPhoto({ status: "error", metadata: null, url: "", error: getAdminCatalogErrorMessage(error) });
    });
    return () => {
      controller.abort();
      requestRef.current?.abort();
      if (requestRef.current === controller) requestRef.current = null;
    };
  }, [load, userId]);

  useEffect(() => () => {
    if (photo.url) URL.revokeObjectURL(photo.url);
  }, [photo.url]);

  useEffect(() => () => {
    if (selectionUrlRef.current) URL.revokeObjectURL(selectionUrlRef.current);
  }, []);

  async function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size < 1 || file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      discardSelection();
      setMessage("Selecciona una imagen JPEG, PNG o WebP de hasta 5 MiB.");
      return;
    }
    discardSelection();
    const url = URL.createObjectURL(file);
    selectionUrlRef.current = url;
    setSelection({ file, url });
    setMessage("");
  }

  async function saveSelection() {
    if (!selection || busy) return;
    const selected = selection;
    const controller = new AbortController();
    requestRef.current?.abort();
    requestRef.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const metadata = await uploadAdminPrimaryPhoto(sourceId, selected.file, csrfToken, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setPhoto({ status: "success", metadata, url: URL.createObjectURL(selected.file), error: "" });
      discardSelection();
      setMessage("Foto principal privada guardada.");
    } catch (error) {
      if (!controller.signal.aborted) setMessage(`${getAdminCatalogErrorMessage(error)} La foto guardada anteriormente se conserva si la subida no se completó.`);
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function removePhoto() {
    if (busy || !window.confirm(`¿Eliminar la foto principal privada de «${productName}»?`)) return;
    setBusy(true);
    setMessage("");
    try {
      await deleteAdminPrimaryPhoto(sourceId, csrfToken);
      setPhoto({ status: "success", metadata: null, url: "", error: "" });
      discardSelection();
      setMessage("Foto principal eliminada.");
    } catch (error) {
      setMessage(getAdminCatalogErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <section aria-labelledby="primary-photo-title" className="mt-6 rounded-2xl border border-brand-ink/10 bg-brand-cream/30 p-4">
    <h3 className="font-semibold" id="primary-photo-title">Foto principal privada</h3>
    <p className="mt-1 text-sm text-brand-ink/70">Solo administradores autenticados · JPEG, PNG o WebP · máximo 5 MiB. No se publica en el catálogo.</p>
    {photo.status === "loading" && <p className="mt-3 text-sm" role="status">Cargando foto privada…</p>}
    {photo.status === "error" && <p className="mt-3 text-sm text-rose-900" role="alert">{photo.error}</p>}
    {photo.url && <figure className="mt-3"><Image alt={`Foto principal privada guardada de ${productName}`} className="max-h-64 w-auto rounded-xl border border-brand-ink/10 object-contain" height={photo.metadata.height} src={photo.url} unoptimized width={photo.metadata.width} /><figcaption className="mt-1 text-xs text-brand-ink/70">Fotografía guardada · {photo.metadata?.width} × {photo.metadata?.height} · {Math.ceil((photo.metadata?.byte_length || 0) / 1024)} KiB</figcaption></figure>}
    {selection && <figure className="mt-3 rounded-xl border-2 border-dashed border-brand-terracotta/60 bg-white p-3"><div className="relative h-64 w-full max-w-md"><Image alt={`Vista previa local nueva de ${productName}`} className="rounded-xl object-contain" fill sizes="(max-width: 768px) 100vw, 448px" src={selection.url} unoptimized /></div><figcaption className="mt-1 break-all text-xs text-brand-ink/70">Nueva selección · {selection.file.name} · {(selection.file.size / 1024).toFixed(1)} KiB</figcaption></figure>}
    {photo.status === "success" && !photo.metadata && <p className="mt-3 text-sm">Todavía no hay foto principal.</p>}
    <div className="mt-4 flex flex-wrap gap-2">
      <label className="button-primary inline-flex min-h-10 cursor-pointer items-center px-4 text-sm">{selection ? "Elegir otra foto" : photo.metadata ? "Reemplazar foto" : "Seleccionar foto"}
        <input accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || photo.status === "loading"} onChange={choosePhoto} type="file" />
      </label>
      {selection && <><button className="min-h-10 rounded-full bg-brand-terracotta px-4 text-sm font-semibold text-white disabled:opacity-50" disabled={busy} onClick={saveSelection} type="button">{busy ? "Guardando…" : "Guardar fotografía"}</button><button className="min-h-10 rounded-full border border-brand-ink/20 px-4 text-sm font-semibold disabled:opacity-50" disabled={busy} onClick={() => { discardSelection(); setMessage(""); }} type="button">Cancelar</button></>}
      {photo.metadata && <button className="min-h-10 rounded-full border border-rose-900/30 px-4 text-sm font-semibold text-rose-900 disabled:opacity-50" disabled={busy || Boolean(selection)} onClick={removePhoto} type="button">Eliminar foto</button>}
    </div>
    {message && <p className="mt-2 text-sm" role={message.includes("guardada") || message.includes("eliminada") ? "status" : "alert"}>{message}</p>}
  </section>;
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
  const [draftPage, setDraftPage] = useState(1);
  const [draftSearch, setDraftSearch] = useState("");
  const [draftForm, setDraftForm] = useState({ name: "", description: "", category_id: "", category_draft_id: "" });
  const [editingDraftId, setEditingDraftId] = useState(null);
  const [editingOriginalCategorySelection, setEditingOriginalCategorySelection] = useState("");
  const [draftSubmitting, setDraftSubmitting] = useState(false);
  const [draftSuccess, setDraftSuccess] = useState(false);
  const [draftError, setDraftError] = useState(null);
  const [categoriesState, setCategoriesState] = useState({ status: "loading", items: [], error: null });
  const [categoriesRetry, setCategoriesRetry] = useState(0);
  const [categoryDraftsState, setCategoryDraftsState] = useState({ status: "loading", items: [], error: null });
  const [categoryDraftsRetry, setCategoryDraftsRetry] = useState(0);
  const [hierarchyState, setHierarchyState] = useState({ status: "loading", items: [], error: null });
  const [hierarchyRetry, setHierarchyRetry] = useState(0);
  const [editorialCategory, setEditorialCategory] = useState("all");
  const [editorialStatus, setEditorialStatus] = useState("all");
  const [editorialSearch, setEditorialSearch] = useState("");
  const [selectedEditorialProductId, setSelectedEditorialProductId] = useState("");
  const [editorialForm, setEditorialForm] = useState("");
  const [editorialBusy, setEditorialBusy] = useState(false);
  const [editorialMessage, setEditorialMessage] = useState("");
  const editorialProductRef = useRef(null);
  const editorialSelectionRef = useRef("");
  const editorialRequests = useRef(new Map());
  const [categoryDraftForm, setCategoryDraftForm] = useState({ name: "", description: "" });
  const [editingCategoryDraftId, setEditingCategoryDraftId] = useState(null);
  const [categoryDraftSubmitting, setCategoryDraftSubmitting] = useState(false);
  const [categoryDraftSuccess, setCategoryDraftSuccess] = useState("");
  const [categoryDraftError, setCategoryDraftError] = useState(null);
  const [deletingDraftId, setDeletingDraftId] = useState(null);
  const [deletingDraftOwnerId, setDeletingDraftOwnerId] = useState(null);
  const [deleteSubmittingState, setDeleteSubmittingState] = useState({ ownerId: null, active: false });
  const [deleteErrorState, setDeleteErrorState] = useState({ ownerId: null, error: null });
  const [deleteSuccessState, setDeleteSuccessState] = useState({ ownerId: null, message: "" });
  const deleteInFlight = useRef(null);
  const deleteOwnerId = useRef(null);
  const deleteDialogRef = useRef(null);
  const deleteTriggerRef = useRef(null);
  const accountEpoch = useRef({ userId: null, value: 0 });
  const access = getAdminCatalogAccess(status, user);
  const isAdmin = access === "allowed";
  const draftSearchTerm = draftSearch.trim();
  const activeDeletingDraftId = deletingDraftOwnerId === userId ? deletingDraftId : null;
  const deleteSubmitting = deleteSubmittingState.ownerId === userId && deleteSubmittingState.active;
  const deleteError = deleteErrorState.ownerId === userId ? deleteErrorState.error : null;
  const deleteSuccess = deleteSuccessState.ownerId === userId ? deleteSuccessState.message : "";

  useLayoutEffect(() => {
    if (accountEpoch.current.userId === (userId || null)) return;
    accountEpoch.current = { userId: userId || null, value: accountEpoch.current.value + 1 };
    deleteInFlight.current = null;
    deleteOwnerId.current = userId || null;
    deleteTriggerRef.current = null;
    setEditingCategoryDraftId(null);
    editorialRequests.current.forEach((controller) => controller.abort());
    editorialRequests.current.clear();
    setSelectedEditorialProductId("");
    editorialSelectionRef.current = "";
    setEditorialForm("");
    setEditorialBusy(false);
    setEditorialMessage("");
    setCategoryDraftForm({ name: "", description: "" });
    setCategoryDraftError(null);
    setCategoryDraftSuccess("");
  }, [userId]);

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
    getAdminProductDrafts({ page: draftPage, pageSize: PAGE_SIZE, search: draftSearchTerm, signal: controller.signal })
      .then((data) => { if (current) setDraftState({ status: "success", data, error: null, ownerId: userId, retry: draftRetry, page: draftPage, search: draftSearchTerm }); })
      .catch((error) => { if (current && error?.name !== "AbortError") setDraftState({ status: "error", data: null, error, ownerId: userId, retry: draftRetry, page: draftPage, search: draftSearchTerm }); });
    return () => { current = false; controller.abort(); };
  }, [draftPage, draftRetry, draftSearchTerm, isAdmin, resource, sessionError, status, userId]);

  useEffect(() => {
    if (status !== "authenticated" || sessionError || !userId || !isAdmin || resource !== "drafts") return undefined;
    const controller = new AbortController();
    let current = true;
    getAdminActiveCategories({ signal: controller.signal })
      .then((items) => { if (current) setCategoriesState({ status: "success", items, error: null, ownerId: userId, retry: categoriesRetry }); })
      .catch((error) => { if (current && error?.name !== "AbortError") setCategoriesState({ status: "error", items: [], error, ownerId: userId, retry: categoriesRetry }); });
    return () => { current = false; controller.abort(); };
  }, [categoriesRetry, isAdmin, resource, sessionError, status, userId]);

  useEffect(() => {
    if (status !== "authenticated" || sessionError || !userId || !isAdmin || !["category-drafts", "drafts"].includes(resource)) return undefined;
    const controller = new AbortController();
    let current = true;
    getAdminCategoryDrafts({ signal: controller.signal })
      .then((items) => { if (current) setCategoryDraftsState({ status: "success", items, error: null, ownerId: userId, retry: categoryDraftsRetry }); })
      .catch((error) => { if (current && error?.name !== "AbortError") setCategoryDraftsState({ status: "error", items: [], error, ownerId: userId, retry: categoryDraftsRetry }); });
    return () => { current = false; controller.abort(); };
  }, [categoryDraftsRetry, isAdmin, resource, sessionError, status, userId]);

  useEffect(() => {
    if (status !== "authenticated" || sessionError || !userId || !isAdmin || resource !== "hierarchy") return undefined;
    const controller = new AbortController();
    let current = true;
    getAdminDraftHierarchy({ signal: controller.signal })
      .then((items) => { if (current) setHierarchyState({ status: "success", items, error: null, ownerId: userId, retry: hierarchyRetry }); })
      .catch((error) => { if (current && error?.name !== "AbortError") setHierarchyState({ status: "error", items: [], error, ownerId: userId, retry: hierarchyRetry }); });
    return () => { current = false; controller.abort(); };
  }, [hierarchyRetry, isAdmin, resource, sessionError, status, userId]);

  const chooseResource = useCallback((nextResource) => {
    if (nextResource === resource) return;
    setResource(nextResource);
    setPage(1);
    if (nextResource === "drafts") {
      setDraftState({ status: "loading", data: null, error: null, ownerId: userId, retry: draftRetry });
      setCategoriesState({ status: "loading", items: [], error: null, ownerId: userId, retry: categoriesRetry });
      setCategoryDraftsState({ status: "loading", items: [], error: null, ownerId: userId, retry: categoryDraftsRetry });
    }
    if (nextResource === "category-drafts") setCategoryDraftsState({ status: "loading", items: [], error: null, ownerId: userId, retry: categoryDraftsRetry });
  }, [categoriesRetry, categoryDraftsRetry, draftRetry, resource, userId]);

  const retryCategoryDrafts = useCallback(() => {
    const nextRetry = categoryDraftsRetry + 1;
    setCategoryDraftsState({ status: "loading", items: [], error: null, ownerId: userId, retry: nextRetry });
    setCategoryDraftsRetry(nextRetry);
  }, [categoryDraftsRetry, userId]);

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

  useEffect(() => {
    if (!activeDeletingDraftId) {
      deleteTriggerRef.current?.focus();
      deleteTriggerRef.current = null;
      return undefined;
    }
    deleteDialogRef.current?.focus();
    const keepFocusInside = (event) => {
      if (event.key === "Escape" && !deleteSubmitting) {
        event.preventDefault();
        setDeletingDraftOwnerId(null);
      } else if (event.key === "Tab") {
        const buttons = deleteDialogRef.current?.querySelectorAll("button:not([disabled])");
        if (!buttons?.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", keepFocusInside);
    return () => document.removeEventListener("keydown", keepFocusInside);
  }, [deleteSubmitting, activeDeletingDraftId]);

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
  const draftsMatch = draftState.ownerId === userId && draftState.retry === draftRetry && draftState.page === draftPage && draftState.search === draftSearchTerm;
  const draftsStatus = draftsMatch ? draftState.status : "loading";
  const drafts = draftsMatch ? draftState.data : null;
  const categoriesMatch = categoriesState.ownerId === userId && categoriesState.retry === categoriesRetry;
  const categoriesStatus = categoriesMatch ? categoriesState.status : "loading";
  const activeCategories = categoriesMatch ? categoriesState.items : [];
  const categoryDraftsMatch = categoryDraftsState.ownerId === userId && categoryDraftsState.retry === categoryDraftsRetry;
  const categoryDraftsStatus = categoryDraftsMatch ? categoryDraftsState.status : "loading";
  const categoryDrafts = categoryDraftsMatch ? categoryDraftsState.items : [];

  function beginDraftEdit(draft) {
    setEditingDraftId(draft.id);
    const categoryId = draft.category_id || "";
    const categoryDraftId = draft.category_draft_id || "";
    setEditingOriginalCategorySelection(categoryDraftId ? `draft:${categoryDraftId}` : categoryId ? `demo:${categoryId}` : "");
    setDraftForm({ name: draft.name, description: draft.description, category_id: categoryId, category_draft_id: categoryDraftId });
    setDraftError(null);
    setDraftSuccess(false);
  }

  function cancelDraftEdit() {
    setEditingDraftId(null);
    setEditingOriginalCategorySelection("");
    setDraftForm({ name: "", description: "", category_id: "", category_draft_id: "" });
    setDraftError(null);
    setDraftSuccess(false);
  }

  function cancelCategoryDraftEdit() {
    setEditingCategoryDraftId(null);
    setCategoryDraftForm({ name: "", description: "" });
    setCategoryDraftError(null);
    setCategoryDraftSuccess("");
  }

  function selectEditorialProduct(product) {
    if (editorialBusy || product.integrityAmbiguous) return false;
    const currentProduct = editorialProducts.find((item) => item.id === editorialSelectionRef.current);
    const selection = resolveEditorialProductSelection({
      currentProductId: currentProduct?.id || "",
      requestedProductId: product.id,
      formValue: editorialForm,
      persistedValue: currentProduct?.editorial_description_draft,
      confirmDiscard: () => window.confirm("Hay cambios sin guardar. ¿Descartarlos y cambiar de producto?"),
    });
    if (!selection.changed) return false;
    if (selectedEditorialProductId) {
      editorialRequests.current.get(selectedEditorialProductId)?.abort();
      editorialRequests.current.delete(selectedEditorialProductId);
    }
    setSelectedEditorialProductId(product.id);
    editorialSelectionRef.current = product.id;
    setEditorialForm(product.editorial_description_draft || "");
    setEditorialBusy(false);
    setEditorialMessage("");
    return true;
  }

  function cancelEditorialEdit(product) {
    if (editorialBusy) return;
    editorialRequests.current.get(product.id)?.abort();
    editorialRequests.current.delete(product.id);
    setEditorialForm(product.editorial_description_draft || "");
    setEditorialMessage("");
    setEditorialBusy(false);
  }

  async function saveEditorialDescription(product) {
    const controller = new AbortController();
    const owner = userId;
    editorialRequests.current.get(product.id)?.abort();
    editorialRequests.current.set(product.id, controller);
    setEditorialBusy(true);
    setEditorialMessage("");
    try {
      const save = await persistEditorialDescriptionIfChanged({
        formValue: editorialForm,
        persistedValue: product.editorial_description_draft,
        persist: (value) => updateAdminEditorialDescription(product.id, value, csrfToken, { signal: controller.signal }),
      });
      if (controller.signal.aborted || accountEpoch.current.userId !== owner || editorialRequests.current.get(product.id) !== controller || editorialSelectionRef.current !== product.id) return;
      if (!save.changed) {
        setEditorialMessage("No hay cambios para guardar.");
        return;
      }
      const updated = save.result;
      setHierarchyState((current) => ({ ...current, items: updateEditorialProduct(current.items, product.id, updated.editorial_description_draft) }));
      setEditorialForm(updated.editorial_description_draft || "");
      setEditorialMessage("Descripción guardada como preliminar privada.");
    } catch (error) {
      if (!controller.signal.aborted && accountEpoch.current.userId === owner && editorialRequests.current.get(product.id) === controller && editorialSelectionRef.current === product.id) {
        setEditorialMessage(`${getAdminCatalogErrorMessage(error)} El texto permanece en el formulario.`);
      }
    } finally {
      if (editorialRequests.current.get(product.id) === controller) {
        editorialRequests.current.delete(product.id);
        if (editorialSelectionRef.current === product.id && accountEpoch.current.userId === owner) setEditorialBusy(false);
      }
    }
  }

  const editorialCatalog = hierarchyState.status === "success" ? inspectApprovedEditorialCatalog(hierarchyState.items) : { products: [], integrity: null };
  const editorialProducts = editorialCatalog.products;
  const editorialIntegrity = editorialCatalog.integrity;
  const editorialProgress = editorialIntegrity?.isComplete ? summarizeEditorialProgress(editorialProducts) : null;
  const filteredEditorialProducts = filterEditorialProducts(editorialProducts, { category: editorialCategory, status: editorialStatus, search: editorialSearch });
  const selectedEditorialProduct = editorialProducts.find((product) => product.id === selectedEditorialProductId) || null;
  const selectedIndex = selectedEditorialProduct ? filteredEditorialProducts.findIndex((product) => product.id === selectedEditorialProduct.id) : -1;
  const nextPendingEditorialProduct = filteredEditorialProducts.find((product) => !(typeof product.editorial_description_draft === "string" && product.editorial_description_draft.trim()) && !product.integrityAmbiguous) || null;

  async function submitCategoryDraft(event) {
    event.preventDefault();
    setCategoryDraftError(null);
    setCategoryDraftSuccess("");
    const name = categoryDraftForm.name.trim().replace(/\s+/g, " ");
    const description = categoryDraftForm.description.trim();
    if (name.length < 3 || name.length > 80) {
      setCategoryDraftError("El nombre debe tener entre 3 y 80 caracteres.");
      return;
    }
    if (description.length > 300) {
      setCategoryDraftError("La descripción no puede superar 300 caracteres.");
      return;
    }
    setCategoryDraftSubmitting(true);
    try {
      if (editingCategoryDraftId) {
        await updateAdminCategoryDraft(editingCategoryDraftId, { name, description }, csrfToken);
      } else {
        await createAdminCategoryDraft({ name, description }, csrfToken);
      }
      const wasEditing = Boolean(editingCategoryDraftId);
      setEditingCategoryDraftId(null);
      setCategoryDraftForm({ name: "", description: "" });
      setCategoryDraftSuccess(wasEditing ? "Categoría preliminar actualizada. Sigue privada y sin publicar." : "Categoría preliminar guardada. Sigue privada y sin publicar.");
      retryCategoryDrafts();
    } catch (error) {
      setCategoryDraftError(error instanceof AdminCatalogApiError ? getAdminCatalogErrorMessage(error) : "No fue posible guardar la categoría preliminar. Conservamos el contenido del formulario.");
    } finally {
      setCategoryDraftSubmitting(false);
    }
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
        const selection = draftForm.category_draft_id ? `draft:${draftForm.category_draft_id}` : draftForm.category_id ? `demo:${draftForm.category_id}` : "";
        if (selection !== editingOriginalCategorySelection) {
          update.category_id = draftForm.category_id || null;
          update.category_draft_id = draftForm.category_draft_id || null;
        }
        await updateAdminProductDraft(editingDraftId, update, csrfToken);
      } else {
        await createAdminProductDraft({ name, description, category_id: draftForm.category_id || null, category_draft_id: draftForm.category_draft_id || null }, csrfToken);
      }
      const wasEditing = Boolean(editingDraftId);
      setEditingDraftId(null);
      setEditingOriginalCategorySelection("");
      setDraftForm({ name: "", description: "", category_id: "", category_draft_id: "" });
      setDraftSuccess(wasEditing ? "updated" : true);
      if (!wasEditing) setDraftPage(1);
      retryDrafts();
    } catch (error) {
      setDraftError(error instanceof AdminCatalogApiError ? getAdminCatalogErrorMessage(error) : "No fue posible guardar el borrador. Conservamos el contenido del formulario.");
    } finally {
      setDraftSubmitting(false);
    }
  }

  async function confirmDraftDeletion() {
    if (!activeDeletingDraftId || deleteInFlight.current || !userId || userId !== deleteOwnerId.current) return;
    const targetId = activeDeletingDraftId;
    const ownerId = userId;
    const ownerEpoch = accountEpoch.current.value;
    const currentDraft = drafts?.items.find((draft) => draft.id === targetId);
    if (!currentDraft) return;
    const operation = { ownerId, ownerEpoch, id: Symbol("delete-draft") };
    deleteInFlight.current = operation;
    setDeleteSubmittingState({ ownerId, active: true });
    setDeleteErrorState({ ownerId, error: null });
    setDeleteSuccessState({ ownerId, message: "" });
    try {
      await deleteAdminProductDraft(targetId, csrfToken);
      if (deleteOwnerId.current !== ownerId || accountEpoch.current.value !== ownerEpoch) return;
      setDeletingDraftId(null);
      setDeletingDraftOwnerId(null);
      setDraftState((current) => {
        if (current.ownerId !== ownerId || current.status !== "success" || !current.data || current.page !== draftPage || current.search !== draftSearchTerm) return current;
        const items = current.data.items.filter((draft) => draft.id !== targetId);
        return {
          ...current,
          data: {
            ...current.data,
            items,
            total: Math.max(0, current.data.total - 1),
          },
        };
      });
      if (drafts?.items.length === 1 && draftPage > 1) setDraftPage((value) => Math.max(1, value - 1));
      else retryDrafts();
      setDeleteSuccessState({ ownerId, message: "Borrador eliminado." });
    } catch (error) {
      if (deleteOwnerId.current !== ownerId || accountEpoch.current.value !== ownerEpoch) return;
      setDeleteErrorState({ ownerId, error: error instanceof AdminCatalogApiError ? getAdminCatalogErrorMessage(error) : "No fue posible eliminar el borrador. Sigue visible en la lista." });
    } finally {
      if (deleteInFlight.current === operation) deleteInFlight.current = null;
      if (deleteOwnerId.current === ownerId && accountEpoch.current.value === ownerEpoch) setDeleteSubmittingState({ ownerId, active: false });
    }
  }

  return (
    <main className="page-shell min-h-[65vh] py-10 sm:py-14" id="contenido">
      <header className="mb-7">
        <p className="eyebrow">Administración · catálogo y borradores privados</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl">Catálogo</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-brand-ink/75">Consulta productos y categorías, y crea borradores privados. Los borradores no se publican ni alteran el catálogo público.</p>
      </header>

      {resource !== "preview" && <aside className="mb-6 rounded-2xl border border-amber-900/20 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-950 sm:px-5" role="note">
        <strong className="block">Datos demostrativos</strong>
        <span>El contenido de este catálogo es sintético y no representa ofertas comerciales ni disponibilidad real.</span>
      </aside>}

      <div className="mb-5 flex flex-wrap gap-3" aria-label="Sección del catálogo">
        <button aria-pressed={resource === "products"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "products" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("products")} type="button">Productos</button>
        <button aria-pressed={resource === "categories"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "categories" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("categories")} type="button">Categorías</button>
        <button aria-pressed={resource === "drafts"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "drafts" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("drafts")} type="button">Borradores</button>
        <button aria-pressed={resource === "category-drafts"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "category-drafts" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("category-drafts")} type="button">Categorías preliminares</button>
        <button aria-pressed={resource === "hierarchy"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "hierarchy" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("hierarchy")} type="button">Estructura privada</button>
        <button aria-pressed={resource === "preview"} className={`min-h-11 rounded-full border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${resource === "preview" ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/20 bg-white text-brand-ink"}`} onClick={() => chooseResource("preview")} type="button">Vista previa privada</button>
      </div>

      {resource === "preview" ? <OfficialCatalogPreview key={userId} userId={userId} /> : resource === "hierarchy" ? (
        <section aria-label="Estructura privada del catálogo aprobado" aria-live="polite" aria-busy={hierarchyState.status === "loading"}>
          <p className="mb-4 rounded-2xl border border-amber-900/20 bg-amber-50 p-4 text-sm text-amber-950">Preparación privada · Borradores · No publicado. Esta vista no habilita pedidos ni cambia el catálogo público.</p>
          {hierarchyState.status === "loading" && <p role="status">Cargando estructura privada…</p>}
          {hierarchyState.status === "error" && <div role="alert"><p>{getAdminCatalogErrorMessage(hierarchyState.error)}</p><button className="mt-3 underline" onClick={() => { const next = hierarchyRetry + 1; setHierarchyState({ status: "loading", items: [], error: null }); setHierarchyRetry(next); }} type="button">Reintentar</button></div>}
          {hierarchyState.status === "success" && (hierarchyState.items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-brand-ink/20 bg-white/70 px-5 py-10 text-center">No hay estructura de catálogo privada cargada.</p>
          ) : (
            <div className="grid gap-5">
              {editorialIntegrity.isComplete ? (
                <section aria-label="Avance de descripciones preliminares" className="rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm">
                  <h2 className="font-serif text-xl font-semibold">Avance editorial privado</h2>
                  <p className="mt-2" aria-live="polite">Descripciones preliminares: {editorialProgress.drafted} de {editorialIntegrity.expectedTotal}</p>
                  <p className="mt-1 text-sm text-brand-ink/70">Con descripción: {editorialProgress.drafted} · Pendientes: {editorialProgress.pending}. Tener texto no significa que esté aprobado.</p>
                </section>
              ) : (
                <section aria-label="Advertencia de integridad del catálogo" className="rounded-3xl border border-amber-700/30 bg-amber-50 p-5 text-amber-950" role="alert">
                  <h2 className="font-semibold">No se puede confirmar el avance editorial</h2>
                  <p className="mt-1 text-sm">La estructura privada no coincide de forma única con los {editorialIntegrity.expectedTotal} productos aprobados. Los borradores manuales no forman parte del recuento. Las coincidencias ambiguas no se pueden editar.</p>
                  <p className="mt-2 text-sm">Productos únicos detectados: {editorialIntegrity.observedUniqueTotal} · Identificadores faltantes: {editorialIntegrity.missingIds.length} · Duplicados: {editorialIntegrity.duplicateIds.length}. No se modificó la persistencia.</p>
                  <button className="mt-3 min-h-10 rounded-full border border-amber-900/30 px-4 font-semibold" onClick={() => { const next = hierarchyRetry + 1; setHierarchyState({ status: "loading", items: [], error: null }); setHierarchyRetry(next); }} type="button">Reintentar lectura</button>
                </section>
              )}
              <section aria-label="Filtros de la bandeja editorial" className="grid gap-4 rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm sm:grid-cols-3">
                <label className="grid gap-1 text-sm font-semibold">Categoría
                  <select className="min-h-11 rounded-xl border border-brand-ink/20 bg-white px-3 font-normal" value={editorialCategory} onChange={(event) => setEditorialCategory(event.target.value)}>
                    <option value="all">Todas</option><option value="Tortas">Tortas</option><option value="Postres">Postres</option><option value="Gelatinas">Gelatinas</option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-semibold">Estado editorial
                  <select className="min-h-11 rounded-xl border border-brand-ink/20 bg-white px-3 font-normal" value={editorialStatus} onChange={(event) => setEditorialStatus(event.target.value)}>
                    <option value="all">Todos los productos</option><option value="with-description">Con descripción preliminar</option><option value="pending">Pendientes de descripción</option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-semibold">Buscar por nombre
                  <input className="min-h-11 rounded-xl border border-brand-ink/20 px-3 font-normal" type="search" value={editorialSearch} onChange={(event) => setEditorialSearch(event.target.value)} />
                </label>
              </section>
              {nextPendingEditorialProduct && <button className="button-primary min-h-11 justify-self-start px-5" type="button" onClick={() => { selectEditorialProduct(nextPendingEditorialProduct); editorialProductRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Siguiente producto pendiente: {nextPendingEditorialProduct.name}</button>}
              <p className="text-sm text-brand-ink/70" aria-live="polite">{filteredEditorialProducts.length} {filteredEditorialProducts.length === 1 ? "producto" : "productos"} en esta selección.</p>
              {filteredEditorialProducts.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-brand-ink/20 bg-white/70 px-5 py-10 text-center">No hay productos que coincidan con estos filtros.</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredEditorialProducts.map((product) => <li key={product.id} className="rounded-2xl border border-brand-ink/10 bg-white p-4">
                    <p className="font-semibold">{product.name}</p>
                    <p className="mt-1 text-xs text-brand-ink/70">{product.categoryName}{product.subcategoryName ? ` · ${product.subcategoryName}` : ""}</p>
                    <p className="mt-1 text-xs">{product.editorial_description_draft?.trim() ? "Con descripción preliminar · No aprobada" : "Pendiente de descripción"}</p>
                    <button className="mt-3 min-h-10 rounded-full border border-brand-ink/20 px-4 font-semibold disabled:opacity-50" type="button" disabled={editorialBusy || product.integrityAmbiguous} aria-pressed={selectedEditorialProductId === product.id} onClick={() => selectEditorialProduct(product)}>{product.integrityAmbiguous ? "Coincidencia ambigua · no editable" : selectedEditorialProductId === product.id ? "Producto seleccionado" : "Seleccionar producto"}</button>
                  </li>)}
                </ul>
              )}
              {selectedEditorialProduct?.integrityAmbiguous && <p className="rounded-2xl border border-amber-700/30 bg-amber-50 p-4 text-sm text-amber-950" role="alert">La selección abierta ({selectedEditorialProduct.name}) ahora tiene una coincidencia ambigua. El texto del editor se conserva, pero la edición queda bloqueada hasta corregir la integridad del catálogo.</p>}
              {hierarchyState.status === "success" && selectedEditorialProductId && !selectedEditorialProduct && <p className="rounded-2xl border border-amber-700/30 bg-amber-50 p-4 text-sm text-amber-950" role="alert">El producto seleccionado ya no aparece en el catálogo actualizado. El texto local del formulario se conserva; no se descartó. Elige otro producto para continuar.</p>}
              {selectedEditorialProduct && !selectedEditorialProduct.integrityAmbiguous && <section className="scroll-mt-6 rounded-3xl border-2 border-brand-pink bg-white p-5 shadow-sm" aria-labelledby="editorial-editor-title" ref={editorialProductRef}>
                <h2 className="font-serif text-2xl font-semibold" id="editorial-editor-title">Editar descripción preliminar</h2>
                <p className="mt-1 font-semibold">{selectedEditorialProduct.name}</p>
                <p className="mt-1 text-sm text-brand-ink/70">Clasificación privada · {selectedEditorialProduct.categoryName}{selectedEditorialProduct.subcategoryName ? ` / ${selectedEditorialProduct.subcategoryName}` : ""}</p>
                {selectedEditorialProduct.aliases?.length > 0 && <p className="mt-2 text-sm"><strong>Alias aprobado (solo lectura):</strong> {selectedEditorialProduct.aliases.join(", ")}</p>}
                {selectedEditorialProduct.description && <p className="mt-3 rounded-xl bg-brand-cream/50 p-3 text-sm"><strong>Descripción original aprobada (solo lectura):</strong> {selectedEditorialProduct.description}</p>}
                {(selectedEditorialProduct.option_groups || []).map((group) => <p className="mt-2 text-sm" key={group.name}><strong>{group.name} aprobados (solo lectura):</strong> {group.options.join(", ")}</p>)}
                {selectedEditorialProduct.presentations?.length > 0 && <section className="mt-4 rounded-2xl border border-brand-ink/15 bg-brand-cream/30 p-4" aria-label="Presentaciones aprobadas y privadas">
                  <h3 className="font-semibold">Presentaciones aprobadas · Definición privada · No publicada · No comercial</h3>
                  {selectedEditorialProduct.portion_counts_are_estimates && <p className="mt-1 text-sm">{selectedEditorialProduct.portion_notice || "Porciones estimadas; no constituyen garantía."}</p>}
                  <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                    {selectedEditorialProduct.presentations.map((presentation) => <li key={`${presentation.type}-${presentation.diameter_cm ?? presentation.name ?? presentation.quantity_units ?? presentation.weight_grams}`}>
                      {presentation.type === "round" ? `Diámetro ${presentation.diameter_cm} cm: ${presentation.portions_min}–${presentation.portions_max} porciones estimadas` : presentation.type === "special" ? `${presentation.name}: ${presentation.portions_min}–${presentation.portions_max} porciones estimadas` : presentation.type === "weight" ? `${presentation.weight_grams >= 1000 ? `${presentation.weight_grams / 1000} kg` : `${presentation.weight_grams} g`}` : `${selectedEditorialProduct.source_id === "product-galletas-new-york" ? "Paquete" : "Presentación"} de ${presentation.quantity_units} ${presentation.quantity_units === 1 ? "unidad" : "unidades"}`}
                    </li>)}
                  </ul>
                  {selectedEditorialProduct.special_dimensions_status === "pending" && <p className="mt-2 text-sm font-semibold">Dimensiones físicas del Brazo gitano pendientes.</p>}
                </section>}
                <label className="mt-4 grid gap-1 text-sm font-semibold">Descripción preliminar · No publicada · No aprobada
                  <textarea className="min-h-36 rounded-xl border border-brand-ink/20 bg-white px-3 py-2 font-normal" maxLength={1000} value={editorialForm} onChange={(event) => setEditorialForm(event.target.value)} disabled={editorialBusy} />
                </label>
                <p className="mt-1 text-xs text-brand-ink/65">{editorialForm.length}/1000 caracteres · Guardado solo en borradores privados.</p>
                {editorialMessage && <p className="mt-2 text-sm" role={editorialMessage.startsWith("Descripción guardada") ? "status" : "alert"}>{editorialMessage}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="button-primary min-h-11 px-5 disabled:opacity-50" disabled={editorialBusy} onClick={() => saveEditorialDescription(selectedEditorialProduct)} type="button">{editorialBusy ? "Guardando…" : "Guardar descripción"}</button>
                  <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold" disabled={editorialBusy} onClick={() => cancelEditorialEdit(selectedEditorialProduct)} type="button">Cancelar</button>
                  {selectedEditorialProduct.editorial_description_draft && <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold" disabled={editorialBusy} onClick={() => setEditorialForm("")} type="button">Limpiar descripción preliminar</button>}
                  {selectedIndex >= 0 && selectedIndex < filteredEditorialProducts.length - 1 && <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold" disabled={editorialBusy} onClick={() => selectEditorialProduct(filteredEditorialProducts[selectedIndex + 1])} type="button">Siguiente producto</button>}
                </div>
                <AdminPrimaryPhotoPanel key={`${userId}:${selectedEditorialProduct.source_id}`} sourceId={selectedEditorialProduct.source_id} productName={selectedEditorialProduct.name} userId={userId} csrfToken={csrfToken} />
              </section>}
            </div>
          ))}
        </section>
      ) : resource === "category-drafts" ? (
        <section aria-label="Categorías preliminares privadas" aria-live="polite" aria-busy={categoryDraftsStatus === "loading"}>
          <p className="mb-4 rounded-2xl border border-amber-900/20 bg-amber-50 p-4 text-sm text-amber-950">Preparación privada · Borrador · No publicado. No modifica categorías públicas ni las opciones de los productos.</p>
          <form className="mb-8 grid gap-4 rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm" onSubmit={submitCategoryDraft}>
            <h2 className="font-serif text-2xl font-semibold text-brand-ink">{editingCategoryDraftId ? "Editar categoría preliminar" : "Crear categoría preliminar"}</h2>
            <label className="grid gap-1 text-sm font-semibold">Nombre
              <input className="min-h-11 rounded-xl border border-brand-ink/20 px-3 font-normal" name="category-draft-name" autoComplete="off" required minLength={3} maxLength={80} value={categoryDraftForm.name} onChange={(event) => setCategoryDraftForm((form) => ({ ...form, name: event.target.value }))} disabled={categoryDraftSubmitting} />
            </label>
            <label className="grid gap-1 text-sm font-semibold">Descripción (opcional)
              <textarea className="min-h-24 rounded-xl border border-brand-ink/20 px-3 py-2 font-normal" name="category-draft-description" maxLength={300} value={categoryDraftForm.description} onChange={(event) => setCategoryDraftForm((form) => ({ ...form, description: event.target.value }))} disabled={categoryDraftSubmitting} />
            </label>
            {categoryDraftError && <p className="text-sm text-rose-900" role="alert">{categoryDraftError}</p>}
            {categoryDraftSuccess && <p className="text-sm text-emerald-900" role="status">{categoryDraftSuccess}</p>}
            <div className="flex flex-wrap gap-3">
              <button className="button-primary min-h-11 disabled:opacity-50" disabled={categoryDraftSubmitting} type="submit">{categoryDraftSubmitting ? "Guardando…" : editingCategoryDraftId ? "Guardar cambios" : "Guardar borrador"}</button>
              {(editingCategoryDraftId || categoryDraftForm.name || categoryDraftForm.description) && <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold" disabled={categoryDraftSubmitting} onClick={cancelCategoryDraftEdit} type="button">Cancelar</button>}
            </div>
          </form>
          {categoryDraftsStatus === "loading" && <p role="status">Cargando categorías preliminares…</p>}
          {categoryDraftsStatus === "error" && <div role="alert"><p>{getAdminCatalogErrorMessage(categoryDraftsState.error)}</p><button className="mt-3 underline" onClick={retryCategoryDrafts} type="button">Reintentar</button></div>}
          {categoryDraftsStatus === "success" && (categoryDrafts.length === 0 ? <p className="rounded-2xl border border-dashed border-brand-ink/20 bg-white/70 px-5 py-10 text-center">Todavía no hay categorías preliminares privadas.</p> : <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{categoryDrafts.map((categoryDraft) => <li className="rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm" key={categoryDraft.id}><h3 className="font-serif text-xl font-semibold">{categoryDraft.name}</h3><p className="mt-2 whitespace-pre-wrap text-sm">{categoryDraft.description || "Sin descripción"}</p><p className="mt-3 text-xs text-brand-ink/65">Borrador · No publicado</p><button className="mt-4 min-h-10 rounded-full border border-brand-ink/20 px-4 font-semibold" disabled={categoryDraftSubmitting} onClick={() => { setEditingCategoryDraftId(categoryDraft.id); setCategoryDraftForm({ name: categoryDraft.name, description: categoryDraft.description }); setCategoryDraftError(null); setCategoryDraftSuccess(""); }} type="button">Editar</button></li>)}</ul>)}
        </section>
      ) : resource === "drafts" ? (
        <section aria-label="Borradores privados" aria-live="polite" aria-busy={draftsStatus === "loading"}>
          {deleteSuccess && <p className="mb-4 text-sm text-emerald-900" role="status">{deleteSuccess}</p>}
          {deleteError && <p className="mb-4 text-sm text-rose-900" role="alert">{deleteError}</p>}
          <form className="mb-8 grid gap-4 rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm" onSubmit={submitDraft}>
            <h2 className="font-serif text-2xl font-semibold text-brand-ink">{editingDraftId ? "Editar borrador privado" : "Crear borrador privado"}</h2>
            <label className="grid gap-1 text-sm font-semibold">Nombre
              <input className="min-h-11 rounded-xl border border-brand-ink/20 px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink" name="name" autoComplete="off" required minLength={3} maxLength={120} value={draftForm.name} onChange={(event) => setDraftForm((form) => ({ ...form, name: event.target.value }))} disabled={draftSubmitting} />
            </label>
            <label className="grid gap-1 text-sm font-semibold">Descripción
              <textarea className="min-h-24 rounded-xl border border-brand-ink/20 px-3 py-2 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink" name="description" maxLength={1000} value={draftForm.description} onChange={(event) => setDraftForm((form) => ({ ...form, description: event.target.value }))} disabled={draftSubmitting} />
            </label>
            <label className="grid gap-1 text-sm font-semibold">Categoría demostrativa (opcional)
              <select className="min-h-11 rounded-xl border border-brand-ink/20 bg-white px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink" name="category_id" value={draftForm.category_id} onChange={(event) => setDraftForm((form) => ({ ...form, category_id: event.target.value, category_draft_id: "" }))} disabled={categoriesStatus !== "success" || draftSubmitting}>
                <option value="">Sin categoría demostrativa</option>
                {draftForm.category_id && !activeCategories.some((category) => category.id === draftForm.category_id) && <option value={draftForm.category_id}>Categoría actual no disponible</option>}
                {activeCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">Categoría preliminar (opcional)
              <select className="min-h-11 rounded-xl border border-brand-ink/20 bg-white px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink" name="category_draft_id" value={draftForm.category_draft_id} onChange={(event) => setDraftForm((form) => ({ ...form, category_id: "", category_draft_id: event.target.value }))} disabled={categoryDraftsStatus !== "success" || draftSubmitting}>
                <option value="">Sin categoría preliminar</option>
                {draftForm.category_draft_id && !categoryDrafts.some((category) => category.id === draftForm.category_draft_id) && <option value={draftForm.category_draft_id}>Categoría preliminar actual no disponible</option>}
                {categoryDrafts.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            {categoriesStatus === "loading" && <p className="text-sm" role="status">Cargando categorías demo activas…</p>}
            {categoriesStatus === "error" && <div className="text-sm text-rose-900" role="alert"><p>{getAdminCatalogErrorMessage(categoriesState.error)}</p><button className="mt-1 underline" onClick={retryCategories} type="button">Reintentar categorías</button></div>}
            {categoryDraftsStatus === "loading" && <p className="text-sm" role="status">Cargando categorías preliminares…</p>}
            {categoryDraftsStatus === "error" && <div className="text-sm text-rose-900" role="alert"><p>{getAdminCatalogErrorMessage(categoryDraftsState.error)}</p><button className="mt-1 underline" onClick={retryCategoryDrafts} type="button">Reintentar categorías preliminares</button></div>}
            {draftError && <p className="text-sm text-rose-900" role="alert">{draftError}</p>}
            {draftSuccess === "updated" && <p className="text-sm text-emerald-900" role="status">Borrador actualizado.</p>}
            {draftSuccess === true && <p className="text-sm text-emerald-900" role="status">Borrador guardado. Aún no está publicado.</p>}
            <div className="flex flex-wrap gap-3">
              <button className="button-primary min-h-11 justify-self-start disabled:opacity-50" disabled={draftSubmitting || (categoriesStatus !== "success" && Boolean(draftForm.category_id)) || (categoryDraftsStatus !== "success" && Boolean(draftForm.category_draft_id))} type="submit">{draftSubmitting ? "Guardando…" : editingDraftId ? "Guardar cambios" : "Guardar borrador"}</button>
              {editingDraftId && <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold" disabled={draftSubmitting} onClick={cancelDraftEdit} type="button">Cancelar</button>}
            </div>
          </form>
          <div className="mb-5 rounded-2xl border border-brand-ink/10 bg-white p-4">
            <label className="grid gap-1 text-sm font-semibold" htmlFor="draft-search">Buscar borradores por nombre</label>
            <input
              className="mt-1 min-h-11 w-full rounded-xl border border-brand-ink/20 px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink sm:max-w-xl"
              id="draft-search"
              maxLength={80}
              name="draft-search"
              type="search"
              value={draftSearch}
              onChange={(event) => { setDraftSearch(event.target.value); setDraftPage(1); }}
            />
          </div>
          {draftsStatus === "loading" && <p className="rounded-2xl bg-white p-5" role="status">Cargando borradores…</p>}
          {draftsStatus === "error" && <div className="rounded-2xl border border-rose-900/15 bg-rose-50 p-5" role="alert"><p>{getAdminCatalogErrorMessage(draftsMatch ? draftState.error : null)}</p><button className="mt-3 underline" onClick={retryDrafts} type="button">Reintentar</button></div>}
          {draftsStatus === "success" && drafts && <>
            <p className="mb-4 font-semibold" aria-live="polite">{drafts.total} {draftSearchTerm ? "coincidencias" : "borradores privados"}</p>
            {drafts.items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-brand-ink/20 bg-white/70 px-5 py-10 text-center">
                {draftSearchTerm ? "No hay borradores que coincidan con la búsqueda." : drafts.total === 0 ? "Todavía no hay borradores privados." : "No hay borradores en esta página."}
              </p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{drafts.items.map((draft) => {
                const categoryText = draft.category_draft_id
                  ? `Categoría preliminar: ${categoryDrafts.find((category) => category.id === draft.category_draft_id)?.name || "No disponible"}`
                  : draft.category_id
                    ? `Categoría demostrativa: ${activeCategories.find((category) => category.id === draft.category_id)?.name || "No disponible"}`
                    : "Sin categoría";
                return <li className="rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm" key={draft.id}><h3 className="font-serif text-xl font-semibold">{draft.name}</h3><p className="mt-2 whitespace-pre-wrap text-sm">{draft.description || "Sin descripción"}</p><p className="mt-3 text-xs text-brand-ink/65">{categoryText} · Borrador · No publicado</p><div className="mt-4 flex flex-wrap gap-2"><button className="min-h-10 rounded-full border border-brand-ink/20 px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink disabled:opacity-50" type="button" disabled={draftSubmitting || deleteSubmitting} onClick={() => beginDraftEdit(draft)}>Editar</button><button className="min-h-10 rounded-full border border-rose-900/30 px-4 font-semibold text-rose-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-900 disabled:opacity-50" type="button" disabled={draftSubmitting || deleteSubmitting} onClick={(event) => { deleteTriggerRef.current = event.currentTarget; setDeletingDraftOwnerId(userId); setDeletingDraftId(draft.id); setDeleteErrorState({ ownerId: userId, error: null }); setDeleteSuccessState({ ownerId: userId, message: "" }); }}>Eliminar</button></div></li>;
              })}</ul>
            )}
            <nav aria-label="Paginación de borradores" className="mt-7 flex flex-wrap items-center justify-between gap-3">
              <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold disabled:cursor-not-allowed disabled:opacity-50" disabled={draftPage <= 1} onClick={() => setDraftPage((value) => Math.max(1, value - 1))} type="button">Anterior</button>
              <span className="text-sm text-brand-ink/70">Página {drafts.page} · {drafts.page_size} por página</span>
              <button className="min-h-11 rounded-full border border-brand-ink/20 bg-white px-5 font-semibold disabled:cursor-not-allowed disabled:opacity-50" disabled={drafts.page * drafts.page_size >= drafts.total} onClick={() => setDraftPage((value) => value + 1)} type="button">Siguiente</button>
            </nav>
          </>}
          {activeDeletingDraftId && drafts?.items.some((draft) => draft.id === activeDeletingDraftId) && (
            <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleteSubmitting) setDeletingDraftOwnerId(null); }}>
              <section aria-labelledby="delete-draft-title" aria-describedby="delete-draft-description" aria-modal="true" className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl focus:outline-none" ref={deleteDialogRef} role="alertdialog" tabIndex={-1}>
                <h2 className="font-serif text-2xl font-semibold text-brand-ink" id="delete-draft-title">Eliminar borrador privado</h2>
                <p className="mt-3" id="delete-draft-description">¿Confirmas que deseas eliminar «{drafts.items.find((draft) => draft.id === activeDeletingDraftId)?.name}»? Esta acción no se puede deshacer.</p>
                {deleteError && <div className="mt-4 text-sm text-rose-900" role="alert"><p>{deleteError}</p><p className="mt-1">El borrador permanece visible; puedes volver a intentarlo.</p></div>}
                <div className="mt-6 flex flex-wrap justify-end gap-3"><button className="min-h-11 rounded-full border border-brand-ink/20 px-5 font-semibold" disabled={deleteSubmitting} onClick={() => setDeletingDraftOwnerId(null)} type="button">Cancelar</button><button className="min-h-11 rounded-full bg-rose-800 px-5 font-semibold text-white disabled:opacity-50" disabled={deleteSubmitting} onClick={confirmDraftDeletion} type="button">{deleteSubmitting ? "Eliminando…" : deleteError ? "Reintentar eliminación" : "Confirmar eliminación"}</button></div>
              </section>
            </div>
          )}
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
