# Pin Cakes — Cakes & Desserts

Proyecto personal de AI Engineering para planificar y construir, por etapas, una experiencia web de repostería y postres personalizados. El logo encontrado en el workspace se conserva sin modificaciones en `docs/assets/logo/pincakes-logo.png`.

## Objetivos conceptuales
- Presentación de marca y catálogo responsive, sin inventar contenido comercial.
- Solicitudes personalizadas y referencias de imagen privadas, sin pagos en línea durante el MVP.
- Cuentas CUSTOMER para perfil y seguimiento de pedidos; panel EMPLOYEE para operaciones autorizadas y ADMIN para gestión del negocio.
- Autenticación y autorización verificadas por FastAPI en cada operación; el frontend no es frontera de seguridad.

## Tecnologías
- Frontend implementado: JavaScript, React 19, Next.js 16 App Router, JSX y Tailwind CSS 4 instalado localmente con npm y configurado con PostCSS. Sin Play CDN ni scripts externos. Véase [`frontend/README.md`](frontend/README.md) para comandos, versiones, arquitectura y decisión del bundler.
- Backend: Python, FastAPI, Pydantic y REST.
- Datos: MongoDB; GridFS como opción inicial local para imágenes, pendiente de validación en etapa backend.

La aplicación actual contiene una landing responsive, un catálogo de demostración y fichas frontend por slug. Las fichas permiten probar cantidad, indicaciones y referencias de imagen únicamente en memoria local: no se guardan ni se envían. El catálogo usa datos sintéticos (incluidos importes ficticios), con avisos visibles de que no constituyen ofertas comerciales. Categorías, productos e información de negocio reales siguen pendientes de confirmación. No hay carrito funcional, pedidos, autenticación, API ni conexión de base de datos.

## Organización
```text
.agents/rules/  reglas accionables por ámbito
backend/        reservado para etapa futura
frontend/       Next.js + Tailwind/PostCSS (Etapas 2, 3A y 3B)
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
4A. Detalle de producto y personalización inicial local — **implementada; validación final pendiente**.
4. Carrito y personalización persistente — **pendiente; no autorizado en esta etapa**.
5. Backend FastAPI y MongoDB.
6. Persistencia de pedidos e imágenes.
7. Autenticación, registro y perfiles.
8. Paneles de cliente, empleado y administrador.
9. Integración integral.
10. Auditoría y entrega.

El orden refleja dependencias: el scaffold precede a páginas; las decisiones de solicitud informan contratos; pedidos/archivos preceden a seguimiento completo; autenticación y RBAC deben estar listos antes de paneles privados; integración y auditoría vienen después. Es un plan, no autorización para implementar etapas futuras; alcance y decisiones pendientes se revisan al comenzar cada fase.

## Colaboración
Leer `AGENTS.md`, reglas de `.agents/rules/`, `specs/` y `memory-bank/`. Confirmar datos de negocio; proteger secretos y datos de clientes. Hacer commits frecuentes, revisar diff y ejecutar pruebas aplicables antes de publicar. Configurar remoto o hacer push solo con autorización expresa y comprobación previa de identidad, destino y secretos.

Estado y decisiones: `memory-bank/PROGRESS.md` y `memory-bank/DECISIONS.md`.
