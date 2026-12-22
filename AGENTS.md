# Guía para agentes — Pin Cakes

## Propósito
Construir por etapas una aplicación de repostería con landing, catálogo, solicitudes de pedidos personalizados y almacenamiento persistente. Este repositorio comienza como documentación de arquitectura; no es una plantilla de 4Geeks.

## Stack aprobado
- Frontend futuro: JavaScript, React, Next.js App Router y JSX; Tailwind CSS instalado localmente con npm y configurado mediante PostCSS para Next.js. No usar Play CDN ni scripts externos de Tailwind.
- Backend futuro: Python, FastAPI, Pydantic y API REST.
- Persistencia futura: MongoDB; GridFS es la opción inicial para imágenes de referencia y queda sujeta a validación en la fase backend.
- Roles previstos: `CUSTOMER`, `EMPLOYEE` y `ADMIN`; registro público solo para clientes. El backend es la autoridad para autenticación, autorización y pertenencia de recursos.
- No instalar dependencias ni conectar servicios sin autorización de la etapa correspondiente.

## Organización
`frontend/` contiene la base Next.js y la landing provisional de Etapa 2; `backend/` sigue reservado para una etapa futura. `specs/` contiene requisitos; `docs/`, documentación auxiliar y activos oficiales; `memory-bank/` mantiene contexto, arquitectura, decisiones y progreso; `.agents/rules/` contiene reglas breves por ámbito.

## Método de trabajo
1. Leer este archivo, las reglas aplicables y los documentos pertinentes de `specs/` y `memory-bank/`.
2. Avanzar en cambios pequeños; explicar la intención y pedir revisión cuando cambie alcance o decisión pendiente.
3. No implementar fases futuras ni inferir productos, precios, clientes, testimonios, contactos o URL comercial. Marcar los datos ausentes como pendientes.
4. Actualizar especificaciones/memoria al aprobar cambios arquitectónicos. No crear scaffolding vacío ni capas sin utilidad.
5. Antes de proponer un commit, ejecutar pruebas y validaciones que apliquen; revisar `git diff --check`, estado y secretos. No publicar ni hacer push sin autorización explícita.

## Código y calidad
Preferir soluciones simples, legibles y accesibles; validar entradas en el servidor; manejar errores sin filtrar datos internos; separar responsabilidades solo cuando simplifique el sistema. La UI distingue vistas públicas y privadas por rol, pero ocultar botones no autoriza operaciones: verificar cada operación protegida en backend y comprobar que el recurso pertenece al usuario. Mantener historial de estados y mensajes asociados a pedidos. Añadir pruebas para el comportamiento modificado y verificar las aplicables antes de publicar.

## Secretos, privacidad y archivos
No versionar secretos, `.env`, dumps de bases de datos, datos personales, pedidos reales ni archivos privados de clientes. No incluir imágenes de referencia de clientes en GitHub ni datos reales en fixtures. Validar archivos en backend y mantenerlos privados por defecto. Usar hashing de contraseña (Argon2 es opción recomendada), nunca texto plano ni tokens sensibles en `localStorage`; gestionar secretos por variables de entorno. No copiar ni transformar el logo oficial sin permiso.

## Identidad visual
El logo oficial del estudiante es la referencia principal y debe preservarse sin modificar. El archivo encontrado se conserva en `docs/assets/logo/pincakes-logo.png`; consultar `docs/ASSETS.md`. Los tonos indicados en `specs/FRONTEND_SPEC.md` son propuesta inicial, revisable.

## Límite de etapa
La Etapa 2 está limitada al scaffold Next.js/Tailwind y una landing provisional. No implementar catálogo completo, carrito, pedidos, endpoints, backend, conexión a MongoDB, mecanismos reales de autenticación ni paneles. Trabajar por etapas aprobadas, mantener commits frecuentes y revisar pruebas antes de publicar. No incluir cobros en línea en el MVP.