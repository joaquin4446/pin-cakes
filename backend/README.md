# Pin Cakes API (Etapa 5B)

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

## Integración con Next.js (Etapa 5C)

El frontend usa `fetch` server-side desde Next.js hacia el origen de esta API (`http://127.0.0.1:8000` por defecto). Configura `PINCAKES_API_BASE_URL` en el proceso Next.js si el origen cambia; no se usa `NEXT_PUBLIC_`. Las peticiones mandan `cache: "no-store"`, así que cada render solicita datos nuevos y no depende de revalidación/caché de Next. Para desarrollo local: iniciar MongoDB, arrancar Uvicorn en el puerto 8000, cargar el seed si hace falta y después iniciar Next en el puerto 3000. El frontend conserva búsqueda/categoría/orden local sobre la lista leída y diferencia un 404 real de un 503 o fallo de conexión.

La API publica únicamente categorías/productos sintéticos marcados `is_demo`; no se crean ni modifican documentos desde Next. Imágenes permanecen `null`, no se añade upload/GridFS. El carrito es solo memoria del navegador con una instantánea del producto, no persistencia ni creación de pedidos.

## Configuración

Pydantic Settings lee variables `PINCAKES_*` del entorno y un `.env` local opcional (no versionado). Copiar `.env.example` como `.env` para personalizar valores locales. Orígenes CORS se expresan como arreglo JSON. La lista por defecto solo autoriza `http://localhost:3000`; métodos y headers permitidos son explícitos y no se permiten credenciales CORS. OpenAPI y las UIs de documentación se pueden deshabilitar con `PINCAKES_DOCS_ENABLED=false`.

MongoDB se configura con `PINCAKES_MONGODB_URI`, `PINCAKES_MONGODB_DATABASE` y `PINCAKES_MONGODB_TIMEOUT_MS`; también se reconocen `MONGODB_URI` y `MONGODB_DATABASE`. La URI es secreta y nunca se imprime. El valor de ejemplo apunta solo a loopback y a `pin_cakes_catalog_demo`; para uso seguro usa una base local no productiva. El cliente `AsyncMongoClient` se crea una vez por aplicación y se cierra en el lifespan. No se hace ping obligatorio al iniciar, por lo que health sigue funcionando cuando Mongo no existe; las operaciones del catálogo fallan de forma controlada.

## Pruebas

```powershell
python -m pytest
```

Las pruebas cubren salud, configuración, modelos, rutas con repositorios fake, serialización BSON/JSON, guardas del seed, 404 y 503 sin requerir MongoDB real. Se usa `httpx2` con el `TestClient` de Starlette. Además, se validó manualmente MongoDB Community 9.0.9 en loopback con `AsyncMongoClient`: ping, seed inicial y repetido, conteos/referencias/índices, lecturas HTTP contra Uvicorn y persistencia al cerrar y crear de nuevo el cliente de aplicación. La suite pytest continúa siendo un conjunto de pruebas automatizadas con fakes; no inicia Mongo real.

## Cargar catálogo sintético

Con MongoDB local ejecutándose y `.env` apuntando a loopback y una base terminada en `_demo`, `_dev` o `_test`:

```powershell
python -m scripts.seed_catalog
```

El comando crea índices únicos por slug y un índice de consulta; hace upsert de las categorías/productos demo (marcados `is_demo`) y muestra conteos insertados/actualizados. Es repetible, no elimina colecciones ni documentos ajenos y se niega a ejecutarse en `production`, con hosts no locales o nombres de base que no parezcan de desarrollo/prueba. El cliente usa `tz_aware=True` para que las fechas BSON UTC satisfagan el contrato de fecha con zona horaria de la API. Los textos/precios/fechas son los mismos valores ficticios del catálogo frontend; no son ofertas comerciales. Los endpoints de lectura filtran `is_demo: true` para no exponer accidentalmente registros ajenos al catálogo sintético.

## Límites de 5B

No se implementan mutaciones/admin, autenticación, pedidos, carrito persistente, uploads/GridFS, imágenes comerciales ni integración con Next.js. Los documentos del seed son exclusivamente sintéticos. La verificación manual de Mongo local no equivale a pruebas de despliegue/producción ni cambia estos límites de alcance.