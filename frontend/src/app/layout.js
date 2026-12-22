import "./globals.css";

export const metadata = {
  title: "Pin Cakes | Cakes & Desserts",
  description:
    "Pin Cakes: un espacio de cakes y postres que pronto estará listo para ti.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
