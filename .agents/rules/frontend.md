# Regla: frontend

- Mantener JavaScript, React, Next.js App Router y JSX; preparar Tailwind CSS con dependencias npm `tailwindcss`, `@tailwindcss/postcss` y `postcss`, plugin PostCSS y `@import "tailwindcss"` en la hoja global importada por el layout raíz. No usar Play CDN ni scripts externos; verificar versiones estables compatibles al iniciar scaffold.
- Definir tokens CSS de marca inspirados en `docs/assets/logo/pincakes-logo.png`; los tonos actuales son propuesta y requieren revisión de contraste/aprobación.
- Separar vistas públicas y protegidas por rol (`CUSTOMER`, `EMPLOYEE`, `ADMIN`); los controles de interfaz mejoran UX, no sustituyen autorización del backend.
- Usar componentes reutilizables con responsabilidades claras; etiquetas semánticas, idioma español, teclado, contraste y responsive.
- No inventar productos, precios, testimonios, contactos, logo ni URL. Consultar la especificación y pedir confirmación.
- No renderizar formularios o pantallas antes de la autorización de la etapa correspondiente; agregar pruebas de componentes al implementar.