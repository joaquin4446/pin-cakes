# Pin Cakes — Cakes & Desserts

Proyecto personal de AI Engineering para planificar y construir, por etapas, una experiencia web de repostería y postres personalizados. El logo encontrado en el workspace se conserva sin modificaciones en `docs/assets/logo/pincakes-logo.png`.

## Objetivos conceptuales
- Presentación de marca y catálogo responsive, sin inventar contenido comercial.
- Solicitudes personalizadas y referencias de imagen privadas, sin pagos en línea durante el MVP.
- Cuentas CUSTOMER para perfil y seguimiento de pedidos; panel EMPLOYEE para operaciones autorizadas y ADMIN para gestión del negocio.
- Autenticación y autorización verificadas por FastAPI en cada operación; el frontend no es frontera de seguridad.

## Tecnologías
- Frontend implementado: JavaScript, React 19, Next.js 16 App Router, JSX y Tailwind CSS 4 instalado localmente con npm y configurado con PostCSS. Sin Play CDN ni scripts externos. Véase [`frontend/README.md`](frontend/README.md) para comandos, versiones, arquitectura y decisión del bundler.
- Backend: Python 3.13, FastAPI, Pydantic y REST; la API del catálogo usa PyMongo Async (`AsyncMongoClient`).
- Datos: MongoDB almacena categorías/productos sintéticos para la Etapa 5B. GridFS para imágenes sigue fuera de alcance y pendiente de validación.

La aplicación actual contiene una landing responsive, un catálogo de demostración, fichas por slug y un carrito temporal frontend. En Etapa 5C las páginas de catálogo consultan server-side la API FastAPI, que lee categorías/productos sintéticos en MongoDB; configura `PINCAKES_API_BASE_URL` en el entorno privado de Next.js si la API no está en `http://127.0.0.1:8000`. Inicia MongoDB, FastAPI y después Next.js; carga el seed demo solo si la base local está vacía (consulta `backend/README.md`). Ante fallo de API no se recurre a fixtures: se presenta un estado explícito y el detalle diferencia 404 de 503/conexión. Las personalizaciones, referencias de imagen y líneas de carrito viven solo en memoria mientras la aplicación está abierta: no se guardan ni se envían y se pierden al recargar. El catálogo usa datos sintéticos (incluidos importes ficticios), con avisos visibles de que no constituyen ofertas comerciales. Categorías, productos e información de negocio reales siguen pendientes de confirmación. `GET /api/health` (`{"status":"ok","service":"pin-cakes-api"}`) es liveness independiente de Mongo. Etapa 6A agrega exclusivamente registro backend de CUSTOMER; no hay login, sesión, token, verificación de correo, pedidos ni checkout.

## Organización
```text
.agents/rules/  reglas accionables por ámbito
backend/        FastAPI + PyMongo Async: catálogo sintético (Etapas 5B–5C)
frontend/       Next.js + Tailwind/PostCSS (Etapas 2, 3A, 3B y 5C)
docs/           documentación auxiliar y activos oficiales
memory-bank/    contexto, arquitectura, decisiones y progreso
specs/          requisitos y contratos conceptuales
AGENTS.md       instrucciones generales para agentes
```

## Roadmap
1. Inicialización y documentación — **completada**.
1B. Actualización de arquitectura y usuarios — **completada**.
2. Frontend base Next.js y Tailwind — **completada**.
3A. Landing comercial — **implementada**.
3B. Catálogo frontend demostrativo con búsqueda, categorías y orden — **implementado**.
4A. Detalle de producto y personalización inicial local — **completada y publicada**.
4B. Carrito temporal frontend con líneas personalizadas — **completada y publicada**.
5A. Inicialización backend Python/FastAPI/Pydantic — **completada; validada localmente**.
5B. Catálogo sintético en MongoDB y API pública de lectura — **implementación en curso; integración Mongo real NOT RUN**.
6. Persistencia de pedidos e imágenes.
7. Autenticación, registro y perfiles.
8. Paneles de cliente, empleado y administrador.
9. Integración integral.
10. Auditoría y entrega.

El orden refleja dependencias: el scaffold precede a páginas; las decisiones de solicitud informan contratos; pedidos/archivos preceden a seguimiento completo; autenticación y RBAC deben estar listos antes de paneles privados; integración y auditoría vienen después. El carrito 4B es una vista previa solo frontend, no constituye persistencia ni autorización para implementar etapas futuras; alcance y decisiones pendientes se revisan al comenzar cada fase.

## Colaboración
Leer `AGENTS.md`, reglas de `.agents/rules/`, `specs/` y `memory-bank/`. Confirmar datos de negocio; proteger secretos y datos de clientes. Hacer commits frecuentes, revisar diff y ejecutar pruebas aplicables antes de publicar. Configurar remoto o hacer push solo con autorización expresa y comprobación previa de identidad, destino y secretos.

El backend se ejecuta y prueba de forma independiente desde `backend/`; consultar [`backend/README.md`](backend/README.md). Estado y decisiones: `memory-bank/PROGRESS.md` y `memory-bank/DECISIONS.md`.
