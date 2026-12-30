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

## Definición privada de presentaciones de tortas (Etapa 8F.1 — implementada en rama)
- `specs/PIN_CAKES_CAKE_PRESENTATIONS_V1.json` es una definición separada y versionada; no modifica `PIN_CAKES_CATALOG_V1.json`. Declara diez IDs de tortas redondas y `product-brazo-gitano`, con seis diámetros y rangos estimados o tres tamaños especiales y rangos estimados. Las dimensiones físicas del Brazo gitano siguen pendientes.
- `presentations[]` vive solamente en `catalog_product_drafts` para los once IDs aprobados y se expone mediante la jerarquía privada ADMIN. No es `option_groups`, no se expone por catálogo público y no se acepta en mutaciones manuales.
- Los conteos son estimados, no garantizados. La definición indica `publication_authorized=false` y `sales_authorized=false`; no incorpora precio, peso, altura, tamaño físico pendiente, variante comercial, pedido real ni mecanismos de venta.
- Solo Vainilla, Chocolate y Marmoleada reciben los grupos de relleno/cobertura definidos. Galletas New York y cualquier otro producto conservan sus opciones existentes. La actualización de los tres grupos privados se permite solo cuando el valor anterior coincide exactamente con el manifiesto V1 y el resto del documento no tiene conflictos.
- El importador mantiene preflight, idempotencia y colecciones privadas. Añade presentaciones únicamente si faltan en un registro previamente importado; valores discrepantes existentes causan conflicto y no se sobrescriben.
- La suite de importación usa dobles de Mongo; todavía no se ha validado esta definición mediante persistencia en MongoDB real ni mediante una sesión ADMIN autenticada en la UI.

## Definición privada de presentaciones de postres y gelatinas (Etapa 8F.3)
- `specs/PIN_CAKES_DESSERT_GELATIN_PRESENTATIONS_V1.json` complementa la definición de tortas con exactamente siete IDs del manifiesto: Galletas New York (6/12/24 unidades), Pasta seca (500/1000/2000 gramos), Quesillo (15/18/20/24 cm con rangos aprobados), Tartaleta de frutas (6/12/24 unidades) y las tres gelatinas (15/18/20 cm con rangos aprobados). No altera el manifiesto ni la definición 8F.1.
- Contrato privado `presentations[]`: `units` lleva `quantity_units`; `weight` lleva `weight_grams` enteros positivos; `round` lleva `diameter_cm`, `portions_min` y `portions_max`; `special` mantiene `name` y rango para Brazo gitano. `units`/`weight` no tienen porciones. Campos extra, valores ambiguos y rangos invertidos se rechazan.
- Quesillo tiene máximo autorizado 24 cm. Las gelatinas tienen máximo autorizado 22 cm, pero la definición actual solo incorpora 15/18/20 cm; no autoriza tamaños no definidos ni 24/26/30 cm. Tartaleta no infiere diámetros, rellenos ni dimensiones de unidad.
- La migración se permite únicamente si `presentations` está ausente; valores existentes diferentes generan conflicto. Reimportar contenido idéntico es idempotente y conserva campos editoriales/grupos de opciones. Galletas New York conserva exactamente los rellenos previos.
- La API privada y el dashboard diferencian tipos y no muestran aviso/flag de porciones para unidades o peso. Ningún cambio de este contrato autoriza precio, disponibilidad, publicación, venta o pedidos reales. La implementación y pruebas automatizadas no son prueba de persistencia Mongo ni de verificación UI autenticada: esas acciones reales y la revisión visual quedan pendientes para 8F.4.

## Order (implementación sintética 7C.1 exclusivamente test; evolución comercial pendiente)
- El alcance actual, contrato, gates P0/P1/P2 y exclusiones están en [`ORDER_SPEC.md`](ORDER_SPEC.md) y [`ORDER_MVP_DECISIONS.md`](ORDER_MVP_DECISIONS.md). El schema ejecutable vive en `backend/app/schemas/orders.py`; la persistencia en `backend/app/repositories/orders.py`. La colección `orders` e índices se crean perezosamente al primer POST autorizado en test; no hay migración ni apertura a producción.
- **Documento 7C.1:** `_id`, `customer_id`, `status: RECEIVED`, `items[]` rehidratados desde fixture autorizado, `special_instructions`, `created_at`, `updated_at`, `version: 1`, `status_history` inicial, huella canónica del body y digest SHA-256 de clave idempotente. Owner de sesión; estado/fechas/evento por servidor. Sin mutaciones ni transiciones.
- `items[]` conserva el `product_id` validado y snapshot mínimo del producto que el servidor vuelva a cargar, `quantity` y personalización opcional. No se acepta del cliente `cartProduct`, `itemId`, nombre/precio/disponibilidad o total como dato confiable. Entrada conceptual: `product_id`, `quantity`, `customization` opcional y `special_instructions` opcional; rechazar propiedades extra. Límites y aceptación de disponibilidad quedan sujetos a gates. `referenceFiles` son objetos `File` locales, no IDs persistentes, y se excluyen del MVP; la UX deberá avisar que no se adjuntan.
- No incluir dirección, entrega/recogida, fecha, teléfono duplicado, archivo, precio, moneda, total, pago, cotización, mensaje ni datos de perfil copiados. El producto sintético se acepta solo con `is_demo=true`, `order_test_fixture=true`, availability permitida y categoría demo activa. POST real continúa bloqueado hasta catálogo y reglas aprobados.
- Idempotencia implementada en POST: header `Idempotency-Key`, digest SHA-256 scope por owner, huella canónica del payload, repetición igual devuelve mismo resultado; mismo scope+clave con cuerpo distinto da 409. Índice único más inserción y manejo de DuplicateKeyError evitan duplicados concurrentes. Sin TTL. CORS solo permite el header bajo gate.
- Índices implementados: único `{customer_id: 1, idempotency_key_hash: 1}` y listado `{customer_id: 1, created_at: -1, _id: -1}`. Sin índice TTL.
- `id`: ObjectId Mongo interno serializado como hexadecimal en API; no sustituye autorización.
- `customer_id`: referencia obligatoria a `User` CUSTOMER derivada de sesión en 7C.1.
- `items[]`: snapshots mínimos server-side de producto observado, cantidad positiva y personalización aprobada. El cliente no es fuente del nombre/precio/disponibilidad. Diseño libre requiere tipo explícito y decisión aparte.
- `special_instructions`: texto validado, privado y opcional; si la nota existe también por línea, la política de ubicación debe evitar duplicidad ambigua.
- `reference_image_ids[]`: solo referencias opacas futuras; sin bytes/base64/URL pública en el documento. Carga y almacenamiento aún no diseñados para implementación.
- `status`: 7C.1 solo implementa `RECEIVED`; no es aceptación comercial. Estados futuros `UNDER_REVIEW`, `PENDING_CUSTOMER`, `QUOTE_ISSUED`, `ACCEPTED`, `IN_PREPARATION`, `READY`, `DELIVERED`, `CANCELLED` y sus permisos/transiciones requieren aprobación. Aceptación explícita de oferta precede cualquier preparación.
- `requested_date`: opcional solo si se aprueba; fecha solicitada no es promesa, con zona horaria y validación pendientes. `delivery_method` y dirección quedan omitidos hasta decisión comercial/de privacidad.
- `created_at`, `updated_at` UTC server-side y `version: 1` inmutable en 7C.1; cualquier evolución concurrente requiere diseño nuevo.
- `commercial_snapshot` aún no definido ni necesario para solicitud inicial. Solo tras aprobación: unidad menor entera + moneda o Decimal exacto; nunca float o valor ficticio. No pago electrónico.
- `idempotency_key` raw no se almacena; `idempotency_key_hash` SHA-256 y `request_hash` se almacenan en 7C.1 para reintentos seguros; no se define TTL.
- `status_history`: evento inicial embebido se persiste junto con el documento en una inserción. Historia futura de cambios no existe y requiere decisión de consistencia si se separa.

Datos de entrega podrían requerir receptor, teléfono, dirección completa, referencias y ventana; no forman parte del MVP y requieren definir mínimos, finalidad, obligatoriedad, retención y consentimiento antes de cualquier implementación.

## OrderReferenceImage (diferido; no implementado)
Entidad/referencia separada futura: ID opaco de objeto, `order_id`, tipo/bytes verificados, referencia interna, timestamp y metadata mínima. Archivos privados por defecto, con autorización al leer. GridFS solo opción local a evaluar frente a almacenamiento privado de objetos; no almacenar contenido en Order ni versionar archivos reales de clientes. Límites actuales del picker son demostrativos, no contrato aprobado. Definir upload temporal, validación de bytes/decodificación, privacidad/EXIF, asociación, huérfanos y retención antes de implementación.

## OrderStatusHistory (diseño por confirmar)
- `id`, `order_id`.
- `previous_status`, `new_status`.
- `changed_by`: referencia User; actor derivado de sesión.
- `changed_at`, `optional_note`.

Cada cambio futuro añade entrada; no sobrescribir el historial. Preferir historia inicial embebida y actualización condicional estado+versión con append atómico si volumen lo permite. Historia separada requiere transacción soportada o estrategia verificable de consistencia. No asumir transacciones disponibles en despliegue. En 7C.1 no hay ruta ni transición de estado.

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
Estados internos candidatos (sin implementar): `RECEIVED`, `UNDER_REVIEW`, `PENDING_CUSTOMER`, opcional `QUOTE_ISSUED`, `ACCEPTED`, `IN_PREPARATION`, `READY`, `DELIVERED`, alternativo `CANCELLED`. `PENDING_CUSTOMER` no significa que exista cotización; `QUOTE_ISSUED` solo tras acordar el contrato comercial. Textos UI equivalentes en español deben indicar quién debe actuar. Véase `ORDER_SPEC.md`; todos requieren aprobación.

Transiciones propuestas, sujetas a negocio:
- `RECEIVED → UNDER_REVIEW`: EMPLOYEE asignado/autorizado o ADMIN.
- `UNDER_REVIEW → PENDING_CUSTOMER`: EMPLOYEE autorizado/ADMIN cuando falta información o respuesta; no implica cotización ni cobro.
- `UNDER_REVIEW → QUOTE_ISSUED`: solo cuando las condiciones comerciales, actor y snapshot de oferta estén aprobados y persistidos; no implica aceptación del cliente.
- `QUOTE_ISSUED → ACCEPTED`: solo tras acción explícita y verificable del cliente sobre una oferta concreta, bajo reglas aprobadas. No inferir aceptación desde recepción, lectura o sesión.
- `ACCEPTED → IN_PREPARATION`: tras aceptación registrada y revisión operativa autorizada; actor/criterio por decidir.
- `IN_PREPARATION → READY`: EMPLOYEE autorizado/ADMIN.
- `READY → DELIVERED`: EMPLOYEE/ADMIN autorizado al completar entrega; cliente no se auto-confirma salvo decisión futura.
- `RECEIVED`, `UNDER_REVIEW`, `PENDING_CUSTOMER`, `QUOTE_ISSUED` → `CANCELLED`: solo bajo reglas y actor autorizados por definir; cancelación posterior requiere política explícita.
- No reabrir ni retroceder estados por defecto; ADMIN puede corregir excepcionalmente con nota obligatoria e historial. Confirmar matriz detallada en etapa backend.

Recepción inicial `RECEIVED` no es aceptación comercial. Una transición futura verifica actor, estado previo y concurrencia en servidor y genera evento; no existe aún proceso de cobro electrónico ni endpoint de estados. La matriz anterior es solo propuesta.

## Relaciones e índices conceptuales (separar implementado de diferido)
- `User.email` único sobre forma normalizada.
- `CustomerProfile.user_id` único si colección separada.
- `Order(customer_id, created_at desc, _id desc)` e índice único de idempotencia por customer están implementados solo para test. Índices de estado/cola, `OrderStatusHistory` separado, mensajes/asignaciones y cualquier otro índice operativo siguen diferidos. No TTL para pedido/historia sin política aprobada.
- Slug de Category/Product único si se requiere; IDs de archivo referenciados e indexados según lookup.
- MongoDB no garantiza integridad referencial entre colecciones: validar existencia, rol, propiedad y asignación en servicio. Embebido vs colección se decide por patrón de lectura, crecimiento y auditoría, evitando duplicidad innecesaria.

## Privacidad y límites
Mínimo privilegio, consultas de cliente filtradas por identidad server-side, acceso a imágenes autenticado, controles de tamaño/tipo de archivo, hashes de contraseña no revelables y auditoría sin secretos, direcciones, mensajes ni bytes. Definir eliminación y retención limitada por clase de dato. Fixtures solo sintéticos, nunca datos de clientes reales.

## Pendientes
ID final; invitado vs cuenta obligatoria; normalización/case de email; campos de dirección y preferencias; datos obligatorios de entrega; asignación actual vs historial; transiciones detalladas y confirmación; moneda/operación comercial; estado de revisión de mensajes; GridFS/storage productivo; índices finales; retención y eliminación de imágenes/datos.
