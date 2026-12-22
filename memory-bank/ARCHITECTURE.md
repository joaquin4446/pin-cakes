# Arquitectura propuesta

```text
Público / paneles Next.js App Router (React/JSX, Tailwind local + PostCSS)
                         | (Server Components: fetch no-store)
                         v
FastAPI + Pydantic — catálogo público 5B y GET /api/health
    | (etapa futura: identidad, RBAC y autorización contextual)
    | PyMongo Async AsyncMongoClient (lifespan por app)
    v
MongoDB — categorías/productos sintéticos; seed local explícito
    +-- GridFS para imágenes (fuera de alcance; validar en etapa futura)
```

El navegador muestra rutas públicas y vistas protegidas por rol, pero no otorga permisos. FastAPI es autoridad para sesión, identidad, rol, estado de cuenta, propiedad/asignación en cada acción y acceso a imágenes. Las cookies seguras requieren diseñar CSRF, SameSite, expiración, revocación y topología de despliegue. Los secretos permanecen en backend/entorno.

Next.js: público, cuenta CUSTOMER, operación EMPLOYEE y administración ADMIN como grupos de rutas conceptuales (sin páginas creadas). Tailwind se instala localmente con npm y plugin PostCSS; la hoja global importa Tailwind y tokens CSS basados en el logo/paleta aprobada. En Etapa 5C Next.js consume server-side la API FastAPI; la URL origen se configura con `PINCAKES_API_BASE_URL` privada y las consultas no usan caché.

FastAPI valida esquemas Pydantic, aplica reglas y coordina persistencia mediante `app/api/routes`, `app/schemas`, `app/repositories` y `app/core`. PyMongo Async mantiene un `AsyncMongoClient` por app dentro del lifespan y cierra al apagar; no se hace ping al iniciar. `GET /api/health` permanece liveness independiente. `GET /api/categories`, `GET /api/products` y `GET /api/products/{slug}` son lectura pública de contenido `is_demo`; el listado y detalle conservan `available`, `quote_required` y `unavailable`. El seed local explícito aplica upserts por slug e índices y está protegido contra production/remotos. Next.js consume estas rutas mediante un adaptador `fetch` server-side que normaliza snake_case a camelCase; filtra y ordena localmente sobre la lista API. Si la API falla, muestra el estado y no usa fixtures. El carrito no persiste y retiene snapshots de producto en memoria; los no disponibles se rechazan y las cotizaciones no suman subtotal.

Autenticación, pedidos, perfiles, imágenes/GridFS, mutaciones/admin y auditoría siguen siendo futuros/no implementados. Order/OrderStatusHistory permanecen conceptuales. No usar contenido demo como oferta real.
