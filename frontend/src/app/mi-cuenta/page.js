import AccountContent from "@/components/account-content";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";

export const metadata = {
  title: "Mi cuenta | Pin Cakes",
  description: "Consulta los datos básicos de tu cuenta de cliente Pin Cakes.",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return (
    <>
      <SiteHeader />
      <main className="page-shell min-h-[65vh] py-12 sm:py-16" id="contenido">
        <div className="mx-auto max-w-3xl">
          <p className="eyebrow">Tu espacio Pin Cakes</p>
          <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-brand-ink sm:text-4xl">Mi cuenta</h1>
          <AccountContent />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
