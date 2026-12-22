# Pin Cakes — Cakes & Desserts

Proyecto personal de AI Engineering para planificar y construir, por etapas, una experiencia web de repostería y postres personalizados. El logo encontrado en el workspace se conserva sin modificaciones en `docs/assets/logo/pincakes-logo.png`.

## Objetivos conceptuales
- Presentación de marca y catálogo responsive, sin inventar contenido comercial.
- Solicitudes personalizadas y referencias de imagen privadas, sin pagos en línea durante el MVP.
- Cuentas CUSTOMER para perfil y seguimiento de pedidos; panel EMPLOYEE para operaciones autorizadas y ADMIN para gestión del negocio.
- Autenticación y autorización verificadas por FastAPI en cada operación; el frontend no es frontera de seguridad.

## Tecnologías previstas (no instaladas)
- Frontend: JavaScript, React, Next.js App Router, JSX y Tailwind CSS instalado localmente con npm y configurado con PostCSS. Sin Play CDN ni scripts externos.
- Tailwind futuro: paquetes `tailwindcss`, `@tailwindcss/postcss`, `postcss`; plugin PostCSS y hoja global de Next.js (`@import "tailwindcss";`), con tokens CSS de marca aprobados. Verificar versiones estables compatibles al iniciar scaffold.
- Referencias consultadas: [Tailwind + Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs) y [CSS App Router](https://nextjs.org/docs/app/getting-started/css); confirmar compatibilidad de versiones y bundler cuando se autorice instalación.
- Backend: Python, FastAPI, Pydantic y REST.
- Datos: MongoDB; GridFS como opción inicial local para imágenes, pendiente de validación en etapa backend.

No hay aplicación, autenticación, API, base de datos ni dependencias instaladas.

## Organización
```text
.agents/rules/  reglas accionables por ámbito
backend/        reservado para etapa futura
frontend/       reservado para etapa futura
docs/           documentación auxiliar y activos oficiales
memory-bank/    contexto, arquitectura, decisiones y progreso
specs/          requisitos y contratos conceptuales
AGENTS.md       instrucciones generales para agentes
```

## Roadmap
1. Inicialización y documentación — **completada**.
1B. Actualización de arquitectura y usuarios — **actual**.
2. Frontend base Next.js y Tailwind.
3. Landing y catálogo.
4. Carrito y personalización.
5. Backend FastAPI y MongoDB.
6. Persistencia de pedidos e imágenes.
7. Autenticación, registro y perfiles.
8. Paneles de cliente, empleado y administrador.
9. Integración integral.
10. Auditoría y entrega.

El orden refleja dependencias: el scaffold precede a páginas; las decisiones de solicitud informan contratos; pedidos/archivos preceden a seguimiento completo; autenticación y RBAC deben estar listos antes de paneles privados; integración y auditoría vienen después. Es un plan, no autorización para implementar etapas futuras; alcance y decisiones pendientes se revisan al comenzar cada fase.

## Colaboración
Leer `AGENTS.md`, reglas de `.agents/rules/`, `specs/` y `memory-bank/`. Confirmar datos de negocio; proteger secretos y datos de clientes. Hacer commits frecuentes, revisar diff y ejecutar pruebas aplicables antes de publicar. No configurar remoto ni hacer push sin autorización.

Estado y decisiones: `memory-bank/PROGRESS.md` y `memory-bank/DECISIONS.md`.
