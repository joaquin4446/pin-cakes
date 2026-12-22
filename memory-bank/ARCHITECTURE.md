# Arquitectura propuesta

```text
Público / paneles Next.js App Router (React/JSX, Tailwind local + PostCSS)
                         | HTTP; sesión por cookie HttpOnly (propuesta)
                         v
FastAPI + Pydantic — scaffold 5A; por ahora solo GET /api/health
    | (etapa futura: identidad, RBAC y autorización contextual)
    | (etapa futura: repositorios/servicios)
    v
MongoDB — futuro; todavía sin driver, conexión ni esquema persistente
    +-- GridFS local para imágenes (opción a validar)
```

El navegador muestra rutas públicas y vistas protegidas por rol, pero no otorga permisos. FastAPI es autoridad para sesión, identidad, rol, estado de cuenta, propiedad/asignación en cada acción y acceso a imágenes. Las cookies seguras requieren diseñar CSRF, SameSite, expiración, revocación y topología de despliegue. Los secretos permanecen en backend/entorno.

Next.js: público, cuenta CUSTOMER, operación EMPLOYEE y administración ADMIN como grupos de rutas conceptuales (sin páginas creadas). Tailwind se instala localmente con npm y plugin PostCSS; la hoja global importa Tailwind y tokens CSS basados en el logo/paleta aprobada. En 5A el backend se ejecuta de forma independiente y aún no lo consume Next.js.

FastAPI valida esquemas Pydantic, aplica reglas y coordina persistencia; separar routers, schemas, servicios y repositorios solo cuando resulte útil. El scaffold inicial usa `app/api/routes`, `app/schemas` y `app/core`, configuración validada por entorno y CORS con allowlist explícita. La única ruta de 5A, `GET /api/health`, responde `{"status":"ok","service":"pin-cakes-api"}` como liveness únicamente. MongoDB, usando a futuro la API asíncrona oficial de PyMongo con `AsyncMongoClient` (decisión a revisar al implementar), podría guardar usuarios, perfiles opcionalmente separables, productos, pedidos, mensajes, historial y asignaciones según consultas/retención. Order guarda estado actual y referencias, mientras OrderStatusHistory conserva cambios. Mensajes no mutan automáticamente pedidos.

GridFS es alternativa inicial local para bytes de imágenes, pendiente de validación; acceso privado, autorización por pedido, validación y compensación. Para producción evaluar almacenamiento privado de objetos. No hay nada de lo anterior implementado.
