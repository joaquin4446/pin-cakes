# Solicitudes de pedido — Diseño 7A, contrato 7B e implementaciones sintéticas 7C.1/7C.2

> **Estado (revisión 2026-12-26):** 7C.1 implementa el API aislado de solicitudes sintéticas; 7C.2 agrega un laboratorio frontend separado del carrito, con validación automatizada aprobada pero E2E HTTP/Mongo y navegador pendientes. Ninguna etapa tiene aprobación comercial ni permite solicitudes reales. Nada debe interpretarse como oferta, cotización, aceptación o compromiso de entrega. Las decisiones de negocio de `ORDER_MVP_DECISIONS.md` siguen **pendientes de aprobación**.

> **Lectura normativa:** las secciones de ciclo y opciones amplias que siguen se conservaron como diseño exploratorio de 7A; el contrato de 7B conserva gates pendientes. El backend sintético 7C.1 se describe en §15 y el laboratorio frontend aislado 7C.2 y su estado de validación en §16, junto con la matriz actualizada de [`ORDER_MVP_DECISIONS.md`](ORDER_MVP_DECISIONS.md). Las menciones de fecha, delivery, imágenes, cotización, estados posteriores, versiones o transición siguen siendo diferidas, no funciones implementadas.

## 1. Alcance y límites

Etapas 7A/7B documentaron el ciclo, un MVP técnico propuesto, contratos conceptuales, gates de negocio, persistencia y pruebas. 7C.1 implementa solo el API de backend de prueba con fixtures sintéticos. No añade formularios ni cambia frontend, precios, catálogo demo, carrito, autenticación ni perfiles. No está autorizado para uso con clientes reales.

**Fuera de alcance de 7A:** pagos; ofertas o precios nuevos; aceptación comercial automática; paneles/operaciones EMPLOYEE o ADMIN; alta de mensajes; notificaciones automáticas; carga/descarga de archivos; política de entrega/cancelación; migraciones y cambios de producto.

### Estado de Etapa 7B
La propuesta mínima de 7B fue implementada de forma aislada en 7C.1: CUSTOMER autenticado y activo crea una solicitud sintética; el servidor conserva `RECEIVED` y el evento inicial; CUSTOMER lista y consulta solo sus solicitudes. Idempotencia, fixture elegible, CSRF/Origin y propiedad se aplican en backend. No hay transición de estado, emisión/aceptación de cotización, preparación, cobro, notificación, entrega, dirección, imagen o mensajes. El gate impide habilitar el API fuera de entorno `test` y de Mongo local `_test`.

La implementación puede probarse con base `_test` y cuentas/fixtures sintéticas, pero **no está lista para producción ni habilita solicitudes reales**. Las decisiones y gates pendientes permanecen en [`ORDER_MVP_DECISIONS.md`](ORDER_MVP_DECISIONS.md).

## 2. Auditoría de capacidades actuales

| Área | Implementado y observado | Límite que debe conservar el diseño |
|---|---|---|
| Catálogo | FastAPI sirve categorías/productos `is_demo`; productos exponen estados `available`, `quote_required`, `unavailable`; Next consulta API sin caché y mapea a modelo camelCase. | La información es sintética. Ni estado, nombre, ID, precio ni `MXN` de demo constituyen catálogo/oferta comercial. |
| Personalización y carrito | Detalle local permite cantidad 1–20, texto hasta 500 caracteres y hasta 3 archivos JPG/PNG/WebP de 5 MiB. Context mantiene líneas, snapshots y objetos `File` solo en memoria. | No hay persistencia, envío, reserva ni creación de pedido; al recargar se pierde. Límites UI no son validación de servidor ni contrato aprobado. |
| Cuenta | Registro crea CUSTOMER activo con `email_verified=false`; login admite CUSTOMER activo no verificado. Sesión HttpOnly, Origin/CSRF en mutaciones; perfil privado actualmente permite solo teléfono. | No existe verificación/envío de correo. Aún no hay autorización de pedidos ni preferencias/dirección. |
| API/DB | FastAPI/Pydantic, PyMongo Async y Mongo. En 7C.1 existen schema/repository y endpoints sintéticos gated; ObjectId hexadecimal, timestamps UTC, historial inicial y restricciones de fixture. | En 7C.1.1 las líneas se limitan a 1–10; cada cantidad sigue en 1–20, instrucciones en 500 caracteres y el body efectivo del POST exacto `/api/orders` en 32 KiB, contado desde chunks reales. Los índices se aseguran al startup solo con el gate autorizado; si falla, POST queda 503/cerrado mientras health sigue operativo. No hay habilitación comercial. |

## 3. Lenguaje del ciclo: no confundir solicitud con pedido aceptado

El objeto del primer contacto se denomina **solicitud de pedido** en UI y documentación; `Order` puede conservarse como nombre técnico provisional si se explicita que su primer estado no es una aceptación comercial.

Estados/procesos que la UX y API deben distinguir:

1. **Carrito temporal** — selección local editable, volátil y no enviada. No reserva disponibilidad.
2. **Solicitud recibida (`RECEIVED`)** — el backend guardó solicitud y datos asociados obligatorios; una respuesta exitosa confirma solo recepción técnica. Texto inequívoco sugerido: “Recibimos tu solicitud; todavía no está confirmada ni aceptada. Revisaremos disponibilidad y condiciones contigo.”
3. **En revisión (`UNDER_REVIEW`)** — revisión operativa futura. No cambia a oferta ni compromiso.
4. **Cotización pendiente / respuesta requerida (`PENDING_CUSTOMER`)** — falta información o el negocio debe preparar condiciones. No presentar importe, moneda, fecha ni método inventado. Es un estado de seguimiento, no una cotización enviada.
5. **Cotización emitida (`QUOTE_ISSUED`)** — estado opcional futuro únicamente después de definir quién puede emitir, qué contenido comercial vinculante contiene, vigencia, impuestos/entrega y cómo se registra su versión. No implica aceptación del cliente.
6. **Aceptada comercialmente (`ACCEPTED`)** — solo después de una confirmación explícita y verificable del cliente a una oferta concreta, y de que el negocio defina esa acción como aceptación. No inferir desde envío, lectura, login, pago (no existe) ni un HTTP 201.
7. **En preparación (`IN_PREPARATION`)** — comienza solo tras aceptación comercial registrada y autorización operativa; el criterio y actor deben confirmarse.
8. **Lista (`READY`)**, **Entregada (`DELIVERED`)**, **Cancelada (`CANCELLED`)** — hitos posteriores sujetos a reglas por definir.

**Recomendación técnica:** separar recepción/revisión, respuesta pendiente y aceptación de una cotización en estados distintos; no reutilizar `PENDING_CONFIRMATION` sin especificar quién debe confirmar qué. Si no hay cotización comercial aprobada, la transición a `ACCEPTED` queda bloqueada. Definir una máquina de estados y mensajes de UI independientes antes de endpoints operativos. No permitir saltos arbitrarios ni transiciones decididas en el navegador.

## 4. Flujo funcional de cliente propuesto

1. El CUSTOMER revisa líneas de carrito y personalizaciones antes de salir de la vista temporal. Las cotizaciones se etiquetan como “por confirmar”; no se calcula total que mezcle importes demo y reales.
2. El cliente debe iniciar sesión (propuesta preferida para MVP); el servidor obtiene ID, email/identidad y rol de sesión. Nunca se confía en `customer_id`, `role`, `author_id`, estado, precio, moneda, total ni actor enviados por el navegador.
3. La futura pantalla de revisión presentará resumen, instrucciones, fecha solicitada si el negocio la admite y aviso de privacidad/retención, además de advertir que enviar no confirma aceptación.
4. El navegador envía una solicitud. El backend valida sesión/rol, Origin/CSRF, body estricto, catálogo vigente y disponibilidad, límites, idempotencia y persistencia. Si no puede confirmar persistencia, no mostrar éxito ni vaciar silenciosamente el carrito.
5. Tras persistencia completa, se muestra el identificador de consulta y el estado `RECEIVED`, con mensaje de no aceptación. El vaciado del carrito y su política de recuperación/reintento se decidirán para evitar pérdida ante respuesta de red ambigua.
6. Cliente autenticado consulta solo su lista y detalle. Los estados posteriores y respuestas comerciales se harán visibles cuando exista backend operativo autorizado; no se simulan con datos locales.

**Cuenta obligatoria vs invitado:** se recomienda cuenta obligatoria porque existe auth de CUSTOMER, facilita historial/propiedad y evita diseñar ahora verificación de email/links de acceso. Pendiente de aprobación. Invitado requeriría identidad/contacto verificado, tokens de acceso de un solo uso, anti-enumeración, recuperación, retención y autorización diferentes; no basta con eliminar `customer_id`.

## 5. Modelo conceptual mínimo propuesto

Nombre conceptual `Order` (o `OrderRequest`, a decidir antes del schema) y una sola entidad persistida inicial. Campos sugeridos:

| Campo | Regla propuesta |
|---|---|
| `_id` / `id` | ObjectId Mongo interno y representación hexadecimal validada en API, consistente con backend actual. ID aleatorio reduce exposición casual, nunca sustituye autorización. UUID solo si se aprueba migración consistente de todo el sistema antes de implementación. |
| `customer_id` | ObjectId del CUSTOMER autenticado, derivado de sesión. Obligatorio con cuenta requerida; nunca aceptar del body. |
| `status` | Enum interno inicial `RECEIVED`; valor lo impone servidor. No aceptar un status en POST. |
| `items[]` | Snapshot de solicitud por línea: `product_id` opcional solo si se decide admitir diseños libres; `product_snapshot` mínimo (identificador/slug y nombre observado); cantidad; selección/opciones e instrucciones de línea. Definir límites de líneas y longitudes. El navegador no envía un snapshot confiable de catálogo. |
| `special_instructions` | Texto privado normalizado/validado en servidor. Decidir si se conserva por línea, en nivel solicitud, o ambos para que no se duplique contradictoriamente. |
| `requested_date` | Opcional y no vinculante si se aprueba. Representar fecha local solicitada y zona horaria si se necesita; no etiquetarla como fecha prometida. Si el negocio no aprueba fechas, omitirla. |
| `delivery` | Diferido hasta decidir recogida/entrega y datos mínimos. No recopilar dirección, receptor o teléfono adicional por defecto; el perfil hoy solo ofrece teléfono opcional. |
| `reference_image_ids[]` | Solo IDs de objetos previamente cargados en flujo privado futuro; no aceptar bytes, base64, URLs públicas ni nombres de archivo como referencia persistente. Carga aún no diseñada/aprobada en implementación. |
| `commercial_snapshot` | No fijar ahora. Más adelante, snapshot de precio/moneda/impuestos únicamente si datos oficiales y reglas se aprueban; importes enteros en unidad menor o Decimal exacto, nunca float. Para cotización desconocida, valor ausente/estado explícito; jamás rellenar con demo. |
| `created_at`, `updated_at` | UTC, generados por backend. `created_at` inmutable; cambios futuros actualizan `updated_at`. |
| `version` | Entero de control optimista para futuras modificaciones/transiciones concurrentes. Incrementar atómicamente y devolver 409 si el `expected_version` ya no coincide. No es necesario exponer mutabilidad de pedido en 7A. |
| `idempotency` | Clave aleatoria de cliente opcional/obligatoria para el futuro POST, ligada al `customer_id` y huella canónica del body; no reutilizable con body distinto. Conservar resultado asociado el tiempo que defina retención. No asumir TTL hasta aprobar política. |
| `status_history` | Recomendación inicial: incorporar el evento inicial `{from:null,to:RECEIVED, actor_id:customer_id, at}` en la misma escritura atómica del documento. Para cambios posteriores, usar actualización condicional por estado+versión y append atómico al historial embebido. Evaluar crecimiento; migrar a colección separada solo con estrategia transaccional/consistencia y patrón de consultas definido. |

No incluir en el primer modelo los objetos `OrderMessage`, asignaciones de empleado, pago, dirección completa, costo total confirmado o historial de archivos. Son extensiones futuras, no registros ya existentes. Definir si imagen y mensaje serán entidades/colecciones separadas al diseñar esas capacidades.

### Campos del futuro request: mínimos y opcionales

**Mínimo recomendado:** array no vacío de líneas con `product_id` y `quantity`, más personalización opcional por línea y texto general opcional. La identidad se deriva de sesión. IDs de producto y cantidades se revalidan en servidor; productos eliminados/no disponibles/ajenos al catálogo se rechazan con respuesta segura. Si se decide admitir solicitud de diseño libre, hacerlo mediante un tipo discriminado definido y límites explícitos, no campos arbitrarios.

**Opcional sujeto a negocio:** fecha deseada, modalidad de entrega, teléfono de contacto alternativo, texto de referencia, imágenes. La dirección debe pedirse solo cuando exista modalidad/flujo de entrega definido y en el momento necesario. No copiar datos de perfil al pedido sin finalidad y política de snapshot aprobadas.

**No aceptado del cliente:** propietario/rol/actor, status, timestamps, precio, moneda, impuestos, descuento, total, disponibilidad, asignación, `accepted_at`, campos de auditoría o URL de archivo. `extra="forbid"` recomendado al implementar.

## 6. Contrato REST de diseño 7B (histórico; limitado por implementación 7C.1)

Prefijo propuesto `/api/orders`, alineado con rutas FastAPI actuales. Esquemas, límites finales y filtros se fijan en la fase de implementación.

### `POST /api/orders`
- CUSTOMER autenticado y activo; validar `Origin` permitido y `X-CSRF-Token` con los mecanismos existentes para cookie de sesión.
- Body estricto con líneas/personalización aprobadas y clave idempotente en header `Idempotency-Key` (propuesta); no incluir propietario ni datos calculados confiables del cliente.
- Volver a leer productos desde fuente persistente, validar pertenencia a catálogo, estado comercial real y cantidades; **no convertir** disponibilidad o precio de los registros `is_demo` en una oferta. Hasta disponer catálogo oficial, exigir una regla explícita: bloqueo de creación real, o producto habilitado por fuente comercial. No se recomienda aceptar pedidos reales desde catálogo demo.
- Crear solicitud y evento inicial durable antes de responder. `201` representa “solicitud guardada”, nunca “pedido aceptado”. Respuesta allowlist: `id`, `status: RECEIVED`, fechas UTC, versión y texto/indicador de que queda pendiente de revisión; no incluir secretos ni datos internos.
- Estados de error a decidir: `401` sesión ausente, `403` rol/Origin/CSRF, `404` producto inexistente o no visible (o `422` según política anti-enumeración), `409` idempotency key con payload distinto/versión o conflicto, `422` body/cantidad inválidos, `429` límites, `503` persistencia no disponible. No eco de PII ni archivos/nombres en validaciones.
- Reintento con misma clave y mismo payload devuelve la misma solicitud/resultado, sin duplicar. Misma clave y payload distinto => `409`. Si no se adopta idempotencia, el cliente debe tener estrategia de reconciliación para timeouts; repetir un POST ciegamente puede duplicar.

### `GET /api/orders`
- CUSTOMER autenticado/activo; filtrar en Mongo por `customer_id` derivado de sesión en cada consulta, nunca por parámetro del cliente.
- Paginación acotada y orden estable por `created_at` descendente más `_id`; filtro de estado opcional solo tras definir enums. Respuesta mínima para lista y sin datos sensibles de más.
- En la implementación, definir cursor opaco o limit/offset; cursor es recomendado para historial creciente. No exponer consulta general de empleados/admin en este endpoint.

### `GET /api/orders/{order_id}`
- Validar formato ObjectId y autorización de propietario antes de devolver campos. Para ID válido ajeno/inexistente, recomendar respuesta indistinguible 404 para reducir enumeración; 401 sesión ausente, 403 rol sin permiso según política.
- Devuelve snapshots, estado actual e historial permitido de ese pedido, únicamente datos que el CUSTOMER necesita. No incluir documentos internos, hash/ids de sesión, actor privado innecesario, notas internas, rutas físicas de archivos, ni atributos de otros clientes.

### Endpoints fuera del primer contrato de cliente

No diseñar/crear ahora: `PATCH` de estado, aceptar cotización, mensajes, archivos, asignaciones, `/employee/*`, `/admin/*`, gestión catálogo, notificaciones o cancelación. Las transiciones requieren actores/permisos y reglas explícitas en etapa posterior; no se deben agregar como rutas implícitas en 7A.

## 7. Persistencia, atomicidad, concurrencia e índices propuestos

En 7A no existían colección ni índices. 7C.1 implementa una colección `orders` sintética; 7C.1.1 prepara sus índices una sola vez en el lifespan autorizado, únicamente para Mongo loopback con DB `_test`. Un fallo de preparación conserva health pero cierra la escritura de solicitudes. Con el gate apagado no se inicializan índices.

Índices iniciales (los primeros dos implementados solo para test):
- `{customer_id: 1, created_at: -1, _id: -1}` para historial propio y paginación estable.
- `{status: 1, updated_at: 1}` solo cuando exista cola operativa y un flujo autorizado de empleados; diferir si no se consulta en MVP cliente.
- índice único de `{customer_id: 1, idempotency_key_hash: 1}`; la clave cruda no se persiste. No TTL sin retención aprobada.
- No agregar índices de status, delivery, fechas o referencias de archivo por anticipación sin consultas reales. No proponer borrado TTL de pedidos; no debe borrar historia comercial inadvertidamente.

La creación inicial del documento y su primer evento embebido puede ser una única escritura Mongo atómica. Para futuras transiciones, usar filtro condicional por `_id`, `status` esperado y `version`, actualizar estado/version y append de historia en una sola operación; competencia produce `409` y el cliente vuelve a cargar. Si historial separado resulta necesario, definir soporte de transacciones (replica set/cluster), outbox o compensación verificable antes de habilitar la operación. No afirmar que transacciones están disponibles en cada despliegue. No responder `201` antes de que la escritura durable necesaria termine. Fallo de DB: error genérico y ninguna confirmación falsa.

## 8. Seguridad, roles y ownership (principios; MVP acotado en 7B)

- En 7C.1, solo CUSTOMER autenticado crea solicitudes sintéticas. Identidad activa y rol se resuelven desde sesión; cada ruta además exige peer HTTP inmediato loopback. `request.client.host` no verifica la ruta de red completa ni sustituye configuración de red segura frente a proxies/reenvío.
- Cada `GET` aplica `customer_id == authenticated_user._id`; cada ID de pedido se autoriza contextualmente. UUID/ObjectId difícil de adivinar no es control de acceso. Pruebas explícitas A↔B obligatorias.
- Toda mutación cookie-auth requiere Origin confiable, CSRF y CORS explícito/credentials alineados con configuración actual; `SameSite=Lax` es defensa adicional, no reemplazo. CORS no es autorización.
- Body Pydantic estricto (`extra="forbid"`); no confiar en campos cliente para identidad, rol, status, ownership, total ni actor. Sanitizar mensajes de error y no devolver stack trace ni documento Mongo completo.
- 7C.1.1 implementa un límite de body HTTP de 32 KiB medido por chunks, únicamente para `POST /api/orders`, y máximo de 10 líneas (mínimo 1); cantidad estricta 1–20 e instrucciones de hasta 500 caracteres. Estos valores son límites técnicos provisionales de la API sintética, no decisiones comerciales. Rate limiting de creación/reintento y tamaño de archivos futuro siguen pendientes; el rate limit de órdenes requiere política independiente, no reutilizar silenciosamente el de login.
- Crear solicitud solo después de evaluar política de `email_verified`. Actualmente email no verificado no impide login y no existe verificación. **Recomendación de producción:** exigir un contacto verificado antes de solicitudes con seguimiento/notificaciones; no implementar la verificación como parte de 7A ni afirmar que está disponible. Para pruebas/local, usar cuentas sintéticas y política explícita de entorno.
- No almacenar secretos o token idempotente en logs. 7C.1 persiste solo digest SHA-256 de la clave y hash canónico de request; sin TTL, con política comercial de retención pendiente.

## 9. Imágenes de referencia: decisión técnica pendiente (excluidas de 7B)

El carrito actual conserva `File` y previews blob solo en browser. No hay upload endpoint ni almacenamiento. No enviar base64 dentro de JSON ni guardarlo en documento Mongo. Los límites actuales de 3 imágenes/5 MiB/JPG-PNG-WebP son solo comportamiento demo y requieren aprobación para uso real.

Antes de implementación futura elegir entre: (A) endpoint multipart autenticado con archivos privados en almacenamiento de objetos/servicio, ID opaco y asociación posterior; (B) carga temporal aislada + asociación a solicitud después de crearla, con expiración y limpieza de huérfanos; (C) GridFS local, solo tras evaluar tamaño/operación/backup y compatibilidad de despliegue. Recomendación: interfaz de almacenamiento privada y referencias opacas; decidir proveedor después de requisitos operativos. Validar firma/magic bytes y decodificación real, MIME, extensión, dimensiones, límites, nombres aleatorios, malware si aplicable, metadata EXIF/geolocalización y acceso por ownership en cada lectura. No URL pública ni URL permanente firmada sin autorización/duración definida. Definir transacción/compensación entre metadatos y pedido, retención, borrado, backups y respuesta ante carga parcial.

No crear, subir, versionar o incluir imágenes reales/sintéticas en 7A. Tests futuros usarán fixtures inocuos generados o mocks, sin PII.

## 10. UX, privacidad y contenido (7A; texto de recepción definitivo propuesto en 7B)

- Mantener carrito actual como borrador efímero; explicar claramente que se pierde al recargar. No llamarlo pedido ni confirmar envío.
- Al revisar solicitud, distinguir precio de demo, “por confirmar”, subtotal indicativo y total comercial. Recomendación: en el flujo real no mostrar subtotal si mezcla líneas cotizadas o datos sin aprobación; no renderizar MXN demo.
- Confirmación solo después de respuesta exitosa persistida: “Solicitud recibida”, `RECEIVED`, ID consultable y aviso no vinculante. En error, conservar selección y ofrecer reintento/reconciliación sin duplicar.
- En lista/detalle, estados con lenguaje llano, fecha de actualización, acción requerida y actor solo cuando sea información apropiada. No mostrar controles de empleado al CUSTOMER ni inferir autorización por UI.
- Accesibilidad: labels, asociación de error, resumen antes de submit, anuncio de resultado, foco a errores, estados busy/disabled, teclado y contraste. No bloquear navegación ni perder texto por error de red.
- Minimización: no recopilar dirección/fecha/teléfono/contacto adicional hasta que finalidad y modalidad estén claras. Determinar privacidad, consentimiento/aviso, plazo de retención, acceso interno y solicitudes de eliminación con asesoría aplicable antes de datos reales.
- Pedidos contienen preferencias, dedicatorias y potencialmente imágenes personales: limitar acceso a dueño y roles operativos autorizados, evitar indexación y analítica con texto/PII, no loggear payload y no usar datos reales en fixtures.

## 11. Decisiones de negocio por confirmar

| Decisión pendiente (no aprobada) | Alternativas, riesgo/impacto | Recomendación técnica para resolver |
|---|---|---|
| Cuenta requerida o invitado | Cuenta: menor complejidad de acceso y ownership; fricción. Invitado: menos fricción, pero verificación, enlaces y recuperación amplían superficie. | Cuenta CUSTOMER obligatoria para primera versión; formalizar aprobación. |
| Cuándo se considera aceptado | Recepción no basta; puede requerir cotización + confirmación explícita o acuerdo humano registrado. | `RECEIVED` jamás equivale a aceptación. Exigir oferta identificable y acto explícito antes de `ACCEPTED`. |
| Correo verificado | Hoy no existe verificación; bloquear ahora puede impedir todo uso; aceptar sin verificar puede romper contacto/seguimiento. | Requerir contacto verificado para producción; crear etapa de verificación antes de habilitar pedidos. No relajar silenciosamente. |
| Productos permitidos | Catálogo actual es demo; no aceptar solicitudes comerciales con producto ficticio; diseños libres implican formulario/modelo adicional. | Bloquear creación real hasta cargar catálogo oficial; decidir si se permite diseño libre con tipo explícito. |
| Precio/moneda/impuestos/validez | Precio fijo, cotización o combinación; datos y reglas todavía no aprobados. | No guardar/calcule total comercial hasta contar con fuente oficial; importe entero en unidad menor + código de moneda o Decimal exacto. |
| Entrega/recogida/dirección | No definir método evita PII; elegir sin logística puede prometer condiciones inexistentes. | Omitir datos de entrega en primer contrato hasta definir zonas, costos, campos y política. |
| Fecha/anticipación/disponibilidad | Fecha deseada puede confundirse con compromiso. | Si se admite, etiquetar no vinculante y evaluar capacidad en operación; no prometer desde API de recepción. |
| Cantidad, texto, líneas e imágenes | Los límites existentes son de demo y pueden no servir al negocio. | Aprobar límites de servidor y UX antes de schema; implementar controles equivalentes y no confiar solo UI. |
| Cancelación y cambios | Autocancelar solo antes de revisión, pedir contacto o permitir cancelación siempre tiene efectos distintos. | Definir ventanas/actor; conservar historial y no borrar documento. No ofrecer cancelación 7A. |
| Retención, borrado, acceso interno | Pedidos pueden ser registros comerciales/PII; TTL indiscriminado es riesgoso. | Política por clase de dato y obligación aplicable; separar archivos y registro operativo si hace falta, auditar acceso. |
| Historial embebido o separado | Embebido simplifica atomicidad; separado facilita crecimiento/consulta pero complica consistencia. | Comenzar embebido si límites y uso son acotados; medir y migrar con estrategia transaccional explícita. |
| Notificación | Ninguna, correo, WhatsApp u otro canal requieren proveedor/consentimiento/costos. | No automatizar en primer contrato; UI de seguimiento y canales aprobados se definen antes de lanzamiento. |
| ID pública e idempotencia | ObjectId existente vs UUID; reintento puede duplicar sin idempotencia. | Mantener ObjectId API hex por consistencia; usar clave idempotente por cliente para POST tras decidir retención. |

## 12. Matriz de pruebas para futuras etapas

### Unitarias / contrato
- Validación estricta: body extra, campos autoridad prohibidos, array vacío, IDs mal formados, cantidad/límites, texto y enums; sanitización sin eco de PII/secretos.
- Snapshot reconstruido de catálogo server-side; precio/moneda never sourced from request; bloqueo de productos no disponibles, demo/no comerciales y eliminación/cambio concurrente del producto según regla aprobada.
- Serialización ObjectId/UTC y allowlist de respuestas. Request con cotización no inventa total ni `ACCEPTED`.
- Idempotencia: mismo cliente+clave+body produce un resultado; body diferente produce 409; claves de distintos clientes no colisionan; carrera concurrente no crea duplicados.
- Transiciones como tabla de estados/roles: recepción no acepta, no salta a preparación, actor inválido, estado previo/version obsoleta, historial append-only.

### API/security/Mongo integration
- Sin sesión/inactivo/rol diferente; CUSTOMER A y B: listado, detalle y recursos/imagen cruzados; IDs ajenos/inexistentes tienen comportamiento no enumerable según política.
- Origin ausente/no confiable, CSRF ausente/incorrecto/correcto, CORS credentials, sesión revocada y cambio de rol/inactivación entre llamadas.
- Persistencia real en DB aislada de test: creación/evento inicial atómicos, índices contra duplicados, consulta/paginación, ObjectId dueño, timestamps UTC, concurrencia, consistencia en fallos y retry HTTP ambiguo.
- DB/timeout/índice/transacción no disponible: error seguro, sin confirmación falsa ni doble pedido. Verificar alcance de atomicidad del deployment real.
- Restricciones de rate-limit, tamaño del body y privacidad de logs.

### UX/E2E/accessibility
- Carrito vacío/varias líneas/cotización, autenticación requerida, revisión, envío, respuesta exitosa y aviso explícito de no aceptación; error de red conserva borrador; retry no duplica.
- Vista lista/detalle solo propios, estados vacíos/carga/401/503/404, sesión vencida, respuestas tardías al cambiar usuario; no usar fallback demo para confirmar.
- Navegación teclado, foco y resumen de errores, labels/aria-live, reducción de movimiento, lector de pantalla básico y responsive a 390/768/1440; no incluir cliente real.
- Subidas futuras: tamaño/tipo real, bytes falsificados, archivo corrupto, acceso no autorizado, cleanup temporal/huérfano, metadata y carga parcial; separado de pruebas de solicitudes sin archivos.

## 13. Puertas de salida hacia implementación

Antes de una etapa que implemente pedidos, producto/negocio debe aprobar: cuenta/identidad y email verificado; catálogo oficial; significado de aceptación y cotización; políticas de precio/moneda/impuestos; entrega/fechas/anticipación/cancelación; datos y límites mínimos; referencias de imagen/retención; privacidad/retención/eliminación; estados/roles/operaciones; idempotencia; despliegue Mongo compatible con consistencia escogida; mensajes visibles y textos comerciales. Después, congelar schemas OpenAPI/Pydantic y migraciones/índices con pruebas. Hasta entonces, estos contratos son guía, no autorización para construir.

## 14. Glosario de estatus

- **Implementado:** existe en código actual auditado y validado según el alcance documentado.
- **Diseñado/propuesto:** recomendación escrita en esta etapa, pendiente de revisión técnica o aprobación.
- **Pendiente de negocio:** requiere respuesta del negocio antes de afirmar una regla.
- **Diferido:** fuera de 7A y no autorizado por este documento.

## 15. Implementación acotada de Etapa 7C.1

Esta subsección registra el código implementado. No cancela ni resuelve las puertas de negocio anteriores.

- Solo se publican `POST /api/orders`, `GET /api/orders` y `GET /api/orders/{order_id}` cuando `PINCAKES_ENVIRONMENT=test` y `PINCAKES_TEST_ORDER_API_ENABLED=true`. La bandera está apagada por defecto. El gate falla cerrado para valores efectivos no válidos, tanto al construir la app como en cada solicitud; con bandera apagada, las rutas no aparecen en OpenAPI.
- El target exige URI Mongo plana `mongodb://localhost|127.0.0.1|[::1][:27017]/` sin credenciales, path DB, query ni opciones y base cuyo nombre completo coincida con `[A-Za-z0-9_-]+_test`. Cada request verifica peer inmediato loopback. El script exige confirmación explícita, enlaza Uvicorn a `127.0.0.1` en puerto efímero e inspecciona sockets efectivos; esta verificación no sustituye una topología de red segura tras proxies.
- CUSTOMER debe estar autenticado, activo y con rol actual `CUSTOMER`. POST requiere Origin exacto, CSRF y `Idempotency-Key` de 16–128 caracteres permitidos. CORS permite ese header solo con el gate habilitado. GET siempre deriva owner de sesión; detalle ajeno e inexistente usa el mismo 404.
- El servidor solo admite hasta 20 líneas, cantidad entera estricta 1–20, instrucciones hasta 500 caracteres e IDs ObjectId hex. Campos extra se rechazan. Por cada línea vuelve a consultar producto con `is_demo=true`, `order_test_fixture=true` y availability `available` o `quote_required`; además exige categoría `is_demo=true` y `is_active=true`. No copia campos financieros ni los acepta desde input.
- Documento inicial guarda `RECEIVED`, historial inicial, timestamps UTC, versión 1, customer_id, snapshots mínimos de producto, hash canónico del body y SHA-256 de la clave idempotente. No guarda clave raw, precio, moneda ni total. Índices: único `{customer_id, idempotency_key_hash}` y consulta `{customer_id, created_at DESC, _id DESC}`. No hay TTL.
- Repetición con owner/clave/body iguales devuelve el documento existente; body distinto devuelve 409. La inserción concurrente recupera el registro bajo el índice único. La respuesta no expone `actor_id` y el mensaje especifica que la solicitud sintética no es aceptación comercial.
- Listado paginado con límite 1–50 (default 10), cursor opaco acotado y orden estable `created_at DESC, _id DESC`. Serialización mediante allowlist.
- `backend/scripts/verify_order_requests.py` es un test de integración opcional. Solo apunta a la DB efectiva coincidente y `_test`, exige `--authorize-test-database`, crea dos usuarios CUSTOMER y fixture únicos, prueba requests concurrentes de dos owners y reintento idéntico concurrente, verifica persistencia/propiedad/idempotencia/índices/404. Limpia solo IDs exactos si revalida owners e inventario; requiere borrar exactamente dos órdenes; si falla conserva los datos sintéticos. No se debe ejecutar contra catálogo demo compartido ni cualquier servicio real.
- Automatización asociada: `backend/tests/test_config.py` y `backend/tests/test_orders.py`. Los tests con fake no prueban Mongo real. Resultado de auditoría: backend 94 passed; Ruff y `pip check` limpios; integración Mongo local `pin_cakes_orders_7c1_audit_test` PASS con limpieza 2 users, 2 orders, 1 product y 2 sessions. Frontend: 40 tests, lint y build pasaron; `npm audit` 0 vulnerabilidades. Frontend no fue modificado.

No implementado en 7C.1/7C.2: submit desde carrito; solicitudes a clientes reales; catálogo/precios comerciales; pagos; fecha, entrega, dirección o teléfono copiado; archivos/imágenes; cancelación/transiciones; paneles employee/admin; emails/notificaciones; retención/TTL; activación en development/production. El laboratorio 7C.2 solo es UI sintética de prueba, usa cookie TEST separada y no sustituye verificación HTTP/Mongo ni autorización comercial.

### 16. Laboratorio frontend 7C.2 — estado de validación

La página `/laboratorio/solicitudes` permanece separada de `/carrito` y del flujo de catálogo comercial. Su launcher `npm run dev:test-lab` requiere flags explícitos de laboratorio/aislamiento declarados por quien lo ejecuta y solo inicia Next en `127.0.0.1`; **no prueba** que el backend use una URI/base Mongo aislada, ni inicia FastAPI o Mongo. La autenticación del laboratorio añade `X-PinCakes-Test-Session: true` y usa `pin_cakes_test_session`, distinta de la cookie regular. Los requisitos server-side de `environment=test`, gate API, Mongo plano loopback con base `_test` y peer HTTP loopback siguen obligatorios.

El runner `backend/scripts/verify_order_requests.py` debe ejecutarse solo tras confirmar manualmente el destino efectivo y con `--authorize-test-database`. La versión actual define la allowlist para su Origin loopback efímero y verifica marcador TEST, cookies, `/me` de ambas cuentas y fixture TEST antes de enviar las solicitudes. Integra únicamente usuarios CUSTOMER y fixture sintéticos únicos; limpieza selectiva de sus propios registros ocurre solo tras pasar todas las aserciones y revalidar IDs/owners. Un fallo conserva datos para diagnóstico.

Validación automatizada registrada el 2026-12-26: 45 tests frontend, lint/build frontend y `npm audit --audit-level=high` (cero vulnerabilidades); 106 tests backend, Ruff y `pip check`. La integración real, E2E de navegador, flujos A↔B de UI, responsive y accesibilidad **no se han ejecutado en esta continuación**: la configuración efectiva observada permanece en `development`/`pin_cakes_catalog_demo`, y el servicio Mongo local no pudo identificarse/configurarse suficientemente para confirmar una base `_test` aislada. No conectar ni escribir hasta resolver esa condición. Estado: **PARCIAL**; no usar con datos reales ni considerar salida comercial.
