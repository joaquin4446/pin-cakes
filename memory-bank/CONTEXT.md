# Contexto

## Producto
Pin Cakes — Cakes & Desserts es un proyecto personal de práctica para una experiencia de repostería con landing, catálogo, solicitudes personalizadas y seguimiento. No se usa plantilla 4Geeks. El logo original está preservado sin modificar en `docs/assets/logo/pincakes-logo.png`; no crear sustituto.

## Usuarios y alcance
Visitantes exploran contenido público; CUSTOMER registrado administra perfil y sus pedidos/mensajes; EMPLOYEE opera pedidos autorizados; ADMIN gestiona negocio y usuarios. Registro público es exclusivamente CUSTOMER. Cada permiso y acceso a recurso es validado por backend. MVP sin pagos online ni chat en tiempo real; mensajería HTTP simple.

## Stack aprobado
Frontend: JavaScript, React, Next.js App Router, JSX, diseño responsive y Tailwind instalado localmente con npm/PostCSS (`tailwindcss`, `@tailwindcss/postcss`, `postcss`), nunca Play CDN. Backend: Python, FastAPI, Pydantic y REST. Persistencia prevista: MongoDB; GridFS es opción inicial para imágenes, sujeta a validación backend. Ninguna dependencia o servicio conectado en Etapa 1B.

## Reglas de trabajo
No inventar productos, precios, clientes, testimonios, contactos ni URL. Distinguir decisiones aprobadas y pendientes en `DECISIONS.md`. La Etapa 1B es exclusivamente documental; no crear pantallas, endpoints, modelos ejecutables, base de datos o autenticación real.
