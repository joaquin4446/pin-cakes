# Arquitectura propuesta

## Catálogo privado aprobado — Etapa 8C.3
- `specs/PIN_CAKES_CATALOG_V1.json` es la fuente controlada para el inventario inicial aprobado (3 categorías, 2 subcategorías, 18 productos; cuatro productos configurables). El importador carga metadata declarada a `catalog_category_drafts`, `catalog_subcategory_drafts` y `catalog_product_drafts`.
- Importación dry-run por defecto; escritura solo con `--apply` y tras validar `environment=test`, pedidos TEST apagados, URI Mongo loopback plana y base exacta `pin_cakes_catalog_8c3_test`. Preflight evita escritura cuando detecta un conflicto preexistente; la secuencia no es transaccional y una falla de infraestructura durante apply puede dejar estado parcial, reanudable con repetición idempotente.
- `GET /api/admin/catalog/draft-hierarchy` es lectura ADMIN de jerarquía privada; requiere gate local de borradores y peer loopback. El repositorio/schema allowlistean los campos. `/admin/catalogo` presenta el árbol como privado y no publicado, sin acción de publicación.
- Sin escrituras a `products`/`categories`, datos de precio/inventario/disponibilidad, habilitación de pedidos, ni ampliación de los payloads manuales de mutación.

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

### Solicitudes de pedido — Etapa 7C.1 (solo backend sintético de test)
Se implementaron `POST /api/orders`, `GET /api/orders` y `GET /api/orders/{id}` exclusivamente para CUSTOMER autenticados con fixtures sintéticos, bajo gate apagado por defecto: `environment=test`, bandera explícita, URI Mongo loopback/plana, base `_test` y peer HTTP loopback por solicitud. Sin gate, las rutas no se registran ni aparecen en OpenAPI. El runner opcional verifica su socket loopback y usa un puerto efímero enlazado a `127.0.0.1`. El carrito de Next.js sigue siendo volátil y no se envía; no hay UI de pedidos.

Un `POST` exitoso solo indica persistencia técnica sintética (`RECEIVED`), nunca aceptación de pedido, cotización, precio, fecha o entrega. El backend deriva CUSTOMER/owner de sesión, exige usuario activo, rol CUSTOMER, Origin+CSRF en POST, schema estricto y filtro owner-scoped. Productos requieren marcas demo + `order_test_fixture` autorizada y categoría demo activa; datos financieros no se guardan. Cuenta vs invitado, email verificado, fuente oficial de productos, términos comerciales, modalidad de entrega, archivos y retención son decisiones pendientes; pedidos comerciales siguen deshabilitados.

La colección `orders` y sus índices se crean perezosamente en el entorno de prueba; documento Order contiene snapshots mínimos, estado/evento inicial en una inserción, timestamps UTC y versión. Índice único owner+digest de clave y consulta por `customer_id, created_at, _id`; sin TTL. La idempotencia usa inserción única y recuperación de `DuplicateKeyError`, no depende solo de consulta previa. La integración real es opcional, exige autorización y base local `_test`, usa datos sintéticos, prueba concurrencia y limpia únicamente registros propios tras éxito. No afirmar transacciones disponibles. GridFS/storage privado e imágenes siguen diferidos.

La aplicación de pedidos no debe exponerse a interfaces públicas: ruta exige peer HTTP loopback y el verificador inspecciona sockets del runner. Esto no constituye una garantía general de aislamiento de red frente a proxies/reenvío; mantener la ejecución en loopback y sin proxy para la prueba.

El navegador muestra rutas públicas y vistas protegidas por rol, pero no otorga permisos. FastAPI es autoridad para sesión, identidad, rol, estado de cuenta, propiedad/asignación en cada acción y acceso a imágenes. Las cookies seguras requieren diseñar CSRF, SameSite, expiración, revocación y topología de despliegue. Los secretos permanecen en backend/entorno.

Next.js: público, cuenta CUSTOMER, operación EMPLOYEE y administración ADMIN como grupos de rutas conceptuales (sin páginas creadas). Tailwind se instala localmente con npm y plugin PostCSS; la hoja global importa Tailwind y tokens CSS basados en el logo/paleta aprobada. En Etapa 5C Next.js consume server-side la API FastAPI; la URL origen se configura con `PINCAKES_API_BASE_URL` privada y las consultas no usan caché.

En Etapa 6C, el frontend llama `/api/auth/*` desde Client Components directamente a FastAPI con `credentials: "include"`; `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL` solo contiene un URL público. FastAPI sigue siendo autoridad de sesión/identidad y emite la cookie HttpOnly. AuthProvider conserva usuario y CSRF en memoria, valida sesión mediante `/me` al montar y no deduce autorización de la navegación. El logout requiere CSRF y Origin; el navegador establece Origin naturalmente. El layout raíz conserva Server Component y compone los proveedores cliente.

FastAPI valida esquemas Pydantic, aplica reglas y coordina persistencia mediante `app/api/routes`, `app/schemas`, `app/repositories` y `app/core`. PyMongo Async mantiene un `AsyncMongoClient` por app dentro del lifespan y cierra al apagar; no se hace ping al iniciar. `GET /api/health` permanece liveness independiente. `GET /api/categories`, `GET /api/products` y `GET /api/products/{slug}` son lectura pública de contenido `is_demo`; el listado y detalle conservan `available`, `quote_required` y `unavailable`. El seed local explícito aplica upserts por slug e índices y está protegido contra production/remotos. Etapa 6A añade `POST /api/auth/register`: solo CUSTOMER, Argon2id, email normalizado e índice único `users.email`; salida y errores de validación excluyen credenciales/hash. La creación del índice es idempotente y perezosa al registrar, no bloquea startup/health. Next.js consume catálogo mediante `fetch` server-side. Si la API falla, muestra el estado y no usa fixtures. El carrito no persiste y retiene snapshots de producto en memoria; los no disponibles se rechazan y las cotizaciones no suman subtotal.

Etapa 6D.1 agrega perfil persistente básico de CUSTOMER en `customer_profiles`, con ObjectId `user_id` único, teléfono opcional y fechas. GET/PATCH derivan propietario de la sesión; PATCH exige Origin/CSRF y rol CUSTOMER. El índice se asegura de forma perezosa en escritura, sin acoplar liveness a Mongo. Etapa 6D.2 conecta `/mi-cuenta` a esos endpoints: cliente API con cookie incluida y no-store, CSRF solo en memoria y header de mutación, formulario explícito con validar/guardar/cancelar/quitar, y descarte de respuestas tardías al desmontar/cambiar identidad. El backend sigue siendo autoridad. Dirección, preferencias, pedidos, imágenes/GridFS, pagos, verificación/recuperación de correo, mutaciones/admin y auditoría continúan fuera de alcance. Order/OrderStatusHistory permanecen conceptuales. No usar contenido demo como oferta real.
