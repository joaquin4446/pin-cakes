"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { getAuthErrorMessage } from "@/lib/auth-messages";
import {
  CustomerProfileApiError,
  getCustomerProfile,
  getCustomerProfileErrorMessage,
} from "@/lib/customer-profile-api";

function validatePhone(value) {
  const phone = value.trim();
  if (!phone) return null;
  if (phone.length > 32 || !/^\+?[0-9](?:[0-9 .()/-]*[0-9])?$/.test(phone)) {
    return "Usa solo dígitos, un + inicial y separadores comunes.";
  }
  const digitCount = (phone.match(/[0-9]/g) || []).length;
  return digitCount < 7 || digitCount > 15
    ? "El teléfono debe contener entre 7 y 15 dígitos."
    : null;
}

function CustomerProfileSection({ user, refresh, saveCustomerPhone }) {
  const [profile, setProfile] = useState(null);
  const [profileStatus, setProfileStatus] = useState("loading");
  const [profileError, setProfileError] = useState("");
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [phoneMessage, setPhoneMessage] = useState("");
  const [savingPhone, setSavingPhone] = useState(false);
  const profileRequest = useRef(0);
  const phoneInput = useRef(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const loadProfile = useCallback(async (signal, requestId) => {
    setProfileStatus("loading");
    setProfileError("");
    try {
      const result = await getCustomerProfile({ signal });
      if (!mounted.current || signal.aborted || profileRequest.current !== requestId) return;
      setProfile(result);
      setPhoneDraft(result.phone || "");
      setProfileStatus("ready");
    } catch (error) {
      if (!mounted.current || signal.aborted || profileRequest.current !== requestId) return;
      if (error instanceof CustomerProfileApiError && error.status === 401) {
        refresh().catch(() => {});
      }
      setProfile(null);
      setProfileError(getCustomerProfileErrorMessage(error));
      setProfileStatus("error");
    }
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++profileRequest.current;
    loadProfile(controller.signal, requestId);
    return () => {
      controller.abort();
      if (profileRequest.current === requestId) profileRequest.current += 1;
    };
  }, [loadProfile]);

  useEffect(() => {
    if (editingPhone) phoneInput.current?.focus();
  }, [editingPhone]);

  function beginPhoneEdit() {
    setPhoneDraft(profile?.phone || "");
    setPhoneError("");
    setPhoneMessage("");
    setEditingPhone(true);
  }

  function cancelPhoneEdit() {
    setPhoneDraft(profile?.phone || "");
    setPhoneError("");
    setPhoneMessage("");
    setEditingPhone(false);
  }

  async function submitPhone(event) {
    event.preventDefault();
    const error = validatePhone(phoneDraft);
    if (error) {
      setPhoneError(error);
      setPhoneMessage("");
      phoneInput.current?.focus();
      return;
    }
    const ownerId = user.id;
    const requestId = ++profileRequest.current;
    setSavingPhone(true);
    setPhoneError("");
    setPhoneMessage("");
    try {
      const updated = await saveCustomerPhone(phoneDraft.trim() || null, ownerId);
      if (!mounted.current || profileRequest.current !== requestId) return;
      setProfile(updated);
      setPhoneDraft(updated.phone || "");
      setEditingPhone(false);
      setPhoneMessage(updated.phone ? "Teléfono guardado." : "Teléfono eliminado.");
    } catch (error) {
      if (!mounted.current || profileRequest.current !== requestId) return;
      if (error instanceof CustomerProfileApiError && error.status === 401) {
        refresh().catch(() => {});
      }
      setPhoneError(getCustomerProfileErrorMessage(error));
    } finally {
      if (mounted.current && profileRequest.current === requestId) setSavingPhone(false);
    }
  }

  async function retryProfileLoad() {
    const requestId = ++profileRequest.current;
    const controller = new AbortController();
    await loadProfile(controller.signal, requestId);
  }

  if (profileStatus === "loading") {
    return <p aria-live="polite" className="mt-3 text-sm text-brand-ink/75" role="status">Consultando tu teléfono…</p>;
  }
  if (profileStatus === "error") {
    return (
      <div className="mt-3" role="status">
        <p className="text-sm text-brand-rose-700">{profileError}</p>
        <button className="button-secondary mt-3" onClick={retryProfileLoad} type="button">Reintentar</button>
      </div>
    );
  }
  if (!editingPhone) {
    return (
      <>
        <div className="mt-3 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="break-all text-brand-ink">{profile?.phone || "Aún no has agregado un teléfono de contacto"}</p>
          <button className="button-secondary" onClick={beginPhoneEdit} type="button">{profile?.phone ? "Editar teléfono" : "Agregar teléfono"}</button>
        </div>
        {phoneMessage && <p aria-live="polite" className="mt-3 text-sm text-brand-ink/75" role="status">{phoneMessage}</p>}
      </>
    );
  }

  return (
    <form className="mt-4 grid gap-3" onSubmit={submitPhone}>
      <label className="grid gap-2 text-sm font-semibold text-brand-ink" htmlFor="customer-phone">
        Teléfono de contacto
        <input
          autoComplete="tel"
          aria-describedby={phoneError ? "customer-phone-error" : undefined}
          aria-invalid={Boolean(phoneError)}
          className="min-h-12 w-full rounded-xl border border-brand-ink/20 bg-white px-4 font-normal outline-none focus:border-brand-ink focus:ring-2 focus:ring-brand-ink/20"
          id="customer-phone"
          maxLength={32}
          onChange={(event) => {
            setPhoneDraft(event.target.value);
            setPhoneError("");
            setPhoneMessage("");
          }}
          ref={phoneInput}
          type="tel"
          value={phoneDraft}
        />
      </label>
      {phoneError && <p className="text-sm text-brand-rose-700" id="customer-phone-error">{phoneError}</p>}
      <p className="text-xs leading-5 text-brand-ink/65">Usa entre 7 y 15 dígitos. Puedes incluir +, espacios, paréntesis, puntos, guiones o barras.</p>
      <div className="flex flex-wrap gap-3">
        <button className="button-primary disabled:cursor-wait disabled:opacity-60" disabled={savingPhone} type="submit">{savingPhone ? "Guardando…" : "Guardar teléfono"}</button>
        <button className="button-secondary" disabled={savingPhone} onClick={cancelPhoneEdit} type="button">Cancelar</button>
        {phoneDraft.trim() && <button className="button-secondary" disabled={savingPhone} onClick={() => { setPhoneDraft(""); setPhoneError(""); setPhoneMessage("El teléfono se quitará al guardar."); }} type="button">Quitar teléfono</button>}
      </div>
      {phoneMessage && <p aria-live="polite" className="text-sm text-brand-ink/75" role="status">{phoneMessage}</p>}
    </form>
  );
}

export default function AccountContent() {
  const { user, status, sessionError, refresh, saveCustomerPhone } = useAuth();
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
      <section aria-labelledby="contact-heading" className="mt-7 border-t border-brand-ink/10 pt-6">
        <h3 className="font-serif text-xl font-semibold text-brand-ink" id="contact-heading">Información de contacto</h3>
        {user.role.toUpperCase() !== "CUSTOMER" ? (
          <p className="mt-3 text-sm leading-6 text-brand-ink/75">La edición del perfil de contacto está disponible únicamente para cuentas de cliente.</p>
        ) : null}
        {user.role.toUpperCase() === "CUSTOMER" && status === "authenticated" && (
          <CustomerProfileSection key={user.id} user={user} refresh={refresh} saveCustomerPhone={saveCustomerPhone} />
        )}
      </section>
      <p className="mt-6 rounded-2xl bg-brand-cream px-4 py-3 text-sm leading-6 text-brand-ink/80">Los pedidos aún no están disponibles en esta cuenta.</p>
      <Link className="button-secondary mt-5" href="/productos">Explorar productos</Link>
    </section>
  );
}
