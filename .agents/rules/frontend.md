# Regla: frontend

- Mantener JavaScript, React, Next.js App Router y JSX; Tailwind CSS local con `tailwindcss`, `@tailwindcss/postcss` y `postcss`, plugin PostCSS y `@import "tailwindcss"` en la hoja global importada por el layout raíz. La integración PostCSS actual usa Webpack (`--webpack`) según compatibilidad documentada por Next.js 16. No usar Play CDN ni scripts externos.
- Definir tokens CSS de marca inspirados en `docs/assets/logo/pincakes-logo.png`; los tonos actuales son propuesta y requieren revisión de contraste/aprobación.
- Separar vistas públicas y protegidas por rol (`CUSTOMER`, `EMPLOYEE`, `ADMIN`); los controles de interfaz mejoran UX, no sustituyen autorización del backend.
- Usar componentes reutilizables con responsabilidades claras; etiquetas semánticas, idioma español, teclado, contraste y responsive.
- No inventar productos, precios, testimonios, contactos, logo ni URL. Consultar la especificación y pedir confirmación.
- Etapa 3A autoriza únicamente landing y navegación por secciones. No simular envío/guardado ni renderizar formularios de pedido. Catálogo funcional, rutas y pantallas de etapas posteriores requieren autorización y contenido comercial verificado.