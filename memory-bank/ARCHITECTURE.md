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

### Solicitudes de pedido — Etapa 7A (diseño solamente)
No hay rutas, schemas, repositorios, colecciones, índices, archivos ni documentos de pedido implementados. El carrito de Next.js sigue siendo un borrador volátil en memoria y no se envía. `specs/ORDER_SPEC.md` contiene la propuesta. La primera API futura de CUSTOMER se limita conceptualmente a `POST/GET /api/orders` y `GET /api/orders/{id}`; los endpoints privilegiados y las mutaciones operativas se difieren.

Un `POST` exitoso solo acreditaría que la solicitud se persistió (`RECEIVED`), no que el negocio aceptó un pedido, cotización, precio, fecha o entrega. Propuesta: obtener CUSTOMER desde la sesión vigente, filtrar ownership en backend, exigir Origin+CSRF en mutaciones, rechazar campos de autoridad calculados por cliente, y usar idempotencia/versión para reintentos y concurrencia. No aceptar pedidos comerciales desde catálogo sintético. Cuenta vs invitado, email verificado, fuente oficial de productos, términos comerciales, modalidad de entrega, archivos y retención son decisiones pendientes.

Colección/índices solo propuestos, nunca creados: documento Order con snapshots revalidados en servidor, estado/evento inicial atómicos, timestamps UTC y versión; índice candidato por `customer_id, created_at, _id`; idempotencia y política de retención por decidir. El historial embebido es recomendación inicial si el crecimiento lo permite; historial separado exige estrategia de consistencia compatible con el deployment Mongo. No afirmar transacciones disponibles. GridFS/storage privado e imágenes siguen diferidos.

El navegador muestra rutas públicas y vistas protegidas por rol, pero no otorga permisos. FastAPI es autoridad para sesión, identidad, rol, estado de cuenta, propiedad/asignación en cada acción y acceso a imágenes. Las cookies seguras requieren diseñar CSRF, SameSite, expiración, revocación y topología de despliegue. Los secretos permanecen en backend/entorno.

Next.js: público, cuenta CUSTOMER, operación EMPLOYEE y administración ADMIN como grupos de rutas conceptuales (sin páginas creadas). Tailwind se instala localmente con npm y plugin PostCSS; la hoja global importa Tailwind y tokens CSS basados en el logo/paleta aprobada. En Etapa 5C Next.js consume server-side la API FastAPI; la URL origen se configura con `PINCAKES_API_BASE_URL` privada y las consultas no usan caché.

En Etapa 6C, el frontend llama `/api/auth/*` desde Client Components directamente a FastAPI con `credentials: "include"`; `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL` solo contiene un URL público. FastAPI sigue siendo autoridad de sesión/identidad y emite la cookie HttpOnly. AuthProvider conserva usuario y CSRF en memoria, valida sesión mediante `/me` al montar y no deduce autorización de la navegación. El logout requiere CSRF y Origin; el navegador establece Origin naturalmente. El layout raíz conserva Server Component y compone los proveedores cliente.

FastAPI valida esquemas Pydantic, aplica reglas y coordina persistencia mediante `app/api/routes`, `app/schemas`, `app/repositories` y `app/core`. PyMongo Async mantiene un `AsyncMongoClient` por app dentro del lifespan y cierra al apagar; no se hace ping al iniciar. `GET /api/health` permanece liveness independiente. `GET /api/categories`, `GET /api/products` y `GET /api/products/{slug}` son lectura pública de contenido `is_demo`; el listado y detalle conservan `available`, `quote_required` y `unavailable`. El seed local explícito aplica upserts por slug e índices y está protegido contra production/remotos. Etapa 6A añade `POST /api/auth/register`: solo CUSTOMER, Argon2id, email normalizado e índice único `users.email`; salida y errores de validación excluyen credenciales/hash. La creación del índice es idempotente y perezosa al registrar, no bloquea startup/health. Next.js consume catálogo mediante `fetch` server-side. Si la API falla, muestra el estado y no usa fixtures. El carrito no persiste y retiene snapshots de producto en memoria; los no disponibles se rechazan y las cotizaciones no suman subtotal.

Etapa 6D.1 agrega perfil persistente básico de CUSTOMER en `customer_profiles`, con ObjectId `user_id` único, teléfono opcional y fechas. GET/PATCH derivan propietario de la sesión; PATCH exige Origin/CSRF y rol CUSTOMER. El índice se asegura de forma perezosa en escritura, sin acoplar liveness a Mongo. Etapa 6D.2 conecta `/mi-cuenta` a esos endpoints: cliente API con cookie incluida y no-store, CSRF solo en memoria y header de mutación, formulario explícito con validar/guardar/cancelar/quitar, y descarte de respuestas tardías al desmontar/cambiar identidad. El backend sigue siendo autoridad. Dirección, preferencias, pedidos, imágenes/GridFS, pagos, verificación/recuperación de correo, mutaciones/admin y auditoría continúan fuera de alcance. Order/OrderStatusHistory permanecen conceptuales. No usar contenido demo como oferta real.
