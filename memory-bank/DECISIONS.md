# Etapa 5B — persistencia de catálogo sintético

- Adoptar PyMongo Async oficial (`pymongo.AsyncMongoClient`), no Motor, para el catálogo; cliente de una instancia por FastAPI app en lifespan, cerrado en shutdown.
- Mantener health exacto como liveness independiente de Mongo y no exigir ping en startup; health no se degrada porque DB no esté.
- Traducir errores de DB del catálogo a HTTP 503 genérico; nunca incluir URI, servidor o excepción interna.
- Exponer solo GET público de categorías activas y productos demo en los tres estados de disponibilidad, con filtro por slug validado, límite máximo 100 y detalle por slug/404; la UI bloquea agregar los no disponibles.
- ObjectId se mantiene dentro de Mongo y se convierte explícitamente a string en API. Schemas Pydantic filtran documentos BSON y validan slug, currency/price, estados y timestamp timezone-aware.
- Las colecciones demo tienen índices únicos por slug. Seed explícito usa upsert, cuenta inserts/updates, nunca borra documentos y requiere loopback, ambiente no productivo y DB con sufijo `_demo`, `_dev` o `_test`.
- La data de seed replica valores exclusivamente sintéticos del frontend; moneda, precios, popularidad y fechas no se consideran comerciales.
- Repositorios simples separados de rutas/schemas; dependencia FastAPI inyectable para pruebas. Next.js sigue desconectado.

# Etapa 5A — backend mínimo (decisiones mantenidas)

- Adoptar Python 3.13 para el scaffold, con entorno local `.venv`, FastAPI, Pydantic Settings y Pytest/httpx para pruebas.
- Mantener FastAPI modular pero pequeño (`app/api/routes`, `app/schemas`, `app/core`); el endpoint de liveness es `GET /api/health` y no señala disponibilidad de dependencias externas.
- Configurar CORS mediante una lista explícita por entorno, sin wildcard ni credenciales; documentar OpenAPI/Swagger/ReDoc y permitir desactivarlos por configuración.
- La prohibición de instalar driver solo aplicó a 5A; Stage 5B aprueba PyMongo Async para el catálogo, no GridFS.
- Mantener frontend separado: no integrar API ni alterar el carrito temporal.

# Registro de decisiones

## Etapa 6A — base de registro (implementada)
- Registro HTTP crea solo `CUSTOMER`; rol privilegiado nunca viene del cliente y los campos extra se rechazan.
- Email: trim y lowercase antes de almacenar; no alterar punto ni `+alias`. Índice Mongo unique `users.email` como autoridad concurrente; conflicto => 409. La respuesta 409 permite enumeración y se reevalúa antes de producción.
- Contraseña: 12–128 caracteres, sin reglas artificiales de mayúsculas/símbolos; hash Argon2id por `pwdlib[argon2]`. No persistir confirmación ni devolver hash.
- Estado inicial: `email_verified=false`, `is_active=true`; `is_active` es una decisión administrativa inicial, no verificación ni autorización de sesión.
- Índice creado idempotentemente durante registro para no acoplar startup/health a Mongo.
- Fuera de etapa: login, sesión/cookie/token, verificación/email, recuperación, perfiles, frontend y operaciones privilegiadas.

## Etapa 6B.1 — hardening de autenticación
- Throttling Mongo con clave separada de email normalizado y de IP observada; cada contador solo registra credenciales fallidas, updates atómicos; éxito limpia email pero conserva el contador IP (5 por email/15 min, 50 por IP/15 min).
- CSRF synchronizer estable, derivado con HMAC-SHA-256 del secreto aleatorio de sesión; Mongo conserva solo hash. `/me` repite el mismo token durante la sesión para no invalidar otras pestañas.
- Cuenta inexistente verifica hash Argon2id válido dummy y ejecuta el trabajo de hash en `asyncio.to_thread`; mensajes siguen genéricos.
- Autorización se consulta usando usuario/rol actual de Mongo, y pruebas cubren rol cambiante. No se implementa cliente Next ni flujos fuera de backend.

## Etapa 6C — frontend básico de autenticación
- Navegador → FastAPI directamente con `credentials: "include"`; no crear BFF, cookie legible, JWT/localStorage ni sesión Next. La variable `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL` solo publica el origen HTTP de API.
- El AuthProvider conserva identidad y token CSRF únicamente en memoria; revalida `/me` al cargar y distingue sesión anónima (401) de error temporal/indeterminado (red/503). Login y logout invalidan respuestas previas para evitar carreras.
- El registro no inicia sesión automáticamente; `/mi-cuenta` muestra perfil básico y no ofrece mutaciones ni pedido. Ocultar enlaces mejora navegación, no es control de acceso.
- El carrito temporal solo se limpia después de logout HTTP 204; fallos mantienen datos/estado para no reportar éxito falso.
- Origen local recomendado: frontend `http://localhost:3000`, API `http://localhost:8000`; CORS permite exactamente el origen del frontend.

## Etapa 6D.1 — perfil básico persistente (backend)
- Perfil separado en `customer_profiles` con relación 1:1 a `users._id` mediante ObjectId e índice único `customer_profile_user_unique`; no mutar el documento User como parte de esta etapa.
- Único campo mutable aprobado: teléfono opcional. Dirección y preferencias requieren aprobación posterior de reglas y privacidad. Null/vacío limpia; trim, formato telefónico flexible de 7–15 dígitos; no se verifica ni se exige prefijo país.
- Perfil inexistente en GET se representa con tres campos null y no genera escritura. PATCH usa upsert atómico: `created_at` solo al insertar, `updated_at` en cada cambio.
- Owner ID procede de la identidad recargada desde Mongo en la sesión. Solo CUSTOMER; PATCH exige además Origin y CSRF existentes. No se añade autorización al frontend como sustituto.
- Índice idempotente y lazy en PATCH; health/startup siguen independientes de Mongo. Errores DB son 503 genérico y las respuestas usan allowlist.

## Etapa 6D.2 — teléfono en perfil frontend
- `/mi-cuenta` ofrece consulta y mutación explícita del teléfono para CUSTOMER; lectura vacía no crea perfil y guardar teléfono vacío limpia el campo a través de PATCH.
- El frontend consume la API FastAPI directamente con cookie HttpOnly incluida; token CSRF solo en memoria React y header en PATCH. No se usa BFF, localStorage ni identidad/propietario suministrado por el formulario.
- Se descartan GET/PATCH tardíos al abortar o desmontar el panel por cambio de sesión. Backend mantiene todas las comprobaciones de propietario/rol/Origin/CSRF. No ampliar a dirección, pedidos ni otros campos.

## Aprobadas en Etapa 1 / 1B

| Decisión | Motivo / condición |
|---|---|
| Proyecto desde cero; sin plantilla 4Geeks | Alcance didáctico. |
| Frontend JavaScript, React, Next.js App Router y JSX | Stack aprobado. |
| Tailwind CSS local con npm y PostCSS (`tailwindcss`, `@tailwindcss/postcss`, `postcss`) | Preparado para producción; no CDN. Revisar versiones estables compatibles antes de scaffold. |
| Tres roles: CUSTOMER, EMPLOYEE y ADMIN | Diferenciar atención cliente, operación y administración; backend valida permisos. |
| Registro público exclusivo CUSTOMER | Roles privilegiados solo por procedimiento protegido. |
| Datos personales ampliables después desde el perfil | Registro inicial mínimo; teléfono, dirección y preferencias opcionales inicialmente. |
| Historial independiente de estados del pedido | Estado actual no sustituye trazabilidad. |
| Mensajes asociados a pedidos | Cliente/empleado se comunican mediante HTTP; no chat en tiempo real MVP. |
| Paneles protegidos por rol | UI diferenciada, con autorización real obligatoria server-side. |
| Backend responsable de identidad, autorización y propiedad | Ocultar controles en frontend no es seguridad; validar cada operación. |
| Python, FastAPI, Pydantic y REST | Stack backend aprobado. |
| MongoDB previsto | Persistencia del dominio; sin conexión todavía. |
| Etapa 8E.1 valida GridFS async para una foto primaria privada ADMIN por producto aprobado; sin alcance para fotos de clientes/pedidos, galería ni publicación | Decisión local de etapa, no aprobación de storage productivo. Requiere ADMIN, validación estricta de imagen y acceso privado; mantener archivos privados. |
| MVP sin pagos online | Cotizaciones no implican proceso de cobro. |
| Dinero en unidad menor entera + moneda o Decimal exacto | Evitar floats. |
| Logo preservado; paleta actual es propuesta basada en referencia de marca | Contraste y tokens requieren validación visual. |

## Decisiones de implementación — Etapa 2

| Decisión | Motivo / condición |
|---|---|
| Scaffold frontend en JavaScript, React 19, Next.js 16 App Router y `src/` | Sigue el stack aprobado; sin TypeScript ni repositorio Git anidado. |
| Tailwind CSS 4.3.5 mediante `@tailwindcss/postcss` y PostCSS 8.5.35 | Dependencias locales; la hoja global importa `tailwindcss`; sin CDN. |
| Scripts `dev` y `build` ejecutan Next con `--webpack` | La documentación actual diferencia `@tailwindcss/turbopack` para Turbopack y PostCSS para Webpack/Rspack. Mantiene PostCSS como se aprobó, evitando loaders paralelos. |
| Landing inicial no indexable (`robots: noindex, nofollow`) | Página únicamente provisional, no contenido comercial completo. Revisar al lanzar páginas públicas aprobadas. |
| Logo preservado byte por byte en `frontend/public/brand/` | SHA-256 coincide con el activo oficial en `docs/assets/logo/`. |

## Decisiones de implementación — Etapa 3A

| Decisión | Motivo / condición |
|---|---|
| Landing compuesta por Server Components reutilizables en `src/components/` | Contenido estático sin estado de cliente; evita enviar JavaScript innecesario. |
| Menú móvil nativo con `<details>/<summary>` | Revela navegación con semántica/teclado nativos y no requiere hook ni `use client`. |
| Tres espacios de categoría etiquetados como próximamente, sin asignar nombres comerciales | No existen categorías confirmadas en especificaciones; placeholders visuales fáciles de reemplazar por datos aprobados. |
| CTA y contacto limitados a navegación por anchors y aviso de datos pendientes | No hay canales ni rutas comerciales confirmados; no inventar enlaces ni simular envío. |
| Se conserva `noindex, nofollow` | Contenido de negocio y condiciones de lanzamiento aún en desarrollo; no hay dominio confirmado. |
| El recorrido de solicitud es informativo e indica que el sistema futuro aún no recibe ni guarda pedidos | Evita falsa expectativa de persistencia sin backend. |

## Decisiones de implementación — Etapa 3B

| Decisión | Motivo / condición |
|---|---|
| Catálogo en `/productos` con controles de cliente mínimos y datos/consulta renderizados en Server Components | El servidor puede producir el estado inicial rastreable; la UI solo hidrata búsqueda, categoría y orden, sin servicio ni estado global. |
| Estado de filtros reflejado en `searchParams` (`categoria`, `buscar`, `orden`) mediante App Router | Permite compartir/restaurar filtros con historial de URL; valores desconocidos se normalizan a defaults. Se omiten defaults al actualizar. |
| Datos en `src/data/demo-catalog.js`, separados de `src/lib/catalog.js` y UI | Marca explícitamente el límite demo y hace que filtrado/ordenamiento sea puro y reemplazable por adaptador/API futura. |
| Mostrar nombres/importes/estado sintéticos solo junto a aviso destacado de que no son ofertas | No existe catálogo confirmado. Fechas y popularidad también son valores de prueba, no métricas/ventas comerciales. |
| Precios demo modelados como entero en unidad menor y moneda `MXN`; cotización como `null` | Sigue conceptualmente el contrato Product y evita float. `MXN` y montos son ficticios, no confirmación de moneda ni precio de negocio. |
| Búsqueda normalizada sin tildes, case ni espacios repetidos; orden numérico/fecha con desempate por ID y sin mutar entrada | Resultado predecible en datos demo, estable para pruebas y compatible con requerimientos. |
| Suite `node --test` para las funciones puras; no se agrega framework de pruebas | Cobertura suficiente para funciones de datos sin costo de dependencia. |

## Decisiones pendientes
- Pedido de invitado frente a requisito de cuenta.
- Método exacto de sesión, dominios, proxy y despliegue; estrategia CSRF/CORS.
- Método de confirmación del cliente para iniciar preparación y política de sesiones/revocación.
- Reglas detalladas de cotización, confirmación y cancelación.
- Datos obligatorios para entrega a domicilio y política de minimización.
- Política/plazos de verificación de correo y recuperación de cuenta.
- Política de retención y eliminación de imágenes, perfiles y pedidos.
- Proveedor futuro de notificaciones (correo/WhatsApp); notificaciones no se automatizan en MVP.
- Proceso operacional exacto para alta segura del primer ADMIN y gestión de permisos delegados.
- Identificador final, normalización de correo, estados/transiciones definitivos, asignación/historial y esquema de índices.
- Límites de archivos, almacenamiento productivo, backups y obligaciones de privacidad.
- Contenido comercial, catálogo, moneda, dominio y canales de contacto.

## Etapa 7A — diseño y Etapa 7C.1 — implementación sintética de test
- **Estado 7A:** diseño documental. **Estado 7C.1:** implementada API backend solo para pruebas con datos sintéticos, sin aprobación comercial ni habilitación real.
- **Términos del ciclo:** carrito temporal no es solicitud; `RECEIVED` acredita persistencia y nunca aceptación; revisión/respuesta pendiente/cotización emitida/aceptación explícita/preparación/listo/entregado/cancelado son fases distintas. No pasar a preparación sin aceptación explícita de una oferta concreta bajo reglas aprobadas.
- **API sintética implementada 7C.1:** `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}` solo CUSTOMER activo y autenticado. Owner deriva de sesión; POST exige Origin+CSRF; GET filtra por owner y detalle ajeno/inexistente da 404 equivalente. Rutas employee/admin, mensajes, archivos, cancelación y transiciones no se implementaron.
- **Cuenta vs invitado:** preferencia técnica recomendada por cuenta, pendiente de decisión; invitado amplía verificación, acceso por enlace, anti-enumeración y recuperación.
- **Email verificado:** clientes actuales pueden iniciar sesión sin verificación y no existe envío/verificación. Recomendación de producción: no habilitar seguimiento/solicitudes sensibles sin contacto verificado; diseñar esa capacidad en etapa aparte.
- **Catálogo/precio:** datos actuales `is_demo` no deben producir pedidos reales/ofertas. No fijar moneda, precio, impuestos, total, disponibilidad, fechas, zonas, entrega ni cancelación hasta confirmación comercial.
- **Modelo/integridad 7C.1:** ObjectId API hexadecimal; snapshots revalidados por backend y solo fixtures `is_demo` + `order_test_fixture` + categoría demo activa; estado/evento inicial se insertan en un documento con versión; índice único customer+digest y consulta owner/fecha; SHA-256 de clave y body canónico; inserción única y recuperación de DuplicateKeyError respaldan concurrencia. No TTL.
- **Archivos:** no base64/documentos ni URL pública. Picker actual solo demo; límites no aprobados. Elegir storage privado, carga temporal, validación de bytes/metadatos, asociación, limpieza y retención antes de implementar; GridFS solo alternativa a evaluar.
- **Privacidad/UX:** minimizar datos; no pedir dirección hasta decidir método de entrega; mensaje de recepción no vinculante; errores/timeouts no deben provocar confirmación falsa ni duplicados.
- Las alternativas y riesgos exploratorios de 7A están en `specs/ORDER_SPEC.md`; el MVP/gates vigentes de 7B están en `specs/ORDER_MVP_DECISIONS.md`. Cada recomendación requiere revisión/aprobación de negocio antes de constituir regla.

## Etapa 7B — MVP técnico y gates (propuesta documental; no implementado en 7B)
- **Estado de 7B:** definición de contrato/gates únicamente. En esa etapa no se crearon rutas, schemas ejecutables, colecciones/índices, formularios, archivos ni registros. 7C.1 se autorizó posteriormente y su estado está registrado abajo.
- **Alcance MVP propuesto:** CUSTOMER activo autenticado crea solicitud `RECEIVED`, con evento inicial atómico; lista y detalle solo propios. Sin mutaciones de estado, cotización/aceptación, operación, mensajes, pagos, archivos, entrega, dirección, fecha o notificaciones.
- **Contrato conceptual de 7B:** `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{order_id}` eran rutas futuras, aún no existentes entonces. El POST recibe `items[{product_id, quantity, customization?}]` y `special_instructions?`; servidor reconstruye snapshot de catálogo, genera owner/estado/fechas/historial y rechaza campos de autoridad/extras.
- **Idempotencia propuesta para 7B:** header `Idempotency-Key`, scope por CUSTOMER y huella canónica; misma clave+body recupera misma solicitud, misma clave+body distinto da conflicto y carreras no duplican. Retención sigue pendiente; no TTL inventado. CORS de ese momento aún no permitía el header.
- **Demo:** no aceptar solicitudes reales basadas en `is_demo`; integración futura solo con fixtures sintéticos y aislamiento `_test` autorizado, nunca como oferta o pedido comercial.
- **Carrito:** mapear `productId` a `product_id`, `quantity` al campo análogo y `specialInstructions` a personalización API de forma explícita. `itemId`/`cartProduct` no son confiables. `referenceFiles` son `File` locales y se excluyen; la UX debe avisarlo.
- **Seguridad propuesta para 7B:** sesión CUSTOMER activa, Origin+CSRF para POST, propiedad derivada de sesión en cada GET, 404 indistinguible recomendado para ID ajeno/no existente, `extra=forbid`, salida allowlist y errores sin PII. Email verificado no está implementado; producción requiere decisión/capacidad separada.
- **Pendiente:** gates P0/P1/P2, alternativas, riesgos, texto exacto de recepción y matriz de aceptación para una etapa futura se registran en `specs/ORDER_MVP_DECISIONS.md`; recomendaciones no son aprobaciones de negocio.
- **Gate técnico y red:** la API está apagada por defecto; requiere bandera explícita, `environment=test`, Mongo URI plana local, DB terminada `_test` y peer HTTP loopback. El script de integración usa Uvicorn en `127.0.0.1`, verifica sus sockets y solo borra IDs propios después de superar las comprobaciones. Esto no sustituye controles de red si se añade proxy/reenvío.
- **Veredicto:** 7C.1 solo habilita pruebas sintéticas aisladas; no habilita pedidos comerciales ni producción. Decisiones P0/P1, verificación de correo y condiciones de lanzamiento permanecen pendientes.

## Etapa 7C.2 — laboratorio frontend de solicitudes sintéticas (implementación; integración pendiente)
- La página `/laboratorio/solicitudes` es una herramienta separada del carrito: fixtures TEST, formulario, historial/detalle, paginación e idempotencia por intento. No representa una compra ni habilita actividad comercial.
- La autenticación TEST usa marcador y cookie separados. El launcher `npm run dev:test-lab` inicia exclusivamente Next en `127.0.0.1`; no valida Mongo efectivo ni inicia API/Mongo.
- Suite frontend actual: 45 tests, lint, build y auditoría npm high sin vulnerabilidades. Suite backend: 106 tests, Ruff y pip check aprobados.
- El runner opcional `backend/scripts/verify_order_requests.py` fue corregido para usar el marcador TEST, Origin loopback efímero y validar cookie TEST, `/me` de cada identidad y disponibilidad del fixture antes de la prueba.
- Preflight vigente: `.env` efectivo conserva development y `pin_cakes_catalog_demo`; el puerto Mongo 27017 pertenece al servicio Windows `MongoDB`, pero ruta ejecutable/configuración no identificables en la inspección disponible. No se confirmó alias ni DB aislada `_test`. Por seguridad no se inició conexión/escritura Mongo ni servidores de aplicación.
- Validación HTTP/Mongo, E2E navegador, A↔B visual, responsive y accesibilidad quedan pendientes hasta confirmar un target local aislado `_test` y compartir navegador. Mantener el checkpoint **PARCIAL**; no publicar/commit hasta completar revisión y autorización aplicables.
