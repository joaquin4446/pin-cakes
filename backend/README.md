# Pin Cakes API (Etapa 6D.1)

API independiente de FastAPI, Python 3.13, Pydantic y PyMongo Async. Implementa liveness y lectura pública del catálogo sintético. En la etapa 5C, Next.js consulta estos endpoints desde Server Components; el navegador no conecta directamente a MongoDB ni a FastAPI.

## Preparación (Windows / PowerShell)

Desde `backend/`:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.lock
python -m pip install --no-deps -e .
```

`requirements.lock` fija las versiones resueltas probadas, incluido `pymongo` (que incluye la API asíncrona oficial `AsyncMongoClient`). `pyproject.toml` conserva los rangos de compatibilidad. El último comando instala el paquete editable sin modificar el lock.

## Ejecutar

```powershell
python -m uvicorn app.main:app --reload
```

- Salud: <http://127.0.0.1:8000/api/health>
- Swagger UI: <http://127.0.0.1:8000/docs>
- ReDoc: <http://127.0.0.1:8000/redoc>
- OpenAPI JSON: <http://127.0.0.1:8000/openapi.json>

El endpoint devuelve `{"status":"ok","service":"pin-cakes-api"}`. Es una señal de liveness del proceso, no una comprobación de preparación de base de datos ni de servicios externos.

Rutas públicas de catálogo:

- `GET /api/categories`: categorías activas.
- `GET /api/products?category=tortas&limit=50`: todos los productos sintéticos (`available`, `quote_required` y `unavailable`); `limit` entre 1 y 100. `category` es un slug opcional.
- `GET /api/products/{slug}`: detalle de cualquier producto sintético; devuelve 404 si no existe o no pertenece al catálogo demo. La disponibilidad se devuelve como dato, no como autorización comercial.

El catálogo demo conserva sus siete registros de ejemplo: cuatro disponibles, uno sujeto a cotización y dos no disponibles. El frontend permite personalizar los productos disponibles y por cotizar; los no disponibles no se pueden añadir al carrito. El subtotal omite líneas por cotizar.

Cuando Mongo no esté disponible, el catálogo responde 503 genérico. `/api/health` se mantiene 200 sin consultar Mongo.

## Consulta privada del catálogo (Etapa 8A.1)

- `GET /api/admin/catalog/products?page=1&page_size=20` y `GET /api/admin/catalog/categories?page=1&page_size=20` requieren una sesión válida de usuario activo con rol `ADMIN`; anónimo obtiene 401 y los roles CUSTOMER/EMPLOYEE 403. La paginación empieza en 1 y `page_size` admite 1–100.
- Ambas consultas se limitan a documentos con `is_demo=true`, ordenan establemente por nombre e ID y devuelven `items`, `total`, `page` y `page_size`. Productos/categorías conservan los esquemas allowlist del catálogo y cada registro queda etiquetado `is_demo=true`; no se incluyen claves internas, secretos ni marcadores de fixture.
- Son rutas únicamente GET. No hay creación de ADMIN, formularios ni mutaciones; el registro público continúa rechazando el campo `role` y creando solo CUSTOMER. La gestión/bootstrap de cuentas ADMIN no forma parte de esta etapa.
- Fallos de Mongo se responden con 503 genérico. Las respuestas no son una oferta comercial; el catálogo continúa siendo demostrativo.

## Borradores privados de productos (Etapa 8A.3)

- `GET /api/admin/catalog/drafts?page=1&page_size=20&search=<nombre>` permite recorrer y buscar borradores privados; `page` empieza en 1, `page_size` admite 1–100 y `search` es opcional con máximo 80 caracteres. La búsqueda es case-insensitive y literal sobre `name`; el servidor escapa metacaracteres regex, aplica el filtro antes del conteo y pagina en Mongo con orden estable `created_at DESC, _id DESC`. Responde `items`, `total` (coincidencias), `page` y `page_size`. `POST /api/admin/catalog/drafts` crea uno. Todas requieren sesión activa ADMIN; el POST también exige Origin confiable y CSRF. Anónimo responde 401, CUSTOMER/EMPLOYEE 403.
- Los datos se guardan exclusivamente en `catalog_product_drafts`; el estado lo fija el servidor como `draft`. Listado y creación no mutan `products` ni el catálogo público. Si se indica `category_id`, debe corresponder a una categoría demo activa. Los schemas rechazan campos extra y las respuestas solo exponen ID, nombre, descripción, categoría opcional, estado y timestamps.
- La capacidad está desactivada por defecto mediante `PINCAKES_ADMIN_PRODUCT_DRAFTS_ENABLED=false`. Para habilitarla, el entorno efectivo debe ser `development` o `test`, URI Mongo plana sin credenciales/opciones hacia loopback (puerto ausente o 27017) y destino exacto `pin_cakes_catalog_demo` en development o una base `_test` en test. Cada request vuelve a validar el target y exige peer HTTP loopback; una configuración insegura falla cerrada con 404. No es una protección suficiente para despliegues detrás de proxy ni una autorización para exponer la función en redes.
- Fallos de Mongo responden 503 genérico. El gate no configura cuentas ADMIN ni habilita publicación, edición de productos, precios u otros campos comerciales.
- La bandeja administrativa carga 20 borradores por página por defecto y solo consulta la página solicitada; una búsqueda nueva reinicia a la primera página. El conteo de `/admin` pide una página de tamaño 1 para evitar descargar la lista.
- Pruebas con repositorios/clientes fake no validan Mongo real ni sustituyen la revisión manual de una sesión ADMIN autorizada. No crear ni promover ADMIN para esta etapa; si no hay sesión ya autorizada, esa comprobación queda pendiente.

## Edición de borradores privados (Etapa 8A.4)

- `PATCH /api/admin/catalog/drafts/{draft_id}` extiende el flujo privado con actualización estricta de `name`, `description` y/o `category_id`; cuerpo vacío, nulos para nombre/descripción y cualquier campo extra se rechazan. La categoría debe seguir siendo demo activa; `null` la quita.
- Requiere ADMIN activo, gate de borradores habilitado de forma segura, peer loopback, Origin confiable y CSRF válido. ID inválido/cuerpo no válido/categoría no permitida: 422; borrador inexistente o no `draft`: 404; Mongo no disponible: 503 genérico. No hay creación de documentos ni cambios en `products`; conserva ID, `created_at` y `status=draft`, y actualiza `updated_at` en UTC.
- Validación automatizada: `backend/tests/test_admin_catalog.py` cubre el contrato, autenticación/CSRF/Origin/gate, allowlist, timestamps, privacidad y ausencia de mutación pública. La prueba fake no es integración Mongo.
- En esta etapa no se creó ni promovió ADMIN y no se realizó validación manual con sesión ADMIN real ni Mongo real; permanece pendiente hasta disponer de una sesión ya autorizada y una base local segura.

## Preparación privada de categorías (Etapa 8C.1)

- `GET /api/admin/catalog/category-drafts` lista categorías preliminares privadas; `POST` crea y `PATCH /api/admin/catalog/category-drafts/{draft_id}` edita nombre y descripción. Requieren ADMIN activo y el mismo gate seguro de borradores locales de productos (configuración development/test validada y peer loopback); POST/PATCH también exigen Origin confiable y CSRF.
- Los documentos se escriben únicamente en `catalog_category_drafts`, independiente de `categories`, `products` y `catalog_product_drafts`. El servidor fija `status=draft` y fechas UTC; nombre de 3–80 caracteres y descripción opcional de hasta 300. Los nombres se recortan/colapsan espacios y se comparan con `casefold`; un índice Mongo único sobre la clave privada normalizada hace atómica la unicidad y los conflictos responden 409. La clave normalizada nunca se devuelve.
- Los schemas rechazan propiedades extra; respuestas allowlist contienen solo ID, nombre, descripción, estado y fechas. Nombre duplicado 409; entrada/ID inválidos 422; ID inexistente 404; fallos Mongo 503 genérico. No hay DELETE, publicación, integración con categorías de los formularios de productos ni cambios en el catálogo público.
- Las pruebas fake cubren auth/gate, Origin/CSRF, contrato, duplicados, edición, errores y aislamiento, pero no verifican un Mongo real. No se creó una cuenta ADMIN ni se repitió el laboratorio de pedidos para esta etapa.

## Asociación privada de borradores de producto y categorías preliminares (Etapa 8C.2)

- `POST/PATCH /api/admin/catalog/drafts...` admiten `category_draft_id` opcional para asociar un borrador de producto a un documento `status=draft` de `catalog_category_drafts`. `category_id` sigue representando solo una categoría demo activa de `categories`; ambas referencias no pueden ser no nulas simultáneamente.
- Al cambiar de tipo de categoría o quitar la categoría, el repositorio actualiza el par de referencias en una única operación del documento de borrador. Las ediciones de nombre/descripción preservan la asociación existente. IDs inválidos, ausentes o referencias preliminares que no estén en estado `draft` se rechazan antes de persistir el borrador.
- La respuesta incluye `category_draft_id` como ID string o `null`; documentos antiguos sin el campo se serializan como `null`. El dashboard conserva dos selectores diferenciados, carga los nombres de categorías preliminares y rotula claramente cada asociación en las tarjetas.
- Los borradores de producto permanecen exclusivamente en `catalog_product_drafts`; esta etapa no crea, publica ni modifica documentos de `products` o `categories`. No se agregan endpoints de publicación ni campos comerciales. Las pruebas usan base fake; no se ejecutó integración Mongo real ni una sesión ADMIN manual.

## Estructura privada del catálogo inicial aprobado (Etapa 8C.3)

- El contenido aprobado se mantiene en `specs/PIN_CAKES_CATALOG_V1.json`; el importador `scripts/import_approved_catalog.py` carga exactamente las categorías, subcategorías, productos, alias, descripciones y grupos de opciones allí declarados. No agrega contenido comercial ni deriva opciones para otros productos.
- `GET /api/admin/catalog/draft-hierarchy` entrega una vista allowlist de documentos `draft` en `catalog_category_drafts`, `catalog_subcategory_drafts` y `catalog_product_drafts`. Requiere ADMIN, `PINCAKES_ADMIN_PRODUCT_DRAFTS_ENABLED=true` con su gate local válido y peer loopback. Errores de persistencia son 503 genérico. El dashboard presenta el árbol como privado/no publicado; no hay acción de publicación.
- Importación deliberada: desde `backend/`, cargar entorno únicamente en una PowerShell dedicada y confirmar las variables efectivas antes de ejecutar. El comando sin `--apply` solo lee y reporta el plan; `--apply` escribe solo si se valida entorno `test`, `PINCAKES_TEST_ORDER_API_ENABLED=false`, Mongo URI simple de loopback y base exacta `pin_cakes_catalog_8c3_test`.

```powershell
$env:PINCAKES_ENVIRONMENT='test'
$env:PINCAKES_TEST_ORDER_API_ENABLED='false'
$env:PINCAKES_MONGODB_URI='mongodb://127.0.0.1:27017/'
$env:PINCAKES_MONGODB_DATABASE='pin_cakes_catalog_8c3_test'
Remove-Item Env:MONGODB_URI,Env:MONGODB_DATABASE -ErrorAction SilentlyContinue
python -m scripts.import_approved_catalog
```

Revisar el resumen del dry-run antes de optar explícitamente por persistir:

```powershell
python -m scripts.import_approved_catalog --apply
```

- El importador compara todos los `source_id` y contenido esperado antes de insertar; conflicto previo se rechaza sin sobrescribir. Usa índices únicos sparse para identidad del manifiesto, inserción idempotente y recuperación controlada de duplicados concurrentes. No ejecuta `drop_database`, `drop_collection`, ni escribe en `products`/`categories`. Como con cualquier secuencia de escrituras Mongo no transaccional, una falla de infraestructura a mitad del apply puede dejar inserciones parciales; una nueva corrida segura continúa los registros idénticos.
- Conteo del manifiesto: 3 categorías, 2 subcategorías y 18 productos; no incluye precios, inventario, disponibilidad, imágenes ni datos para pedidos. Cuatro productos poseen grupos de opciones aprobados, en el ámbito exacto declarado por el manifiesto.
- La validación automatizada de la etapa 8C.3 usa dobles para dry-run, conteos, idempotencia, conflictos y aislamiento; la importación real documentada en 8C.4 es evidencia separada de persistencia Mongo.

## Presentaciones privadas de tortas, postres y gelatinas (Etapas 8F.1–8F.3)
- `specs/PIN_CAKES_CAKE_PRESENTATIONS_V1.json` define las presentaciones de diez tortas redondas y Brazo gitano; `specs/PIN_CAKES_DESSERT_GELATIN_PRESENTATIONS_V1.json` agrega exactamente siete productos. Ambos archivos están versionados independientemente del manifiesto del catálogo y se validan juntos por `scripts/import_approved_catalog.py`.
- La jerarquía ADMIN serializa variantes estrictas: `round` (diámetro y rango estimado), `special` (nombre y rango estimado), `units` (cantidad entera positiva) y `weight` (gramos enteros positivos). Unidades y pesos no exponen rangos o avisos de porciones. Propiedades extra, formas mezcladas y rangos inválidos son rechazados.
- El importador conserva el dry-run predeterminado. Preflight compara todas las colecciones privadas y solo permite incorporar `presentations` cuando el campo no existe; un valor existente diferente genera conflicto, y un valor igual es idempotente. Preserva editorial y opciones existentes; Galletas New York conserva Pistacho, Chocolate blanco y Chocolate negro.
- Los máximos permitidos son 24 cm para Quesillo y 22 cm para cada gelatina; no obstante, las gelatinas definidas ahora son solo 15/18/20 cm. Las presentaciones unitarias no infieren tamaño de pieza ni relleno.
- La definición declara publicación, ventas, disponibilidad comercial y precios no autorizados. `products` y `categories` no son colecciones destino. 8F.2 validó en Mongo real las once presentaciones de tortas; 8F.4 confirmó la persistencia y presentación UI de las siete definiciones restantes (ver sección siguiente). Los tests fake no se reportan como evidencia Mongo/UI.

### Validación real de postres y gelatinas (Etapa 8F.4)

- Rama `feature/private-dessert-gelatin-validation-8f4`, basada en `84a8a3b53a92de2b4aec05779db27c8b4662d301`; 8F.3 ya estaba integrado a `main`. No integrar esta rama de verificación a `main`.
- Mongo exclusivo: loopback `mongodb://127.0.0.1:27017/`, DB `pin_cakes_catalog_8c3_test`, `environment=test`, `PINCAKES_TEST_ORDER_API_ENABLED=false`. Los tres JSON aprobados permanecieron intactos. Auditoría inicial: 3 categorías, 2 subcategorías y 18 productos; presentaciones nuevas ausentes en los siete productos previstos, sin conflictos; las 11 presentaciones previas y option_groups coincidían. Colecciones públicas vacías.
- Dry-run oficial: 3/2/18 existentes, sin inserts ni reparación de nombres. Después del preflight se aplicaron exclusivamente las siete presentaciones ausentes en drafts existentes. Lectura posterior: 18/18 productos con presentaciones; nuevas definiciones exactas, contenido previo/opciones preservados y ningún otro campo cambiado salvo `updated_at`. Dry-run posterior idempotente, sin inserts.
- Sesión ADMIN normal: `/api/auth/me` HTTP 200 (rol ADMIN) y `/api/admin/catalog/draft-hierarchy` HTTP 200 (3 categorías/18 productos). «Estructura privada» mostró las siete presentaciones aprobadas: 6/12/24 unidades en Galletas New York y Tartaleta, 500 g/1 kg/2 kg en Pasta seca, diámetros/rangos aprobados para Quesillo y gelatinas. Controles Vainilla y Brazo gitano; opciones de Galletas intactas. UI las rotuló privadas/no publicadas/no comerciales. No se guardaron descripciones ni se cargaron fotos; 404 de foto esperado.
- Sin sesión, jerarquía HTTP 401. APIs públicas de productos/categorías HTTP 200 con cero elementos y sin coincidencias privadas. Mongo al cierre: drafts 18/18 con presentaciones, colecciones públicas 0/0.
- Gate apagado para cleanup; helper eliminó selectivamente 1 usuario ADMIN sintético y 1 sesión; verificación posterior 0/0 del run. Uvicorn y Next de prueba detenidos y ligados a `127.0.0.1`; pedidos TEST siempre apagados.
- No se probó viewport móvil/responsive. «Productos» es catálogo demo público, no drafts; se validó «Estructura privada». Sin precios, disponibilidad, publicación, ventas ni pedidos reales; no se registraron contraseñas, hashes o cookies.

## Validación local del catálogo aprobado (Etapa 8C.4)

8C.3 se integró en `main` por fast-forward (base `99a869128c3d216ea3568f87624296c866d8c877`). La rama de validación `feature/private-catalog-live-validation-8c4` añadió guardas/configuración de validación local, claves `normalized_name` compatibles con el CRUD de categorías y un helper acotado para preparar/limpiar un ADMIN sintético. No se alteran `.env` ni el manifiesto aprobado.

La validación real se ejecutó contra MongoDB local en `mongodb://127.0.0.1:27017/`, base `pin_cakes_catalog_8c3_test`, con `environment=test` y `PINCAKES_TEST_ORDER_API_ENABLED=false`. El preflight no reportó conflictos. `--apply` insertó 3 categorías, 2 subcategorías y 18 productos en las colecciones privadas `catalog_category_drafts`, `catalog_subcategory_drafts` y `catalog_product_drafts`; los documentos quedaron en estado `draft`. La lectura posterior desde Mongo comprobó las tres claves normalizadas, las referencias de jerarquía del manifiesto, la ausencia de campos comerciales y una segunda importación idempotente sin nuevas inserciones. Las colecciones públicas `products` y `categories` permanecieron vacías antes y después, con el mismo fingerprint de colección vacía (`4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945`).

El helper `scripts/manage_catalog_validation_admin.py` está fijado al target anterior. `prepare` requiere autorización explícita, gate de borradores habilitado y contraseña ingresada dos veces mediante prompt oculto; `cleanup` requiere gate apagado, servicios locales detenidos y run ID válido. La limpieza verifica marcadores/identidad y elimina solo el ADMIN sintético de esa corrida y sus sesiones; nunca toca las colecciones del catálogo. Los dos ADMIN temporales de las tentativas de UI fueron limpiados selectivamente; una comprobación idempotente posterior encontró cero registros de la corrida ya limpiada. No reutilizar contraseñas previas ni guardarlas en URL, logs o documentación.

Ejemplo para configurar una PowerShell dedicada (no copiar valores a `.env`):

```powershell
$env:PINCAKES_ENVIRONMENT='test'
$env:PINCAKES_TEST_ORDER_API_ENABLED='false'
$env:PINCAKES_ADMIN_PRODUCT_DRAFTS_ENABLED='true'
$env:PINCAKES_MONGODB_URI='mongodb://127.0.0.1:27017/'
$env:PINCAKES_MONGODB_DATABASE='pin_cakes_catalog_8c3_test'
$env:PINCAKES_CORS_ORIGINS='["http://localhost:3000","http://127.0.0.1:3000"]'
Remove-Item Env:MONGODB_URI,Env:MONGODB_DATABASE -ErrorAction SilentlyContinue
```

Desde la raíz, `python backend/scripts/manage_catalog_validation_admin.py prepare --database pin_cakes_catalog_8c3_test --authorize-test-database` solicita la contraseña oculta e imprime el run ID para cleanup. Inicia Uvicorn desde `backend/` y Next desde `frontend/` solo en loopback, con la API de autenticación del navegador apuntando a `http://127.0.0.1:8000`; mantén la misma lista CORS que el origen exacto elegido para Next. No pases credenciales en la URL. Tras detener los procesos, apaga el gate y limpia la cuenta:

```powershell
$env:PINCAKES_ADMIN_PRODUCT_DRAFTS_ENABLED='false'
python backend/scripts/manage_catalog_validation_admin.py cleanup --database pin_cakes_catalog_8c3_test --run-id <run-id> --authorize-test-database
```

**Límite de evidencia UI:** se intentó abrir `/admin/catalogo`, pero no se completó login ni se observó el árbol desde el dashboard por problemas de CORS/origen y procesos locales. Por tanto, esta etapa acredita la persistencia real en Mongo y la cobertura automatizada del endpoint/cliente, pero no afirma una validación visual o HTTP del árbol con ADMIN autenticado. Los ADMIN sintéticos de esos intentos se limpiaron. No se habilitó la API de pedidos TEST.

Validación automatizada de cierre de esta continuación: backend `pytest` (174 passed), Ruff limpio y `pip check` sin dependencias rotas; frontend `npm test` (66 passed), ESLint y build de producción correctos. Estas pruebas no sustituyen la comprobación de UI indicada como pendiente.

### Continuación 8C.5 — sesión ADMIN y verificación visual

La validación pendiente se completó en una corrida separada en TEST, usando MongoDB local y la misma DB exacta. El health respondió 200, el preflight CORS desde `http://127.0.0.1:3000` fue aceptado con credenciales, el endpoint protegido de jerarquía respondió 401 sin sesión y 200 con la sesión ADMIN temporal. En el navegador se abrió «Estructura privada» y se observó el árbol completo (3 categorías, 2 subcategorías, 18 productos), alias, descripción, grupos de opciones y rótulos de borrador/no publicado; el contenido coincidió con el manifiesto aprobado. Logout respondió 204.

Al terminar se apagó el gate de borradores y el helper eliminó exclusivamente la cuenta ADMIN temporal y las sesiones de su ejecución. Conteos finales Mongo: categorías/subcategorías/productos privados 3/2/18; colecciones públicas `categories`/`products` 0/0; cuenta y sesiones temporales 0. No se reejecutó el importador ni se modificó catálogo en 8C.5. Pedidos TEST permanecieron deshabilitados y los procesos locales iniciados para la prueba se detuvieron. Esta evidencia visual sustituye el límite pendiente de UI registrado arriba para 8C.4; no altera el alcance del catálogo ni autoriza publicación o pedidos.

## Etapa 8D.1 — descripciones editoriales preliminares privadas

- `PATCH /api/admin/catalog/drafts/{draft_id}/editorial-description` guarda o limpia `editorial_description_draft` (hasta 1000 caracteres; `null` limpia el valor) solo para un producto privado `draft` cuyo `source_id` esté en la allowlist exacta de los 18 productos del manifiesto. Requiere ADMIN activo, gate local seguro, peer loopback, Origin confiable y CSRF. ID inexistente/no aprobado responde 404 y fallos Mongo 503 genérico.
- La interfaz distingue «Información base aprobada» del texto «Descripción preliminar · No publicada»; nombre y clasificación se muestran en solo lectura. Guardar vacío descarta el texto persistido; cancelar revierte los cambios locales sin escribir. Los errores conservan el texto en el formulario y las solicitudes obsoletas se cancelan al cambiar de cuenta.
- PATCH/DELETE genéricos quedan filtrados atómicamente a `source_id: null`, protegiendo productos importados. El importador idempotente conserva el campo editorial y no lo agrega al contenido poseído por el manifiesto.
- No se altera el manifiesto ni se escribe en `products`/`categories`; no se habilitan publicación, pedidos ni pagos. Validación automatizada: backend `pytest` 178 passed, Ruff limpio, `pip check` correcto; frontend `npm test` 68 passed, lint y build correctos.
- Comprobación focalizada de Mongo local en `pin_cakes_catalog_8c3_test`: se guardó un texto sintético temporal para `product-vainilla`, se confirmó lectura persistida y se restauró exactamente el estado previo (campo ausente). Conteos finales privados 3/2/18 y públicos 0/0. Se limpió selectivamente el ADMIN sintético y sus sesiones. Esta comprobación no valida el endpoint HTTP autenticado ni el recorrido visual; no se completó login/navegación para 8D.1. Pedidos TEST permanecieron apagados.

## Validación local ADMIN aislada (Etapa 8A.6)

El workflow siguiente es solo para el navegador local y la base exacta `pin_cakes_admin_8a6_test`. No usar `.env`, una URI remota, `pin_cakes_catalog_demo`, datos personales, ni habilitar pedidos TEST. El helper no modifica el registro público y falla cerrado si no coincide todo el target.

Desde la raíz del repositorio, en una PowerShell dedicada a esta etapa (las variables son solo de esa ventana/proceso):

```powershell
$env:PINCAKES_ENVIRONMENT='test'
$env:PINCAKES_TEST_ORDER_API_ENABLED='false'
$env:PINCAKES_ADMIN_PRODUCT_DRAFTS_ENABLED='true'
$env:PINCAKES_MONGODB_URI='mongodb://127.0.0.1:27017/'
$env:PINCAKES_MONGODB_DATABASE='pin_cakes_admin_8a6_test'
$env:PINCAKES_CORS_ORIGINS='["http://127.0.0.1:3000"]'
Remove-Item Env:MONGODB_URI,Env:MONGODB_DATABASE -ErrorAction SilentlyContinue
```

El provisionador usa `Settings(_env_file=None)` y valida alias Mongo ausentes, TEST, pedidos apagados, borradores habilitados, URI de loopback, DB exacta y CORS exacto antes de conectar. Para crear una sola cuenta sintética escribe una contraseña de 12–128 caracteres dos veces en el prompt oculto; no se imprime ni persiste en claro. Conserva el run ID que se imprime antes de la primera escritura, incluso si ocurre un fallo parcial:

```powershell
python backend/scripts/manage_admin_validation_user.py prepare --database pin_cakes_admin_8a6_test --authorize-test-database
```

La cuenta `admin-8a6-<run-id>@example.com` tiene `role=ADMIN`, `is_active=true`, un hash Argon2id y una categoría demo sintética dedicada. Los borradores creados en el panel deben iniciar su nombre con `8A6-<run-id>-`; esto permite limpieza selectiva. Nunca se insertan productos ni se habilitan endpoints de pedidos.

Inicia Uvicorn desde la raíz (no uses `Push-Location backend`, porque allí puede cargarse `backend/.env`), usando variables del proceso configuradas arriba y solo en loopback:

```powershell
& .\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

En otra PowerShell separada, configura `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL=http://127.0.0.1:8000` para el proceso Next y arráncalo en loopback/puerto 3000. No configures `NEXT_PUBLIC_PINCAKES_TEST_SESSION`; el login de esta etapa usa la cookie regular, porque el modo de cookie TEST exige el API TEST de pedidos habilitado. CORS permite explícitamente el Origin `http://127.0.0.1:3000`.

Captura una huella de `products` antes y después, desde una PowerShell con los valores seguros anteriores:

```powershell
python backend/scripts/verify_admin_validation_products.py --database pin_cakes_admin_8a6_test --authorize-test-database
```

Al terminar, cierra sesión en el navegador y detén solamente las ventanas de Uvicorn/Next iniciadas para 8A.6. Luego limpia con el mismo run ID:

```powershell
python backend/scripts/manage_admin_validation_user.py cleanup --database pin_cakes_admin_8a6_test --run-id <run-id> --authorize-test-database
```

La limpieza elimina únicamente borradores con prefijo de ejecución en estado draft, sesiones del usuario marcado, la cuenta sintética marcada y la categoría sintética si ningún producto la referencia; verifica que no queden. No elimina ni modifica productos, ni usa `drop_database`/`drop_collection`. Si una validación falla, no fuerces la limpieza de registros cuya propiedad no pueda demostrarse.

### Resultado observado de 8A.6

En la validación local se inició sesión como ADMIN sintético y el dashboard cargó productos, categorías y borradores. Productos mostró 0 registros. Se creó un borrador con el prefijo de su run ID (HTTP 201), se editó y persistió su descripción (HTTP 200), se canceló una edición sin guardar y se canceló primero el diálogo de borrado. Después se confirmó el borrado (HTTP 204). La lectura directa de Mongo encontró el borrador en `catalog_product_drafts` con `status=draft`, y después del DELETE encontró cero borradores propios; `products` permaneció vacío. Logout devolvió 204.

La limpieza final reportó 1 usuario, 1 categoría, 0 borradores y 0 sesiones eliminados; consultas posteriores confirmaron cero marcadores de esa corrida. Fingerprint inicial/final de `products`: 0 documentos y SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`. Los procesos API/Next de esta etapa se detuvieron y sus puertos quedaron sin listeners; MongoDB local preexistente no se detuvo. Otras dos categorías sintéticas con run IDs diferentes aparecieron en el dashboard: no se atribuyeron a esta corrida ni se borraron.

Validaciones de cierre: backend 152 pruebas aprobadas, Ruff y `pip check` limpios; frontend 57 pruebas aprobadas, ESLint y build de producción exitosos. Estas suites automatizadas no se presentan como sustituto de la comprobación real de navegador y Mongo descrita arriba.

## Registro de clientes (Etapa 6A)

`POST /api/auth/register` crea exclusivamente una cuenta `CUSTOMER`. Solicita `first_name`, `last_name`, `email`, `password` y `confirm_password`; rechaza propiedades extra, incluido cualquier `role`. Nombres se recortan; email se recorta y normaliza a minúsculas (sin modificar alias `+` ni puntos); password tiene longitud de 12 a 128 caracteres y confirmación exacta. Respuestas: 201 al crear, 409 por email existente, 422 por entrada inválida y 503 genérico si Mongo no está disponible. La colección `users` crea idempotentemente el índice único `user_email_unique` al registrar y Mongo maneja duplicados concurrentes.

La contraseña se guarda solo como hash Argon2id usando `pwdlib[argon2]`. `confirm_password` nunca se persiste; la respuesta pública es una allowlist que excluye hash y secretos. La cuenta comienza con `email_verified=false` e `is_active=true`: activa describe el estado administrativo inicial, no verifica el correo ni crea una sesión. La política 409 revela si un email ya está registrado y debe revisarse antes de exponer públicamente el servicio (riesgo de enumeración). La autenticación se implementa en la sección 6B; envío/verificación de email, recuperación de contraseña, frontend de usuarios y roles privilegiados siguen fuera de alcance.

## Login y sesiones de clientes (Etapa 6B)

- `POST /api/auth/login` exige un `Origin` exacto de la lista configurada y devuelve 401 genérico para email/contraseña inválidos, usuario inexistente o cuenta inactiva. CUSTOMER activo puede iniciar sesión con `email_verified=false`; esto no habilita pedidos ni verifica el correo.
- La sesión es stateful en Mongo. Se genera un secreto aleatorio de 256 bits; Mongo guarda su SHA-256, `user_id`, fechas de creación/expiración y SHA-256 del CSRF. El CSRF se deriva de forma determinista del secreto de sesión mediante HMAC-SHA-256 y es estable durante esa sesión; `/me` no lo rota, por lo que no invalida formularios abiertos en otras pestañas. Solo se devuelve al cliente y nunca se almacena en claro. La validez temporal se comprueba en cada solicitud; el índice TTL es solo limpieza eventual.
- La cookie `pin_cakes_session` es `HttpOnly`, `SameSite=Lax`, `Path=/api` y coincide con la duración de sesión (60 minutos por defecto; ajustable 5–1440). En producción `Secure` es obligatorio; en desarrollo HTTP es falso por defecto.
- `GET /api/auth/me` carga el estado actual del usuario y devuelve una allowlist con el token CSRF estable de esa sesión. Sesiones expiradas/revocadas, usuarios ausentes e inactivos responden 401; los cambios de rol se reflejan porque la identidad se consulta en Mongo en cada petición.
- `POST /api/auth/logout` exige Origin confiable y `X-CSRF-Token` válido, revoca la sesión en Mongo y expira la cookie. Si Mongo falla, devuelve 503 y no declara logout exitoso.
- Throttling compartido en Mongo: 5 fallos por email normalizado (independiente de IP) y 50 por dirección cliente observada en ventana de 15 min; claves separadas y hasheadas, actualizadas atómicamente con pipeline Mongo. Responde 429 con `Retry-After`; al autenticar se limpia solo el contador de cuenta, nunca el de IP. La dirección es `request.client.host`; no se confía en `X-Forwarded-For`. TTL es solo para limpieza eventual.
- Usuarios inexistentes se verifican contra un hash Argon2 válido dummy con el mismo camino costoso, y el cómputo Argon2 se ejecuta fuera del event loop; respuestas de credenciales permanecen genéricas.
- Dependencias reutilizables permiten consultar identidad, exigir usuario activo, rol CUSTOMER/EMPLOYEE/ADMIN, validar CSRF y Origin. No se crean cuentas privilegiadas ni rutas administrativas en 6B.
- CORS usa lista exacta de orígenes, habilita credenciales y permite `X-CSRF-Token`; nunca combinar wildcard con credenciales. Next.js todavía no consume estas rutas ni integra formularios.

## Perfil privado de cliente (Etapas 6D.1 y 6D.2)

- `GET /api/customers/me/profile` devuelve el perfil del CUSTOMER autenticado. Si aún no existe, devuelve `200` con `phone`, `created_at` y `updated_at` en `null`, sin insertar documento.
- `PATCH /api/customers/me/profile` crea o actualiza de forma atómica el perfil propio. El cuerpo estricto solo acepta `phone` (requerido; admite `null` para borrar). Se recortan espacios, la cadena vacía se normaliza a `null`, y los teléfonos admiten de 7 a 15 dígitos, `+` inicial opcional y separadores permitidos; máximo 32 caracteres.
- El propietario se obtiene siempre de la identidad autenticada, nunca del cuerpo o query. Ambos endpoints exigen rol `CUSTOMER`; PATCH además exige Origin exacto y CSRF válido. Las respuestas son allowlist y no incluyen datos de User. Mongo usa la colección `customer_profiles`, relación ObjectId única `user_id` e índice `customer_profile_user_unique`.
- `created_at` se fija al insertar y permanece estable; `updated_at` se actualiza al modificar. Fallos de Mongo responden 503 genérico. GET no hace escritura y liveness no depende de Mongo.
- El frontend 6D.2 de `/mi-cuenta` consume estos endpoints desde el navegador con cookie incluida; conserva CSRF solo en memoria React y lo envía por header al hacer PATCH. FastAPI continúa validando sesión, rol, Origin, CSRF y propiedad. Dirección, preferencias, verificación del teléfono, pedidos y cambios de datos de User no están incluidos.

## Etapa 7C.1 — API aislada de solicitudes sintéticas (solo test)

Implementación exclusivamente backend de `POST /api/orders`, `GET /api/orders` y `GET /api/orders/{order_id}` para CUSTOMER autenticados, limitados a fixtures sintéticos. `RECEIVED` significa que se persistió una solicitud de prueba; no representa aceptación comercial ni compromiso de entrega. No hay checkout, interfaz frontend, precios/totales, pagos, fechas/entrega, operación privilegiada ni uso de catálogo demo como oferta comercial.

El API está apagado por defecto. Para habilitarlo se requiere `PINCAKES_ENVIRONMENT=test`, `PINCAKES_TEST_ORDER_API_ENABLED=true`, URI Mongo plana sin credenciales/opciones hacia `localhost`, `127.0.0.1` o `[::1]` (puerto ausente/27017) y nombre de base que termine exactamente en `_test`. La configuración se valida al construir la app y por solicitud; cada request a pedidos exige además un peer HTTP loopback. Una configuración no válida falla cerrada y las rutas no se publican en OpenAPI. No ejecutar contra `pin_cakes_catalog_demo` ni bases compartidas. El registro de `Idempotency-Key` en CORS solo existe con el gate autorizado.

El fixture de producto requiere `is_demo=true`, `order_test_fixture=true`, disponibilidad `available` o `quote_required` y categoría demo activa; no se guarda ningún dato financiero. La clave idempotente se guarda solo como SHA-256, está scoped por cliente con índice único y se compara contra hash canónico del payload. Listado/detalle son owner-scoped; claves CSRF/Origin continúan obligatorias para POST y un ID ajeno responde igual que uno inexistente. El schema limita cada solicitud a 1–10 líneas, con cantidad estricta 1–20 por línea e instrucciones de hasta 500 caracteres. El POST `/api/orders` admite como máximo 32 KiB de body HTTP; el middleware cuenta bytes recibidos incluso si no hay `Content-Length` y no aplica el límite a otros endpoints.

Los índices de `orders` se aseguran una sola vez durante el lifespan de cada proceso que tenga el gate TEST autorizado, antes de aceptar tráfico. Si la preparación falla, el proceso conserva health/liveness y otras rutas, pero el POST sintético responde 503 genérico y no escribe; con el gate apagado no se inicializan esos índices.

Pruebas automatizadas:

```powershell
python -m pytest
```

La integración real es deliberada y opcional; requiere una base local `_test` previamente aislada, ambiente/configuración efectiva `test` y confirmación explícita. Usa únicamente usuarios CUSTOMER, categoría/producto fixtures generados por la ejecución, servidor loopback y limpia selectivamente los IDs de esa corrida solo si todas las aserciones pasan. Si falla, deja evidencia sintética para diagnóstico:

```powershell
python -m scripts.verify_order_requests --database pin_cakes_orders_test --authorize-test-database
```

La integración comprueba dos CUSTOMER que envían solicitudes simultáneamente, reintentos concurrentes con la misma clave y persistencia/ownership de ambos. El runner inspecciona los sockets reales de Uvicorn y falla si alguno no es loopback; esa garantía corresponde al servidor iniciado por este runner. En la API, `request.client.host` identifica únicamente el peer HTTP inmediato: no prueba la ruta completa de red ni es garantía integral frente a proxies, reenvío o cabeceras confiadas. Un proceso con pedidos habilitados no debe exponerse a una red pública; el peer check no sustituye una configuración de despliegue segura.

No usar este script contra producción, staging, URI con opciones/credenciales, bases compartidas ni datos reales. La etapa 7C.1 implementa solo el API sintético; el laboratorio frontend 7C.2 está en validación parcial y no habilita solicitudes comerciales. Cualquier activación comercial requiere decisiones y autorización separadas.

### Fixture persistente del laboratorio 7C.2 (solo TEST local)

Para que el selector autenticado del laboratorio tenga una opción persistente, se puede preparar un producto de prueba dedicado. Este helper está fijado a `mongodb://127.0.0.1:27017/` y a `pin_cakes_orders_7c2_test`; requiere los mismos ajustes efectivos TEST, aliases Mongo ausentes y confirmación explícita. Ejecutarlo desde el root del repositorio con el entorno TEST configurado solo para el proceso:

```powershell
$env:PINCAKES_ENVIRONMENT='test'
$env:PINCAKES_TEST_ORDER_API_ENABLED='true'
$env:PINCAKES_MONGODB_URI='mongodb://127.0.0.1:27017/'
$env:PINCAKES_MONGODB_DATABASE='pin_cakes_orders_7c2_test'
Remove-Item Env:MONGODB_URI,Env:MONGODB_DATABASE -ErrorAction SilentlyContinue
python backend/scripts/manage_order_lab_fixtures.py prepare --database pin_cakes_orders_7c2_test --authorize-test-database
```

Conservar el run ID que imprime `prepare`. Luego de eliminar de forma selectiva cualquier solicitud que referencie ese fixture, limpiar solo ese run:

```powershell
python backend/scripts/manage_order_lab_fixtures.py cleanup --database pin_cakes_orders_7c2_test --run-id <run-id> --authorize-test-database
```

La limpieza verifica markers, relación de categoría, productos referenciados y órdenes antes de borrar por IDs/markers exactos. Nunca elimina una base/colección; si ve referencias inesperadas, falla cerrada. No usar este helper en otras bases ni con datos reales. La validación automatizada específica está en `backend/tests/test_order_lab_fixtures.py`.

## Integración con Next.js (Etapa 5C)

El frontend usa `fetch` server-side desde Next.js hacia el origen de esta API (`http://127.0.0.1:8000` por defecto). Configura `PINCAKES_API_BASE_URL` en el proceso Next.js si el origen cambia; no se usa `NEXT_PUBLIC_`. Las peticiones mandan `cache: "no-store"`, así que cada render solicita datos nuevos y no depende de revalidación/caché de Next. Para desarrollo local: iniciar MongoDB, arrancar Uvicorn en el puerto 8000, cargar el seed si hace falta y después iniciar Next en el puerto 3000. El frontend conserva búsqueda/categoría/orden local sobre la lista leída y diferencia un 404 real de un 503 o fallo de conexión.

La API pública sigue limitada a categorías/productos sintéticos marcados `is_demo`. Etapa 8E.1 añade el manejo privado de una foto primaria por cada uno de los 18 productos aprobados, solo mediante rutas ADMIN; no modifica el manifiesto, no publica imágenes ni expone URLs públicas. El carrito es solo memoria del navegador con una instantánea del producto, no persistencia ni creación de pedidos.

## Etapa 8E.1 — fotos primarias privadas de productos aprobados

- GridFS usa el bucket `private_product_primary_photos`; `admin_product_primary_photos` guarda un único puntero por `source_id`, limitado a la allowlist exacta del manifiesto. Solo ADMIN con sesión activa puede consultar metadatos/contenido, reemplazar o eliminar. Las mutaciones también requieren el gate local de borradores habilitado, peer loopback, Origin confiable y CSRF. Ese gate es una protección de desarrollo/test, no un límite de seguridad para producción.
- Rutas bajo `/api/admin/catalog/approved-products/{source_id}/primary-photo`: `GET` metadata, `PUT` carga raw-body, `DELETE` elimina; `/content` devuelve bytes autenticados. El navegador no recibe file ID de GridFS ni URL pública. Respuestas de contenido llevan `private, no-store`, `nosniff` y CSP restrictiva.
- Pillow acepta solo JPEG, PNG y WebP decodificables, limita entrada/salida a 5 MiB y dimensiones totales a 20 megapíxeles, aplica orientación EXIF y vuelve a codificar para retirar metadatos. SVG, archivos arbitrarios y contenido no imagen se rechazan. El MIME declarado debe coincidir con el formato detectado.
- Reemplazo escribe el nuevo objeto antes de actualizar el puntero y luego intenta borrar el anterior; eliminación quita primero el puntero. Fallos de limpieza se registran y pueden dejar un objeto GridFS huérfano, sin revertir un puntero ya confirmado. La interfaz ADMIN muestra una vista previa autenticada mediante Blob local y no altera datos públicos/editoriales.
- La suite específica usa imágenes sintéticas y dobles, sin fotos reales. Esta implementación no habilita galerías, publicación, almacenamiento externo, uploads de clientes ni cambios al manifiesto aprobado.

## Etapa 8E.2 — guardado explícito y validación de producto

- Elegir JPEG/PNG/WebP en el panel solo crea una previsualización local temporal; no inicia `PUT`. «Guardar fotografía» inicia la escritura. «Cancelar» o reemplazar una selección libera su Blob URL; un error de guardado conserva tanto la selección como la fotografía persistida anterior. El borrado queda bloqueado mientras hay una selección sin guardar.
- Antes de crear un objeto GridFS o un puntero, el repositorio vuelve a comprobar que `source_id` identifica un producto aprobado `status=draft` en `catalog_product_drafts`. Un ID de allowlist sin documento responde 404 `Approved product not found` y no escribe GridFS ni metadata.
- Verificación automatizada de cierre: backend `pytest -q` 193 passed, Ruff limpio y `pip check` correcto; frontend `npm test` 87 passed, `npm run lint` y `npm run build` satisfactorios. El caso de producto ausente y el bloqueo previo a persistencia están cubiertos con dobles; el test UI comprueba el contrato source-based, no es una interacción de navegador.
- Validación local de entorno: se confirmó el listener preexistente de Mongo en loopback y se inspeccionó únicamente `pin_cakes_catalog_8c3_test` (3 categorías draft, 2 subcategorías draft, 18 productos draft, cero punteros de fotos, cero usuarios/sesiones antes de la prueba). No se reimportó catálogo. Se preparó un ADMIN sintético temporal con el helper restringido a esa DB y se limpió selectivamente al no poder completar el login.
- Alcance de evidencia manual de ese primer pase: el dashboard anónimo redirigió al login y `/api/auth/me` respondió 401, pero no se completó la autenticación; no se probaron operaciones HTTP autenticadas ni el recorrido UI. Ese resultado era incompleto y no afirmaba E2E.

### Verificación E2E 8E.2.1 — ciclo autenticado de foto privada

- Continuación aislada en `feature/private-photo-e2e-verification-8e2-1`, desde la base 8E.2 integrada; no se integra esta rama E2E a `main`. La verificación fue una interacción manual de navegador, no una suite automatizada.
- Se usaron únicamente MongoDB local ya existente en `127.0.0.1:27017`, la base autorizada exacta `pin_cakes_catalog_8c3_test`, UI/API por loopback y autenticación ADMIN normal con una cuenta sintética temporal. Pedidos TEST permanecieron deshabilitados. Inventario inicial: 3 categorías draft, 2 subcategorías draft y 18 productos draft; cero metadatos/ficheros/chunks de foto. No se reimportó el manifiesto.
- En `product-gelatina-arcoiris` se seleccionó una primera imagen y se guardó explícitamente desde «Guardar fotografía». Se seleccionó una segunda imagen y se canceló: la foto persistida anterior se conservó. Después se reemplazó explícitamente; PUT devolvió 200 y GridFS quedó con un único fichero vigente. Metadata y contenido autenticados devolvieron 200; contenido normalizado `image/png`, 1813 bytes, 320×240, con `Cache-Control: private, no-store, max-age=0`. El SHA-256 del contenido HTTP fue `42b18bb1ff17c1e178b6838df6ad6c0a5292ba84713e767224c244ba7705900e`. Tras recargar el dashboard, la foto privada se recuperó y se mostró. La vista inmediata al PUT podía representar el Blob local seleccionado; la lectura autenticada y la recarga confirmaron el contenido persistido.
- GET anónimo del endpoint privado de contenido devolvió 401. Borrado confirmado desde UI devolvió 204 y mensaje de éxito; logout normal devolvió 204.
- Cleanup selectivo eliminó la cuenta ADMIN temporal (el helper reportó 1 usuario y 0 sesiones). Inventario final: 18 borradores de producto intactos; cero metadatos de foto, cero GridFS files/chunks, cero usuarios y cero sesiones. No se borró la base ni colecciones completas. Uvicorn/Next iniciados para la prueba se detuvieron; Mongo preexistente permaneció activo.
- La validación 8E.2 automatizada (pytest 193, frontend 87, Ruff, pip check, lint y build) queda como evidencia separada; no se repitió para este pase E2E sin cambios de código. Ver también [`memory-bank/PROGRESS.md`](../memory-bank/PROGRESS.md).

## Configuración

Pydantic Settings lee variables `PINCAKES_*` del entorno y un `.env` local opcional (no versionado). Copiar `.env.example` como `.env` para personalizar valores locales. Orígenes CORS se expresan como arreglo JSON. La lista por defecto solo autoriza `http://localhost:3000`; métodos y headers permitidos son explícitos y credentials se habilitan para la cookie de sesión. No usar wildcard con credenciales. OpenAPI y las UIs de documentación se pueden deshabilitar con `PINCAKES_DOCS_ENABLED=false`.

MongoDB se configura con `PINCAKES_MONGODB_URI`, `PINCAKES_MONGODB_DATABASE` y `PINCAKES_MONGODB_TIMEOUT_MS`; también se reconocen `MONGODB_URI` y `MONGODB_DATABASE`. La URI es secreta y nunca se imprime. El valor de ejemplo apunta solo a loopback y a `pin_cakes_catalog_demo`; para uso seguro usa una base local no productiva. El cliente `AsyncMongoClient` se crea una vez por aplicación y se cierra en el lifespan. No se hace ping obligatorio al iniciar, por lo que health sigue funcionando cuando Mongo no existe; las operaciones del catálogo fallan de forma controlada.

## Pruebas

```powershell
python -m pytest
```

Las pruebas pytest cubren salud, configuración, modelos, rutas con repositorios fake, serialización BSON/JSON, guardas del seed, registro/hash/duplicados, sesión/CSRF, throttling, rol dinámico, perfil propio, 404 y 503. Se usa `httpx2` con el `TestClient` de Starlette; estas pruebas no sustituyen una validación HTTP de Mongo real. Para la validación manual, usar una base local nueva terminada en `_test`, registrar únicamente usuarios sintéticos y borrar solo los datos creados por la prueba. La suite pytest con fakes no inicia Mongo real. La Etapa 6D.1 también se verificó manualmente contra Mongo local: dos clientes, GET vacío, PATCH protegido, aislamiento de lecturas, índice único, fechas y lectura tras volver a iniciar el proceso API; los datos se limpiaron selectivamente.

## Cargar catálogo sintético

Con MongoDB local ejecutándose y `.env` apuntando a loopback y una base terminada en `_demo`, `_dev` o `_test`:

```powershell
python -m scripts.seed_catalog
```

El comando crea índices únicos por slug y un índice de consulta; hace upsert de las categorías/productos demo (marcados `is_demo`) y muestra conteos insertados/actualizados. Es repetible, no elimina colecciones ni documentos ajenos y se niega a ejecutarse en `production`, con hosts no locales o nombres de base que no parezcan de desarrollo/prueba. El cliente usa `tz_aware=True` para que las fechas BSON UTC satisfagan el contrato de fecha con zona horaria de la API. Los textos/precios/fechas son los mismos valores ficticios del catálogo frontend; no son ofertas comerciales. Los endpoints de lectura filtran `is_demo: true` para no exponer accidentalmente registros ajenos al catálogo sintético.

## Límites de 6D

No se implementan pedidos ni carrito persistente, galerías, publicación de fotos, uploads de clientes o almacenamiento externo. Las fotos primarias privadas de 8E.1 no son imágenes comerciales públicas. Tampoco se implementan verificación/recuperación de correo, cambio de contraseña, gestión de sesiones concurrentes o bootstrap administrativo. La suite automatizada usa fakes; la verificación manual en Mongo local no equivale a pruebas de despliegue TLS/proxy productivo.