"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { AuthApiError, registerCustomer } from "@/lib/auth-api";
import { getPostLoginDestination } from "@/lib/auth-navigation";
import { getAuthErrorMessage } from "@/lib/auth-messages";

const TEST_LABORATORY = process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true";

const initialValues = { first_name: "", last_name: "", email: "", password: "", confirm_password: "" };

export default function AuthForm({ mode, returnTo = null }) {
  const isRegister = mode === "register";
  const router = useRouter();
  const { login, status, sessionError, refresh } = useAuth();
  const id = useId();
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "", form: "" }));
    setMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    const email = values.email.trim();
    if (isRegister && !values.first_name.trim()) nextErrors.first_name = "Escribe tu nombre.";
    if (isRegister && !values.last_name.trim()) nextErrors.last_name = "Escribe tu apellido.";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = "Escribe un correo electrónico válido.";
    if (!values.password) nextErrors.password = "Escribe tu contraseña.";
    else if (isRegister && (values.password.length < 12 || values.password.length > 128)) nextErrors.password = "Usa entre 12 y 128 caracteres.";
    if (isRegister && values.password !== values.confirm_password) nextErrors.confirm_password = "Las contraseñas no coinciden.";
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length) return;

    setSubmitting(true);
    try {
      if (isRegister) {
        await registerCustomer({
          first_name: values.first_name.trim(),
          last_name: values.last_name.trim(),
          email,
          password: values.password,
          confirm_password: values.confirm_password,
        });
        router.replace(TEST_LABORATORY ? "/iniciar-sesion?registro=ok&test=true" : "/iniciar-sesion?registro=ok");
        return;
      }
      const user = await login({ email, password: values.password });
      router.replace(getPostLoginDestination(user, returnTo, { testLaboratory: TEST_LABORATORY }));
    } catch (error) {
      if (error instanceof AuthApiError && error.status === 422 && error.fieldErrors) {
        setErrors({ ...error.fieldErrors, form: getAuthErrorMessage(error, mode) });
      } else {
        setErrors({ form: getAuthErrorMessage(error, mode) });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const fields = [
    ...(isRegister ? [
      { key: "first_name", label: "Nombre", type: "text", autoComplete: "given-name", maxLength: 80 },
      { key: "last_name", label: "Apellido", type: "text", autoComplete: "family-name", maxLength: 80 },
    ] : []),
    { key: "email", label: "Correo electrónico", type: "email", autoComplete: "email", maxLength: 254 },
    { key: "password", label: "Contraseña", type: "password", autoComplete: isRegister ? "new-password" : "current-password", maxLength: 128 },
    ...(isRegister ? [{ key: "confirm_password", label: "Confirma tu contraseña", type: "password", autoComplete: "new-password", maxLength: 128 }] : []),
  ];

  return (
    <form className="mt-7 grid gap-5" noValidate onSubmit={handleSubmit}>
      {fields.map(({ key, label, type, autoComplete, maxLength }) => {
        const fieldId = `${id}-${key}`;
        const errorId = `${fieldId}-error`;
        return (
          <div key={key}>
            <label className="mb-2 block text-sm font-semibold text-brand-ink" htmlFor={fieldId}>{label}</label>
            <input
              aria-describedby={errors[key] ? errorId : undefined}
              aria-invalid={Boolean(errors[key])}
              autoComplete={autoComplete}
              className="min-h-12 w-full rounded-2xl border border-brand-ink/20 bg-white px-4 py-3 text-brand-ink focus-visible:border-brand-rose-700 focus-visible:outline-2 focus-visible:outline-brand-ink"
              id={fieldId}
              maxLength={maxLength}
              name={key}
              onChange={(event) => update(key, event.target.value)}
              required
              type={type === "password" && passwordVisible ? "text" : type}
              value={values[key]}
            />
            {type === "password" && (
              <button
                aria-label={`${passwordVisible ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`}
                className="mt-2 min-h-11 rounded-xl px-2 text-sm font-semibold text-brand-rose-700 underline underline-offset-4"
                onClick={() => setPasswordVisible((visible) => !visible)}
                type="button"
              >
                {passwordVisible ? "Ocultar" : "Mostrar"} contraseña
              </button>
            )}
            {errors[key] && <p className="mt-1 text-sm text-brand-rose-700" id={errorId}>{errors[key]}</p>}
          </div>
        );
      })}
      {errors.form && <p aria-live="assertive" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-brand-rose-700" role="alert">{errors.form}</p>}
      {!isRegister && status === "indeterminate" && sessionError && (
        <div className="grid gap-2 rounded-2xl border border-amber-900/20 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p>{getAuthErrorMessage(sessionError)}</p>
          <button className="w-fit font-semibold underline underline-offset-4" onClick={() => refresh().catch(() => {})} type="button">Reintentar conexión</button>
        </div>
      )}
      {message && <p aria-live="polite" className="text-sm text-brand-ink" role="status">{message}</p>}
      <button className="button-primary w-full disabled:cursor-wait disabled:opacity-60" disabled={submitting} type="submit">
        {submitting ? "Enviando…" : isRegister ? "Crear cuenta" : "Iniciar sesión"}
      </button>
      {!TEST_LABORATORY && (isRegister ? (
        <p className="text-center text-sm text-brand-ink/80">¿Ya tienes cuenta? <Link className="font-semibold text-link" href="/iniciar-sesion">Inicia sesión</Link></p>
      ) : (
        <p className="text-center text-sm text-brand-ink/80">¿Aún no tienes cuenta? <Link className="font-semibold text-link" href="/registro">Regístrate</Link></p>
      ))}
      <p className="text-xs leading-5 text-brand-ink/70">Usa una contraseña segura que no compartas con otras personas.</p>
    </form>
  );
}
