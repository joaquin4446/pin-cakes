import AuthForm from "@/components/auth-form";
import Link from "next/link";

export const metadata = {
  title: "Crear cuenta | Pin Cakes",
  description: "Crea una cuenta de cliente de Pin Cakes.",
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  const testLaboratory = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true";
  if (testLaboratory) {
    return <main className="page-shell py-12" id="contenido"><p className="rounded-2xl bg-brand-cream p-4">El registro comercial está deshabilitado en el bundle del laboratorio. No se crearán cuentas aquí.</p><Link className="mt-4 inline-block underline" href="/laboratorio/solicitudes">Volver al laboratorio</Link></main>;
  }
  return (
    <main className="page-shell min-h-[65vh] py-12 sm:py-16" id="contenido">
      <div className="mx-auto max-w-xl rounded-4xl border border-brand-ink/10 bg-white/80 p-5 shadow-[0_20px_60px_rgba(109,64,81,0.08)] sm:p-9">
        <p className="eyebrow">Tu espacio Pin Cakes</p>
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl">Crear cuenta</h1>
        <p className="mt-3 text-sm leading-6 text-brand-ink/75">Regístrate con tus datos para consultar tu cuenta.</p>
        <AuthForm mode="register" />
      </div>
    </main>
  );
}
