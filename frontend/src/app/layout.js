import "./globals.css";
import { CartProvider } from "@/context/cart-context";
import { AuthProvider } from "@/context/auth-context";

export const metadata = {
  title: "Pin Cakes | Repostería para celebrar a tu manera",
  description:
    "Conoce Pin Cakes, un emprendimiento de repostería que prepara un espacio para descubrir opciones dulces y personalizadas.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="es" data-scroll-behavior="smooth">
      <body>
        <AuthProvider>
          <CartProvider>{children}</CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
