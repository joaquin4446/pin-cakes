# Guía de presentación local — Pin Cakes

Guía para presentar el estado actual del proyecto en un equipo Windows. La demostración usa servicios locales y contenido inequívocamente demostrativo; no es un entorno de producción.

## Tecnologías

- **Frontend:** JavaScript, React 19, Next.js 16 App Router y Tailwind CSS 4/PostCSS.
- **Backend:** Python 3.13, FastAPI, Pydantic y API REST.
- **Persistencia local:** MongoDB con PyMongo Async. Los borradores privados y sus fotos se guardan en la base TEST; las fotos privadas usan GridFS.

## Qué se puede mostrar

1. La landing responsive en `/`.
2. El catálogo público sintético en `/productos`, con búsqueda, filtros y navegación a fichas. Sus datos son demostrativos y **no** son el catálogo oficial ni ofertas.
3. El inicio de sesión en `/iniciar-sesion` y la cuenta CUSTOMER en `/registro` y `/mi-cuenta` (no es necesario crear una cuenta para esta presentación).
4. Si se prepara la cuenta temporal descrita abajo, el panel `/admin` y la consola `/admin/catalogo`. La pestaña **Vista previa privada** permite presentar los 18 productos aprobados internamente, sus textos/fotos provisionales y los filtros. Todo se mantiene en el área privada; no es una publicación.

## Preparación local

Requisitos: Git, Node.js 20.9 o posterior, npm, Python 3.13 y MongoDB local. Instala dependencias solo si aún no existen:

```powershell
# Desde la raíz del repositorio
Push-Location frontend
npm ci
Pop-Location

# El entorno Python del proyecto ya preparado (backend\.venv)
```

MongoDB debe estar ejecutándose en `127.0.0.1:27017`. En este equipo se encontró un proceso `mongod` local ya activo. En otros equipos, inicia el servicio MongoDB que se instaló/configuró para desarrollo o usa su procedimiento local habitual; no inventes ni reutilices un `dbpath` sin confirmar dónde reside la base. **No borres, resetees ni recrees la base para preparar la presentación.** La base usada por esta demo es `pin_cakes_catalog_8c3_test`.

Antes de continuar, confirma que esa base de desarrollo ya contiene el catálogo privado completo (3 categorías, 2 subcategorías y 18 productos, con sus fotos privadas). Si no está disponible, detén el flujo de ADMIN y no ejecutes un importador sobre otra base sin autorización. Los productos/categorías públicos siguen vacíos; `/productos` muestra únicamente el catálogo sintético público.

### 1. API FastAPI y cuenta ADMIN temporal

Abre una PowerShell en `backend/`. Para mantener los servicios limitados a loopback y desactivar expresamente la API de pedidos TEST, define la configuración solo en esa sesión:

```powershell
$env:PINCAKES_ENVIRONMENT = 'test'
$env:PINCAKES_TEST_ORDER_API_ENABLED = 'false'
$env:PINCAKES_ADMIN_PRODUCT_DRAFTS_ENABLED = 'true'
$env:PINCAKES_MONGODB_URI = 'mongodb://127.0.0.1:27017/'
$env:PINCAKES_MONGODB_DATABASE = 'pin_cakes_catalog_8c3_test'
$env:PINCAKES_CORS_ORIGINS = '["http://127.0.0.1:3000"]'
```

El gate de borradores se habilita únicamente para acceder a la herramienta privada en esta ejecución local. En esa misma terminal crea un ADMIN sintético; introduce una contraseña temporal de 12–128 caracteres **solo cuando el prompt oculto del terminal la solicite**. No la pongas en el comando, URL, archivo `.env`, chat ni documentación. Guarda el `run_id` que imprime el helper para la limpieza posterior:

```powershell
.\.venv\Scripts\python.exe scripts\manage_catalog_validation_admin.py prepare --database pin_cakes_catalog_8c3_test --authorize-test-database
```

Después inicia la API, aún desde `backend/`:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

La cuenta se limita al servicio local y al entorno TEST. No uses una cuenta ADMIN real ni cambies estos valores a producción.

### 2. Frontend Next.js

Abre otra PowerShell en `frontend/`; configura ambos destinos de API para el mismo backend local y arranca Next ligado a loopback:

```powershell
$env:PINCAKES_API_BASE_URL = 'http://127.0.0.1:8000'
$env:NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL = 'http://127.0.0.1:8000'
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Abre `http://127.0.0.1:3000`. Para ADMIN inicia sesión con el correo temporal que imprimió el helper y la contraseña introducida en la terminal; navega a `/admin/catalogo` y selecciona **Vista previa privada**. No compartas ni grabes credenciales.

## Guion sugerido (3–5 minutos)

1. **Marca y experiencia (30–45 s):** abrir `/`, recorrer hero, navegación y diseño adaptable.
2. **Catálogo público demo (45–60 s):** visitar `/productos`, probar una búsqueda/filtro y abrir una ficha. Señalar que los datos son sintéticos y que no hay oferta comercial.
3. **Acceso privado (30–45 s):** iniciar sesión con el ADMIN temporal y explicar que la ruta y la API vuelven a verificar el rol; no basta con ocultar un enlace en el frontend.
4. **Vista previa (1–2 min):** abrir `/admin/catalogo` → **Vista previa privada**; mostrar conteo de 18, filtros/búsqueda, un detalle de producto y el aviso de contenido interno/no publicado. Aclarar que descripciones e imágenes son provisionales/IA.
5. **Cierre (30 s):** recalcar que no hay catálogo oficial público, precios, pagos ni pedidos habilitados. Cerrar sesión si se desea antes de apagar servicios.

## Límites que deben mencionarse

- `/productos` continúa siendo un catálogo **sintético**; no reemplazarlo ni presentarlo como inventario oficial.
- La vista de catálogo oficial, sus textos y sus imágenes son privados, provisionales y no publicados. No convertir borradores en productos públicos.
- No hay pagos, checkout ni pedidos reales. La API de pedidos TEST permanece deshabilitada (`PINCAKES_TEST_ORDER_API_ENABLED=false`).
- No incluir en capturas o presentación contraseñas, cookies, datos de clientes ni secretos.

## Apagado y limpieza segura

1. Detén Next y Uvicorn con `Ctrl+C` en sus respectivas terminales. No es necesario apagar MongoDB si ya estaba ejecutándose como servicio local compartido.
2. En la terminal de `backend/`, apaga el gate **en esa misma sesión** y ejecuta el cleanup con el `run_id` anotado:

```powershell
$env:PINCAKES_ADMIN_PRODUCT_DRAFTS_ENABLED = 'false'
.\.venv\Scripts\python.exe scripts\manage_catalog_validation_admin.py cleanup --database pin_cakes_catalog_8c3_test --run-id <run-id> --authorize-test-database
```

El helper elimina exclusivamente la cuenta ADMIN sintética identificada por ese `run_id` y sus sesiones; no modifica borradores, fotos ni colecciones del catálogo. Conserva el registro que confirma el cleanup y cierra la terminal para descartar sus variables de entorno. **No uses** `git clean`, `migrate reset`, borrado manual de Mongo ni comandos que eliminen la base o el contenido privado.
