# Pin Cakes — Frontend

Frontend base de Pin Cakes, creado con JavaScript, React y Next.js App Router. La portada actual es provisional: presenta la marca e indica que la tienda está en desarrollo. No incluye catálogo, pedidos, carrito, autenticación ni backend.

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
- `src/app/layout.js` define idioma español, título/descripción y `noindex` para esta página temporal.
- Logo copiado sin edición desde `../../docs/assets/logo/pincakes-logo.png` a `public/brand/pincakes-logo.png`; SHA-256: `45192DA5297C8003594A62F677D7727F10F9576A248819335CD52573DEFB48EC`.
- La landing no inventa productos, precios, contactos ni dominio. Los tonos son provisionales y deben revisarse para el diseño definitivo.

Versiones/opciones contrastadas con [requisitos de Next.js](https://nextjs.org/docs/app/getting-started/installation), [CLI create-next-app](https://nextjs.org/docs/app/api-reference/cli/create-next-app), [integración Tailwind + Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs) y [CSS en App Router](https://nextjs.org/docs/app/getting-started/css). `package-lock.json` permite instalaciones reproducibles.