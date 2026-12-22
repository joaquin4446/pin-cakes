"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

const searchDebounceMs = 250;

const sortOptions = [
  { value: "popularity", label: "Popularidad (demo)" },
  { value: "price-asc", label: "Precio: menor a mayor" },
  { value: "price-desc", label: "Precio: mayor a menor" },
  { value: "newest", label: "Novedades (demo)" },
];

export default function CatalogControls({ categories, state }) {
  const router = useRouter();
  const pathname = usePathname();
  const currentParams = useSearchParams();
  const searchId = useId();
  const categoryId = useId();
  const sortId = useId();
  const [isPending, startTransition] = useTransition();
  const [searchInput, setSearchInput] = useState(state.search);
  const debounceRef = useRef(null);

  function updateParams(updates) {
    const nextParams = new URLSearchParams(currentParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (!value || (key === "categoria" && value === "all") || (key === "orden" && value === "popularity")) {
        nextParams.delete(key);
      } else {
        nextParams.set(key, value);
      }
    }
    const query = nextParams.toString();
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  function updateSearch(value) {
    setSearchInput(value);
    window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      updateParams({ buscar: value.trim().replace(/\s+/g, " ") });
      debounceRef.current = null;
    }, searchDebounceMs);
  }

  function clearSearch() {
    window.clearTimeout(debounceRef.current);
    setSearchInput("");
    updateParams({ buscar: "" });
  }

  function updateCategory(value) {
    window.clearTimeout(debounceRef.current);
    debounceRef.current = null;
    updateParams({ categoria: value, buscar: searchInput.trim().replace(/\s+/g, " ") });
  }

  function updateSort(value) {
    window.clearTimeout(debounceRef.current);
    debounceRef.current = null;
    updateParams({ orden: value, buscar: searchInput.trim().replace(/\s+/g, " ") });
  }

  return (
    <section aria-label="Filtros del catálogo" className="md:contents">
      <details className="group rounded-4xl border border-brand-ink/10 bg-white/75 p-4 shadow-[0_14px_36px_rgba(109,64,81,0.05)] md:hidden" open>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-2 font-semibold text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-ink [&::-webkit-details-marker]:hidden">
          Filtros y búsqueda
          <span aria-hidden="true" className="text-lg transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="grid gap-4 px-1 pb-2 pt-4">
          <SearchField key={`${searchId}-${state.search}`} id={searchId} value={searchInput} onChange={updateSearch} onClear={clearSearch} />
          <CategorySelect id={categoryId} categories={categories} value={state.category} onChange={updateCategory} />
          <SortSelect id={sortId} value={state.sort} onChange={updateSort} />
        </div>
      </details>

      <aside aria-label="Filtrar por categoría" className="hidden rounded-4xl border border-brand-ink/10 bg-white/75 p-5 shadow-[0_14px_36px_rgba(109,64,81,0.05)] md:col-start-1 md:row-span-2 md:row-start-1 md:block lg:p-6">
        <h2 className="font-serif text-xl font-semibold text-brand-ink">Categorías</h2>
        <ul className="mt-4 grid gap-2">
          <li><CategoryChip active={state.category === "all"} onClick={() => updateCategory("all")}>Todas las categorías</CategoryChip></li>
          {categories.map((category) => (
            <li key={category.id}>
              <CategoryChip active={state.category === category.id} onClick={() => updateCategory(category.id)}>{category.name}</CategoryChip>
            </li>
          ))}
        </ul>
      </aside>

      <div className="hidden gap-4 rounded-4xl border border-brand-ink/10 bg-white/75 p-5 shadow-[0_14px_36px_rgba(109,64,81,0.05)] md:col-start-2 md:row-start-1 md:grid md:grid-cols-[minmax(0,1fr)_minmax(13rem,0.6fr)] md:items-end lg:p-6">
        <SearchField key={`${searchId}-desktop-${state.search}`} id={`${searchId}-desktop`} value={searchInput} onChange={updateSearch} onClear={clearSearch} />
        <SortSelect id={`${sortId}-desktop`} value={state.sort} onChange={updateSort} />
      </div>
      <p aria-live="polite" className="sr-only md:col-start-2 md:row-start-1">{isPending ? "Actualizando resultados" : "Filtros actualizados"}</p>
    </section>
  );
}

function SearchField({ id, value, onChange, onClear }) {
  return (
    <div className="min-w-0">
      <label className="mb-2 block text-sm font-semibold text-brand-ink" htmlFor={id}>Buscar productos</label>
      <div className="flex min-h-12 items-center gap-2 rounded-2xl border border-brand-ink/20 bg-white px-3 focus-within:border-brand-rose-700 focus-within:ring-2 focus-within:ring-brand-rose-700/15">
        <span aria-hidden="true" className="text-lg text-brand-rose-700">⌕</span>
        <input
          autoComplete="off"
          className="min-w-0 flex-1 border-0 bg-transparent py-2 text-sm text-brand-ink outline-none placeholder:text-brand-ink/50"
          id={id}
          maxLength={80}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Nombre o descripción"
          type="search"
          value={value}
        />
        {value ? <button aria-label="Limpiar búsqueda" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-brand-ink hover:bg-brand-cream focus-visible:outline-2 focus-visible:outline-brand-ink" onClick={onClear} type="button">×</button> : null}
      </div>
    </div>
  );
}

function CategorySelect({ id, categories, value, onChange }) {
  return (
    <div className="min-w-0">
      <label className="mb-2 block text-sm font-semibold text-brand-ink" htmlFor={id}>Categoría</label>
      <select className="min-h-12 w-full rounded-2xl border border-brand-ink/20 bg-white px-3 text-sm text-brand-ink focus-visible:border-brand-rose-700 focus-visible:outline-2 focus-visible:outline-brand-rose-700" id={id} onChange={(event) => onChange(event.target.value)} value={value}>
        <option value="all">Todas las categorías</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
    </div>
  );
}

function SortSelect({ id, value, onChange }) {
  return (
    <div className="min-w-0">
      <label className="mb-2 block text-sm font-semibold text-brand-ink" htmlFor={id}>Ordenar por</label>
      <select className="min-h-12 w-full rounded-2xl border border-brand-ink/20 bg-white px-3 text-sm text-brand-ink focus-visible:border-brand-rose-700 focus-visible:outline-2 focus-visible:outline-brand-rose-700" id={id} onChange={(event) => onChange(event.target.value)} value={value}>
        {sortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  );
}

function CategoryChip({ active, children, onClick }) {
  return (
    <button aria-pressed={active} className={`min-h-10 w-full rounded-full border px-4 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink ${active ? "border-brand-ink bg-brand-ink text-white" : "border-brand-ink/15 bg-white text-brand-ink hover:bg-brand-pink/40"}`} onClick={onClick} type="button">
      {children}
    </button>
  );
}
