"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { AuthApiError, getCurrentUser } from "@/lib/auth-api";
import {
  createTestOrder,
  getTestOrder,
  getTestOrderErrorMessage,
  listTestOrderFixtures,
  listTestOrders,
} from "@/lib/test-orders-api";

const NOTICE = "Esta herramienta utiliza productos ficticios y no registra pedidos reales. No realiza cobros ni confirma fabricación o entrega.";
const EMPTY_LINE = () => ({ product_id: "", quantity: "1", special_instructions: "" });

function makeIdempotencyKey() {
  if (!globalThis.crypto?.randomUUID) throw new Error("El navegador no puede generar una clave de seguridad para este intento.");
  return `test-${globalThis.crypto.randomUUID()}`;
}

function normalizePayload(lines, instructions) {
  return {
    items: lines.map((line) => ({
      product_id: line.product_id,
      quantity: Number(line.quantity),
      ...(line.special_instructions.trim()
        ? { customization: { special_instructions: line.special_instructions.trim() } }
        : {}),
    })),
    ...(instructions.trim() ? { special_instructions: instructions.trim() } : {}),
  };
}

function describeOrder(order) {
  const count = order.items.reduce((total, item) => total + item.quantity, 0);
  return `Solicitud ${order.id.slice(-8)} · ${count} unidad${count === 1 ? "" : "es"}`;
}

function LaboratoryContent() {
  const { user, status, refresh } = useAuth();
  const [fixtures, setFixtures] = useState([]);
  const [lines, setLines] = useState([EMPTY_LINE()]);
  const [instructions, setInstructions] = useState("");
  const [orders, setOrders] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attemptKeyError, setAttemptKeyError] = useState("");
  const requestSequence = useRef(0);
  const submitLock = useRef(false);
  const mounted = useRef(false);
  const attempt = useRef(null);
  const operationController = useRef(null);
  const ownerId = user?.id;
  const canUse = status === "authenticated" && user?.role?.toUpperCase() === "CUSTOMER";

  const payload = useMemo(() => {
    if (!lines.length || lines.some((line) => !line.product_id || !/^(?:[1-9]|1[0-9]|20)$/.test(line.quantity))) return null;
    if (lines.some((line) => line.special_instructions.length > 500) || instructions.length > 500) return null;
    return normalizePayload(lines, instructions);
  }, [instructions, lines]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operationController.current?.abort();
      requestSequence.current += 1;
    };
  }, []);

  const loadData = useCallback(async (signal, sequence) => {
    setLoading(true);
    setError("");
    try {
      const [choices, result] = await Promise.all([
        listTestOrderFixtures({ signal }),
        listTestOrders({ limit: 10, signal }),
      ]);
      if (!mounted.current || signal.aborted || sequence !== requestSequence.current) return;
      setFixtures(choices);
      setOrders(result.items);
      setNextCursor(result.next_cursor);
    } catch (cause) {
      if (!mounted.current || signal.aborted || sequence !== requestSequence.current) return;
      if (cause instanceof AuthApiError && cause.status === 401) refresh().catch(() => {});
      setError(getTestOrderErrorMessage(cause));
    } finally {
      if (mounted.current && !signal.aborted && sequence === requestSequence.current) setLoading(false);
    }
  }, [refresh]);

  useEffect(() => {
    const sequence = ++requestSequence.current;
    const controller = new AbortController();
    attempt.current = null;
    submitLock.current = false;
    if (canUse) loadData(controller.signal, sequence);
    else setLoading(false);
    return () => {
      controller.abort();
      if (requestSequence.current === sequence) requestSequence.current += 1;
    };
  }, [canUse, ownerId, loadData]);

  function updateLine(index, field, value) {
    setLines((current) => current.map((line, lineIndex) => (
      lineIndex === index ? { ...line, [field]: value } : line
    )));
    attempt.current = null;
    setError("");
  }

  function addLine() {
    if (lines.length < 10) {
      setLines((current) => [...current, EMPTY_LINE()]);
      attempt.current = null;
    }
  }

  function removeLine(index) {
    if (lines.length > 1) {
      setLines((current) => current.filter((_, lineIndex) => lineIndex !== index));
      attempt.current = null;
    }
  }

  async function loadNextPage() {
    if (!nextCursor || loading) return;
    const sequence = ++requestSequence.current;
    const controller = new AbortController();
    operationController.current?.abort();
    operationController.current = controller;
    setLoading(true);
    setError("");
    try {
      const result = await listTestOrders({ cursor: nextCursor, limit: 10, signal: controller.signal });
      if (!mounted.current || sequence !== requestSequence.current || ownerId !== user?.id) return;
      setOrders((current) => [...current, ...result.items]);
      setNextCursor(result.next_cursor);
    } catch (cause) {
      if (mounted.current && sequence === requestSequence.current) setError(getTestOrderErrorMessage(cause));
    } finally {
      if (mounted.current && sequence === requestSequence.current) setLoading(false);
      if (operationController.current === controller) operationController.current = null;
    }
  }

  async function showOrder(orderId) {
    const sequence = ++requestSequence.current;
    const controller = new AbortController();
    operationController.current?.abort();
    operationController.current = controller;
    setSelectedOrder(null);
    setDetailLoading(true);
    setDetailError("");
    setError("");
    try {
      const order = await getTestOrder(orderId, { signal: controller.signal });
      if (!mounted.current || sequence !== requestSequence.current || ownerId !== user?.id) return;
      setSelectedOrder(order);
    } catch (cause) {
      if (mounted.current && sequence === requestSequence.current) setDetailError(getTestOrderErrorMessage(cause, "detail"));
    } finally {
      if (mounted.current && sequence === requestSequence.current) setDetailLoading(false);
      if (operationController.current === controller) operationController.current = null;
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (submitLock.current || !canUse || !payload || fixtures.length === 0) return;
    const snapshot = JSON.stringify(payload);
    let key;
    try {
      key = attempt.current?.payload === snapshot ? attempt.current.key : makeIdempotencyKey();
    } catch {
      setAttemptKeyError("Este navegador no puede crear una clave de intento segura; no se envió nada.");
      return;
    }
    setAttemptKeyError("");
    attempt.current = { payload: snapshot, key };
    submitLock.current = true;
    operationController.current?.abort();
    const controller = new AbortController();
    operationController.current = controller;
    const sequence = ++requestSequence.current;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const identity = await getCurrentUser();
      if (!mounted.current || sequence !== requestSequence.current) return;
      if (identity.user.id !== ownerId || identity.user.role.toUpperCase() !== "CUSTOMER") {
        refresh().catch(() => {});
        throw new Error("La cuenta cambió. Revisa la sesión antes de enviar el formulario.");
      }
      const order = await createTestOrder(payload, {
        csrfToken: identity.csrfToken,
        idempotencyKey: key,
        signal: controller.signal,
      });
      if (!mounted.current || sequence !== requestSequence.current || ownerId !== user?.id) return;
      attempt.current = null;
      setSelectedOrder(order);
      setNotice("Solicitud sintética registrada en el entorno TEST; no representa una compra ni una confirmación comercial.");
      listTestOrders({ limit: 10, signal: controller.signal }).then((latest) => {
        if (!mounted.current || sequence !== requestSequence.current || ownerId !== user?.id) return;
        setOrders(latest.items);
        setNextCursor(latest.next_cursor);
      }).catch(() => {
        if (mounted.current && sequence === requestSequence.current) {
          setNotice("Solicitud sintética registrada en TEST; el historial no se pudo actualizar. Puedes volver a cargarlo.");
        }
      });
    } catch (cause) {
      if (mounted.current && sequence === requestSequence.current) {
        if (cause instanceof AuthApiError && cause.status === 401) refresh().catch(() => {});
        setError(getTestOrderErrorMessage(cause));
      }
    } finally {
      submitLock.current = false;
      if (mounted.current && sequence === requestSequence.current) setSubmitting(false);
      if (operationController.current === controller) operationController.current = null;
    }
  }

  if (status === "loading") {
    return <p className="mt-6 text-sm text-brand-ink/75" role="status">Verificando la sesión para el laboratorio…</p>;
  }
  if (status === "indeterminate") {
    return (
      <div className="mt-6 rounded-3xl border border-amber-900/20 bg-amber-50 p-5 text-amber-950" role="alert">
        <p>No pudimos confirmar tu sesión. No se enviará ninguna solicitud.</p>
        <button className="button-secondary mt-4" onClick={() => refresh().catch(() => {})} type="button">Volver a verificar</button>
      </div>
    );
  }
  if (!canUse) {
    return <p className="mt-6 rounded-2xl bg-brand-cream p-4 text-sm leading-6 text-brand-ink/80" role="status">El laboratorio requiere una sesión autenticada de cliente. No se han enviado datos.</p>;
  }

  return (
    <div className="mt-7 grid gap-8">
      <p className="rounded-2xl border border-amber-900/15 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-950" role="note">{NOTICE}</p>
      <p className="rounded-xl border border-rose-900/20 bg-rose-50 px-4 py-3 text-sm font-bold uppercase tracking-wide text-rose-950">LABORATORIO — SOLO PRUEBAS</p>
      <section aria-labelledby="test-summary-heading" className="rounded-2xl border border-brand-ink/10 bg-white p-4">
        <h2 className="font-semibold text-brand-ink" id="test-summary-heading">Resumen previo</h2>
        <p className="mt-2 text-sm text-brand-ink/75">{payload ? `${payload.items.length} línea${payload.items.length === 1 ? "" : "s"} · ${payload.items.reduce((total, item) => total + item.quantity, 0)} unidades · opciones sintéticas TEST` : "Completa productos, cantidades e instrucciones para revisar el resumen."}</p>
        {payload?.items.map((item, index) => {
          const selected = fixtures.find((fixture) => fixture.id === item.product_id);
          return <p className="mt-1 text-sm text-brand-ink/75" key={`${item.product_id}-${index}`}>{selected?.name || "Producto TEST"} · cantidad {item.quantity}</p>;
        })}
        {instructions.trim() && <p className="mt-2 text-sm text-brand-ink/75">Nota: {instructions.trim()}</p>}
      </section>

      <section aria-labelledby="new-test-request" className="rounded-3xl border border-brand-ink/10 bg-white/90 p-5 shadow-[0_16px_45px_rgba(109,64,81,0.06)] sm:p-8">
        <h2 className="font-serif text-2xl font-semibold text-brand-ink" id="new-test-request">Crear solicitud sintética</h2>
        <p className="mt-2 text-sm leading-6 text-brand-ink/75">Usa solo las opciones ficticias marcadas para TEST. No hay carrito, dirección, precio ni archivos.</p>
        {error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-brand-rose-700" role="alert">{error}</p>}
        {attemptKeyError && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-brand-rose-700" role="alert">{attemptKeyError}</p>}
        {notice && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{notice}</p>}
        {loading && <p className="mt-4 text-sm text-brand-ink/70" role="status">Cargando las opciones TEST…</p>}
        {!loading && fixtures.length === 0 && <p className="mt-4 text-sm text-brand-ink/75">No hay productos sintéticos disponibles. No se puede crear una solicitud.</p>}

        <form className="mt-6 grid gap-6" onSubmit={submit}>
          {lines.map((line, index) => (
            <fieldset className="grid gap-4 rounded-2xl border border-brand-ink/10 bg-brand-cream/45 p-4 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end" key={index}>
              <legend className="px-2 text-sm font-semibold text-brand-ink">Producto de prueba {index + 1}</legend>
              <label className="grid gap-2 text-sm font-semibold text-brand-ink" htmlFor={`test-product-${index}`}>
                Producto ficticio
                <select className="min-h-12 w-full rounded-xl border border-brand-ink/20 bg-white px-3 font-normal" id={`test-product-${index}`} onChange={(event) => updateLine(index, "product_id", event.target.value)} required value={line.product_id}>
                  <option value="">Selecciona un producto TEST</option>
                  {fixtures.map((fixture) => <option key={fixture.id} value={fixture.id}>{fixture.name}</option>)}
                </select>
              </label>
              <label className="grid gap-2 text-sm font-semibold text-brand-ink" htmlFor={`test-quantity-${index}`}>
                Cantidad (1–20)
                <input className="min-h-12 w-full rounded-xl border border-brand-ink/20 bg-white px-3 font-normal" id={`test-quantity-${index}`} inputMode="numeric" max="20" min="1" onChange={(event) => updateLine(index, "quantity", event.target.value)} required type="number" value={line.quantity} />
              </label>
              <button className="button-secondary sm:col-span-3 sm:justify-self-start" disabled={lines.length === 1 || submitting} onClick={() => removeLine(index)} type="button">Quitar producto</button>
              <label className="grid gap-2 text-sm font-semibold text-brand-ink sm:col-span-3" htmlFor={`test-custom-${index}`}>
                Instrucciones ficticias para esta línea (opcional)
                <textarea className="min-h-24 w-full rounded-xl border border-brand-ink/20 bg-white px-3 py-2 font-normal" id={`test-custom-${index}`} maxLength={500} onChange={(event) => updateLine(index, "special_instructions", event.target.value)} value={line.special_instructions} />
              </label>
            </fieldset>
          ))}
          <button className="button-secondary justify-self-start" disabled={lines.length >= 10 || submitting || fixtures.length === 0} onClick={addLine} type="button">Agregar línea ({lines.length}/10)</button>
          <label className="grid gap-2 text-sm font-semibold text-brand-ink" htmlFor="test-instructions">
            Nota general (opcional)
            <textarea className="min-h-24 w-full rounded-xl border border-brand-ink/20 bg-white px-3 py-2 font-normal" id="test-instructions" maxLength={500} onChange={(event) => { setInstructions(event.target.value); attempt.current = null; }} value={instructions} />
          </label>
          <button className="button-primary w-full disabled:cursor-not-allowed disabled:opacity-50 sm:w-fit" disabled={submitting || loading || !payload || fixtures.length === 0} type="submit">{submitting ? "Enviando al entorno TEST…" : "Enviar solicitud sintética"}</button>
        </form>
      </section>

      <section aria-labelledby="test-history-heading" className="rounded-3xl border border-brand-ink/10 bg-white/90 p-5 shadow-[0_16px_45px_rgba(109,64,81,0.06)] sm:p-8">
        <h2 className="font-serif text-2xl font-semibold text-brand-ink" id="test-history-heading">Solicitudes de tu cuenta en TEST</h2>
        <p className="mt-2 text-sm text-brand-ink/75">El historial inicial se carga al confirmar tu sesión. Solo verás solicitudes asociadas a esa cuenta TEST.</p>
        {loading ? <p className="mt-4 text-sm text-brand-ink/75" role="status">Consultando historial…</p> : orders.length === 0 ? <p className="mt-4 text-sm text-brand-ink/75">No hay solicitudes sintéticas en esta cuenta.</p> : (
          <ul className="mt-4 grid gap-3">
            {orders.map((order) => <li key={order.id}><button className="w-full rounded-2xl border border-brand-ink/15 bg-white p-4 text-left text-sm font-semibold text-brand-ink hover:bg-brand-cream" onClick={() => showOrder(order.id)} type="button">{describeOrder(order)}</button></li>)}
          </ul>
        )}
        {nextCursor && <button className="button-secondary mt-5" disabled={loading} onClick={loadNextPage} type="button">Cargar más solicitudes</button>}
        {detailLoading && <p className="mt-4 text-sm text-brand-ink/70" role="status">Consultando el detalle…</p>}
        {detailError && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-brand-rose-700" role="alert">{detailError}</p>}
        {selectedOrder && (
          <article aria-labelledby="selected-test-order" className="mt-6 rounded-2xl border border-brand-ink/10 bg-brand-cream/60 p-4" aria-live="polite">
            <h3 className="font-semibold text-brand-ink" id="selected-test-order">Detalle sintético · {selectedOrder.id.slice(-8)}</h3>
            <p className="mt-2 text-sm text-brand-ink/75">Estado técnico: {selectedOrder.status}. No confirma fabricación, disponibilidad comercial ni entrega.</p>
            <ul className="mt-3 grid gap-2 text-sm text-brand-ink/85">
              {selectedOrder.items.map((item, index) => <li key={`${item.product_id}-${index}`}>{item.product_snapshot.name} · cantidad {item.quantity}{item.customization?.special_instructions ? ` · ${item.customization.special_instructions}` : ""}</li>)}
            </ul>
            {selectedOrder.special_instructions && <p className="mt-3 text-sm text-brand-ink/80">Nota: {selectedOrder.special_instructions}</p>}
          </article>
        )}
      </section>
    </div>
  );
}

export default function TestOrderLaboratory() {
  const { user } = useAuth();
  return <LaboratoryContent key={user?.id || "anonymous"} />;
}
