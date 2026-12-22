import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import {
  AboutSection,
  CategoriesPreview,
  ContactSection,
  HeroSection,
  OrderProcess,
  WhyChooseUs,
} from "@/components/landing-sections";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="contenido">
        <HeroSection />
        <CategoriesPreview />
        <AboutSection />
        <WhyChooseUs />
        <OrderProcess />
        <ContactSection />
      </main>
      <SiteFooter />
    </>
  );
}
