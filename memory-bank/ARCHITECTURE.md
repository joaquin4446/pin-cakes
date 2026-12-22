# Arquitectura propuesta

```text
Público / paneles Next.js App Router (React/JSX, Tailwind local + PostCSS)
                         | (catálogo aún no integrado)
                         v
FastAPI + Pydantic — catálogo público 5B y GET /api/health
    | (etapa futura: identidad, RBAC y autorización contextual)
    | PyMongo Async AsyncMongoClient (lifespan por app)
    v
MongoDB — categorías/productos sintéticos; seed local explícito
    +-- GridFS para imágenes (fuera de alcance; validar en etapa futura)
```

El navegador muestra rutas públicas y vistas protegidas por rol, pero no otorga permisos. FastAPI es autoridad para sesión, identidad, rol, estado de cuenta, propiedad/asignación en cada acción y acceso a imágenes. Las cookies seguras requieren diseñar CSRF, SameSite, expiración, revocación y topología de despliegue. Los secretos permanecen en backend/entorno.

Next.js: público, cuenta CUSTOMER, operación EMPLOYEE y administración ADMIN como grupos de rutas conceptuales (sin páginas creadas). Tailwind se instala localmente con npm y plugin PostCSS; la hoja global importa Tailwind y tokens CSS basados en el logo/paleta aprobada. El backend se ejecuta de forma independiente y aún no lo consume Next.js.

FastAPI valida esquemas Pydantic, aplica reglas y coordina persistencia mediante `app/api/routes`, `app/schemas`, `app/repositories` y `app/core`. PyMongo Async mantiene un `AsyncMongoClient` por app dentro del lifespan y cierra al apagar; no se hace ping al iniciar. `GET /api/health` permanece liveness independiente. `GET /api/categories`, `GET /api/products` y `GET /api/products/{slug}` son lectura pública de contenido `is_demo`. El seed local explícito aplica upserts por slug e índices y está protegido contra production/remotos. Next.js todavía no consume la API.

Autenticación, pedidos, perfiles, imágenes/GridFS, mutaciones/admin y auditoría siguen siendo futuros/no implementados. Order/OrderStatusHistory permanecen conceptuales. No usar contenido demo como oferta real.
