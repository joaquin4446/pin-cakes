# Etapa 8C.1 — Preparación privada de categorías

- Implementación en `feature/private-category-drafts-8c1`, basada en 8B.2 ya integrado en `main`.
- Backend: colección independiente `catalog_category_drafts`; GET/POST/PATCH privados, ADMIN activo, gate loopback de borradores, Origin/CSRF en escrituras, schemas estrictos y respuesta allowlist. Nombre normalizado (espacios y `casefold`) con índice único; conflicto 409. No se escribe en catálogo público ni se publica.
- Frontend: sección independiente «Categorías preliminares» en `/admin/catalogo`, con lectura/creación/edición/cancelación y estados accesibles; no altera opciones demo de borradores de producto.
- Validación final: `pytest` backend 158 aprobadas; Ruff sin hallazgos; `pip check` sin dependencias rotas; `npm test` frontend 64 aprobadas; `npm run lint` y `npm run build` satisfactorios. La prueba Mongo real no se ejecutó.
- No se creó una cuenta ADMIN ni se repitieron pruebas históricas del laboratorio de pedidos. Los fakes no acreditan integración con Mongo real.

### Etapa 8B.1 — inicio del panel ADMIN

- Implementado `/admin` como home privada del panel, con conteos reales de productos demostrativos, categorías demostrativas y borradores privados desde los endpoints administrativos existentes. Se usan páginas de tamaño 1 para obtener `total` del catálogo; los borradores conservan el contrato existente. Incluye carga, estado vacío, error/reintento y aviso de entorno demo; no representa ventas, pedidos ni ingresos.
- El conteo se solicita solo tras confirmar rol ADMIN en AuthProvider. CUSTOMER/EMPLOYEE ven denegación sin datos y anónimos reciben un enlace de login. La navegación ADMIN apunta al nuevo panel, que enlaza a `/admin/catalogo`; login admite solo retornos locales allowlistados para ADMIN (`/admin` y `/admin/catalogo`). FastAPI sigue siendo autoridad RBAC.
- Validación frontend: `npm test` (60 tests), `npm run lint` y `npm run build --webpack` completados en `frontend/`.
- Validación backend: `pytest` (152 passed), `ruff check app tests scripts` y `pip check` completados en `backend/`; no se habilitaron flags TEST.
- No se repitió E2E 7C.2 ni se aprovisionó una cuenta ADMIN sintética. 8B.1 se integró en `main` por fast-forward; SHA `415839ff0e240c2e0ea89b656295b457aa7a31e4`, confirmado en `origin/main`.

### Etapa 8B.2 — búsqueda y paginación de borradores privados (implementada)
- Base de trabajo: `feature/admin-drafts-search-8b2`, creada desde `main` en `415839ff0e240c2e0ea89b656295b457aa7a31e4`.
- Backend: `GET /api/admin/catalog/drafts` acepta `page`, `page_size` y `search` limitado a nombre. El filtro case-insensitive es literal (metacaracteres escapados), se aplica al conteo y a la búsqueda Mongo, con orden `created_at DESC, _id DESC` y `skip/limit` reales. Respuesta incluye items, total filtrado y metadatos de página; auth ADMIN y gate existentes no cambian.
- Frontend: campo de búsqueda sin navegación/reload, 20 elementos por página, estados separados sin resultados/vacío, total, página anterior/siguiente y descarte/abort de solicitudes al cambiar query o página. `/admin` pide `page_size=1` también para borradores. Se conservan las operaciones CRUD privadas existentes; no se agregan escrituras.
- No se alteran productos ni catálogo público; no se implementa publicación, pedidos ni pagos. No se repite 7C.2 ni se crea cuenta ADMIN.
- Validación frontend: `npm test` (61 passed), `npm run lint` y `npm run build` completados en `frontend/`.
- Validación backend: `python -m pytest` (155 passed), `ruff check app tests scripts` y `python -m pip check` completados en `backend/`. Pylance no reportó errores en rutas, repositorio, schema ni módulos frontend revisados.
- `git diff --check` pasó y la búsqueda de patrones comunes de secretos en los archivos cambiados no encontró coincidencias.
- No se usó MongoDB real, no se ejecutó navegación con ADMIN real ni E2E; sin cuenta nueva, según el alcance. Commit y push normal de la rama pendientes.

# Progreso

## Etapa 8C.3 — estructura privada del catálogo inicial aprobado (implementación en rama)
- Se incorporó el manifiesto aprobado `specs/PIN_CAKES_CATALOG_V1.json` con 3 categorías, 2 subcategorías y 18 productos, conservando descripciones/alias y opciones solo donde fueron autorizadas. No se agregaron precios ni otros datos comerciales.
- El importador `backend/scripts/import_approved_catalog.py` es dry-run por defecto, valida entorno `test`, API de pedidos TEST apagada, URI Mongo local de loopback y base exacta `pin_cakes_catalog_8c3_test`; `--apply` es explícito. Compara los registros del manifiesto antes de insertar, preserva conflictos y usa solo colecciones privadas draft. No usa `drop_database`/`drop_collection` ni escribe `products`/`categories`.
- Se añade colección privada de subcategorías en lectura de jerarquía y `GET /api/admin/catalog/draft-hierarchy`, con ADMIN, gate local existente, peer loopback y response model allowlist. La pestaña «Estructura privada» del panel muestra el árbol como borrador no publicado; no hay ruta de publicación ni habilitación de pedidos.
- Serializer y contrato del producto aceptan subcategoría, alias y opciones con defaults seguros para documentos legados. Operaciones manuales de crear/editar y sus payloads no ganan campos aprobados ni capacidades comerciales.
- Tests añadidos para manifiesto, opciones/counts, dry-run, apply idempotente, conflicto tardío preflight, aislamiento de colecciones, gate, jerarquía/auth/allowlist y cliente frontend. En el primer pase focalizado: backend 33 tests aprobados tras corregir un fixture SecretStr. Aún faltan suites completas y lint/build final.
- No se ejecutó Mongo real ni se hizo validación manual UI/API con sesión ADMIN. No se afirma persistencia real; esas comprobaciones quedan pendientes. Sin publicación/órdenes reales y sin modificación del catálogo público.

## Etapa 8C.2 — asociación privada de borradores de producto con categorías preliminares (implementación)
- Base: `main` en `164961853f37f28c704ab514208d960e64c07a04`, tras fast-forward seguro de 8C.1; trabajo en `feature/product-draft-category-links-8c2`.
- Los schemas y rutas existentes de `catalog_product_drafts` aceptan `category_draft_id` opcional además de `category_id`; ambos no pueden ser no nulos simultáneamente. El repositorio valida categoría demo activa o categoría preliminar `status=draft`, actualiza el par de refs junto al cambiar/quitar asociación y conserva refs al editar solo texto. Documentos legado sin el campo responden con `category_draft_id: null`.
- Dashboard muestra selectores separados para categorías demostrativas y preliminares; lista nombres, conserva asociación durante edición textual y etiqueta el tipo/nombre en cada tarjeta. El cliente frontend normaliza respuestas antiguas y rechaza referencias simultáneas.
- Persistencia restringida a `catalog_product_drafts`. La etapa no escribe `products` ni `categories`, no publica y no agrega precio, comercio, inventario, pago, pedido real ni gestión de usuarios.
- Validación automatizada: backend `pytest -q` (161 passed), Ruff `check app tests scripts` limpio, `pip check` sin requisitos rotos; frontend `npm test` (65 passed), ESLint limpio y `npm run build` exitoso. `git diff --check` también pasó tras los cambios.
- Las pruebas backend usan base fake; no se ejecutó integración Mongo real ni sesión ADMIN manual. No se presentan como comprobación de persistencia real. Pendientes auditoría final, commit y push normal de la rama, con verificación de SHA remoto y árbol limpio.

## Etapa 8A.6 — workflow local ADMIN aislado (completada e integrada en `main`)
- Base: `main` actualizado por fast-forward con 8A.5; rama `feature/local-admin-validation-8a6` publicada y luego integrada por fast-forward a `main`. Commit `1021cd19e1a3251dfc18c8ef5f957b564b17a4c6` (`test: add isolated local admin validation workflow`) confirmado en `origin/main`. No se cambiaron defaults de flags ni `.env`; servicios TEST solo en loopback y pedidos TEST apagados durante la prueba.
- Se agregan `backend/scripts/manage_admin_validation_user.py` (prepare/cleanup exactos y fail-closed), `backend/scripts/verify_admin_validation_products.py` (fingerprint BSON) y pruebas específicas. La cuenta y categoría sintéticas llevan run marker; cleanup solo borra borradores `draft` con prefijo exacto, sesiones propias, cuenta/categoría marcadas; no borra base/colecciones ni toca `products`.
- Corrida manual con run ID `896fef8d27bf480c8b78587be93637e9`: login ADMIN real desde el navegador; dashboard mostró Productos (0), Categorías y Borradores. Se creó el borrador `8A6-896fef8d27bf480c8b78587be93637e9-prueba-ui`; UI y API registraron POST 201, PATCH 200, DELETE 204 y logout 204. Edición persistida y cancelación del formulario/diálogo verificadas. Mongo directo confirmó `status=draft` y descripción editada; tras DELETE confirmó 0 borradores propios. La interfaz identificó tres categorías sintéticas, pero solo una pertenecía al run actual; las otras dos no fueron atribuidas ni borradas.
- Cleanup reportó 1 usuario, 1 categoría, 0 borradores y 0 sesiones; verificación posterior encontró 0 user/category markers y 0 drafts del run. Fingerprint `products` inicial/final igual: count 0, SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`. API y Next de la prueba se cerraron; Mongo local preexistente siguió activo.
- Checks ejecutados: backend suite completa final: 152 passed; helper tests después del ajuste final del regex: 9 passed; Ruff limpio; `pip check` sin dependencias rotas. Frontend 57 tests, lint y build pasaron.
- En el helper se escapó explícitamente el prefijo en queries regex de borradores, para que el run ID sea literal; se añadió prueba de regresión. No hay operaciones a objetivos externos.
- Cierre: árbol limpio y SHA de `main` local/remoto coincidente tras fast-forward y push normal. El workflow validado no habilita flags TEST por defecto. No se repitió 7C.2 ni se borraron categorías de otras corridas.

## Etapa 8A.4 — edición de borradores privados (completada e integrada en `main`)
- Implementada en `feature/admin-product-drafts-edit-8a4`, integrada a `main` por fast-forward y publicada con push normal. Commit `e9e60f92af82f2f9c47f8b6d0e70686fe650c4bc` (`feat: support editing private admin product drafts`) es la base de la etapa 8A.5.
- Backend añade `PATCH /api/admin/catalog/drafts/{draft_id}` con schema extra-forbid y allowlist exclusiva `name`, `description`, `category_id`. Exige ADMIN, gate de borradores seguro, peer loopback, Origin confiable y CSRF; limita categorías a demo activas. Solo `$set` sobre documento `status=draft` en `catalog_product_drafts`; preserva ID/`created_at`/status y actualiza `updated_at` UTC. No crea duplicados ni escribe `products`.
- Frontend añade cliente PATCH con cookie, `no-store`, CSRF y validación de respuesta. Panel permite editar/precargar/cancelar/guardar, conserva contenido ante errores, bloquea controles durante envío, confirma «Borrador actualizado» y refresca la lista. El formulario compartido usa selector de nombres de categorías demo activas, descarga todas las páginas y permite reintento.
- Validación final automatizada: backend `pytest -q` 139 passed, `ruff check app tests scripts` limpio y `pip check` sin dependencias rotas; frontend `npm test` 55 passed, `npm run lint` limpio y `npm run build` exitoso. Se añadieron tests para PATCH y lectura multipágina de categorías. Estas pruebas usan fakes/contratos, no una integración Mongo o sesión ADMIN real.
- No se creó ni promovió ADMIN; no se hizo integración Mongo real ni validación manual con sesión ADMIN autorizada. La comprobación continúa pendiente y no se atribuye a las suites fake/UI source-based.
- Fuera de alcance: borrado, publicación, productos reales, pagos, pedidos, administración de usuarios y repetición E2E 7C.2.
- Cierre completado: SHA local/remoto confirmado; la rama feature se conserva como historial de la etapa.

## Etapa 8A.5 — eliminación segura de borradores privados (implementada; publicación pendiente)
- Rama `feature/admin-product-drafts-delete-8a5`, creada desde `main` después de integrar 8A.4 por fast-forward. Se añade `DELETE /api/admin/catalog/drafts/{draft_id}` protegido por ADMIN, gate local de borradores, Origin confiable y CSRF; el repositorio elimina con filtro conjunto de `_id` y `status="draft"`. La respuesta exitosa es 204 sin cuerpo; ID inválido 422, ausente/no-borrador 404 y fallos de persistencia 503 genérico. CORS admite DELETE para el preflight; otras rutas de productos no ganan handlers DELETE.
- El dashboard ofrece diálogo de confirmación accesible con nombre, irreversibilidad, cancelar/reintentar, foco/teclado, bloqueo de doble envío y mensajes owner-scoped. Solo actualiza la lista tras 204; errores conservan el borrador. Las respuestas tardías asociadas a una cuenta previa se descartan.
- Validación automatizada final observada: backend `pytest -q` 143 passed, Ruff limpio y `pip check` sin dependencias rotas; frontend `npm test` 57/57, `npm run lint` limpio y `npm run build` exitoso. Las pruebas backend usan dobles/contratos y el test de diálogo es source-based; no equivalen a integración Mongo ni recorrido manual.
- No se hizo integración Mongo real ni comprobación manual de UI/HTTP con ADMIN autorizado. No se creó ni promovió cuenta ADMIN, y no se repitió E2E 7C.2.
- Cierre pendiente: `git diff --check`, auditoría del diff/secretos, commit `feat: support deleting private admin product drafts` y push normal a `origin/feature/admin-product-drafts-delete-8a5`; verificar SHA y árbol limpio. No integrar 8A.5 a `main` en este cierre.

## Etapa 8A.3 — borradores privados de productos (implementación en rama)
- Se agregan `GET/POST /api/admin/catalog/drafts` para ADMIN y persistencia aislada en `catalog_product_drafts`. El estado `draft` lo impone servidor; no hay operación que cree/publique en `products`. La categoría opcional se valida contra categoría demo activa y schemas/serializadores usan allowlist estricta.
- El gate `PINCAKES_ADMIN_PRODUCT_DRAFTS_ENABLED` queda apagado por defecto. Aun habilitado, la configuración debe ser no productiva y limitarse a URI Mongo simple de loopback y base permitida (demo exacta en development o sufijo `_test` en test); runtime vuelve a validar y requiere peer loopback. Origin/CSRF se exigen en POST y errores Mongo se sanitizan como 503.
- `/admin/catalogo` suma pestaña privada de borradores, formulario, carga/empty/error/reintento y manejo de cancelación; la UI conserva campos si falla creación y no afirma publicación. El GET se difiere hasta abrir la pestaña con ADMIN.
- Validaciones finales automatizadas: backend `pytest -q` 135 passed, Ruff `check app tests scripts` limpio y `pip check` sin dependencias rotas; frontend `npm test` 53/53, `npm run lint` limpio y `npm run build` exitoso. El primer Ruff encontró formato de imports corregido; el primer lint frontend detectó setState síncrono en efecto, que se movió a handlers de pestaña/reintento y se volvió a validar. `git diff --check` limpio en revisión previa; repetir tras cambios finales.
- No se creó ni promovió ADMIN. Sin sesión ADMIN autorizada, validación manual de UI/HTTP con identidad real queda pendiente; las pruebas con dobles no la reemplazan. No se hizo integración Mongo real.
- Commit/push pendientes al momento de esta entrada. Cerrar la etapa solo tras auditoría final, publicación autorizada en `origin/feature/admin-product-drafts-8a3` y verificación SHA/árbol limpio; no integrar a `main` ni iniciar otra etapa.

## Etapa 8A.2 — dashboard frontend privado de catálogo ADMIN (implementación)
- Se integró 8A.1 a `main` por fast-forward y se confirmó el mismo SHA en `origin/main`; esta etapa continúa desde `feature/admin-catalog-ui-8a2`.
- Ruta `/admin/catalogo` con vistas paginadas de productos y categorías, aviso permanente “Datos demostrativos”, conteo, navegación anterior/siguiente y estados loading/empty/error/retry. No hay acciones de catálogo ni precio presentado como oferta.
- Cliente de navegador reutiliza `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL`, `credentials: include`, `cache: no-store`, validación de payload y errores 401/403/422/503/red. AbortController descarta solicitudes obsoletas en cambio de vista/página/identidad y al desmontar; no usa localStorage ni fallback del fixture.
- AuthProvider gobierna la presentación. ADMIN confirmado ve panel y enlace de navegación; CUSTOMER/EMPLOYEE ven denegación sin datos; anónimo tiene enlace login. El retorno local allowlistado a `/admin/catalogo` tras login se permite solo a rol ADMIN; CUSTOMER conserva `/mi-cuenta`.
- No se creó ni promovió ADMIN. La comprobación manual con sesión ADMIN real queda pendiente; las pruebas automatizadas usan dobles de auth/fetch. RBAC efectivo permanece en FastAPI 8A.1.
- Validación local: frontend `npm test` 50/50, ESLint limpio y build Next.js exitoso; backend pytest 124/124, Ruff y `pip check` limpios; `git diff --check` ejecutado. No se repitió E2E/A-B de 7C.2 ni se creó/promovió ADMIN; comprobación manual con ADMIN real sigue pendiente.
- Commit `d3b033719eff843a031bf8baec72b662766ce819` (`feat: add read-only admin catalog dashboard`) publicado en `origin/feature/admin-catalog-ui-8a2`; SHA local/remoto coincidente y árbol limpio al verificar. Etapa 8A.2 cerrada; no iniciar etapa siguiente.

## Etapa 8A.1 — consulta privada del catálogo ADMIN (integrada en `main`)
- Se añade lectura paginada de productos y categorías demo en `/api/admin/catalog/products` y `/api/admin/catalog/categories`, protegida por sesión activa y `require_roles("ADMIN")` existente.
- Respuesta con conteo/página y allowlist de catálogo; productos/categorías solo `is_demo=true`, orden estable y sin campos internos. Errores Mongo genéricos 503.
- Solo GET. Sin alta/bootstrap de ADMIN, UI, mutaciones ni cambios al catálogo público o carrito. La etapa fue validada e integrada a `main` por fast-forward; `feature/admin-catalog-8a1` quedó publicada.

## Etapa 6A — registro seguro de clientes
- Implementados `POST /api/auth/register`, esquemas estrictos, CUSTOMER fijo, normalización email trim/lowercase, Argon2id (`pwdlib[argon2]`), índice Mongo único, `email_verified=false` e `is_active=true` inicial.
- Respuesta allowlist, confirmación no persistida y validación 422 sanitizada para evitar eco de valores sensibles; errores Mongo genéricos 503, colisión de índice 409.
- Suite backend: 48/48 pruebas aprobadas y Ruff limpio. Verificación manual en Mongo local con base exclusiva `pincakes_users_6a_test`: Uvicorn devolvió 201, health 200; duplicado con variación de mayúsculas devolvió 409; se comprobó índice `user_email_unique` único y documento con hash Argon2id, sin confirmación. No se borró ninguna base/colección ni se tocó catálogo. No se implementaron pruebas persistentes de integración automática.
- Login, sesiones, tokens, correo, frontend de usuarios, perfiles, pedidos e imágenes no pertenecen a 6A.

## Etapa 5C — integración de catálogo Next.js → FastAPI → MongoDB (completada y publicada)
- Next Server Components consultan categorías, listado y detalle mediante `fetch` privado a FastAPI; caché desactivada con `no-store` y sin fallback al fixture. Listado/detalle incluyen los siete productos demo y sus tres estados.
- Adaptador mapea schemas snake_case API al modelo camelCase frontend; filtros/búsqueda/orden siguen aplicándose en Next sobre productos API.
- Listado/detalle muestran estados de error; se distingue 404 de 503 y fallo de conexión. El carrito sigue en memoria y guarda snapshot del producto API, usa ID Mongo como ID de línea, rechaza no disponibles y permite personalizar los sujetos a cotización.
- Verificación inicial: Mongo local Running y puerto 27017 alcanzable. Sin seed ni cambios de datos durante 5C.
- Validación HTTP de lectura con FastAPI y Mongo locales: listado devolvió 7 productos (4 `available`, 1 `quote_required`, 2 `unavailable`), IDs Mongo string y detalle por slug con estado de cotización; no se escribieron datos.
- Navegador comprobó ambos escenarios: con FastAPI apagada, `/productos` muestra error de conexión y 0 productos, sin fallback al fixture; al iniciar FastAPI, la misma ruta renderiza los 7 productos y sus estados desde la API.
- Documentación de frontend/backend, especificaciones y Memory Bank actualizados. Adaptador cubierto para normalización, endpoints/query, `no-store`, errores HTTP 404/503, conexión, JSON y estructura inválidos.
- Validación final: 29 pruebas frontend y 38 backend aprobadas; ESLint y Ruff sin errores; build de producción Next.js exitoso; `git diff --check` limpio.
- Commit de integración 5C publicado en `main`; se registra el cierre y no se inicia una etapa posterior.
- No se incluyen pedidos, autenticación, pagos, administración, storage ni imágenes.

## Etapa 6B.1 — hardening previo a integración de autenticación (completada)
- Alcance: hardening y documentación de backend; frontend de autenticación permanece fuera.
- Throttling cuenta/IP con claves Mongo independientes, SHA-256 determinista y pipeline atómico: hasta 5 fallos/email y 50/IP en 15 min; un éxito elimina solo la clave de cuenta, no la de IP.
- CSRF estable ligado a secreto de sesión (HMAC-SHA-256 derivado; Mongo guarda solo hash), repetible entre respuestas `/me` y pestañas.
- Login de usuario inexistente comprueba hash Argon2 válido dummy; comprobación costosa fuera del event loop. Identidad y rol se obtienen desde Mongo en cada request.
- Suite backend: 62/62 pruebas aprobadas; Ruff limpio, `pip check` sin dependencias rotas y diagnósticos del editor limpios.
- Integración manual real: MongoDB Community 9.0.9, API Uvicorn y base aislada `pin_cakes_auth_6b1_test`. HTTP comprobó health 200, registro 201, login 200, `/me` dos veces con CSRF idéntico, logout 204 y `/me` posterior 401. Prueba de throttling HTTP: cinco fallos 401 y sexto intento 429 con `Retry-After`; documentos independientes `account:`/`ip:` en Mongo.
- Datos sintéticos creados por la comprobación fueron borrados selectivamente; quedan 0 usuarios, sesiones ni límites en la base de prueba. No se tocó la base del catálogo ni registros ajenos.
- Documentación backend, contrato y decisiones actualizados. Revisión final: diff limitado a backend, pruebas y documentación; `git diff --check` limpio. La publicación se gestiona como paso de cierre de esta etapa; no se implementó integración Next ni feature fuera de alcance.

## Etapa 6C — frontend básico de autenticación (implementación validada)
- Agregado cliente de navegador para registro/login/me/logout usando fetch, credenciales incluidas, errores de red/HTTP genéricos y CSRF por header únicamente para logout.
- AuthProvider consulta sesión al iniciar; identidad y CSRF permanecen en memoria React. 401 significa anónimo; fallos temporales conservan estado previo y presentan estado indeterminado.
- Rutas `/registro`, `/iniciar-sesion`, `/mi-cuenta`, navegación condicional, logout con limpieza de carrito tras 204 y páginas noindex.
- Tests frontend: 35/35 aprobados; ESLint, build de producción y `npm audit --audit-level=moderate` aprobados (0 vulnerabilidades). `git diff --check` limpio.
- `.env.example` documenta el origen público local; `.env.local` permanece ignorado.
- La integración HTTP real y el cierre de validación se registran en la subsección 6C.1.
- No se implementan verificación/recuperación de correo, pedidos, checkout, pagos, cambios de contraseña, roles de administración ni endpoints adicionales.

## Etapa 6C.1 — validación E2E local de autenticación (completada)
- Entorno de navegador real: Next.js `http://localhost:3000` → FastAPI `http://localhost:8000` → MongoDB Community local, con base exclusiva `pin_cakes_auth_6c_test`. `.env` no se modificó y el catálogo no se tocó.
- Flujos E2E: cuenta CUSTOMER sintética registrada (201), login válido (200), `/mi-cuenta` conserva sesión tras recarga y en otra pestaña del mismo contexto, contraseña incorrecta muestra mensaje genérico, CSRF ausente/rechazado produce 403 sin invalidar sesión, logout con CSRF correcto responde 204 y `/me` posterior 401. Registro duplicado responde 409 con mensaje esperado.
- Cookie de login inspeccionada sin imprimir valor: presente, HttpOnly, SameSite=Lax y Path=/api; Secure no está habilitado en HTTP de desarrollo (en producción la configuración lo fuerza). Mongo guardó hash de contraseña y hashes de sesión/CSRF; nunca se persistieron valores en claro. Se confirmaron revocación y 401 posterior.
- Responsive en `/mi-cuenta` a anchos 390, 768 y 1440 px: sin overflow horizontal y navegación/logout disponibles. A 390 px el viewport medido por CSS fue 375 px por el scrollbar/entorno del navegador; no hubo desbordamiento de documento. Registro ya revisado a esos anchos; foco visible y labels presentes. Matriz de teclado completa y validación de build de producción en navegador no forman parte de lo comprobado.
- Hallazgos reproducibles corregidos: `/mi-cuenta` no ofrecía header/logout (ahora reutiliza SiteHeader/SiteFooter); Next advertía por smooth scroll (se agregó `data-scroll-behavior="smooth"` recomendado por su documentación); formulario prometía transmisión segura y ausencia de almacenamiento local de contraseña de forma absoluta (reemplazado por recomendación de contraseña segura).
- Pruebas finales: frontend `npm test` 35/35; ESLint sin errores; build de producción Next exitoso; `npm audit --omit=dev` 0 vulnerabilidades. Backend pytest 62/62, Ruff limpio, `pip check` sin requisitos rotos. Diagnósticos de editor de los tres archivos cambiados sin errores.
- Los documentos sintéticos (1 usuario CUSTOMER y 2 sesiones generadas durante pruebas) se borraron de forma selectiva por el email sintético; no se borró base ni colecciones completas. No hubo commit/push en esta validación.
- Limitaciones: no se forzó indisponibilidad de API en navegador, ni se comprobó throttling/rate-limit por HTTP en esta pasada; errores de transporte/status están cubiertos en tests. Las respuestas 401 de `/me` al iniciar sesión anónima son esperadas, aunque DevTools las registra como errores HTTP. Sin certificado TLS, por eso Secure=false solo en este entorno local.

## Etapa 6D.1 — perfil persistente privado de CUSTOMER (implementado)
- Backend exclusivamente; no se modificó Next.js. `GET/PATCH /api/customers/me/profile` se limitan al perfil de la identidad autenticada; el propietario se deriva de la sesión, no del input. `GET` no crea documento; `PATCH` solo acepta teléfono y aplica rol CUSTOMER, Origin exacto y CSRF. El perfil usa colección separada `customer_profiles`, relación ObjectId e índice único; `created_at` se mantiene y `updated_at` cambia al actualizar.
- Respuestas públicas allowlist, validación del teléfono y rechazo de campos extra; fallos Mongo genéricos 503. Sin dirección, preferencias, verificación de teléfono, pedidos ni mutaciones a User.
- Validación automatizada: backend pytest 64/64 y `ruff check app tests` aprobados; diagnósticos de editor limpios para los módulos modificados. Estos tests usan repositorios fake y no sustituyen Mongo real.
- Integración local real con FastAPI y MongoDB en base aislada `pin_cakes_profile_6d1_test`: dos clientes sintéticos; registro 201 y login 200; GET inicial vacío 200; PATCH sin CSRF 403; actualizaciones propias 200; cliente B obtuvo perfil vacío mientras A tenía datos; Origin hostil 403; teléfono inválido 422. La comprobación Mongo confirmó cuatro perfiles de los dos ensayos, `ObjectId` propietario, valores aislados y el índice `customer_profile_user_unique` con `unique: true`.
- El proceso API siguió activo cuando se intentó reiniciar en el mismo puerto; en su lugar se hizo login nuevo con una cuenta sintética y GET confirmó que el teléfono y timestamps persistían en Mongo. `created_at` permaneció igual entre actualizaciones según la lectura de documentos. Por tanto se validó persistencia tras sesión/proceso cliente nuevo, pero no un reinicio efectivo del servidor API en esta pasada.
- Limpieza selectiva terminada: borrados los cuatro usuarios sintéticos identificados por regex exacta, sus cuatro perfiles y cinco sesiones ligadas por ObjectId; consultas posteriores dieron cero usuarios coincidentes, perfiles asociados y sesiones asociadas. No se borró base ni colecciones completas; no se tocó el catálogo.

## Registro histórico: 6D.2 — gestionar teléfono desde `/mi-cuenta` (implementado; publicación pendiente en el corte original)
- Añadido cliente `customer-profile-api.js` con GET no-store, cookie incluida, PATCH de solo `phone` y CSRF en header; se validan respuestas y se presentan errores no técnicos. Pruebas unitarias añadidas para transporte, respuestas y fallos.
- AuthProvider expone guardado protegido, revalida `/api/auth/me` antes de usar CSRF y comprueba generación/ID/rol para evitar guardar con identidad obsoleta; 401 limpia user/token solo si la generación sigue vigente.
- `/mi-cuenta` consulta el perfil para CUSTOMER autenticado, permite agregar/editar/cancelar/quitar, valida teléfono y anuncia estados. El panel se asocia al usuario, aborta lectura al desmontar y descarta respuestas tardías. No guarda si cancelar; confirmación solo tras éxito del servidor.
- Validaciones finales ejecutadas: frontend `npm test` 40/40, `npm run lint`, `npm run build` y `npm audit` (0 vulnerabilidades); backend pytest 64/64, `ruff check app tests` y `pip check` aprobados. `git diff --check` limpio.
- No se hizo E2E real del flujo 6D.2 con sesión CUSTOMER porque el Next ya activo ocupa el perfil/directorio de desarrollo y la instancia FastAPI aislada usa CORS en otro puerto; no se crearon clientes sintéticos en esta fase. Tampoco se comprobó integración visual en anchos 390/768/1440. La compilación de build sí pasó. No atribuir pruebas UI/Mongo a esta etapa.
- Documentación 6D.2 actualizada en README raíz, README frontend/backend, FRONTEND_SPEC, ARCHITECTURE, DECISIONS y PROGRESS. Pendiente revisión final de seguridad/diff, commit y push.

## Etapa 6D.3 — validación E2E de perfil CUSTOMER (aislamiento API/Mongo verificado; UI A↔B pendiente)
- Se usó únicamente la base local aislada `pin_cakes_profile_6d3_test`, API en 8001 y frontend B en 3002. No se tocaron los servicios compartidos en 8000/3000. Los dos usuarios de prueba eran sintéticos y tenían rol CUSTOMER.
- Verificación HTTP observada: GET/PATCH anónimos 401; PATCH autenticado sin CSRF, con CSRF incorrecto o con Origin no confiable 403; teléfono inválido y campos extra `user_id`/`role` 422; PATCH autenticado válido 200. B conservó `created_at` y actualizó `updated_at` al cambiar su teléfono.
- UI real de B: cargar perfil, guardar y persistir teléfono, cancelación sin mutación (en el flujo de cancelación observado no se emitió PATCH), error de formato con foco en el campo, guardado rápido por doble clic con una sola solicitud PATCH observada y controles deshabilitados mientras una solicitud artificialmente demorada estaba en curso. Después se restauró un teléfono de prueba y se verificó persistencia en Mongo.
- Responsividad de `/mi-cuenta` en B: anchos 390, 768 y 1440 sin overflow horizontal; en móvil se verificaron label, foco visible y estado inválido del campo. No se completó matriz integral de teclado/accesibilidad ni revisión exhaustiva de consola/hidratación.
- Se inspeccionaron previamente dos perfiles y el índice único `customer_profile_user_unique`; en ese momento Mongo mostraba dos perfiles y siete sesiones asociadas. Más tarde, tras la solicitud de limpieza selectiva, una nueva consulta exacta encontró cero usuarios, perfiles y sesiones de los dos emails sintéticos y conteos globales cero en usuarios/perfiles/sesiones/límites de esta base. No se ejecutó ningún borrado porque la guarda encontró cero coincidencias; no se borró ninguna colección ni base. La causa de que los datos ya no estuvieran no quedó establecida.
- Corrección de registro: la validación previa sí fue publicada en `a44f5f7c0ccfe9130908f61276f97bb4ead82ee9` (`docs: record partial 6D.3 validation`), actualmente presente tanto en `main` como en `origin/main`. La frase previa “No se creó commit ni se hizo push” era incorrecta. Ese commit documentó el estado parcial, no completó el aislamiento A↔B.
- Prueba automatizada añadida: `backend/scripts/verify_profile_ownership.py`, invocación deliberada y protegida `python -m scripts.verify_profile_ownership --database pin_cakes_profile_6d3_test --authorize-test-database`. El script requiere entorno `test`, nombre exacto de base coincidente y sufijo `_test`, URI Mongo local sin credenciales/opciones, confirmación explícita y Mongo accesible; inicia FastAPI real con Uvicorn en puerto loopback efímero y utiliza dos clientes HTTP/cookies independientes. Crea UUIDs y contraseñas aleatorias solo en memoria; al fallar deja los documentos para investigar y, al pasar, limpia solo IDs/emails de su ejecución.
- Resultado observado en Mongo local `pin_cakes_profile_6d3_test`: A y B se registraron y autenticaron simultáneamente como CUSTOMER; la lectura directa confirmó 2 usuarios y 2 perfiles simultáneos y ambos teléfonos iniciales. Clientes HTTP independientes leyeron cada propio perfil; PATCH de A seguido de GET de B no lo alteró; PATCH de B seguido de GET de A tampoco. La lectura por un segundo cliente Mongo encontró los dos valores finales asociados a sus respectivos ObjectId. Se mantuvo el índice único `customer_profile_user_unique`; para ambos perfiles se verificó `created_at` inmutable y `updated_at` estrictamente avanzado. Intentos de inyectar `user_id` y `role` dieron 422; comparación de documentos completos de users/profiles/sessions antes y después no encontró mutaciones. No hubo perfiles duplicados.
- Limpieza del pase aprobado: el script borró selectivamente 2 usuarios, 2 perfiles y 2 sesiones; cero coincidencias quedaron. Dos intentos iniciales fallidos quedaron antes de que la limpieza integrada estuviera disponible: uno por dominio sintético rechazado al registro (422) y otro porque login requiere Origin confiable (403). Se identificaron por UUID/email e IDs exactos y se borraron selectivamente esos 2 usuarios; no tenían perfiles ni sesiones. No se borró base o colección. Por tanto la prueba automatizada final quedó con cero datos sintéticos residuales.
- La causa de la desaparición observada en la comprobación manual anterior sigue **desconocida**: las consultas actuales no aportaron evidencia que identifique un TTL, cleanup o proceso responsable; no se atribuye a Mongo TTL ni a una tarea automática.
- La verificación automatizada cubre aislamiento real HTTP/Mongo, pero no es una prueba simultánea en los dos navegadores. Las páginas previas de `a.localhost:3001` y `b.localhost:3002` ya mostraban `chrome-error://chromewebdata/`; no se iniciaron nuevos servidores Next ni se usaron servicios compartidos. La matriz UI A↔B, revocación/reinicio aislado, accesibilidad integral y consola/hidratación continúan pendientes. Tampoco se afirma que las peticiones rechazadas anteriores de la pasada manual hayan sido comparadas contra Mongo; la comparación completa probada aplica a las dos inyecciones dentro del nuevo script.
- **Veredicto acotado:** prueba automatizada de propiedad/aislamiento entre dos cuentas CUSTOMER aprobada con FastAPI real y Mongo local; la validación manual anterior continúa parcial en su conjunto por las comprobaciones UI/revocación restantes. No se inició ningún módulo fuera de alcance.

## Etapa 7A — diseño funcional y arquitectura de solicitudes (documentación; no implementado en 7A)
- Auditado el comportamiento real del carrito/contexto, personalización, adaptador/catálogo, autenticación, sesión, perfil y endpoints actuales. El carrito sigue siendo volátil/no enviado; el catálogo contiene datos `is_demo`; clientes activos pueden iniciar sesión aunque `email_verified=false`; no existe envío/verificación de correo ni persistencia/endpoint de pedidos.
- Creado `specs/ORDER_SPEC.md` como documento de diseño para ciclo y estados, modelo mínimo, contratos futuros de cliente, ownership/CSRF/Origin, idempotencia/concurrencia, índices candidatos, política de archivos, privacidad/UX, decisiones de negocio y matriz de pruebas. `RECEIVED` significa solo solicitud persistida; recepción no es aceptación. La propuesta de primer contrato se limita a `POST/GET /api/orders` y `GET /api/orders/{id}`; rutas operativas privilegiadas, mensajes, archivos y pagos se difieren.
- En 7A se actualizaron `specs/PRODUCT_SPEC.md`, `specs/FRONTEND_SPEC.md`, `specs/BACKEND_SPEC.md`, `specs/DATA_MODEL.md`, `memory-bank/ARCHITECTURE.md` y `memory-bank/DECISIONS.md` para referenciar el diseño y distinguir hecho implementado, propuesta y decisión pendiente. En esa etapa no se modificó funcionalidad ni se añadieron endpoints, formularios, schemas ejecutables, colecciones/índices, archivos ni registros de pedido.
- Permanecen pendientes de negocio, entre otros: invitado vs cuenta, verificación de correo, catálogo/productos oficiales, cotización/aceptación, precio/moneda/impuestos, disponibilidad, datos/condiciones de entrega, fecha/anticipación, cancelación, límites, imágenes, retención/privacidad y notificaciones. Las recomendaciones de diseño no representan aprobación comercial.
- Alcance de cierre histórico de 7A: solo diseño/documentación, sin implementación. Etapa 7B se documenta a continuación; ninguna etapa autorizó implementación.

## Etapa 7B — MVP y contrato técnico de solicitudes (documentación; cerrada sin implementación en 7B)
- Definido un MVP futuro acotado a CUSTOMER autenticado/activo: crear una solicitud con `RECEIVED` e historial inicial; listar y leer solo solicitudes propias. En 7B, esas rutas eran conceptuales; la implementación sintética posterior está registrada en Etapa 7C.1.
- Creado `specs/ORDER_MVP_DECISIONS.md` con gates P0/P1/P2, alternativas, impacto, recomendación y estado pendiente; payload/response conceptuales, adaptación del carrito, idempotencia, documento conceptual, mensaje exacto, privacidad/seguridad y matriz de aceptación para una futura etapa.
- Actualizados `ORDER_SPEC.md`, `ORDER_MVP_DECISIONS.md`, `BACKEND_SPEC.md`, `DATA_MODEL.md`, `FRONTEND_SPEC.md`, `DECISIONS.md` y README para limitar el alcance y distinguir implementación actual, diseño, recomendación, aprobación pendiente y diferido. Ningún cambio de aplicación.
- Demo: no usar `is_demo` para solicitudes comerciales. Un eventual test requiere autorización específica y aislamiento con fixtures sintéticos/base `_test`; no se implementó esa ruta.
- Email: los CUSTOMER activos siguen pudiendo iniciar sesión sin email verificado y no existe verificación; producción queda bloqueada hasta aprobar y disponer una política/contacto verificado.
- Idempotencia recomendada con `Idempotency-Key`, propietario+payload, protección ante concurrencia y timeout; periodo de retención aún pendiente. La CORS actual no permite ese header; cualquier implementación futura deberá modificar la allowlist.
- Archivos `File` del carrito quedan fuera del request y no se suben; la futura UX debe advertirlo. No se definieron límites comerciales partiendo de límites demo.
- **Cierre/veredicto de ese corte:** la propuesta guio la implementación sintética aislada autorizada posteriormente en 7C.1; gates P0/P1 seguían impidiendo producción. En ese momento no se inició 7C.2; su estado posterior se registra en la sección específica siguiente. La etapa 7B no creó endpoints, Pydantic ejecutable, colección/índice, formularios, archivos ni registros de solicitudes.

## Etapa 7C.1 — backend sintético aislado de solicitudes (implementación)
- Alcance expreso limitado a backend de solicitudes con usuarios y productos sintéticos en Mongo local/base `_test`. No se implementa UI ni conexión del carrito, no se usan clientes/productos/precios reales y no se inicia 7C.2.
- API `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{order_id}` está apagada por defecto y solo se registra si entorno efectivo `test` y flag `PINCAKES_TEST_ORDER_API_ENABLED=true`. Configuración y URI se validan al construir app y guardia de runtime; URI Mongo solo loopback, plana, sin credenciales/opciones/path, puerto ausente/27017; DB debe terminar exactamente `_test`. La ruta no habilitada queda fuera de OpenAPI. CORS añade `Idempotency-Key` solo bajo el gate.
- CUSTOMER autenticado/activo; POST exige Origin exacto, CSRF e Idempotency-Key. Fixture elegible requiere `is_demo`, `order_test_fixture`, disponibilidad `available` o `quote_required` y categoría demo activa. Snapshot mínimo servidor-side sin datos financieros. Estado único `RECEIVED`, historial inicial embebido, UTC, versión 1. Mensaje advierte no aceptación comercial.
- Cada request de los endpoints sintéticos verifica además que el peer HTTP inmediato sea loopback; el runner inspecciona los sockets efectivos de Uvicorn y rechaza cualquier bind no loopback. Esto no sustituye la configuración de red segura detrás de proxies inversos.
- Idempotencia por SHA-256 de clave scoped a customer, hash canónico de request, índice único y recuperación de duplicado concurrente; mismo contenido retorna documento existente, distinto contenido 409. No se persiste clave literal ni se define TTL. GET owner-scoped; detalle ajeno/inexistente responde 404 indistinguible; lista paginada con límite 1–50 y cursor estable.
- Añadidos schemas/repository/router, pruebas de configuración, ownership/rol/runtime/CORS/CSRF/idempotencia/cursor/fixture y script explícito `backend/scripts/verify_order_requests.py`. El script requiere `--authorize-test-database`, target efectivo igual con sufijo `_test`, ejecuta Uvicorn solo en `127.0.0.1`, genera datos únicos sintéticos, y limpia IDs propios solo tras pasar verificaciones reforzadas de IDs/owners exactos; en fallo retiene datos sintéticos para diagnóstico.
- Validación automatizada final de esta auditoría: suite backend completa 94 passed; Ruff `check app tests scripts` limpio; `pip check` sin requisitos rotos; diagnósticos del editor limpios en los archivos auditados. Frontend: `npm test` 40 passed, `npm run lint` pasó, `npm run build` pasó, `npm audit` encontró 0 vulnerabilidades.
- Integración local real final: Mongo respondió en `127.0.0.1:27017`; con overrides de proceso (sin editar `.env`) se usó `pin_cakes_orders_7c1_audit_test`. El script pasó HTTP + lecturas Mongo independientes para dos owners, inserción inicial, idempotencia concurrente, privacidad 404 e índice único; limpieza selectiva PASS (2 usuarios, 2 solicitudes, 1 producto y 2 sesiones). No se usó la base `pin_cakes_catalog_demo`; no quedan registros generados por la integración. Frontend sin cambios funcionales.
- Auditoría final de cambios: `git diff --check` limpio; cambios limitados a backend, tests/script y documentación de 7C.1, sin archivos frontend ni `.env`. No se hizo commit/push.
- Documentación 7C.1 agregada en README backend, `ORDER_SPEC.md` y `ORDER_MVP_DECISIONS.md`; esta entrada registra el resultado efectivo de la integración aislada.
- 7C.1 no habilita clientes reales, negocio, paneles, precios, pagos, fechas/entrega, archivos, notificaciones, cambios de estado ni escritura en base demo/compartida. Las decisiones P0/P1 siguen pendientes; no comenzar 7C.2.

## Etapa 7C.1.1 — hardening del API sintético de solicitudes (completada)
- Reducido el máximo de líneas de solicitud de 20 a 10 (mínimo 1); cantidad estricta 1–20 e instrucciones hasta 500 caracteres permanecen sin cambios.
- Añadido límite de 32 KiB al body HTTP efectivo, contando chunks recibidos aun sin `Content-Length`; solo aplica a `POST /api/orders`, responde 413 sin pasar cuerpos excesivos al router y reproduce el body aceptado.
- Movida la creación de índices de órdenes fuera del handler POST a la inicialización del lifespan, exclusivamente cuando el gate de test está autorizado. Si falla, readiness de pedidos queda cerrada y POST responde 503; liveness de health no depende de Mongo. Gate apagado no prepara índices.
- Validación final backend: `pytest -q` 101 passed; `ruff check app tests scripts` y `pip check` limpios. La integración HTTP/Mongo real en base local `_test` aislada pasó con limpieza selectiva de sus propios datos.
- Validación no funcional del frontend, sin modificarlo: `npm test` 40 passed, `npm run lint` y `npm run build` pasaron.
- La verificación del runner aplica a sus propios sockets Uvicorn loopback; el peer de `request.client.host` solo identifica el peer HTTP inmediato y no es garantía completa frente a proxy/reenvío.
- Auditoría previa a publicación: cambios limitados a backend, pruebas y documentación de 7C.1.1; sin cambios frontend ni `.env`; `git diff --check` limpio. Commit `fix: harden test-only order request API` y push normal a `origin/main` autorizados para el cierre de esta etapa.
- Límites: no modificar frontend ni iniciar 7C.2.

## Etapa 7C.2 — laboratorio frontend de solicitudes sintéticas (validación parcial; cierre/publicación pendiente)
- Alcance: página `/laboratorio/solicitudes` separada del carrito, formulario con fixtures TEST, historial/detalle, paginación y clave de idempotencia por intento. La interfaz etiqueta de forma visible el entorno sintético y no representa compra, precio, pago, fabricación ni entrega.
- El launcher `npm run dev:test-lab` exige flags explícitos de UI y aislamiento, verifica URLs HTTP loopback y puerto Next libre, y lanza únicamente Next en `127.0.0.1`. La validación real posterior usó overrides solo en procesos TEST, sin editar `.env`: FastAPI en `127.0.0.1:8001`, Next en `127.0.0.1:3001` y Mongo local existente en `127.0.0.1:27017`, apuntando exactamente a `pin_cakes_orders_7c2_test`. Los aliases Mongo de prioridad superior se retiraron de los procesos de prueba y se verificó su ausencia.
- El bundle TEST esconde vistas comerciales; auth del laboratorio se dirige al origen TEST y manda `X-PinCakes-Test-Session`. Backend usa cookie TEST separada, permite solo auth TEST con peer loopback y rechaza auth sin marcador mientras el gate TEST está activo. Las allowlists de Origin TEST y normal se distinguen.
- Pruebas frontend: lint, 45/45 tests y build Next exitosos. Backend: pytest 106/106, Ruff y `pip check` aprobados. Estas validaciones son automatizadas y no sustituyen E2E ni integración Mongo.
- El runner protegido `backend/scripts/verify_order_requests.py` pasó la integración HTTP/Mongo real en la DB autorizada: ownership de dos clientes, concurrencia/idempotencia, payload distinto, privacidad 404, persistencia con otro cliente Mongo, status/history e índice único. Comprobó ausencia de campos financieros y de clave idempotente en claro; limpieza selectiva PASS de 2 usuarios, 2 órdenes, 1 producto fixture y 2 sesiones.
- En navegador una cuenta sintética completó carga de fixture, envío real y presentación del detalle `RECEIVED` con advertencia no comercial; logout correcto por API devolvió 204 y la sesión revocada respondió 401. El intento de flujo A/B en dos páginas no se completó: auth de ambas cuentas funcionó por API, pero las páginas quedaron bajo una identidad compartida por el contexto del navegador, por lo que no se certificó aislamiento A/B ni privacidad del detalle ajeno en UI. Los datos sintéticos etiquetados de esa ejecución se limpiaron selectivamente: 2 usuarios, 2 sesiones y fixture; no se borró DB/colección.
- Responsive exploratorio: medición en página autenticada a anchos 390/768/1440 no encontró overflow horizontal y hubo una H1. Sin embargo, esos anchos midieron `innerWidth` 375/753/1425 por el entorno/scrollbar, no el ancho nominal exacto; cuenta como comprobación aproximada, no matriz exacta. Se observaron labels para controles de formulario y foco visible de teclado en el selector. No se completó auditoría integral de accesibilidad/teclado.
- La navegación directa sin cookie generó 401 esperados en `/me`/órdenes y mensajes de recursos abortados durante recarga; no se afirma consola limpia. El badge de DevTools de Next aparece por ser servidor de desarrollo. No se repitieron en este corte las suites completas previas (45 frontend, 106 backend); su resultado histórico permanece separado de esta integración manual.
- Continuación del cierre: el API TEST (PID 42036) se detuvo ordenadamente y la UI TEST iniciada en el terminal conocido se canceló; posteriormente se comprobó que puertos 8001, 3001, 9223 y 9224 no tenían listeners y que API/UI TEST no respondían. MongoDB local no se detuvo. No se editó `.env`.
- Se intentó preparar Chrome CDP con dos procesos y dos `user-data-dir` distintos (PIDs 2852 y 14324, procesos hijos del probe y luego cerrados). Aunque ambos renderizaron la ruta de laboratorio, el segundo viewport efectivo fue 520×1126 frente a 390×844 en el primero y ambos seguían mostrando “Verificando la sesión”; el probe no demostró estabilidad de medición ni aislamiento funcional E2E. No se crearon cuentas ni solicitudes en este intento. Por tanto esto no satisface el gate A/B.
- Inspección read-only posterior del destino TEST no estaba acompañada de una nueva corrida A/B; los conteos sintéticos observados antes del inicio eran cero. No afirmar que una verificación final de limpieza de A/B se ejecutó: no hubo datos A/B de esta continuación que limpiar.
- **Veredicto final de este corte:** 7C.2 permanece PARCIAL por fallo de evidencia del probe y gates críticos A/B, responsive exacto y accesibilidad sin completar. No se actualiza a completada, no se crea commit/push de cierre y no se integra a `main`. El helper CDP y el inspector de DB mencionados aquí fueron eliminados posteriormente; no quedan como auxiliares pendientes.
- Continuación diagnóstica posterior: el preflight OPTIONS directo confirmó CORS correcto para `Origin: http://127.0.0.1:3001`, credenciales y `X-PinCakes-Test-Session`; los headers de respuesta no eran legibles desde `fetch` porque no están expuestos, lo cual no equivale a fallo CORS. Desde el navegador se registró una sola cuenta CUSTOMER sintética en `pin_cakes_orders_7c2_test` (201), se autenticó (200) y `/me` confirmó la misma identidad con cookie enviada (200), sin leer ni mostrar el valor HttpOnly. La navegación React terminó en el laboratorio.
- El laboratorio recibió `/api/orders/fixtures` HTTP 200 con `items: []`; no hay fixture de producto TEST disponible, por lo que el formulario impidió enviar y no se creó ninguna solicitud.
- El login mediante el formulario real del navegador terminó en navegación al laboratorio; las llamadas autenticadas de fixtures e historial respondieron 200. Esto acredita el login UI de una cuenta, pero no persistencia visual tras recarga ni separación A/B. Se obtuvo 204 al ejecutar logout con CSRF vigente y `/me` posterior respondió 401. La cuenta y su sesión se eliminaron selectivamente después (1 usuario, 1 sesión; 0 órdenes), usando el email sintético exacto; no se borró DB ni colección.
- No fue posible acreditar dos contextos aislados con la herramienta disponible. No hubo A/B, comparación de owners, 404 cruzados, prueba de logout A frente a B ni matriz responsive/accesibilidad. No se crearon solicitudes. No considerar satisfechos los gates críticos ni publicar 7C.2 como completa.
- Los servidores Next y API TEST se detuvieron con Ctrl+C; las conexiones HMR fallidas posteriores al apagado de Next eran esperables. Se comprobó que los puertos 3001 y 8001 quedaron sin listeners. MongoDB local no se detuvo.
- **Veredicto de continuación:** el diagnóstico confirma CORS y login UI en una cuenta aislada, pero no la persistencia visual tras recarga ni A/B; además no hay fixture para crear órdenes. 7C.2 sigue PARCIAL. No integrar a `main`; cerrar el entorno TEST y detenerse aquí.

### Continuación de 7C.2 — fixture persistente y API verificada (parcial)
- Se añadió `backend/scripts/manage_order_lab_fixtures.py`, con preparación y limpieza fail-closed, DB/URI loopback fijados, autorización explícita, run ID único y referencias revisadas antes de borrado; también `cleanup_order_lab_synthetic_user.py` para limpiar una cuenta sintética exacta y sus órdenes/sesiones. `test_order_lab_fixtures.py`: 11 pruebas aprobadas.
- Validación actual backend: suite completa 117 passed; Ruff sin hallazgos; `pip check` limpio. `git diff --check` limpio. Las suites frontend previas (45 tests, lint y build) no se repitieron en este corte y no hubo cambios frontend.
- En `pin_cakes_orders_7c2_test` se preparó el run `8a841658db2844cdb567916c4820f172`; el GET autenticado de fixtures devolvió solo el producto esperado con allowlist pública (`id`, `slug`, `name`). Un producto sintético temporal marcado `order_test_fixture=false` fue excluido; se borró inmediatamente por ID/slug exactos.
- Una cuenta CUSTOMER sintética inició sesión desde UI; se envió una unidad desde el formulario. Uvicorn registró POST `/api/orders` HTTP 201 y GET de historial HTTP 200; Mongo confirmó una orden `RECEIVED` (`6b2ff297413212dca2232d20`) asociada al owner sintético. El botón de historial abrió el detalle tras recarga y mostró ID abreviado y estado; un GET autenticado de detalle devolvió 200. No se inspeccionó la forma completa de la respuesta del POST desde el navegador.
- Responsive exploratorio: viewport 390×844 produjo `innerWidth=390`, `scrollWidth=clientWidth=375` y main de 343 px; 1440×900 produjo `innerWidth=1440`, `scrollWidth=clientWidth=1425` y main de 1216 px. En ambos no apareció overflow documental. Todos los controles del formulario tenían label asociado. Tab mostró foco visible de 2 px en enlaces/controles; no se completó recorrido integral de todos los controles ni viewport 768×1024. Al recargar, requests abortados durante navegación aparecieron en eventos del navegador; no se afirma una consola completamente limpia.
- F4 sigue BLOQUEADA: nuevas páginas abiertas con la herramienta compartida devolvieron la misma identidad y token de CSRF, así que no son contextos aislados. A petición se confirmó que el usuario podría habilitar contextos separados, pero estos no están disponibles en el mecanismo browser actual; no se atribuye PASS a A/B. F1/F2/F3 tienen evidencia de automatización, fixture/API y creación/listado/detalle UI, con las limitaciones de captura indicadas; F5 queda PARCIAL por matriz incompleta.
- Limpieza final exacta: helper borró usuario, sesiones y orden propiedad del CUSTOMER; helper de fixture borró una categoría y producto por run ID. Verificación independiente en DB TEST halló cero fixture categorías/productos, cuenta, sesiones, órdenes de owner, orden por ID y producto de prueba negativa. Next y API se apagaron; puertos 3001/8001 libres. MongoDB sigue activo. No se borró DB ni colecciones.
- Publicación autorizada por el usuario solo a `feature/test-order-lab-7c2`, sin merge a `main`; antes de commit/push falta una última comprobación de diff/secretos/estado Git. **Veredicto: 7C.2 PARCIAL**, con F4 pendiente y F5 incompleta; no declarar cierre/completitud.

### Regularización e integración en `main` — 7C.2 (implementada con validación parcial)
- Suites de la rama verificadas una vez para esta regularización: frontend 45/45, lint y build aprobados; backend 117/117, Ruff y `pip check` aprobados. No se repitieron las pruebas A/B ni se realizó otra auditoría Chrome.
- Gate del API TEST: `test_order_api_enabled` es `False` por defecto; la aplicación solo monta las rutas de órdenes bajo configuración TEST válida y la prueba existente confirma HTTP 404 con el gate apagado. El router también mantiene comprobaciones de sesión/rol.
- Catálogo público: las consultas filtran `is_demo=True` y sus serializadores/models usan allowlist; el catálogo predeterminado se documenta como demo. Esta comprobación de código no equivale a una auditoría de cada registro de producción.
- Estado: 7C.2 se integra como **implementada con validación parcial**, no como etapa completamente validada. F4 (aislamiento A/B) y F5 (responsive exacto/accesibilidad integral) permanecen pendientes; no se certifican.
- Integración prevista como fast-forward desde `feature/test-order-lab-7c2` al `main` actualizado, sin reescritura de historia. No se habilitan pedidos comerciales ni se cambia el gate TEST.

## Etapa 5B — catálogo MongoDB (validación real completada y publicada)
- PyMongo Async (`AsyncMongoClient`) para catálogo sintético; cliente por aplicación en lifespan, se cierra en shutdown y no hace ping obligatorio al iniciar.
- Rutas públicas de categorías activas y productos demo en los tres estados de disponibilidad (filtro/capacidad limitada), con detalle demo por slug; health permanece independiente de Mongo.
- Seed idempotente con upsert, índices y guardas unitarias para loopback, ambiente no productivo y sufijo de base `_demo`, `_dev` o `_test`.
- Validación real local: MongoDB Community 9.0.9, `ping` exitoso en `127.0.0.1:27017`, base `pin_cakes_catalog_demo`. El preflight confirmó colecciones vacías y sin slugs en conflicto antes de escribir.
- Seed inicial insertó 3 categorías y 7 productos; segundo seed reportó 0 insertados/0 actualizados. Conteos y referencias correctos; 4 productos disponibles, 2 no disponibles y 1 requiere cotización. Se comprobaron índices únicos rechazando inserciones duplicadas, sin documentos temporales restantes.
- Prueba real de Uvicorn HTTP: `/api/health`, `/api/categories`, `/api/products`, filtro/capacidad, detalle, slug ausente (404), `/docs` y `/openapi.json` respondieron según contrato. Un cliente/app nuevo volvió a leer el catálogo persistido después del cierre del anterior.
- Fallo controlado comprobado con un proceso API separado apuntado a un puerto loopback no usado: health permaneció 200 y catálogo devolvió 503 genérico. El servicio Mongo local no se detuvo ni modificó.
- La primera lectura real de productos detectó BSON datetime decodificado sin timezone. Se añadió `tz_aware=True` tanto al cliente de API como al del seed; con ello la respuesta real respeta el esquema y las fechas UTC. No se hizo cambio a los datos del catálogo por este hallazgo.
- Suite backend: 37 pruebas aprobadas; Ruff aprobado; `git diff --check` sin errores. Frontend sin cambios. Las pruebas pytest con fakes permanecen separadas de la validación manual con Mongo real.
- En 5B el frontend no estaba conectado; esa integración se aborda ahora en 5C.
- No hay pedidos, auth, administración, GridFS ni imágenes en alcance.

## Etapa 5A — scaffold FastAPI (completada y publicada)

- Scaffold backend independiente con Python 3.13, configuración Pydantic Settings, CORS explícito, OpenAPI configurable y `GET /api/health`.
- Contrato aprobado y probado: HTTP 200 y JSON exacto `{"status":"ok","service":"pin-cakes-api"}`. Liveness únicamente; no señala preparación de base de datos ni servicios externos.
- Validación final: 10 pruebas pasaron sin warnings; Ruff pasó; `git diff --check` pasó. Uvicorn real devolvió `/api/health` HTTP 200 con el JSON exacto aprobado; `/docs` HTTP 200 y `/openapi.json` contiene la ruta.
- Dependencias declaradas en `pyproject.toml`; lock exacto en `backend/requirements.lock`, sin referencia editable a un SHA/remoto. Starlette 1.11.2 marcó el fallback a `httpx` como deprecado y recomienda `httpx2`; se añadió `httpx2` al grupo de desarrollo y se confirmó que elimina el warning y conserva las 10 pruebas.
- En 5A quedaron fuera MongoDB/driver, autenticación, pedidos e integración frontend-backend; persistencia de catálogo se autorizó e implementa en 5B.
- Validación no funcional previa de frontend ejecutada sin cambios: lint y build completados correctamente. Esta auditoría no requiere ni cambia frontend.

## Etapa 4B — carrito temporal frontend (completada y publicada)
El alcance se limita a carrito de demostración en memoria, sin persistencia ni backend. La etapa 4A está completada y publicada en `81710a1c2035ca6c8ce569bb44b6764a35c6c930` (`feat: add Pin Cakes product detail and customization`). Antes se corrigió/publicó la omisión del catálogo demo con `ce5032d6a97595e33b2ca1ebd999ab0c94e20078` (`fix: track Pin Cakes demo product catalog`).

## Etapas completadas
- Etapa 1 — inicialización y documentación: commit `12ba8aeabba3c5e24c7cbd2d03f4813691ed1ee7`.
- Etapa 1B — arquitectura, autenticación y roles documentados: commit `0b42ca5c5e71beb91efaf1cce8ee6b97ab4dc795`.
- Etapa 2 — frontend base Next.js, React/JavaScript, Tailwind local/PostCSS y landing provisional: commit `104f6a3`, publicado como `origin/main` al comenzar 3A.
- Etapa 3A — landing comercial responsive: commit `28617571b02ba2b97cc64677674b99fd0f048751`, publicado en `origin/main`.

## Implementado en Etapa 2
- Next.js `16.5.3`, React/React DOM `19.3.1`, JavaScript/JSX, App Router en `src/`, ESLint y npm.
- Tailwind CSS y `@tailwindcss/postcss` `4.3.5`, PostCSS `8.5.35`, con plugin PostCSS local y `@import "tailwindcss"`.
- Webpack fijado en scripts `dev` y `build`: la documentación vigente de Next separa el loader Tailwind Turbopack del flujo PostCSS/webpack. Decisión explícita para mantener PostCSS aprobado.
- Logo original copiado a `frontend/public/brand/pincakes-logo.png`; los dos archivos tienen SHA-256 `45192DA5297C8003594A62F677D7727F10F9576A248819335CD52573DEFB48EC`.
- Landing provisional en español con logo, identidad Pin Cakes, paleta provisional, texto de tienda en desarrollo y metadata noindex; sin datos de negocio inventados.
- Sin autenticación, catálogo, carrito, pedidos, backend ni conexión de base de datos.

## Implementado en Etapa 3A
- Header sticky con logo, enlaces a secciones y menú móvil nativo `<details>/<summary>`; footer con identidad y navegación interna.
- Landing compuesta en `src/components/landing-sections.js`: `HeroSection`, `CategoriesPreview`, `AboutSection`, `WhyChooseUs`, `OrderProcess` y `ContactSection`.
- Hero con CTA a categorías y al proceso de pedidos previsto. Las tarjetas son placeholders explícitos: no se inventan categorías, productos, precios ni fotos comerciales.
- Presentación prudente del emprendimiento, enfoque de marca, proceso futuro en cinco pasos y contacto marcado como pendiente. Sin testimonios, teléfonos, correos, direcciones o redes sociales inventados.
- Se mantiene `noindex, nofollow`; metadata actualizada. Anchors y CTA apuntan a secciones existentes, sin rutas rotas.
- Tailwind local, tokens actuales, tipografía de sistema, foco visible, skip link y soporte `prefers-reduced-motion`. Sin componentes cliente ni dependencias nuevas.
- Información pendiente: categorías/productos oficiales, textos e historia definitivos, equipo, fotografías autorizadas, precios/cotización, disponibilidad, entrega, anticipación, contacto, ubicación, horarios y dominio.

## Implementado en Etapa 3B (en validación)
- Ruta `/productos` reutiliza header/footer; metadata propia en español y `noindex, nofollow` mientras se muestran datos sintéticos.
- Controles de búsqueda, categoría y orden en `CatalogControls`; desktop presenta categorías laterales y búsqueda/orden sobre resultados, móvil usa un `<details>` compacto.
- Parámetros `categoria`, `buscar` y `orden` sincronizados con URL mediante `useSearchParams`/`router.replace`; invalidaciones vuelven a `all`/`popularity`.
- Filtros y búsqueda combinados en utilidades puras `src/lib/catalog.js`; búsqueda ignora mayúsculas/tildes/espacios repetidos. Orden por popularidad demo, precio entero y novedad, con desempate ID y sin mutar la lista.
- Datos de prueba únicamente en `src/data/demo-catalog.js`, todos con `isDemo`, imagen neutra CSS, categorías estables, precio ficticio en unidades menores enteras (MXN solo como convención demo) o null para cotización. Aviso visible indica que nada son ofertas reales.
- Tarjetas con categoría, descripción, precio/estado etiquetados como demo; no hay compra, carrito, backend ni pedido.
- Búsqueda con debounce y controls sincronizados con URL; cambiar categoría/orden conserva la búsqueda ingresada.
- Pruebas `node --test`: 11 tests pasaron (filtros, búsqueda, tildes, órdenes, precio ausente, combinación, no mutación y URL inválida).

## Alcance en implementación de Etapa 4A
- Ficha `/productos/[slug]` resuelta desde el dataset demo existente; `notFound()` para slugs inválidos y metadata dinámica noindex.
- Personalización conceptual solamente local: cantidad 1–20, texto hasta 500 caracteres y hasta 3 imágenes JPG/PNG/WebP de 5 MiB cada una. URLs de preview con `URL.createObjectURL`, limpieza al eliminar/desmontar y sin envío/persistencia.
- No agregar carrito, pedidos, autenticación, endpoints o backend en 4A. No se agregó botón/acción de compra.

## Validaciones de Etapa 2
- `npm run lint` (en `frontend/`): completado, sin errores ni warnings.
- `npm run build` (Webpack): completado; `/` y `/_not-found` se prerenderizan estáticamente.
- `npm audit` (en `frontend/`): 0 vulnerabilidades reportadas.
- `git check-ignore frontend/node_modules frontend/.next`: ambos ignorados.
- HTTP local: página `200`, metadata/idioma/texto, PNG `200` y CSS procesado con utilidades Tailwind verificados. En navegador se confirmó logo cargado y sin desbordamiento horizontal a 390, 768 y 1440 px.

## Validaciones de Etapa 3A
- `npm run lint`: completado sin errores.
- `npm run build`: build de producción Webpack exitoso; `/` y `/_not-found` estáticos.
- `npm audit`: 0 vulnerabilidades.
- Navegador a 390, 768 y 1440 px: sin overflow; una H1, idioma español, logo y política noindex comprobados, anchors internos resueltos.
- Menú móvil y navegación a sección probados; sin errores de consola o página durante la inspección.
- Header/footer y CTAs revisados. No hay formularios, envío de pedidos ni enlaces a páginas no implementadas.

## Validación 3B y próximos pasos
- Revisión final del diff y `git diff --check`: sin errores de whitespace ni hallazgos de secretos en búsqueda heurística del código fuente.
- `npm --prefix frontend run lint`: completado sin errores ni warnings.
- `npm --prefix frontend test`: 11/11 tests aprobados.
- `npm --prefix frontend run build`: build Webpack exitoso; `/productos` dinámico y `/`, `/_not-found` estáticos.
- `npm --prefix frontend audit`: 0 vulnerabilidades.
- Navegador en `/productos` a 390/768/1440 px: sin overflow; siete tarjetas iniciales; búsqueda sin resultados; combinación búsqueda/categoría/orden, URL compartible y estado restaurado tras recarga. CTA de landing navega a `/productos`; sin errores de página/consola.
- Precios mostrados desde enteros en centavos; la tarjeta convierte a unidades principales antes de formatear. Metadata `noindex, nofollow`; aviso de datos sintéticos y ausencia de pedidos visible.
- El catálogo sigue siendo demostrativo: faltan confirmar productos/precios/fotos/disponibilidad; carrito, pedidos, autenticación y backend permanecen fuera del alcance 4A.

## Reproducción del dataset (inicio Etapa 4A)
- Detectado que la regla genérica `data/` ignoraba `frontend/src/data/demo-catalog.js`, aunque `/productos` y las pruebas lo importan; faltaba en el commit 3B y en un checkout limpio no habría build reproducible.
- Se añadieron excepciones específicas para `frontend/src/data/` y se versionó el dataset existente (no se duplicó) en `ce5032d`.
- Checkout del índice Git en directorio temporal: `npm ci --ignore-scripts --no-audit --no-fund`, 11/11 tests, lint y build exitosos. Durante npm ci se mostraron avisos peer existentes ESLint 10 frente a plugins con rango hasta ESLint 9; no impidieron instalación/build.

## Validación Etapa 4A
- En extracción temporal con todas las fuentes actuales: `npm test` 19/19, `npm run lint` sin errores/warnings, `npm run build` exitoso; build registra `/productos/[slug]` dinámica.
- Navegador de producción temporal: listado enlaza al detalle; slug válido presenta datos del dataset y ficha; slug inválido muestra 404; quantity 21 queda en 20 con mensaje y texto queda en máximo 500; preview PNG temporal aparece y al retirar desaparece; sin overflow a viewports 390, 768 y 1440 px.
- El estado conceptual y el picker no persisten ni suben archivos; no hay CTA de compra. No se dio por probado con browser el selector de archivos nativo real ni la matriz de teclado completa.
- `npm audit --json` reportó 0 vulnerabilidades. `npm ci` en el workspace falló con EPERM por módulo nativo ocupado, por lo que lint/tests/build se ejecutaron desde extracción temporal limpia; el servidor temporal escuchó en 3101 y no se interrumpió el servidor existente.
- Commit publicado: `81710a1c2035ca6c8ce569bb44b6764a35c6c930`; `HEAD` y `origin/main` coinciden y el árbol quedó limpio. No se implementan ni comienzan etapas posteriores en este cierre.

## Alcance Etapa 4B (completada; publicación pendiente)
- Auditoría del picker de 4A en clon aislado: label visible abre selector nativo; selección múltiple admite tres imágenes, rechaza el cuarto y formatos no admitidos con mensaje; eliminar actualiza la lista y contador. El flujo de teclado lleva foco al input etiquetado, Enter abre selector. No se probó cada tecla de confirmación/descartar del diálogo nativo en todos los sistemas.
- Núcleo `src/lib/cart.js`, Context en memoria, proveedor en layout server y link/contador cliente pequeño en el header.
- Ruta `/carrito`, líneas independientes con personalización/archivos, cantidades, eliminación, vaciado confirmado y resumen con cotizaciones excluidas del subtotal.
- `node --test`: 23/23 tests aprobados. En copia temporal aislada, `npm run lint` terminó sin errores ni warnings, `npm run build` fue exitoso y `npm audit` reportó 0 vulnerabilidades; la instalación de dependencias del workspace no se modificó.
- Browser en servidor aislado: se verificó navegación SPA conservando líneas y personalización, cantidades/resumen, línea por cotizar excluida del subtotal, eliminación, estado vacío y pérdida del carrito al recargar. Sin overflow horizontal a 390, 768 y 1440 px. Para imágenes se usaron exclusivamente fixtures sintéticos en la auditoría del selector 4A.
- El servidor preexistente en puerto 3000 devolvió HTTP 500; no se terminó. La validación visual se aisló en puerto 3001 y no se cargaron datos privados.