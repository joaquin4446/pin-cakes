# Pin Cakes — Frontend

Frontend de Pin Cakes, creado con JavaScript, React y Next.js App Router. La portada es una landing comercial responsive con secciones de marca y una vista previa de categorías aún no confirmadas. No incluye catálogo funcional, pedidos, carrito, autenticación ni backend.

## Requisitos

- Node.js `>=20.9.0` (mínimo documentado por Next.js 16; validado aquí con `v24.14.1`).
- npm.

## Desarrollo

Desde esta carpeta:

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`. El servidor de desarrollo usa Webpack explícitamente para compartir la integración Tailwind/PostCSS con el build.

## Validaciones

```bash
npm run lint
npm run build
npm start
npm audit
```

`npm start` sirve la compilación generada por `npm run build`.

## Tecnologías y decisiones

- Next.js `16.5.3`, React y React DOM `19.3.1`; JavaScript, JSX, App Router y código de aplicación bajo `src/`.
- Tailwind CSS `4.3.5` como dependencia local; PostCSS `8.5.35` y `@tailwindcss/postcss` `4.3.5` configuran el build. No se usa CDN.
- Next.js 16 usa Turbopack por defecto. Su documentación recomienda el loader `@tailwindcss/turbopack` para esa integración y reserva `@tailwindcss/postcss` para Webpack/Rspack. Para respetar la decisión aprobada de PostCSS local, `dev` y `build` fijan Webpack (`--webpack`).
- `postcss.config.mjs` registra el plugin; `src/app/globals.css` importa Tailwind y declara tokens provisionales de marca.
- `src/app/layout.js` define idioma español, título/descripción y mantiene `noindex` durante el desarrollo.
- `src/app/page.js` compone header, secciones y footer desde `src/components/`.
- `src/components/site-header.js` y `site-footer.js` comparten enlaces internos de `navigation.js`; el menú móvil usa `<details>/<summary>` nativo y accesible, sin JavaScript cliente.
- `src/components/landing-sections.js` contiene hero, vista previa de categorías, presentación de marca, valores, proceso futuro de pedido y contacto pendiente. Son Server Components, sin interactividad de backend.
- Los mosaicos de categorías son placeholders identificados como tales, no productos/categorías reales. No hay precios ni fotografías comerciales sin autorización.
- El proceso describe los pasos previstos y aclara que el sistema todavía no recibe ni guarda solicitudes.
- La navegación usa anclas a secciones existentes; los CTA son enlaces internos, sin formularios que simulen guardar datos.
- Logo copiado sin edición desde `../../docs/assets/logo/pincakes-logo.png` a `public/brand/pincakes-logo.png`; SHA-256: `45192DA5297C8003594A62F677D7727F10F9576A248819335CD52573DEFB48EC`.
- La landing no inventa productos, precios, contactos ni dominio. Los tonos son provisionales y deben revisarse para el diseño definitivo.

## Datos comerciales pendientes

Categorías y catálogo, textos definitivos de marca e historia, equipo, productos, imágenes autorizadas, precios o política de cotización, disponibilidad, entrega/recogida, anticipación, canales de contacto, ubicación, horarios, dominio y aprobación de la identidad cromática. No publicar datos ni habilitar pedidos hasta su confirmación y la implementación del sistema real.

## Estado de etapa y comprobaciones

Etapa 3A implementa solo la landing. Se verificó lint, build de producción con Webpack, `npm audit` (0 vulnerabilidades) y navegación visual a 390, 768 y 1440 px; también menú móvil, anclas, logo, `noindex` y ausencia de overflow/errores de consola. Catálogo funcional, carrito, pedidos, autenticación y backend siguen fuera de alcance.

Versiones/opciones contrastadas con [requisitos de Next.js](https://nextjs.org/docs/app/getting-started/installation), [CLI create-next-app](https://nextjs.org/docs/app/api-reference/cli/create-next-app), [integración Tailwind + Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs) y [CSS en App Router](https://nextjs.org/docs/app/getting-started/css). `package-lock.json` permite instalaciones reproducibles.