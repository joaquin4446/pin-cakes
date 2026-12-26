import AdminHomeDashboard from "@/components/admin-home-dashboard";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";

export const metadata = {
  title: "Panel de administración | Pin Cakes",
  description: "Resumen privado del catálogo demostrativo de Pin Cakes.",
  robots: { index: false, follow: false },
};

export default function AdminHomePage() {
  return (
    <>
      <SiteHeader />
      <AdminHomeDashboard />
      <SiteFooter />
    </>
  );
}
