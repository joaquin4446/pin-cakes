# Pin Cakes API (Etapa 5A)

Scaffold independiente de FastAPI, Python 3.13 y Pydantic. En esta etapa solo existe un endpoint de liveness; no se conecta a MongoDB ni al frontend.

## Preparación (Windows / PowerShell)

Desde `backend/`:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.lock
python -m pip install --no-deps -e .
```

`requirements.lock` fija las versiones resueltas probadas (incluidas pytest, httpx y Ruff) para el entorno Python de esta etapa. `pyproject.toml` conserva los rangos de compatibilidad declarados del proyecto. El último comando instala el paquete editable sin cambiar las versiones ya fijadas en el lockfile.

## Ejecutar

```powershell
python -m uvicorn app.main:app --reload
```

- Salud: <http://127.0.0.1:8000/api/health>
- Swagger UI: <http://127.0.0.1:8000/docs>
- ReDoc: <http://127.0.0.1:8000/redoc>
- OpenAPI JSON: <http://127.0.0.1:8000/openapi.json>

El endpoint devuelve `{"status":"ok","service":"pin-cakes-api"}`. Es una señal de liveness del proceso, no una comprobación de preparación de base de datos ni de servicios externos.

## Configuración

Pydantic Settings lee variables `PINCAKES_*` del entorno y un `.env` local opcional (no versionado). Copiar `.env.example` como `.env` para personalizar valores locales. Orígenes CORS se expresan como arreglo JSON. La lista por defecto solo autoriza `http://localhost:3000`; métodos y headers permitidos son explícitos y no se permiten credenciales CORS. OpenAPI y las UIs de documentación se pueden deshabilitar con `PINCAKES_DOCS_ENABLED=false`.

## Pruebas

```powershell
python -m pytest
```

Las pruebas cubren el contrato Pydantic/HTTP/OpenAPI de salud, la app exportada, UIs, configuración y CORS. Se usa `httpx2` con el `TestClient` de Starlette. Ningún driver o código de MongoDB forma parte del scaffold.

## Límites de 5A

No hay cliente/servicio/driver MongoDB, modelos de persistencia, autenticación, pedidos, uploads, catálogo persistente ni integración con Next.js. Para una etapa futura, la decisión técnica inicial es evaluar la API asíncrona oficial de PyMongo (`pymongo.AsyncMongoClient`) dentro del lifespan de FastAPI; Motor no se incorpora. Revisar compatibilidad, operación, requisitos de GridFS y pruebas antes de implementar conexión.