# Pin Cakes — Cakes & Desserts

Proyecto personal de práctica para planificar y construir, desde cero y por etapas, una experiencia web de repostería y postres personalizados. El logo encontrado en el workspace se conserva, sin modificaciones, en `docs/assets/logo/pincakes-logo.png`.

## Objetivos
- Presentar la marca mediante una landing accesible y responsive.
- Explorar un catálogo sin inventar productos ni datos comerciales.
- Recibir solicitudes personalizadas con comentarios y referencias fotográficas, sin cobro electrónico en el MVP.
- Persistir pedidos y archivos de forma segura.
- Preparar a futuro una administración protegida.

## Tecnologías previstas
- Frontend: JavaScript, React, Next.js App Router, JSX y Tailwind CSS Play CDN únicamente durante práctica/desarrollo. La documentación oficial indica que Play CDN es para desarrollo, no producción.
- Backend: Python, FastAPI, Pydantic y API REST.
- Datos y archivos: MongoDB y GridFS para desarrollo local; alternativas productivas pendientes de evaluación.
- Calidad: pruebas unitarias, endpoints y componentes, lint, build, revisión de consola, responsive y seguridad.

No se han instalado dependencias ni creado aplicaciones ejecutables.

## Estructura del repositorio
```text
pin-cakes/
├── .agents/rules/       # Reglas breves para agentes por ámbito
├── backend/             # Reservado para el backend de una etapa posterior
├── docs/                # Documentación auxiliar y ruta prevista para activos
├── frontend/            # Reservado para el frontend de una etapa posterior
├── memory-bank/         # Contexto, arquitectura, decisiones y progreso
├── specs/               # Especificaciones funcionales y contratos conceptuales
├── AGENTS.md            # Instrucciones generales para agentes
├── .gitignore           # Exclusiones de dependencias, secretos y datos privados
└── README.md
```

Las carpetas reservadas no contienen scaffolding de aplicaciones.

## Metodología
Trabajar en incrementos pequeños: revisar especificaciones y reglas, confirmar datos pendientes, implementar solo lo autorizado, probar los cambios, inspeccionar diferencias y documentar decisiones. No avanzar automáticamente entre etapas. Mantener secretos y datos de clientes fuera del control de versiones.

## Estado actual
**Etapa 1 — arquitectura y documentación:** inicialización del repositorio local y documentación conceptual. Sin frontend, backend, dependencias, base de datos o remoto configurado. El logo localizado se preservó en `docs/assets/logo/pincakes-logo.png`. Revisar `memory-bank/PROGRESS.md`.

## Fases futuras previstas
1. Revisar y aprobar esta arquitectura y completar datos de marca/negocio pendientes.
2. Definir el alcance exacto y scaffold autorizado del frontend Next.js.
3. Diseñar e implementar backend FastAPI, validación y persistencia MongoDB/archivos.
4. Integrar catálogo, carrito y solicitudes; proteger administración antes de publicar funciones administrativas.
5. Completar pruebas, accesibilidad, seguridad y preparación de producción.

El orden y alcance de cada etapa requieren aprobación expresa; este listado no autoriza implementación.

## Colaboración
Leer `AGENTS.md`, las reglas pertinentes en `.agents/rules/`, los documentos de `specs/` y la memoria antes de proponer cambios. Abrir preguntas ante datos o decisiones pendientes; no inventar contenido comercial. Ejecutar validaciones aplicables antes de commits. No configurar GitHub ni hacer push hasta que el estudiante lo solicite.