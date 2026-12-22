# Regla: frontend

- Mantener JavaScript, React, Next.js App Router y JSX; Tailwind CSS local con `tailwindcss`, `@tailwindcss/postcss` y `postcss`, plugin PostCSS y `@import "tailwindcss"` en la hoja global importada por el layout raíz. La integración PostCSS actual usa Webpack (`--webpack`) según compatibilidad documentada por Next.js 16. No usar Play CDN ni scripts externos.
- Definir tokens CSS de marca inspirados en `docs/assets/logo/pincakes-logo.png`; los tonos actuales son propuesta y requieren revisión de contraste/aprobación.
- Separar vistas públicas y protegidas por rol (`CUSTOMER`, `EMPLOYEE`, `ADMIN`); los controles de interfaz mejoran UX, no sustituyen autorización del backend.
- Usar componentes reutilizables con responsabilidades claras; etiquetas semánticas, idioma español, teclado, contraste y responsive.
- Nunca presentar datos sintéticos como comerciales. Etapa 3B autoriza catálogo demostrativo con banner de aviso visible, precios ficticios y placeholders neutros; no usar el logo como foto de producto.
- La interfaz de catálogo permite búsqueda/categoría/orden solo en frontend y mediante URL compartible. Sin carrito, botones de compra, formulario de pedido, envío o guardado; el detalle real requiere etapa posterior.
- Mantener controles etiquetados, teclado, estados de foco, ARIA para resultados y responsive. No inventar contacto ni ruta de backend.