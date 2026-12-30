"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { getAdminCatalogErrorMessage, getAdminDraftHierarchy, getAdminPrimaryPhoto, getAdminPrimaryPhotoBlob } from "@/lib/admin-catalog-api";
import { APPROVED_EDITORIAL_PRODUCT_TOTAL, inspectApprovedEditorialCatalog } from "@/lib/editorial-workflow";
import { filterOfficialCatalogProducts, formatOfficialPresentation, getOfficialCatalogCategories, getOfficialCatalogSubcategories, resolveOfficialCatalogDescription } from "@/lib/official-catalog-preview";

function ProductPhoto({ product, userId }) {
  const [photo, setPhoto] = useState({ status: "loading", url: "" });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let objectUrl = "";
    (async () => {
      try {
        const metadata = await getAdminPrimaryPhoto(product.source_id, { signal: controller.signal });
        if (!metadata) {
          if (active) setPhoto({ status: "missing", url: "" });
          return;
        }
        const blob = await getAdminPrimaryPhotoBlob(product.source_id, { signal: controller.signal });
        objectUrl = URL.createObjectURL(blob);
        if (active) setPhoto({ status: "success", url: objectUrl });
        else URL.revokeObjectURL(objectUrl);
      } catch (error) {
        if (active && error?.name !== "AbortError") setPhoto({ status: "error", url: "" });
      }
    })();
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [product.source_id, userId]);

  if (photo.status === "success" && photo.url) return <Image alt={`Fotografía aprobada de ${product.name}`} className="h-48 w-full rounded-2xl bg-brand-cream object-cover" height={480} src={photo.url} unoptimized width={640} />;
  if (photo.status === "loading") return <div className="flex h-48 items-center justify-center rounded-2xl bg-brand-cream text-sm text-brand-ink/65" role="status">Consultando fotografía privada…</div>;
  return <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-brand-ink/20 bg-brand-cream/50 px-4 text-center text-sm text-brand-ink/70"><span aria-hidden="true" className="text-3xl">♡</span><span className="mt-2">{photo.status === "missing" ? "Fotografía pendiente" : "Fotografía privada no disponible"}</span></div>;
}

export default function OfficialCatalogPreview({ userId }) {
  const [catalog, setCatalog] = useState({ status: "loading", items: [], error: null, retry: 0, ownerId: userId });
  const [category, setCategory] = useState("all");
  const [subcategory, setSubcategory] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    getAdminDraftHierarchy({ signal: controller.signal }).then((items) => {
      if (active) setCatalog((state) => ({ ...state, status: "success", items, error: null, ownerId: userId }));
    }).catch((error) => {
      if (active && error?.name !== "AbortError") setCatalog((state) => ({ ...state, status: "error", items: [], error, ownerId: userId }));
    });
    return () => { active = false; controller.abort(); };
  }, [catalog.retry, userId]);

  const inspected = useMemo(() => catalog.status === "success" ? inspectApprovedEditorialCatalog(catalog.items) : null, [catalog.items, catalog.status]);
  const products = inspected?.products || [];
  const categoryNames = getOfficialCatalogCategories(products);
  const subcategories = getOfficialCatalogSubcategories(products, category);
  const filtered = filterOfficialCatalogProducts(products, { category, subcategory, search });

  function changeCategory(value) {
    setCategory(value);
    setSubcategory("all");
    setSelectedId("");
  }

  return <section aria-label="Vista previa privada del catálogo oficial" aria-busy={catalog.status === "loading"}>
    <div className="mb-5 rounded-3xl border border-brand-ink/10 bg-white p-5 shadow-sm sm:p-7">
      <p className="eyebrow">Vista interna · solo lectura</p>
      <h2 className="mt-2 font-serif text-2xl font-semibold text-brand-ink sm:text-3xl">Catálogo oficial · vista previa</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-brand-ink/75">Productos, presentaciones y opciones aprobadas desde la jerarquía privada. Fotografías y textos demostrativos generados con IA; provisionales y no publicados. No publicado · Sin precios, disponibilidad ni pedidos.</p>
    </div>
    {catalog.status === "loading" && <p className="rounded-2xl bg-white p-5" role="status">Cargando catálogo oficial privado…</p>}
    {catalog.status === "error" && <div className="rounded-2xl border border-rose-900/20 bg-white p-5" role="alert"><p>{getAdminCatalogErrorMessage(catalog.error)} No mostramos contenido de ejemplo.</p><button className="mt-3 min-h-11 rounded-full border border-brand-ink/20 px-5 font-semibold" onClick={() => setCatalog((state) => ({ ...state, status: "loading", error: null, retry: state.retry + 1 }))} type="button">Reintentar lectura</button></div>}
    {catalog.status === "success" && !inspected.integrity.isComplete && <div className="rounded-2xl border border-amber-700/30 bg-amber-50 p-5 text-amber-950" role="alert"><h3 className="font-semibold">Vista previa detenida por integridad</h3><p className="mt-2 text-sm">No se puede confirmar el conjunto único de {APPROVED_EDITORIAL_PRODUCT_TOTAL} productos aprobados. Detectados: {inspected.integrity.observedUniqueTotal}; faltantes: {inspected.integrity.missingIds.length}; duplicados: {inspected.integrity.duplicateIds.length}. No se muestra un catálogo sustituto.</p><button className="mt-3 min-h-11 rounded-full border border-amber-900/30 px-5 font-semibold" onClick={() => setCatalog((state) => ({ ...state, status: "loading", retry: state.retry + 1 }))} type="button">Reintentar lectura</button></div>}
    {catalog.status === "success" && inspected.integrity.isComplete && <>
      <div className="mb-5 grid gap-3 rounded-3xl border border-brand-ink/10 bg-white p-4 sm:grid-cols-3 sm:p-5">
        <label className="grid gap-1 text-sm font-semibold">Categoría
          <select className="min-h-11 min-w-0 rounded-xl border border-brand-ink/20 bg-white px-3 font-normal" value={category} onChange={(event) => changeCategory(event.target.value)}><option value="all">Todas</option>{categoryNames.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Subcategoría
          <select className="min-h-11 min-w-0 rounded-xl border border-brand-ink/20 bg-white px-3 font-normal" value={subcategory} onChange={(event) => { setSubcategory(event.target.value); setSelectedId(""); }}><option value="all">Todas</option>{subcategories.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Buscar por nombre
          <input className="min-h-11 min-w-0 rounded-xl border border-brand-ink/20 px-3 font-normal" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setSelectedId(""); }} />
        </label>
      </div>
      <p className="mb-3 text-sm text-brand-ink/70" aria-live="polite">{filtered.length} de {APPROVED_EDITORIAL_PRODUCT_TOTAL} productos aprobados.</p>
      {filtered.length === 0 ? <p className="rounded-2xl border border-dashed border-brand-ink/20 bg-white p-8 text-center">No hay productos que coincidan con estos filtros.</p> : <ul className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((product) => <li className="min-w-0 rounded-3xl border border-brand-ink/10 bg-white p-4 shadow-sm" key={product.id}>
          <ProductPhoto key={`${userId}:${product.source_id}`} product={product} userId={userId} />
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-brand-ink/65">{product.categoryName}{product.subcategoryName ? ` · ${product.subcategoryName}` : ""}</p>
          <h3 className="mt-1 font-serif text-xl font-semibold text-brand-ink">{product.name}</h3>
          {resolveOfficialCatalogDescription(product) && <p className="mt-2 line-clamp-3 text-sm leading-6 text-brand-ink/80">{resolveOfficialCatalogDescription(product)}</p>}
          <button aria-expanded={selectedId === product.id} aria-controls={`official-product-${product.id}`} className="mt-4 min-h-11 w-full rounded-full border border-brand-ink/20 px-4 font-semibold hover:bg-brand-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink" onClick={() => setSelectedId((current) => current === product.id ? "" : product.id)} type="button">{selectedId === product.id ? "Cerrar detalles" : "Ver presentaciones y opciones"}</button>
          {selectedId === product.id && <div className="mt-4 border-t border-brand-ink/10 pt-4" id={`official-product-${product.id}`}>
            <h4 className="font-semibold">Presentaciones aprobadas</h4>
            <ul className="mt-2 grid gap-2 text-sm">{product.presentations.map((item, index) => <li className="rounded-xl bg-brand-cream/60 px-3 py-2" key={`${item.type}-${index}`}>{formatOfficialPresentation(item)}</li>)}</ul>
            {product.portion_notice && <p className="mt-2 text-xs text-brand-ink/70">{product.portion_notice}</p>}
            {product.option_groups?.length > 0 && <div className="mt-4 grid gap-3">{product.option_groups.map((group) => <section key={group.name}><h4 className="font-semibold">{group.name} aprobados</h4><ul className="mt-1 flex flex-wrap gap-2">{group.options.map((option) => <li className="rounded-full bg-brand-pink/40 px-3 py-1 text-sm" key={option}>{option}</li>)}</ul></section>)}</div>}
            {product.special_dimensions_status === "pending" && <p className="mt-3 text-sm">Dimensiones físicas pendientes de aprobación.</p>}
          </div>}
        </li>)}
      </ul>}
    </>}
  </section>;
}
