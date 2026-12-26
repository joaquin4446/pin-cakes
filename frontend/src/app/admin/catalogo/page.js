import AdminCatalogDashboard from "@/components/admin-catalog-dashboard";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";

export const metadata = {
  title: "Catálogo administrativo | Pin Cakes",
  description: "Consulta privada de solo lectura para el catálogo demostrativo.",
  robots: { index: false, follow: false },
};

export default function AdminCatalogPage() {
  return (
    <>
      <SiteHeader />
      <AdminCatalogDashboard />
      <SiteFooter />
    </>
  );
}
