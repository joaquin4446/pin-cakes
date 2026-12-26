import AuthForm from "@/components/auth-form";
import Link from "next/link";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Iniciar sesión | Pin Cakes",
  description: "Inicia sesión en tu cuenta de cliente de Pin Cakes.",
  robots: { index: false, follow: false },
};

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const testLaboratory = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_PINCAKES_TEST_SESSION === "true";
  if (testLaboratory && params?.test !== "true") {
    return <main className="page-shell py-12" id="contenido"><p className="rounded-2xl bg-brand-cream p-4">Esta ruta solo está disponible para el inicio de sesión del laboratorio TEST.</p><Link className="mt-4 inline-block underline" href="/laboratorio/solicitudes">Volver al laboratorio</Link></main>;
  }
  return (
    <main className="page-shell min-h-[65vh] py-12 sm:py-16" id="contenido">
      <div className="mx-auto max-w-xl rounded-4xl border border-brand-ink/10 bg-white/80 p-5 shadow-[0_20px_60px_rgba(109,64,81,0.08)] sm:p-9">
        <p className="eyebrow">Qué gusto verte</p>
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl">Iniciar sesión</h1>
        {params?.registro === "ok" && <p aria-live="polite" className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-950" role="status">Tu cuenta se creó correctamente. Inicia sesión para continuar.</p>}
        <AuthForm mode="login" returnTo={["/admin", "/admin/catalogo"].includes(params?.next) ? params.next : null} />
      </div>
    </main>
  );
}
