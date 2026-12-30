# Contexto

## Producto
Pin Cakes — Cakes & Desserts es un proyecto personal de práctica para una experiencia de repostería con landing, catálogo, solicitudes personalizadas y seguimiento. No se usa plantilla 4Geeks. El logo original está preservado sin modificar en `docs/assets/logo/pincakes-logo.png`; no crear sustituto.

## Usuarios y alcance
Visitantes exploran contenido público; CUSTOMER registrado administra perfil y sus pedidos/mensajes; EMPLOYEE opera pedidos autorizados; ADMIN gestiona negocio y usuarios. Registro público es exclusivamente CUSTOMER. Cada permiso y acceso a recurso es validado por backend. MVP sin pagos online ni chat en tiempo real; mensajería HTTP simple.

## Stack aprobado
Frontend: JavaScript, React, Next.js App Router, JSX, diseño responsive y Tailwind instalado localmente con npm/PostCSS (`tailwindcss`, `@tailwindcss/postcss`, `postcss`), nunca Play CDN. Backend: Python 3.13, FastAPI, Pydantic/Pydantic Settings, REST y PyMongo Async (`AsyncMongoClient`) para lectura pública del catálogo sintético (Etapa 5B). Mongo se gestiona por lifespan; `/api/health` continúa como liveness sin dependencia de DB. El backend permanece independiente del frontend. Etapa 8E.1 valida GridFS privado solo para la foto primaria administrativa de los 18 productos aprobados; fotos de clientes, pedidos, galerías y publicación de imágenes quedan fuera.

## Reglas de trabajo
No inventar productos, precios, clientes, testimonios, contactos ni URL. Distinguir decisiones aprobadas y pendientes en `DECISIONS.md`. La Etapa 1B es exclusivamente documental; no crear pantallas, endpoints, modelos ejecutables, base de datos o autenticación real.
