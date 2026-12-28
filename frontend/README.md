# Pin Cakes — Frontend

Frontend de Pin Cakes, creado con JavaScript, React y Next.js App Router. Incluye landing responsive, catálogo conectado server-side a FastAPI, carrito temporal en memoria, autenticación básica de clientes (`/registro`, `/iniciar-sesion`, `/mi-cuenta`) y un laboratorio local de solicitudes sintéticas en validación parcial. El laboratorio usa sesión/cookie TEST separada, no envía el carrito y no habilita pedidos, checkout ni actividad comercial.

## Requisitos

- Node.js `>=20.9.0` (mínimo documentado por Next.js 16; validado aquí con `v24.14.1`).
- npm.

## Desarrollo

Desde esta carpeta:

```bash
npm install
npm run dev
```

El laboratorio no se inicia con el comando normal. Su launcher separado (`npm run dev:test-lab`) exige `PINCAKES_TEST_ORDER_UI_ENABLED=true`, `PINCAKES_TEST_DATABASE_ISOLATED=true`, host `127.0.0.1` y URLs loopback HTTP de API/auth en el puerto TEST configurado. Solo lanza Next; **no inicia FastAPI/Mongo ni verifica por sí mismo la URI o base efectiva**. No usar hasta identificar y confirmar un destino Mongo local aislado terminado en `_test`, y arrancar la API TEST con su configuración validada.

Copia `.env.example` a `.env.local` y confirma que la API permita el origen exacto que usarás para Next en `PINCAKES_CORS_ORIGINS`. `.env.local` no debe versionarse. El valor público `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL` solo configura la URL HTTP de FastAPI, no es secreto. Para autenticación local usa el mismo host en ambos puertos: por defecto `localhost` (`http://localhost:3000` → `http://localhost:8000`). Si necesitas acceder a Next mediante `127.0.0.1`, esa IP está permitida explícitamente por `allowedDevOrigins` en `next.config.mjs` para el servidor de desarrollo, y FastAPI también debe permitir el origen exacto `http://127.0.0.1:3000`; `localhost` y `127.0.0.1` son orígenes distintos.

Antes de iniciar Next.js, ejecuta MongoDB local, FastAPI desde `backend/` y carga el catálogo sintético siguiendo `backend/README.md` si la base está vacía. Arranca luego el frontend; abre `http://localhost:3000`. El servidor de desarrollo usa Webpack explícitamente para compartir la integración Tailwind/PostCSS con el build.

La API de catálogo se consulta desde Server Components por `fetch` (no desde el navegador), en `http://127.0.0.1:8000` por defecto. Para cambiar el origen, configura `PINCAKES_API_BASE_URL` en el entorno privado de Next.js. La autenticación usa `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL` desde el navegador (default `http://localhost:8000`), `credentials: "include"`, y los endpoints `/api/auth/register`, `/login`, `/me` y `/logout`. El navegador gestiona la cookie HttpOnly emitida por FastAPI; no se lee ni persiste manualmente.

La ruta privada `/admin/catalogo` reutiliza AuthProvider y `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL`. ADMIN puede consultar páginas de productos/categorías en endpoints `GET /api/admin/catalog/...`; las solicitudes incluyen cookie (`credentials: "include"`), `cache: "no-store"`, abortan en navegación/cambio de usuario y no guardan payloads localmente. Hay aviso visible de “Datos demostrativos”, conteo, estados de carga/vacío/error y reintento. No se muestra precio como oferta ni hay controles o llamadas de mutación. La vista de frontend es solo UX; FastAPI vuelve a autorizar ADMIN en cada request. CUSTOMER/EMPLOYEE reciben vista denegada sin contenido y anónimos una ruta de login; el destino de login por defecto para CUSTOMER permanece `/mi-cuenta`. No se provisiona cuenta ADMIN desde la aplicación.

La página privada `/admin` es el inicio del panel: tras confirmar ADMIN en AuthProvider, obtiene los totales desde `GET /api/admin/catalog/products?page=1&page_size=1`, `GET /api/admin/catalog/categories?page=1&page_size=1` y `GET /api/admin/catalog/drafts?page=1&page_size=1`; reutiliza el cliente administrativo validado, cookie, `no-store`, abort y errores neutros. Presenta productos y categorías demostrativos, borradores privados, carga, catálogo vacío, fallo/reintento y acceso directo a `/admin/catalogo`. El aviso aclara que no son ventas ni actividad comercial; no se estiman pedidos o ingresos. CUSTOMER/EMPLOYEE no disparan estas consultas ni reciben los conteos, y la persona anónima ve el enlace de inicio de sesión con retorno local `/admin`. La navegación autenticada de ADMIN ofrece “Panel de administración”; login solo permite los retornos `/admin` y `/admin/catalogo` al rol ADMIN, y `/admin` es el destino por defecto para ADMIN. La autorización de cada endpoint permanece en FastAPI.

La pestaña **Borradores privados** consume `GET/POST/PATCH/DELETE /api/admin/catalog/drafts...` y solo carga al abrir esa pestaña con ADMIN confirmado. El GET admite `page`, `page_size` (1–100) y `search` por nombre (80 caracteres máximo, literal y sin distinción de mayúsculas); Mongo cuenta el conjunto filtrado y trae solo la página, en orden estable por fecha e ID descendentes. La UI muestra 20 por página, total de coincidencias, búsqueda sin recargar el documento y navegación anterior/siguiente; las solicitudes previas se abortan/descartan al cambiar cuenta, búsqueda o página. Permite crear y editar nombre, descripción y categoría opcional; precarga la edición, permite cancelar, conserva los campos ante fallo y confirma «Borrador actualizado» después de respuesta exitosa. El selector comparte una carga de todas las páginas de categorías demo activas, con estados de carga/error/reintento. Las mutaciones mandan cookie, `no-store` y CSRF, y el cliente valida la respuesta. La UI no crea ni publica productos y FastAPI exige configuración local habilitada y segura además de ADMIN. No se aprovisiona cuenta ADMIN ni se repite E2E 7C.2 en esta etapa.

La pestaña **Categorías preliminares** consulta `GET /api/admin/catalog/category-drafts` solo al seleccionarla y permite crear/editar con POST/PATCH protegidos por cookie y CSRF. El formulario valida nombre (3–80) y descripción opcional (máximo 300), conserva los valores ante error y permite cancelar/limpiar tanto la edición como una creación sin enviar solicitudes. Las categorías se etiquetan «Borrador · No publicado»; son privadas y el backend impone nombres únicos tras normalizar espacios y mayúsculas/minúsculas. En la pestaña **Borradores privados**, los formularios distinguen el selector «Categoría demostrativa» (categoría demo activa) del selector «Categoría preliminar» (categoría privada en estado `draft`); se permite como máximo una asociación a la vez y las tarjetas identifican el tipo y nombre. Una edición textual conserva la asociación; al cambiar o quitar la selección, el backend actualiza ambas referencias privadas de forma consistente. Esta asociación no publica ni modifica `products` o `categories`.

El estado de autenticación y el token CSRF viven solo en memoria de React. Tras recargar, el proveedor vuelve a consultar `/api/auth/me`; un 401 significa sesión anónima y un error de red/503 se muestra como estado indeterminado, no como logout. Cerrar sesión limpia el carrito temporal solo tras HTTP 204. La página de cuenta mejora navegación, pero no constituye autorización: todas las operaciones futuras deben verificar permisos en backend. Registro crea un CUSTOMER y luego requiere iniciar sesión; actualmente no verifica el correo ni crea pedidos.

En `/mi-cuenta`, un CUSTOMER autenticado puede consultar y registrar, modificar o quitar su teléfono. `src/lib/customer-profile-api.js` consume directamente `GET/PATCH /api/customers/me/profile` de FastAPI con `credentials: "include"` y `cache: "no-store"`; el navegador gestiona la cookie HttpOnly. El CSRF se conserva solo en memoria de AuthProvider y se envía como `X-CSRF-Token` al guardar. El formulario valida antes de enviar, solo confirma tras respuesta exitosa y permite cancelar sin modificar el servidor. La API valida y autoriza; no se envía un identificador de propietario. El formulario se desmonta al cambiar/cerrar sesión y descarta respuestas tardías. Un perfil aún inexistente se muestra como teléfono no agregado. No se añaden direcciones, preferencias, pedidos, verificación ni cambios a datos de usuario.

Sin FastAPI, el listado y detalle muestran errores explícitos de conexión/servicio y no sustituyen la respuesta con el fixture. El detalle conserva HTTP 404 como producto inexistente y diferencia HTTP 503 de una conexión fallida. `/api/health` es liveness y no comprueba Mongo. Las imágenes siguen siendo `null`/placeholder; esta etapa no añade almacenamiento ni carga.

## Validaciones

```bash
npm run lint
npm test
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
- `src/app/productos/page.js` obtiene categorías y productos desde FastAPI server-side, mantiene el filtrado/búsqueda/orden local sobre la respuesta API y sus metadatos noindex. `src/app/productos/[slug]/page.js` obtiene ficha y metadatos desde FastAPI; un HTTP 404 muestra 404, y fallos de conexión/503 muestran un estado de error explícito. `src/components/catalog-controls.js` es el componente cliente mínimo que sincroniza filtros con `searchParams`; usa estado/transición del router de App Router, no una librería global.
- `src/lib/catalog-api.js` es el adaptador server-side `fetch` del contrato REST. Traduce `category_id`, `price_amount`, `created_at` y `popularity_score` al modelo camelCase de React; no accede a Mongo ni incluye secretos en el navegador. El fixture `src/data/demo-catalog.js` se conserva solo para pruebas unitarias del catálogo/carrito, no como fallback de páginas.
- `src/data/demo-catalog.js` contiene categorías/productos sintéticos compatibles conceptualmente con `Product`/`Category` de `specs/DATA_MODEL.md`; no representan ofertas reales. Las imágenes son placeholders CSS neutros.
- `src/lib/catalog.js` contiene la lógica pura reutilizable: normaliza mayúsculas, tildes y espacios, filtra por categoría y texto, y ordena por popularidad de demo, precio numérico (sin precio al final) o timestamp demo. Desempata por ID y copia antes de ordenar.
- `src/components/product-card.js` renderiza datos de demo y etiqueta categoría, precio y disponibilidad como demostrativos; el nombre enlaza por teclado y puntero al detalle correspondiente.
- `src/components/product-customization-form.js` mantiene una selección con `productId`, `quantity`, `specialInstructions` y `referenceFiles`, y permite añadir una línea independiente al carrito temporal. La cantidad va de 1 a 20; las indicaciones tienen límite visible de 500 caracteres. Cada adición crea una nueva línea, incluso si el producto ya estaba seleccionado con otra personalización.
- `src/components/reference-image-picker.js` admite JPG/PNG/WebP, máximo 3 archivos de hasta 5 MiB cada uno. Las previsualizaciones usan `URL.createObjectURL` y sus URLs se revocan al eliminar o desmontar. No se usa `localStorage`, Base64, carpeta `public/` ni solicitudes de carga.
- `src/context/cart-context.js` ofrece estado React en memoria a través de `CartProvider` y Context; las líneas guardan una instantánea del producto recibido desde la API junto a la selección temporal. `src/app/layout.js` permanece Server Component. `src/components/cart-link.js` añade acceso y contador de unidades a los menús de escritorio y móvil.
- `src/lib/cart.js` contiene lógica pura de validación, adición de líneas, cantidad, eliminación, conteo y subtotal en unidades menores. Un precio `null` se representa como “Precio por confirmar” y no entra en el subtotal.
- `/carrito` muestra líneas y personalizaciones, permite cambiar cantidad, eliminar una línea o vaciar todo (con confirmación), y presenta un resumen claramente referencial. Las imágenes `File` siguen en memoria durante navegación cliente; sus object URLs de vista se crean y revocan por componente.
- Todo el carrito se pierde al recargar o salir de la aplicación. No se usa storage del navegador, cookies, backend, upload, checkout, pagos ni envío de pedidos. Las líneas y subtotales son solo una demostración, no una solicitud comercial.
- Todas las fichas y sus metadatos mantienen `noindex, nofollow`; muestran que el catálogo y precios son demostrativos y que imágenes/observaciones todavía no se guardan ni envían.
- Compartición URL: `?categoria=<id>&buscar=<texto>&orden=<opción>`; categorías también aceptan slug en URL. Valores inválidos vuelven a todos/popularidad. Los valores predeterminados se omiten al escribir URL.
- `npm test` ejecuta las pruebas unitarias con `node --test`, sin dependencia adicional.
- `src/lib/admin-catalog-api.js` valida contratos de catálogo y borradores, distingue estados HTTP, transporte y payload inválido; el panel no recurre a fixtures del frontend.
- `src/components/admin-catalog-dashboard.js` representa las vistas de catálogo de solo lectura y borradores privados, estado de rol y paginación/carga condicional. La navegación incluye el enlace admin únicamente para sesión autenticada ADMIN confirmada.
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

Etapas 3A, 3B y 4A, junto con 4B, implementaron landing, catálogo demo, fichas y carrito temporal. En 5C el listado/detalle leen la API FastAPI con datos que siguen siendo sintéticos y no ofertas; hay avisos visibles. En 6D.2 `/mi-cuenta` integra el teléfono del perfil privado de cliente implementado en el backend 6D.1. El frontend no persiste el carrito ni guarda pedidos. Administración, checkout y pagos siguen fuera de alcance.

Versiones/opciones contrastadas con [requisitos de Next.js](https://nextjs.org/docs/app/getting-started/installation), [CLI create-next-app](https://nextjs.org/docs/app/api-reference/cli/create-next-app), [integración Tailwind + Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs) y [CSS en App Router](https://nextjs.org/docs/app/getting-started/css). `package-lock.json` permite instalaciones reproducibles.