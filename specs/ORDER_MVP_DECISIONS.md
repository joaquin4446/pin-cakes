# Etapa 7B — decisiones y contrato propuesto del MVP de solicitudes

> **Estado:** decisiones de negocio aún pendientes. La implementación aislada 7C.1 está autorizada/realizada solo para test con usuarios y productos sintéticos en Mongo local/base `_test`; no hay aprobación comercial ni autorización de solicitudes reales. No comenzar 7C.2 desde este cierre.

## 1. Objetivo y criterio de alcance

El contrato define el mínimo técnico que 7C.1 implementó en entorno aislado de test para que una persona con cuenta CUSTOMER sintética pueda:

1. Crear una solicitud sintética autenticada y recibir confirmación únicamente después de persistencia durable.
2. Consultar una lista paginada de sus solicitudes.
3. Consultar el detalle de una solicitud propia.

El único estado implementado es `RECEIVED`, con evento inicial en la misma escritura. Recepción significa guardado de solicitud sintética; **no** significa aceptación, cotización, disponibilidad, precio, fecha prometida, reserva ni compromiso de servicio. La API existe solo bajo gates de test/local `_test`; ninguna solicitud comercial está habilitada.

**Roles:** CUSTOMER puede crear/listar/leer las propias. EMPLOYEE/ADMIN no tienen panel, listado, detalle ni transición en este MVP. La vista de solicitud no habilita acciones operativas. Toda identidad/rol vigente procede de la sesión y se vuelve a validar en backend.

**Queda fuera:** cambios de estado; revisión/aceptación de cotización; cambios/cancelación; preparación y entrega; pagos; mensajes; notificaciones; paneles de empleado/administración; direcciones/entrega/recogida; fecha deseada; imágenes y archivos; diseño libre; búsqueda de catálogo por texto dentro del pedido.

## 2. P0/P1/P2: puertas de decisión

Prioridad significa bloqueo o dependencia del producto, no aprobación. Todas las decisiones de negocio tienen estado **PENDIENTE**. Dueño sugerido no equivale a aprobación formal.

| Prioridad | Gate / pregunta al negocio | Alternativas e impacto | Recomendación técnica | Bloqueo / estado |
|---|---|---|---|---|
| P0 | ¿Se permite crear solicitudes reales con catálogo oficial? ¿Qué productos son comercializables y quién mantiene fuente, disponibilidad y vigencia? | El catálogo actual contiene exclusivamente `is_demo: true`; usarlo puede presentar datos ficticios como oferta. | Denegar creación real hasta catálogo oficial y una política server-side de elegibilidad. No aceptar `is_demo` en ninguna ruta productiva. | Bloquea POST real; **pendiente**. |
| P0 | ¿Qué significa legal/comercialmente `RECEIVED` y cuándo se acepta una solicitud? | Recepción automática puede confundirse con compromiso o aceptación. | Mensaje no vinculante exacto de §7. Ninguna transición a aceptada existe en MVP; diseñar aceptación explícita en otra etapa después de aprobar términos. | Bloquea cualquier copy/activación comercial; **pendiente**. |
| P0 | ¿Cuenta obligatoria o invitado? | Cuenta ofrece ownership e historial; invitado requiere verificación, enlaces seguros, recuperación y anti-enumeración. | CUSTOMER autenticado obligatorio para el primer contrato. | Decidir antes de producción; **pendiente**. |
| P0 | ¿Exigir email verificado para seguimiento? | Hoy el login admite cuenta activa con `email_verified=false`; no hay verificación ni envío de email. | Para producción, exigir contacto verificado antes de permitir solicitudes con seguimiento. Crear verificación como capacidad separada, no cambiarla silenciosamente en 7B. | Bloquea lanzamiento real si no hay canal fiable; **pendiente**. |
| P0 | ¿Qué precio, moneda, impuestos, cotización y vigencia se muestran/registran? | Precio fijo, cotización o mixto; reglas no definidas y catálogo demo ficticio. | MVP no incluye precio, moneda, total ni cotización. Una etapa comercial posterior debe definir una fuente oficial y snapshot inmutable antes de ofrecer importes. | No calcular ni aceptar oferta real; **pendiente**. |
| P0 | ¿Qué datos personales se necesitan y por cuánto tiempo? | Perfil hoy solo puede tener teléfono opcional. Duplicar identidad/dirección aumenta exposición y obligaciones. | Guardar solo `customer_id`, líneas y textos aprobados; no copiar email/nombre/teléfono. Aprobar finalidad, aviso, retención, acceso y borrado antes de datos reales. | Bloquea producción; **pendiente**. |
| P0 | ¿Qué cantidades/productos y reglas de disponibilidad se aceptan? | `available`, `quote_required`, `unavailable` en catálogo son estados sintéticos. | Validar en servidor; no aceptar `unavailable`; `quote_required` solo se aceptaría si negocio aprueba solicitudes de cotización y catálogo oficial. No usar estado demo como autoridad. | Bloquea elegibilidad real; **pendiente**. |
| P1 | Límites de líneas, cantidad por línea, instrucciones y tamaño total del body. | Los topes técnicos actuales no equivalen a aprobación comercial. | 7C.1.1 limita la API sintética a 1–10 líneas, cantidad 1–20 por línea, instrucciones hasta 500 caracteres y body POST máximo 32 KiB medido sobre chunks HTTP. Son límites provisionales de test; toda regla comercial sigue pendiente. | Bloquea congelar contrato comercial; **pendiente**. |
| P1 | ¿Se permiten instrucciones generales y/o por línea? ¿Qué contenido no debe enviarse? | Solo línea evita ambigüedad; texto general recoge contexto; dedicatorias pueden ser sensibles. | Admitir personalización por línea y `special_instructions` general opcional; fijar longitudes, sanitización de presentación y aviso de no incluir datos sensibles antes de schema. | Bloquea contrato final; **pendiente**. |
| P1 | Idempotencia: ámbito y retención de claves. | Sin clave, un timeout puede duplicar; TTL demasiado corto o largo tiene consecuencias. | `Idempotency-Key` con scope por CUSTOMER y hash de payload canónico; igual+igual devuelve la misma solicitud, igual+distinto conflicto, carrera crea una sola. Definir retención antes de índice/TTL; no inventar periodo ni TTL. | Bloquea POST robusto en producción; **pendiente**. |
| P1 | ¿Qué catálogo se permite en entorno de integración automatizada? | Bloqueo total simplifica seguridad; fixtures permiten probar flujo antes del catálogo real, pero un test mal aislado puede filtrarse. | 7C.1 implementa exclusivamente fixtures sintéticos, base `_test` aislada, gate de entorno, URI local y peer loopback. Esto no autoriza recibir productos demo en sistema real. | Uso limitado a test ya implementado; todo uso comercial sigue bloqueado. |
| P1 | ¿Política de cambios/cancelación/retención del registro? | Borrar puede eliminar trazabilidad; cancelación puede afectar operación. | Sin cambios ni cancelación en MVP; definir conservación/solicitudes de borrado con asesoría aplicable. No TTL de solicitudes. | Bloquea política real de datos; **pendiente**. |
| P2 | Fotos de referencia, formato, almacenamiento y retención. | `File` local no está subido; almacenamiento privado implica validación, asociación y cleanup. | Excluir completamente en MVP. No enviar nombre, bytes, base64, preview `blob:` ni referencia falsa. Diseño de archivos en etapa posterior independiente. | Diferido; **pendiente**. |
| P2 | Entrega/recogida, dirección, zonas, costo y disponibilidad horaria. | Sin logística aprobada no se debe recopilar dirección ni prometer entrega. | Omitir todas estas propiedades y no duplicar datos del perfil. | Diferido; **pendiente**. |
| P2 | Fecha deseada/anticipación. | Una fecha solicitada podría interpretarse como fecha confirmada. | Omitir del MVP. Diseñar como solicitud no vinculante solo después de aprobar capacidad y texto. | Diferido; **pendiente**. |
| P2 | Notificación y canal (email/WhatsApp). | Proveedores, consentimiento, costos y contenido no definidos. | No enviar notificaciones en MVP; mostrar solo estado de recepción tras confirmación durable. | Diferido; **pendiente**. |
| P2 | Idioma de solicitudes, edición futura y borrado. | No son necesarios para crear/listar/leer la primera solicitud. | Aplazar; mantener contrato mínimo y no inferir capacidades. | Diferido; **pendiente**. |

## 3. Política propuesta para catálogo demo

**Recomendación fail-closed:** el endpoint futuro no debe crear solicitudes comerciales mientras el único catálogo sea sintético. El backend vuelve a resolver cada `product_id` en fuente persistente y verifica elegibilidad; ignora/rechaza `cartProduct`, precio, nombre, disponibilidad y moneda enviados por el cliente. Nunca convertir precio demo a snapshot comercial ni presentar `MXN` demo como importe real.

Para pruebas automatizadas futuras, usar únicamente datos sintéticos sembrados en una base dedicada `_test`, secretos/orígenes de test y cuentas sintéticas; una guarda debe impedir ejecución si ambiente/base/origen no coinciden. No compartir base de catálogo ni cuentas de producción. Esta es una recomendación técnica que requiere aprobación de la etapa de implementación, no una funcionalidad actual.

Alternativa —permitir solicitudes comerciales con productos demo— **no recomendada**: riesgo de filtración o confusión. 7C.1 permite únicamente fixtures sintéticos con marca adicional `order_test_fixture` en entorno test y Mongo local `_test`, protegido además por peer loopback; jamás presentar como solicitud comercial.

## 4. Contrato de entrada conceptual

Rutas implementadas exclusivamente en 7C.1 bajo gates de test (no son API comercial):

- `POST /api/orders` — crear una solicitud.
- `GET /api/orders` — listar solicitudes propias, paginadas.
- `GET /api/orders/{order_id}` — leer una solicitud propia.

La barra `/api` es coherente con FastAPI actual. No se implementaron `PATCH`, borrado, confirmación ni rutas de empleado/admin.

### Body mínimo conceptual de POST

```json
{
  "items": [
    {
      "product_id": "<ObjectId hexadecimal del producto>",
      "quantity": 2,
      "customization": {
        "special_instructions": "Texto opcional de personalización"
      }
    }
  ],
  "special_instructions": "Nota general opcional"
}
```

El fragmento es documentación JSON, no schema ejecutable. Reglas propuestas:

- `items` no vacío; cada línea solo contiene `product_id`, `quantity` y `customization` aprobados. IDs deben validarse como ObjectId hex y resolverse de nuevo en catálogo.
- `quantity` entero positivo con máximo aún **pendiente**. Longitudes, total de líneas y límites del body igualmente pendientes de decisión P1. Los topes actuales del UI no se elevan a contrato de backend por estar implementados.
- `customization.special_instructions` opcional; `special_instructions` de solicitud opcional. El servidor valida y persiste solo contenido expresamente aprobado.
- `extra="forbid"` recomendado. Rechazar `customer_id`, `role`, `author_id`, `status`, fechas, `itemId`, `cartProduct`, disponibilidad, nombre, precio, moneda, impuestos, descuentos, total, `accepted_at`, versiones, campos de auditoría, URL/ruta de archivo o `referenceFiles`.
- `Idempotency-Key` propuesto como header obligatorio para creación; formato/longitud aleatoria se fijará al implementar. Debe añadirse a CORS `allow_headers`: la configuración actual **no lo permite**. Cookie auth también exige `credentials`, Origin confiable y `X-CSRF-Token` bajo controles existentes.

### Adaptación desde el carrito actual (no hay submit actual)

| Modelo local actual | Contrato propuesto | Tratamiento |
|---|---|---|
| `itemId` | ninguno | ID local de línea; no autoridad ni ID de solicitud. |
| `productId` | `items[].product_id` | Traducir explícitamente; servidor revalida. |
| `quantity` | `items[].quantity` | Copiar solo valor editado/validado por servidor. |
| `specialInstructions` | `items[].customization.special_instructions` | Mapeo explícito del camelCase local a snake_case API; sujeto a aprobación de ubicación/límites. |
| No existe en cada línea | `special_instructions` | Solo si se añade una nota general aprobada al futuro formulario. |
| `cartProduct` | ninguno | Snapshot de presentación local no confiable; servidor rehace snapshot desde catálogo. |
| `referenceFiles: File[]` | ninguno en MVP | No se incluyen ni se suben. Mostrar advertencia previa y en resumen; no eliminarlas silenciosamente ni afirmar que quedaron asociadas. |

El frontend debe conservar el carrito y texto en errores de red/servidor. Solo tratarlo como enviado tras respuesta durable inequívoca; ante timeout ambiguo reconciliar con la misma clave, no crear otra solicitud con clave nueva a ciegas. La política de limpiar el carrito tras éxito se decidiría en implementación y debe preservar recuperación ante respuesta perdida.

## 5. Respuestas conceptuales y semántica

### POST exitoso — `201 Created`

```json
{
  "id": "<ObjectId hexadecimal de la solicitud>",
  "status": "RECEIVED",
  "created_at": "<ISO-8601 UTC>",
  "updated_at": "<ISO-8601 UTC>",
  "message": "Recibimos tu solicitud. Aún no está confirmada ni aceptada; revisaremos la disponibilidad y las condiciones contigo. No se realizó ningún cobro ni se confirmó una fecha de entrega."
}
```

Allowlist solamente. `201` significa documento e historial inicial persistidos; si la escritura falla, no afirmar éxito. `message` puede ser un identificador de copy traducible, pero el texto/versión deberá estar aprobado. La respuesta nunca devuelve total/precio/moneda/cotización.

Una repetición idempotente con la misma identidad+clave+body devuelve el mismo ID y resultado semántico; 7C.1 responde `201` también en repetición. Clave igual con hash distinto => `409`. La carrera se maneja mediante índice único y DuplicateKeyError; dos requests concurrentes no crean dos IDs. Scope de clave por CUSTOMER evita colisión entre cuentas. Retención comercial pendiente; no TTL.

### Lista y detalle

`GET /api/orders` devolvería `items` con campos mínimos: `id`, `status`, `created_at`, `updated_at` y quizá resumen de nombres/cantidades rehidratados desde snapshot guardado. El tamaño de página, cursor y campos exactos deben fijarse al implementar. Orden estable recomendado `created_at DESC, _id DESC`; paginación acotada. No admitir filtro `customer_id`.

`GET /api/orders/{order_id}` devuelve allowlist de solicitud: `id`, `status`, `items` snapshot server-side (producto/identificador, cantidad, personalización aprobada), texto aprobado, fechas UTC, evento(s) de historial visibles y mensaje no vinculante. Nunca documento Mongo completo, identidad de terceros, sesiones, tokens, notas internas, ruta de almacenamiento ni información de operación no autorizada.

### Errores recomendados (contrato pendiente de congelar)

- `401`: sesión ausente, expirada, revocada o usuario inactivo.
- `403`: rol no permitido, Origin o CSRF no válido.
- `404`: recurso propio no encontrado; para ID válido ajeno e inexistente, misma respuesta y forma para reducir enumeración.
- `409`: clave de idempotencia reutilizada con contenido distinto; otros conflictos solo si se definen.
- `422`: estructura, campos desconocidos o límites inválidos; mensajes sin eco del contenido/PII.
- `429`: rate limit específico futuro, con política por aprobar.
- `503`: persistencia no disponible; sin stack trace ni confirmación falsa.

Producto inexistente/no elegible: recomendar error que no revele información sensible; decidir 404/422 durante congelación. CORS no sustituye autorización.

## 6. Documento Mongo conceptual y diferencias de 7C.1

Nombre lógico preferido `OrderRequest`; decisión de nombre físico pendiente. Una futura escritura única debería insertar documento y primer evento juntos:

| Campo conceptual | Autoridad / regla |
|---|---|
| `_id` | Backend/Mongo ObjectId; API lo serializa como hexadecimal. |
| `customer_id` | ID ObjectId del usuario CUSTOMER activo obtenido de sesión, no del body. |
| `status` | Backend fija `RECEIVED`; el cliente no lo controla. |
| `items[]` | Cada línea incluye `product_id` validado, snapshot mínimo rehidratado desde fuente, cantidad y personalización permitida. No confiar en snapshot del carrito. |
| `special_instructions` | Solo texto opcional aprobado/validado; privado; nunca registrar en logs. |
| `created_at`, `updated_at` | UTC, generados por backend; al crear iguales. No aceptar timestamps cliente. |
| `status_history[]` | Evento inicial `{from: null, to: "RECEIVED", actor_id: customer_id, at: created_at}` embebido en la misma escritura. No hay cambios posteriores en MVP. |
| datos de idempotencia | Scope de propietario + clave/huella según diseño aprobado; persistencia/TTL y protección de clave pendientes. No almacenar body privado en claro como log. |

No añadir campos de dirección, email/teléfono duplicado, fecha deseada, imágenes, `commercial_snapshot`, precio, moneda, impuestos, total, pago, mensajes, empleado, asignación, cancelación, transición futura ni aceptación. 7C.1 implementa `orders` lazy y los índices `{customer_id: 1, created_at: -1, _id: -1}` y único `{customer_id: 1, idempotency_key_hash: 1}` solo en base test autorizada. La retención de solicitudes sigue pendiente y no hay TTL.

## 7. Seguridad, privacidad e idempotencia

- Obtener usuario y rol vigentes mediante la dependencia de sesión existente; CUSTOMER activo solamente. Verificar autenticación/rol en cada endpoint.
- En cada lectura, incluir `customer_id` derivado de sesión en el filtro Mongo, incluido el lookup de detalle. Para ID ajeno y ausente responder igual (`404` recomendado). El ID impredecible no reemplaza ownership.
- `POST` protegido con Origin exacto permitido, `X-CSRF-Token`, cookie HttpOnly y CORS explícito/credentials; `Idempotency-Key` requerirá ampliar allowlist CORS antes de desplegar. No aceptar token en query/body.
- No permitir campos de autoridad, esquema estricto, normalización consistente, validación server-side y límites/rate limits. Las respuestas de validación actuales del backend evitan eco de valores; mantener ese principio.
- Idempotencia: clave nueva aleatoria por intento lógico; vincular a identidad autenticada y hash canónico del body después de validación/normalización. Repetición equivalente retorna el resultado original; mismo scope/clave con cuerpo distinto da 409; serializar carreras con operación/índice atómico; después de timeout, repetir con la misma clave recupera el resultado. Dos customers pueden usar claves iguales sin colisionar. Definir ventana/retención antes de despliegue; conservar resultado durante ese periodo; no fijar TTL ni limpiar solicitudes por TTL.
- Evitar logs con instrucciones, email, claves, body, cookies, CSRF, dirección o nombres de archivo. Aplicar minimización, control de acceso a backups y política de retención/borrado revisada antes de PII real.
- No realizar notificaciones ni solicitar dirección/contacto alternativo en MVP. Email no verificado es permitido actualmente en login, pero no debe confundirse con verificación; producción requiere decisión y capacidad separada.

## 8. Texto exacto y tratamiento de imágenes locales

**Texto propuesto para confirmación (pendiente de aprobación de negocio):**

> Recibimos tu solicitud. Aún no está confirmada ni aceptada; revisaremos la disponibilidad y las condiciones contigo. No se realizó ningún cobro ni se confirmó una fecha de entrega.

Mostrarlo únicamente después de `201`/resultado idempotente confirmado por backend. En timeout no presentar “recibido”; indicar que se está verificando el envío y permitir recuperar el mismo intento. No insinuar que habrá contacto por un canal no aprobado.

El carrito puede contener `referenceFiles` como instancias `File` en memoria y previews `blob:`. No existe upload ni ID durable. En revisión y antes de enviar, explicar claramente: **“Las imágenes de referencia seleccionadas no se adjuntarán ni se enviarán con esta solicitud.”** Ofrecer retirar archivos localmente, pero no fingir que se conservaron en el registro. La carga privada es P2 diferida y exige autorización específica posterior.

## 9. Matriz de aceptación para una eventual Etapa 7C

La matriz sirve de criterio de aceptación futuro; no indica que 7C haya comenzado o esté autorizada. Debe actualizarse después de aprobar gates. Pruebas solo con datos sintéticos y base aislada de test.

| ID | Escenario | Resultado esperado |
|---|---|---|
| A1 | Sin sesión, sesión vencida/revocada o usuario inactivo intenta POST/GET | `401`, sin escritura ni filtración de existencia. |
| A2 | EMPLOYEE/ADMIN llama rutas cliente del MVP | No crea/lee como CUSTOMER; `403` (o política explícita), sin expansión accidental de permisos. |
| A3 | CUSTOMER A crea solicitud con producto elegible sintético | Una escritura durable, `RECEIVED`, historial inicial en el mismo documento, owner A, UTC y respuesta allowlist. |
| A4 | POST incluye `customer_id`, `role`, status, precio, timestamp, total, `cartProduct`, `referenceFiles` u otro extra | Rechazo `422`; no persiste; error no refleja contenido sensible. |
| A5 | Product ID inválido, ausente, `is_demo` en producción, eliminado o no elegible | Rechazo seguro; no se crea solicitud ni se sugiere que el producto está disponible/comercial. En test, fixture sintético solo dentro del aislamiento autorizado. |
| A6 | Quantity inválida/por encima del límite, items vacío, texto demasiado largo | Rechazo server-side sin escritura; límites deben coincidir con decisiones aprobadas, no inferirse del UI demo. |
| A7 | Origin hostil/ausente, CSRF ausente/incorrecto, header idempotency preflight/CORS | Mutación rechazada; origen legítimo con cookie, CSRF y header permitido funciona solo cuando CORS se actualice explícitamente. |
| A8 | CUSTOMER A lista y lee; CUSTOMER B intenta ID de A | A ve solo sus documentos; B obtiene 404 indistinguible de inexistente; no se revela ID/PII de A. |
| A9 | POST repetido con misma clave+payload secuencialmente o tras timeout | Se recupera misma solicitud/ID; exactamente un documento; no segundo evento inicial. |
| A10 | Misma clave/owner con payload distinto | `409`, no muta el documento original ni crea otro. |
| A11 | Dos POST concurrentes con misma clave+payload | Exactamente una solicitud durable; ambos resultados reconciliables al mismo ID; validar atomicidad en Mongo real aislado. |
| A12 | Dos cuentas usan el mismo valor de clave | Ámbitos separados por propietario; no comparten ni ven respuesta de otra cuenta. |
| A13 | Mongo no disponible/falla escritura/timeout | `503` o error seguro; nunca mensaje de recepción sin persistencia durable; reintento con misma clave no duplica si la escritura sí había confirmado. |
| A14 | GET list pagination con fechas empatadas | Orden estable `created_at DESC, _id DESC`, límites server-side; no acepta owner del cliente. |
| A15 | Errores y telemetría | No aparecen password/session/CSRF/idempotency key/body/PII en respuesta o logs; métricas solo agregadas. |
| A16 | UI contiene `File`/blob local durante revisión y envío | Advertencia visible de no adjunto; request de red no contiene bytes, base64, URL blob ni nombre; no afirmar que imagen fue recibida. |
| A17 | Respuesta de éxito | Texto aprobado exacto, estado “Solicitud recibida”, sin precio/total/fecha confirmada/cobro/aceptación; no limpiar carrito ante resultado ambiguo. |
| A18 | Listado/detalle vacío, carga, error 401/404/503 y cambio de sesión A↔B | Estados accesibles; datos anteriores no se muestran al usuario nuevo; sin fallback a catálogo/carrito como solicitud persistida. |

## 10. Criterio para salir de 7B

7B queda documentalmente cerrada al registrar contrato y decisiones pendientes. Para autorizar implementación futura, como mínimo negocio deberá resolver P0 y los P1 que fijan validación, retención/idempotencia y privacidad; además debe existir instrucción explícita de etapa, ambiente/base de test y fixtures permitidos. Para producción se requiere fuente oficial de catálogo, política de elegibilidad/precio/aceptación, email/contacto verificado o alternativa aprobada, aviso/retención, límites y copy comercial aprobado.

**Veredicto al cierre de 7B:** el MVP fue una propuesta documental; no resolvió puertas P0/P1 ni habilitó uso real.

## 11. Registro de implementación de Etapa 7C.1

La implementación actual cubre únicamente el flujo sintético aislado descrito a continuación; no cambia las decisiones comerciales pendientes de las secciones anteriores.

- Rutas disponibles solo con `PINCAKES_ENVIRONMENT=test` y `PINCAKES_TEST_ORDER_API_ENABLED=true`; flag apagado por defecto, validación de configuración al crear app y guardia de runtime por request. No se habilita en development/production y no aparece en OpenAPI cuando el flag está apagado.
- Requiere Mongo URI estrictamente local y plana, sin credenciales/opciones/path de DB; base efectiva cuyo nombre termina exactamente en `_test` y valida regex segura. Cada request además exige peer HTTP inmediato loopback; integración exige autorización explícita y verifica sockets de su propio Uvicorn. El peer inmediato no acredita ruta de red completa ni sustituye configuración segura frente a proxy/reenvío.
- POST/GET solo CUSTOMER autenticado/activo. POST valida Origin/CSRF e Idempotency-Key. Catálogo se reconsulta server-side y acepta solo productos `is_demo` + `order_test_fixture`, disponibles `available` o `quote_required`, categoría demo activa. No existe camino para usar el catálogo demo como oferta comercial.
- Snapshots guardan solo nombre/slug, cantidad y personalización permitida; sin precio/moneda/total. Clave idempotente persistida como SHA-256, scoped por cliente e índice único; hash canónico de body evita reuso de clave con contenido distinto. No TTL.
- Hardening 7C.1.1: máximo 10 líneas; cantidad estricta 1–20 e instrucciones hasta 500; body HTTP de `POST /api/orders` limitado a 32 KiB con conteo real de chunks incluso sin `Content-Length`. Middleware limitado a método/ruta exactos.
- Índices de órdenes se aseguran una vez al iniciar el lifespan y solo bajo el gate autorizado; no se crean en POST. Si falla su inicialización, health continúa disponible, readiness de pedidos queda cerrada y POST responde 503 sin escribir; con gate apagado no se crean.
- GET lista y detalle filtran propietario de sesión; el ID ajeno responde igual que inexistente. Límite de página 1–50 y cursor estable. Estado único `RECEIVED`, evento inicial embebido, timestamps UTC y allowlist en salida.
- `backend/scripts/verify_order_requests.py` ofrece integración manual opcional contra DB local `_test`, con `--authorize-test-database`, dos CUSTOMER sintéticos, fixture exclusivo, requests concurrentes de owners A/B, reintento idéntico concurrente, verificación HTTP/Mongo independiente y limpieza selectiva solo al pasar con IDs/owners revalidados. Ejecutado en `pin_cakes_orders_7c1_audit_test`: PASS; limpieza PASS (2 users, 2 orders, 1 product, 2 sessions). No se usó la base configurada en `.env`.
- Validación final 7C.1: backend `pytest -q` 94 passed; Ruff y `pip check` limpios; frontend `npm test` 40 passed, lint/build pasaron, `npm audit` 0 vulnerabilidades. Frontend no modificado. En 7C.1.1, backend `pytest -q` 101 passed, Ruff y `pip check` limpios; frontend `npm test` 40 passed, lint/build pasaron. Integración HTTP/Mongo local aislada y limpieza selectiva pasaron. Frontend permanece sin cambios.
- La bandera CORS `Idempotency-Key` es condicional al gate. 7C.1 no incluye interfaz frontend ni acceso al carrito.

**Cierre histórico de 7C.1:** fue únicamente una base técnica aislada para datos sintéticos. En ese momento no se habilitó UI ni se inició 7C.2. El laboratorio posterior 7C.2 y sus límites actuales están documentados en [ORDER_SPEC §16](ORDER_SPEC.md#16-laboratorio-frontend-7c2--estado-de-validación). Ninguna de estas etapas habilita clientes reales, operaciones comerciales, precios, pagos, entrega/fechas, archivos, estados operativos, paneles, notificaciones ni solicitudes de producción; toda ampliación requiere autorización separada y decisiones de negocio resueltas.
