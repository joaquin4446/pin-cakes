# Contratos conceptuales de datos

Estos contratos describen intención; no son modelos ejecutables ni migraciones. Usar identificadores persistentes consistentes entre MongoDB, FastAPI y Next.js: ObjectId interno de MongoDB representado en API como string hexadecimal validado (o UUID uniforme si se decide migrar antes del scaffold); fechas ISO 8601 UTC. No mezclar formas de ID. La estrategia final se confirma en backend.

## User
- `id`: ID persistente.
- `first_name`, `last_name`: datos de registro.
- `email`: normalizado de manera consistente (trim y política de case-folding definida) e índice único.
- `password_hash`: hash Argon2id; nunca contraseña ni confirmación en claro.
- `role`: enum `CUSTOMER` / `EMPLOYEE` / `ADMIN`; no modificable por registro público.
- `is_active`, `email_verified`: booleanos con política de uso pendiente.
- `created_at`, `updated_at`.

## User implementado en Etapa 6A
- `first_name`, `last_name`, `email` normalizado trim + lowercase (identidad case-insensitive), `password_hash` Argon2id, `role: CUSTOMER`, `email_verified: false`, `is_active: true`, `created_at` UTC. Índice Mongo único `user_email_unique`.
- Request de registro incluye confirmación efímera, nunca persistida; el registro público no puede seleccionar rol ni campos adicionales. La salida pública omite hash.
- `is_active=true` es el estado inicial, no equivale a verificación ni a una sesión autenticada. `updated_at` se incorpora al crear usuarios en 6B; registros históricos no se migran automáticamente.

## Session y AuthRateLimit implementados en Etapa 6B
- `Session`: `token_hash` SHA-256 único, `csrf_hash` SHA-256, `user_id`, `created_at`, `expires_at`. El token CSRF se deriva con HMAC-SHA-256 del secreto de sesión y es estable durante su vida. Tokens secretos no se guardan en claro. Cada consulta valida `expires_at > now`; TTL solo limpia registros vencidos.
- `AuthRateLimit`: `_id` determinista hash de dimensión y valor, contador, `window_started_at`, `expires_at`; índice TTL para limpieza. Email e IP se limitan en dimensiones independientes y no se guardan en claro; un login exitoso no elimina el presupuesto compartido de IP.
- Login permite usuarios CUSTOMER activos no verificados, pero `email_verified` sigue siendo falso y no implica autorización de pedidos.

## CustomerProfile (implementado en Etapa 6D.1; colección propia)
- `user_id` BSON `ObjectId` obligatorio, referencia a `users._id`; índice único `customer_profile_user_unique` para relación 1:1.
- `phone` string opcional o null. Admite 7–15 dígitos, `+` opcional inicial y separadores comunes; trim exterior y null/vacío para limpiar. No equivale a verificación.
- `created_at` y `updated_at` UTC: creación solo en el upsert inicial; `updated_at` cambia en cada PATCH.
- Identidad/propiedad se deriva de la sesión autenticada. No se copia email/nombre/rol ni se acepta `user_id` desde el cliente.
- No incluye dirección ni preferencias: se posponen hasta aprobación explícita de campos, minimización y políticas comerciales. Tampoco incorpora pedido, imagen o pagos.

## Product y Category
## Contrato implementado en Etapa 5B (solo catálogo sintético)
- Mongo mantiene `_id: ObjectId`; las respuestas API exponen `id` hexadecimal como string. BSON no se serializa directamente.
- `Category`: `slug` único, `name`, `is_active`, `is_demo: true`.
- `Product`: `slug` único; `name`, `description`, `category_id` como ObjectId ref a Category, `price_amount` entero en unidad menor o `null` para cotización, `currency` ISO-4217 o `null`, `availability` (`available`, `unavailable`, `quote_required`), `created_at` con timezone, `popularity_score` demo, `image: null` y `is_demo: true`.
- Slugs siguen minúsculas ASCII separadas por guion. `price_amount` y `currency` se definen ambos o ambos son null; una cotización no tiene precio fijo. La API filtra productos `is_demo: true` en cualquiera de sus tres estados de disponibilidad y categorías activas.
- Índices: `category_slug_unique`, `product_slug_unique` y consulta de producto por `category_id`, `availability`, `name`.
- El seed solo carga registros ficticios alineados con `frontend/src/data/demo-catalog.js`; precios, moneda, popularidad y fechas no son datos aprobados del negocio. No hay imágenes comerciales ni referencias de clientes.

User y CustomerProfile cuentan con las implementaciones descritas arriba. Los contratos de Product/Category fuera de la subsección implementada siguen sirviendo de referencia futura; evitar confundirlos con datos comerciales aprobados. No usar float para dinero.

## Order
- `id`: ID persistente, público no secuencial recomendado; no sustituye autorización.
- `customer_id`: referencia obligatoria a `User` CUSTOMER para pedido con cuenta; la política de invitado frente a cuenta obligatoria está pendiente.
- `order_items[]`: snapshots mínimos necesarios: `product_id` opcional para personalización libre, nombre/precio acordados cuando aplique, cantidad positiva, opciones y observación. No permitir que mensajes cambien productos/preparación confirmados.
- `special_instructions`: texto validado, acceso privado.
- `reference_images[]`: referencias/IDs de imágenes, no bytes ni base64 embebidos.
- `current_status`: estado actual, no reemplaza historial.
- `requested_delivery_date`: fecha solicitada, no promesa; zona horaria y validación pendiente.
- `delivery_method`: enum conceptual `PICKUP`/`DELIVERY` u opciones aún por confirmar.
- `created_at`, `updated_at`.
- `amounts` opcional: unidades menores enteras y moneda o Decimal exacto bajo reglas aprobadas; cotización pendiente sin precio inventado; no pago electrónico.

Datos necesarios al confirmar DELIVERY podrían incluir receptor, teléfono, dirección completa, referencias de llegada y ventana de entrega; definir mínimos, obligatoriedad, retención y consentimiento antes de implementar.

## OrderReferenceImage
Se conserva imagen como entidad/referencia separada: ID de objeto GridFS o almacenamiento futuro, `order_id`, tipo/bytes verificados, referencia interna, timestamp y metadata mínima. Archivos privados por defecto, con autorización al leer. GridFS se mantiene como opción local a validar; no almacenar contenido en Order ni versionar archivos reales de clientes.

## OrderStatusHistory
- `id`, `order_id`.
- `previous_status`, `new_status`.
- `changed_by`: referencia User; actor derivado de sesión.
- `changed_at`, `optional_note`.

Cada cambio de estado añade una entrada; no sobrescribir el historial. Mantener consistencia entre actualización de Order e historial mediante transacción si disponible o estrategia segura de compensación/concurrencia.

## OrderMessage
- `id`, `order_id`.
- `author_id`, `author_role`: identidad/rol establecidos por backend, no confiados del request.
- `message`: texto privado validado.
- `review_status`: enum conceptual `PENDING` / `REVIEWED`.
- `reviewed_by`, `reviewed_at`: opcionales.
- `created_at`.

Los mensajes se consultan tras autorizar acceso al pedido. Respuestas son mensajes del empleado. Marcar revisado registra actor/fecha. Mensajes no alteran automáticamente pedido o estado.

## EmployeeAssignment
- `order_id`, `employee_id` (User EMPLOYEE), `assigned_by` (ADMIN/permiso autorizado), `assigned_at`.

Guardar colección separada si hay reasignaciones, historial o consultas operativas; si solo existe asignación actual simple, un subdocumento embebido en Order podría bastar. Definir política de conservar historial de asignaciones.

## Estados y transiciones iniciales propuestas
Estados internos: `RECEIVED`, `UNDER_REVIEW`, `PENDING_CONFIRMATION`, `IN_PREPARATION`, `READY`, `DELIVERED`; alternativo `CANCELLED`. Textos UI: Recibido, En revisión, Pendiente de confirmación, En preparación, Listo, Entregado, Cancelado.

Transiciones propuestas, sujetas a negocio:
- `RECEIVED → UNDER_REVIEW`: EMPLOYEE asignado/autorizado o ADMIN.
- `UNDER_REVIEW → PENDING_CONFIRMATION`: EMPLOYEE autorizado/ADMIN cuando falta aceptación, cotización o dato del cliente; debe comunicarse como solicitud pendiente, no cobro.
- `PENDING_CONFIRMATION → IN_PREPARATION`: solo después de confirmación explícita requerida al cliente y revisión de datos; EMPLOYEE autorizado/ADMIN registra esa confirmación. La forma/canal queda pendiente.
- `IN_PREPARATION → READY`: EMPLOYEE autorizado/ADMIN.
- `READY → DELIVERED`: EMPLOYEE/ADMIN autorizado al completar entrega; cliente no se auto-confirma salvo decisión futura.
- `RECEIVED`, `UNDER_REVIEW`, `PENDING_CONFIRMATION` → `CANCELLED`: EMPLOYEE/ADMIN con motivo y trazabilidad; cancelación posterior requiere autorización administrativa y política pendiente.
- No reabrir ni retroceder estados por defecto; ADMIN puede corregir excepcionalmente con nota obligatoria e historial. Confirmar matriz detallada en etapa backend.

Los estados no implementan procesos de cobro electrónico. Cada transición verifica actor, estado previo y concurrencia en servidor y genera OrderStatusHistory.

## Relaciones e índices conceptuales
- `User.email` único sobre forma normalizada.
- `CustomerProfile.user_id` único si colección separada.
- `Order(customer_id, created_at desc)` para historial propio; `Order(current_status, updated_at)` para colas autorizadas; `OrderStatusHistory(order_id, changed_at)`; `OrderMessage(order_id, created_at)` y opcional `review_status, created_at`; `EmployeeAssignment(employee_id, assigned_at)` y `order_id` según consultas. Evaluar índices compuestos y TTL solo tras definir consultas/retención.
- Slug de Category/Product único si se requiere; IDs de archivo referenciados e indexados según lookup.
- MongoDB no garantiza integridad referencial entre colecciones: validar existencia, rol, propiedad y asignación en servicio. Embebido vs colección se decide por patrón de lectura, crecimiento y auditoría, evitando duplicidad innecesaria.

## Privacidad y límites
Mínimo privilegio, consultas de cliente filtradas por identidad server-side, acceso a imágenes autenticado, controles de tamaño/tipo de archivo, hashes de contraseña no revelables y auditoría sin secretos, direcciones, mensajes ni bytes. Definir eliminación y retención limitada por clase de dato. Fixtures solo sintéticos, nunca datos de clientes reales.

## Pendientes
ID final; invitado vs cuenta obligatoria; normalización/case de email; campos de dirección y preferencias; datos obligatorios de entrega; asignación actual vs historial; transiciones detalladas y confirmación; moneda/operación comercial; estado de revisión de mensajes; GridFS/storage productivo; índices finales; retención y eliminación de imágenes/datos.
