# Guía para agentes — Pin Cakes

## Propósito
Construir por etapas una aplicación de repostería con landing, catálogo, solicitudes de pedidos personalizados y almacenamiento persistente. Este repositorio comienza como documentación de arquitectura; no es una plantilla de 4Geeks.

## Stack aprobado
- Frontend futuro: JavaScript, React, Next.js App Router y JSX; Tailwind CSS solo mediante Play CDN durante la práctica. El CDN es exclusivamente para desarrollo, no para producción.
- Backend futuro: Python, FastAPI, Pydantic y API REST.
- Persistencia futura: MongoDB; GridFS para referencias fotográficas locales durante desarrollo.
- No instalar dependencias ni conectar servicios sin autorización de la etapa correspondiente.

## Organización
`frontend/` y `backend/` reservados para etapas futuras; `specs/` contiene requisitos; `docs/`, documentación auxiliar y activos oficiales; `memory-bank/` mantiene contexto, arquitectura, decisiones y progreso; `.agents/rules/` contiene reglas breves por ámbito.

## Método de trabajo
1. Leer este archivo, las reglas aplicables y los documentos pertinentes de `specs/` y `memory-bank/`.
2. Avanzar en cambios pequeños; explicar la intención y pedir revisión cuando cambie alcance o decisión pendiente.
3. No implementar fases futuras ni inferir productos, precios, clientes, testimonios, contactos o URL comercial. Marcar los datos ausentes como pendientes.
4. Actualizar especificaciones/memoria al aprobar cambios arquitectónicos. No crear scaffolding vacío ni capas sin utilidad.
5. Antes de proponer un commit, ejecutar pruebas y validaciones que apliquen; revisar `git diff --check`, estado y secretos. No publicar ni hacer push sin autorización explícita.

## Código y calidad
Preferir soluciones simples, legibles y accesibles; validar entradas en el servidor; manejar errores sin filtrar datos internos; separar responsabilidades solo cuando simplifique el sistema. Añadir pruebas para el comportamiento modificado y considerar lint, build, consola, responsive y seguridad cuando exista aplicación.

## Secretos, privacidad y archivos
No versionar secretos, `.env`, dumps de bases de datos, datos personales, pedidos reales ni archivos privados de clientes. No incluir imágenes de referencia de clientes en GitHub. Validar archivos en backend y mantenerlos privados por defecto. No copiar ni transformar el logo oficial sin permiso.

## Identidad visual
El logo oficial del estudiante es la referencia principal y debe preservarse sin modificar. El archivo encontrado se conserva en `docs/assets/logo/pincakes-logo.png`; consultar `docs/ASSETS.md`. Los tonos indicados en `specs/FRONTEND_SPEC.md` son propuesta inicial, revisable.

## Límite de etapa
No crear pantallas, endpoints, modelos ejecutables, conexión a MongoDB, autenticación, panel administrativo ni cobros en Etapa 1. Para etapas posteriores, esperar instrucción expresa del estudiante y su revisión de esta arquitectura.