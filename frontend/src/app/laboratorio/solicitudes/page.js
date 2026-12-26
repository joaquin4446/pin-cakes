import { headers } from "next/headers";
import { notFound } from "next/navigation";
import TestOrderLaboratory from "@/components/test-order-laboratory";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Laboratorio TEST local | Pin Cakes",
  description: "Laboratorio local para solicitudes sintéticas de prueba.",
  robots: { index: false, follow: false },
};

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function isPrivateFlagEnabled(value) {
  return value === "true";
}

function isLoopbackUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function hasExpectedHost(value, configuredHost) {
  try {
    const parsed = new URL(value);
    return parsed.host.toLowerCase() === configuredHost.toLowerCase();
  } catch {
    return false;
  }
}

export default async function TestOrderLaboratoryPage() {
  const incomingHeaders = await headers();
  const hostHeader = (incomingHeaders.get("host") || "").toLowerCase();
  const host = hostHeader.startsWith("[") ? hostHeader.slice(1, hostHeader.indexOf("]")) : hostHeader.split(":")[0];
  const configuredHost = (process.env.PINCAKES_TEST_UI_HOST || "").toLowerCase();
  const apiUrl = process.env.PINCAKES_TEST_API_BASE_URL || "";
  const authApiUrl = process.env.PINCAKES_TEST_AUTH_API_BASE_URL || "";
  const enabled = process.env.NODE_ENV === "development" &&
    isPrivateFlagEnabled(process.env.PINCAKES_TEST_ORDER_UI_ENABLED) &&
    LOOPBACK_HOSTS.has(host) && configuredHost === host && hostHeader === `${host}:${process.env.PINCAKES_TEST_UI_PORT || "3001"}` &&
    hasExpectedHost(apiUrl, `${host}:${process.env.PINCAKES_TEST_API_PORT || "8001"}`) && hasExpectedHost(authApiUrl, `${host}:${process.env.PINCAKES_TEST_API_PORT || "8001"}`) &&
    isLoopbackUrl(apiUrl) && isLoopbackUrl(authApiUrl) &&
    isPrivateFlagEnabled(process.env.PINCAKES_TEST_DATABASE_ISOLATED);

  if (!enabled) notFound();

  return (
    <>
      <SiteHeader />
      <main className="page-shell min-h-[65vh] py-10 sm:py-14" id="contenido">
        <div className="mx-auto max-w-4xl">
          <p className="eyebrow">LABORATORIO — SOLO PRUEBAS</p>
          <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl">
            Laboratorio de solicitudes TEST
          </h1>
          <TestOrderLaboratory />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
