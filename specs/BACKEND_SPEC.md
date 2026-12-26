# Backend Spec

## Stack y responsabilidad
Python, FastAPI, Pydantic y API REST. FastAPI será autoridad para identidad, permisos, reglas y pertenencia de recursos; Next.js no puede sustituir verificaciones del backend. Etapa 5A implementó `GET /api/health`, HTTP 200 y cuerpo exacto `{"status":"ok","service":"pin-cakes-api"}`; sigue siendo liveness, no readiness ni verificación de servicios externos. Etapa 5B agrega PyMongo Async (`AsyncMongoClient`) y lectura pública persistente del catálogo sintético mediante `GET /api/categories`, `GET /api/products` y `GET /api/products/{slug}`. No agrega mutaciones.

El contrato 5B limita las rutas a documentos `is_demo: true`. Categorías deben estar activas; los productos se leen en los tres estados (`available`, `quote_required`, `unavailable`) tanto en listado como en detalle por slug. La disponibilidad determina si el frontend permite añadir a su carrito temporal, pero las rutas siguen siendo únicamente de lectura y no reservan ni modifican productos. El cliente Mongo pertenece al lifespan de una única app FastAPI, usa timeout acotado, se cierra al apagar y no requiere conexión exitosa al iniciar. Health no accede a Mongo. Errores de DB en catálogo resultan en 503 genérico. Índices únicos de slug se crean por el seed explícito, no por solicitudes públicas. El seed solo permite base de desarrollo/test local con nombre terminado en `_demo`, `_dev` o `_test`, upsert por slug y nunca borra datos.

Los registros del catálogo son inequívocamente sintéticos y replican el frontend demo; MXN, importes, fechas y popularidad son ficticios, no aprobación comercial. La fuente de verdad comercial permanece pendiente.

## Etapa 6A implementada: registro seguro de clientes
- `POST /api/auth/register` crea únicamente `CUSTOMER`; `role` y campos no declarados se rechazan. No hay creación pública de `EMPLOYEE`/`ADMIN`.
- Requiere `first_name`, `last_name`, `email`, `password`, `confirm_password`; nombres recortados, email trim + minúsculas y contraseña de 12–128 caracteres con confirmación exacta. No se eliminan puntos ni sufijos `+` del email.
- Persistencia en `users` con `password_hash` Argon2id (`pwdlib[argon2]`), email único con índice Mongo `user_email_unique`, `email_verified=false`, `is_active=true`, timestamp UTC. Confirmación nunca se almacena.
- Respuestas: 201, 409 email duplicado, 422 entrada inválida y 503 Mongo genérico. La salida usa allowlist y no incluye hash. Errores de validación no hacen eco de valores sensibles.
- La normalización a minúsculas define identidad de correo case-insensitive en esta etapa; debe mantenerse en todos los caminos futuros de alta/cambio de email. 409 permite enumerar emails y requiere decisión/revisión antes de producción.
- `is_active=true` es el estado administrativo inicial solamente; no implica correo verificado ni autenticación. Esta fase no incorpora login, sesiones, cookies, tokens, email, recuperación, UI ni pedidos.

## Etapa 6B implementada: autenticación y sesión inicial
- `POST /auth/login` exige `Origin` exacto permitido; 401 genérico para credenciales inválidas, usuario inexistente e inactivo. Verifica Argon2id fuera del event loop. CUSTOMER activo puede entrar aun con `email_verified=false`; esto no concede permiso de pedidos.
- Sesión stateful Mongo: secreto CSPRNG de 256 bits; cookie `HttpOnly`, `SameSite=Lax`, `Path=/api`; `Secure` obligatorio en producción. Mongo almacena SHA-256 del secreto de sesión y del CSRF, no los tokens en claro. El token CSRF se deriva establemente con HMAC-SHA-256 del secreto de sesión; `/me` lo devuelve sin rotarlo. Expiración server-side; TTL solo limpia.
- `GET /auth/me` lee sesión y usuario actuales en cada llamada y devuelve allowlist. Inactivos/ausentes y sesiones expiradas/revocadas devuelven 401; cualquier cambio vigente de rol se refleja al consultar el usuario.
- `POST /auth/logout` exige Origin y `X-CSRF-Token`, revoca Mongo antes de responder 204 y expira cookie. Error de DB produce 503.
- Rate limits compartidos en Mongo: 5 fallos por email normalizado y 50 por dirección cliente observada, con claves separadas y hasheadas, ventana de 15 min, actualización atómica pipeline, respuesta 429/`Retry-After`; éxito limpia solo cuenta, no IP. No confiar en `X-Forwarded-For` sin proxy confiable configurado.
- Para email inexistente se verifica un hash Argon2 válido dummy en el mismo worker thread que el camino normal, para reducir diferencias de temporización.
- CORS conserva lista exacta, habilita credentials y `X-CSRF-Token`; no wildcard con credentials. Dependencias iniciales de usuario activo y roles disponibles, sin bootstrap privilegiado ni endpoints admin. Next.js aún no está integrado.
- Para nuevos usuarios se guarda `updated_at` junto a `created_at`; registros históricos no se migran automáticamente.

## Etapa 6D.1 implementada: perfil básico persistente de CUSTOMER
- `GET /api/customers/me/profile` y `PATCH /api/customers/me/profile` consultan/modifican solo el perfil del CUSTOMER autenticado. La identidad y `user_id` son derivados de la sesión vigente; no se acepta un ID de propietario en el cuerpo.
- Colección `customer_profiles`: `user_id` BSON `ObjectId`, `phone` opcional, `created_at` y `updated_at` UTC. Índice único `customer_profile_user_unique` sobre `user_id`, creado idempotentemente durante una escritura (no al iniciar ni al leer).
- GET para un perfil inexistente devuelve 200 con `{phone:null, created_at:null, updated_at:null}` y no crea documento; errores de Mongo se distinguen como 503 genérico.
- PATCH solo admite `phone`, rechaza propiedades extra, exige CUSTOMER activo, Origin exacto confiable y `X-CSRF-Token` válido. El upsert mantiene `created_at` original y cambia `updated_at`; el índice protege la unicidad concurrente.
- Teléfono admite null o cadena vacía/solo espacios para borrar; trim exterior; 7–15 dígitos y como máximo 32 caracteres, con `+` opcional al inicio y separadores usuales (espacios, `()`, punto, guion y `/`). No se impone código de país ni se verifica el número. Se excluyen dirección, preferencias, pedidos y datos de cuenta editables.
- Cuenta/sesión ausente, expirada o revocada: 401; rol distinto de CUSTOMER: 403; Origin/CSRF inválido: 403; entrada inválida o propiedades extra: 422; fallos DB: 503. La salida es una allowlist sin `user_id`, identidad, credenciales ni secretos.
- Las pruebas automatizadas cubren perfil vacío sin escritura, escritura/limpieza, ObjectId autenticado, fechas, validación estricta, CSRF/Origin, rol y ausencia de sesión. Suite backend: 64 pruebas aprobadas; Ruff limpio. La integración HTTP real con Mongo, el índice y la limpieza selectiva están documentados en `memory-bank/PROGRESS.md`.

## Arquitectura de autenticación propuesta (resto pendiente)
- Preferir sesión del lado servidor representada por cookie `HttpOnly`; mantener credenciales/tokens fuera de `localStorage` y del JavaScript accesible a la página. Comparar opciones concretas en la fase backend.
- Usar `Secure` en HTTPS; `SameSite=Lax` como punto de partida cuando sea compatible con topología de dominios; evaluar `Strict` o `None` según navegación/despliegue. `SameSite=None` exige `Secure`. Definir `Path`, expiración corta/razonable y rotación/revocación; nunca exponer cookie a logs.
- Si cookie autentica solicitudes que cambian estado, definir defensa CSRF (token anti-CSRF y/o validación estricta de `Origin`/`Referer`, además de SameSite). CORS con orígenes explícitos y credenciales solo si la topología lo requiere.
- Gestión de sesiones concurrentes, revocación global al cambiar credenciales, CSRF para futuras mutaciones, proxy TLS de producción y bootstrap administrativo quedan pendientes.
- Hash de contraseñas con Argon2id recomendado, sal gestionada por algoritmo, parámetros actuales calibrados al desplegar; nunca almacenar contraseña plana ni cifrado reversible. Política de contraseña y rehash pendientes.
- Verificación de correo y restablecimiento con tokens aleatorios de un solo uso, almacenados de forma segura (hash del token), expiración y respuestas que no permitan enumerar cuentas. Enviar URL solo por canal aprobado; no registrar token.
- Mitigar login repetido con rate limiting por cuenta/IP, retardo progresivo y monitoreo sin bloquear permanentemente a terceros; respuestas genéricas para credenciales inválidas.
- Secretos independientes por ambiente mediante gestor/variables del entorno, nunca cliente ni repositorio; rotación y ausencia en logs.
- RBAC con `CUSTOMER`, `EMPLOYEE`, `ADMIN`, combinado siempre con autorización contextual/propiedad/asignación. Verificar cuenta activa, permiso y pertenencia al recurso en cada petición. Un customer consulta por `customer_id` derivado de identidad autenticada, no por ID libre enviado por navegador. IDs no predecibles no sustituyen control de acceso.
- Bootstrap inicial de ADMIN mediante procedimiento operativo protegido (p. ej. comando de una sola ejecución fuera del registro público y secreto suministrado de forma segura), sin cuenta/contraseña predeterminada pública; definir procedimiento exacto antes del despliegue.

## Contratos REST conceptuales (sin implementar)
Prefijo/versión y nombres definitivos se fijarán en scaffold. Cuerpos de request/response con Pydantic; nunca aceptar `role`, `customer_id`, `author_id` o permisos privilegiados del cliente como fuente de autoridad.

### Auth/credenciales
- `POST /auth/register`: crea solo CUSTOMER; nombre, apellido, email, password, confirm_password. 201; 409 correo duplicado (o política anti-enumeración pendiente); 422 validación.
- `POST /auth/login`: establece cookie segura; 200 o error genérico 401. 429 por límite.
- `POST /auth/logout`: revoca sesión y expira cookie; 204.
- `GET /auth/me`: identidad propia mínima y rol; 200, 401 sin sesión.
- `POST /auth/password/change`: usuario autenticado cambia su contraseña tras validación apropiada; invalidar otras sesiones según política.
- `POST /auth/verify-email`, `POST /auth/password/forgot`, `POST /auth/password/reset`: solicitudes con tokens de un solo uso; respuestas anti-enumeración y 400/422 para token inválido/expirado según política.

### Perfil
- `GET /customers/me/profile`: perfil propio; 200.
- `PATCH /customers/me/profile`: campos de perfil permitidos; 200, 401/403/422. El identificador del cliente se deriva de la sesión.

### Pedidos y mensajes
- `POST /orders`: crea solicitud para usuario autenticado; 201 solo tras guardar solicitud y asociaciones obligatorias; 401/422/409 o 5xx seguro.
- `GET /orders`: lista solo pedidos propios para CUSTOMER; filtros/paginación validados. Operaciones de empleado/admin con permisos usan vistas/rutas separadas o reglas explícitas.
- `GET /orders/{order_id}`: cliente solo propio; empleado asignado/autorizado; ADMIN según política. 404 puede ocultar existencia ajena; no confiar en ID difícil de adivinar.
- `GET /orders/{order_id}/history`: historial accesible solo tras autorizar pedido.
- `POST /orders/{order_id}/confirmation`: CUSTOMER propietario confirma o responde a una solicitud pendiente; no inicia preparación automáticamente. EMPLOYEE/ADMIN autorizado ejecuta después la transición permitida a `IN_PREPARATION` y registra el actor/cambio.
- `POST /orders/{order_id}/messages`: cliente escribe mensaje al pedido propio; empleado responde según permisos. `author_id/role` se asignan en servidor. 201/401/403/404/422.
- `GET /orders/{order_id}/messages`: lista solo después de autorización contextual.
- `PATCH /orders/{order_id}/messages/{message_id}/review`: empleado/admin autorizado marca revisado; idempotencia/actor/fecha en servidor.
- Subidas/referencias siguen contrato controlado; archivo validado en servidor, privado y vinculado tras autorización. Descarga exige autorización en cada acceso.

### Operación de empleado
- `GET /employee/orders`: pedidos asignados o explícitamente permitidos; paginación/filtros; 401/403.
- `GET /employee/orders/{order_id}`: requiere permiso/asignación vigente.
- `GET /employee/messages?review_status=PENDING`: mensajes pendientes en pedidos que el empleado puede consultar; autorización por pedido y filtro validado.
- `PATCH /employee/orders/{order_id}/status`: transición permitida, nota opcional y control de versión/concurrencia; 409 transición/versión inválida; cada cambio escribe historial atómico o con estrategia de consistencia.
- `POST /orders/{order_id}/assignments`: asignar empleado requiere ADMIN o permiso administrativo explícito; actor derivado de sesión.

### Administración
- `GET/POST/PATCH /admin/products`, `GET/POST/PATCH /admin/categories`: solo ADMIN o permisos delegados expresos; 401/403/404/409/422 según caso.
- `GET /admin/users`, `POST /admin/users` (alta privilegiada protegida), `PATCH /admin/users/{id}` (activar/desactivar/cambio de rol controlado): prohibidos a registro público; 401/403/409/422.
- `GET /admin/orders` y `GET /admin/orders/{id}`: supervisión autorizada con paginación y filtros.
- Ningún endpoint se considera aprobado hasta precisar reglas, límites, esquema Pydantic, errores y pruebas.

## Solicitudes de pedido — implementación sintética 7C.1 y límites
El contrato y gates pendientes están en [`ORDER_SPEC.md`](ORDER_SPEC.md) y [`ORDER_MVP_DECISIONS.md`](ORDER_MVP_DECISIONS.md); el modelo en [`DATA_MODEL.md`](DATA_MODEL.md). Se implementaron solo `POST /api/orders`, `GET /api/orders` y `GET /api/orders/{order_id}` para CUSTOMER activo autenticado en un entorno aislado de pruebas. No se conecta el carrito ni existe UI.

La API de test está deshabilitada por defecto. Para registrarse exige bandera explícita, `environment=test`, URI Mongo plana exclusivamente loopback, DB efectiva con sufijo `_test`; cada request de pedidos requiere además peer HTTP inmediato loopback. Con bandera apagada o configuración no autorizada las rutas no se registran ni aparecen en OpenAPI. CUSTOMER deriva de sesión; POST exige Origin/CSRF y clave idempotente; GET filtra por owner. Solo fixtures `is_demo` + `order_test_fixture` con categoría demo activa son elegibles. No se almacenan precio, moneda ni importes. El peer inmediato no acredita la ruta de red completa ni resuelve riesgos de proxy/reenvío.

No habilitar solicitudes reales usando datos `is_demo`. Antes de un POST real deben existir catálogo oficial y reglas aprobadas de producto, cotización/precio/moneda y disponibilidad. Account-vs-guest, email verificado, campos/límites, aceptación, fecha/entrega, cancelación, retención e imágenes siguen pendientes. Rutas de empleado/admin, transiciones, mensajes, asignación, archivos, cotizaciones comerciales, pagos y notificaciones se difieren.

En la implementación 7C.1, cada solicitud y evento `RECEIVED` inicial se guardan en una inserción; índice único por customer+digest da garantía de unicidad y DuplicateKeyError recupera reintentos concurrentes. No existe TTL. El límite de hardening 7C.1.1 reduce `items` a 1–10 (cantidad 1–20 por línea; instrucciones hasta 500 caracteres) y restringe el body HTTP de POST exacto `/api/orders` a 32 KiB contados sobre los chunks recibidos, incluso sin `Content-Length`; otros endpoints no están sujetos a este middleware. Los índices de órdenes se aseguran una vez al iniciar el lifespan solo bajo el gate autorizado. Si falla el startup de índices, health/liveness permanece disponible, readiness de órdenes queda cerrada y POST devuelve 503 genérico sin escribir; con el gate apagado no se crean índices. La integración opcional `backend/scripts/verify_order_requests.py` exige autorización CLI explícita, configura base local `_test`, comprueba sockets de su propio Uvicorn loopback, concurrencia de dos clientes, reintento concurrente/idempotencia, persistencia independiente e índices; elimina solo IDs de su propia corrida si las aserciones pasan. Consultar README backend para el comando autorizado. Tests con fakes no equivalen a integración Mongo real.

Los bloques anteriores de esta especificación que enumeran rutas de confirmación, mensajes, empleado y administración son un inventario conceptual de posibilidades, no parte del MVP propuesto en 7B ni están aprobados. Permanecen diferidos y requieren especificación, permisos, reglas y autorización de etapa propios.

## Archivos privados y GridFS
Aceptar inicialmente JPG/PNG/WebP, con cantidad/tamaño aún por fijar; validar bytes/firma/contenido real, límites, decodificación, MIME y extensión en servidor, nombres internos aleatorios. Guardar fuera del documento Order y asociar IDs persistentes. No devolver URL pública; servir por flujo autenticado/autorizado de vida corta si se define. Diseñar almacenamiento temporal, consistencia/compensación y limpieza de huérfanos. GridFS es opción inicial local sujeta a evaluación backend; en producción evaluar almacenamiento privado de objetos. No registrar nombre sensible, dirección, mensajes, bytes ni metadatos innecesarios.

## Privacidad, auditoría y operación
Mínimo privilegio, acceso por propietario/asignación, datos minimizados, límites/rate limits, CORS explícito, mensajes seguros, TLS en producción, backups con acceso restringido y retención/eliminación definida. Auditoría registra actor, acción, recurso, timestamp y resultado mínimo sin secretos ni contenido privado innecesario. No usar clientes/direcciones reales como fixtures. Configuración y secretos separados por desarrollo/producción. Consultar obligaciones de privacidad antes de producción.

## Códigos HTTP y pruebas futuras
Usar 200/201/204 para éxito; 400/401/403/404/409/422/429 y 5xx según semántica, sin exponer existencia sensible o stack traces. Probar RBAC y propiedad cross-user, sesión/CSRF/rate limits, cuentas desactivadas, cambios de rol, transiciones, expiración, archivos y fallos de persistencia. Los contratos operativos que no estén identificados como sintéticos 7C.1 permanecen conceptuales y no implementados.
