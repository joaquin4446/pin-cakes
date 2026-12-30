# Guía para agentes — Pin Cakes

## Propósito
Construir por etapas una aplicación de repostería con landing, catálogo, solicitudes de pedidos personalizados y almacenamiento persistente. Este repositorio comienza como documentación de arquitectura; no es una plantilla de 4Geeks.

## Stack aprobado
- Frontend futuro: JavaScript, React, Next.js App Router y JSX; Tailwind CSS instalado localmente con npm y configurado mediante PostCSS para Next.js. No usar Play CDN ni scripts externos de Tailwind.
- Backend: Python, FastAPI, Pydantic y API REST; Etapa 5B incorpora lectura pública de catálogo y MongoDB mediante PyMongo Async (`AsyncMongoClient`). `GET /api/health` sigue siendo liveness independiente.
- Persistencia: MongoDB para categorías/productos sintéticos en Etapa 5B. Etapa 8E.1 autoriza GridFS únicamente para fotos primarias privadas ADMIN de productos aprobados; no usar para galerías, publicación ni fotos de clientes.
- Roles previstos: `CUSTOMER`, `EMPLOYEE` y `ADMIN`; registro público solo para clientes. El backend es la autoridad para autenticación, autorización y pertenencia de recursos.
- No instalar dependencias ni conectar servicios sin autorización de la etapa correspondiente.

## Organización
`frontend/` contiene la aplicación Next.js; `backend/` contiene el servicio FastAPI de Etapa 5B, todavía independiente del frontend. `specs/` contiene requisitos; `docs/`, documentación auxiliar y activos oficiales; `memory-bank/` mantiene contexto, arquitectura, decisiones y progreso; `.agents/rules/` contiene reglas breves por ámbito.

## Método de trabajo
1. Leer este archivo, las reglas aplicables y los documentos pertinentes de `specs/` y `memory-bank/`.
2. Avanzar en cambios pequeños; explicar la intención y pedir revisión cuando cambie alcance o decisión pendiente.
3. No presentar datos comerciales sintéticos como reales. En Etapa 3B se permite un catálogo demo inequívocamente marcado, con importes ficticios y aviso de que no constituyen ofertas. Marcar los datos comerciales aprobados aún ausentes como pendientes.
4. Actualizar especificaciones/memoria al aprobar cambios arquitectónicos. No crear scaffolding vacío ni capas sin utilidad.
5. Antes de proponer un commit, ejecutar pruebas y validaciones que apliquen; revisar `git diff --check`, estado y secretos. Publicar solo en el repositorio personal confirmado `joaquin4446/pin-cakes`; nunca sobrescribir remotos ni usar force push.

## Código y calidad
Preferir soluciones simples, legibles y accesibles; validar entradas en el servidor; manejar errores sin filtrar datos internos; separar responsabilidades solo cuando simplifique el sistema. La UI distingue vistas públicas y privadas por rol, pero ocultar botones no autoriza operaciones: verificar cada operación protegida en backend y comprobar que el recurso pertenece al usuario. Mantener historial de estados y mensajes asociados a pedidos. Añadir pruebas para el comportamiento modificado y verificar las aplicables antes de publicar.

## Secretos, privacidad y archivos
No versionar secretos, `.env`, dumps de bases de datos, datos personales, pedidos reales ni archivos privados de clientes. No incluir imágenes de referencia de clientes en GitHub ni datos reales en fixtures. Validar archivos en backend y mantenerlos privados por defecto. Usar hashing de contraseña (Argon2 es opción recomendada), nunca texto plano ni tokens sensibles en `localStorage`; gestionar secretos por variables de entorno. No copiar ni transformar el logo oficial sin permiso.

## Identidad visual
El logo oficial del estudiante es la referencia principal y debe preservarse sin modificar. El archivo encontrado se conserva en `docs/assets/logo/pincakes-logo.png`; consultar `docs/ASSETS.md`. Los tonos indicados en `specs/FRONTEND_SPEC.md` son propuesta inicial, revisable.

## Límite de etapa
La Etapa 3A cubrió la landing y 3B el catálogo frontend sintético. Las Etapas 4A/4B añadieron detalle conceptual y carrito temporal. La Etapa 5A creó FastAPI/liveness y 5B autoriza MongoDB con PyMongo Async para persistir datos sintéticos, endpoints públicos de lectura y un seed local repetible protegido. No implementar pedidos, autenticación, administración, pagos, imágenes/GridFS ni integración frontend-backend hasta autorización de etapa. Los datos demo nunca son ofertas reales; no presentar precios/moneda como aprobados. Mantener commits revisables, validar antes de publicar y no usar force push.