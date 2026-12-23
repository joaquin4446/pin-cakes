# Product Spec — Pin Cakes

## Propósito y usuarios
Sitio web de marca de repostería para visitantes que descubren el negocio, consultan productos y envían solicitudes personalizadas. El MVP prevé registro público solo de clientes, seguimiento de pedidos, panel operativo de empleados y panel administrativo protegido. La información comercial aún debe ser confirmada.

## Alcance conceptual del MVP

### Experiencia pública y catálogo
Landing de marca; catálogo con categorías, búsqueda y orden; fichas de productos con imágenes/descripciones, precio confirmado o indicación de cotización y disponibilidad. No hay productos, precios ni textos comerciales aprobados. Popularidad solo si existe una señal real, definida y lícita; en otro caso se oculta.

### Cliente y solicitudes (diseño conceptual; pedidos no implementados)
El carrito actual es una vista previa temporal en memoria: no envía ni persiste solicitudes, reserva disponibilidad ni confirma pedidos. El futuro flujo distingue carrito, solicitud recibida, revisión, respuesta/cotización pendiente, cotización emitida, aceptación comercial explícita, preparación, listo, entregado y cancelado. La respuesta de recepción solo acredita persistencia técnica; nunca significa aceptación, precio acordado ni fecha prometida. Sin cobro electrónico ni importes/moneda/condiciones comerciales inventados.

La Etapa 7A diseña, pero no implementa, la primera experiencia de solicitudes de CUSTOMER. Se recomienda cuenta autenticada obligatoria y acceso por propiedad derivada de sesión. Solicitudes de invitado, mensajes, paneles operativos y administración requieren decisiones/etapas separadas. Las referencias de imagen del carrito son archivos locales volátiles: todavía no existe carga ni almacenamiento de pedidos. Véase [`ORDER_SPEC.md`](ORDER_SPEC.md) para el diseño, límites y decisiones comerciales pendientes.

### Operación y administración
Panel EMPLOYEE para pedidos autorizados, revisión/respuesta de mensajes, asignaciones permitidas y actualización de estados con historial. Panel ADMIN para catálogo, categorías, usuarios/empleados, asignaciones y supervisión. Las cuentas privilegiadas no se crean mediante registro público. Cada operación y pertenencia de recursos se verifica en backend.

## Registro y perfil
Registro inicial: nombre, apellido, correo electrónico único normalizado, contraseña y confirmación de contraseña (esta última nunca se persiste). Solicitar solo datos mínimos; contraseña almacenada como hash seguro (Argon2 recomendado). Teléfono, dirección y preferencias de contacto son ampliables desde el perfil. Para entrega a domicilio podrían ser necesarios nombre de destinatario, teléfono, dirección completa, referencias de ubicación y disponibilidad de recepción; confirmar minimización y obligatoriedad por método de entrega antes de implementarlo.

El registro público crea solo CUSTOMER. Altas EMPLOYEE/ADMIN requieren procedimiento administrativo protegido; inicializar el primer ADMIN sin credenciales predeterminadas públicas. Verificación de correo, recuperación de contraseña y política de sesión quedan especificadas como requisitos por diseñar.

## Roles y límites
- **CUSTOMER:** administra su perfil, crea solicitudes, ve únicamente sus pedidos, imágenes/mensajes autorizados e historial, y escribe comentarios de seguimiento.
- **EMPLOYEE:** opera pedidos según asignación/permisos, observa referencias e instrucciones pertinentes, revisa y responde mensajes, y realiza transiciones autorizadas. No gestiona roles ni cuentas privilegiadas.
- **ADMIN:** supervisa pedidos, administra catálogo/categorías, empleados y permisos, asigna pedidos, revisa interacciones y configuraciones permitidas. También está sujeto a validación del backend y auditoría.

La visibilidad de botones no concede autorización. La API verifica identidad, rol, estado de cuenta y pertenencia/asignación del recurso en cada operación. Un cliente nunca consulta pedidos de otra persona por URL o ID.

## Criterios de aceptación futuros
- Contenido comprensible, en español, responsive y accesible; productos/precios solo con información confirmada.
- Aislamiento entre cuentas para pedidos, mensajes e imágenes; pruebas de acceso cruzado denegado.
- Estados y mensajes persistidos con autor y trazabilidad; fallo de persistencia no debe producir confirmación falsa.
- Solicitudes con cotización no presentan un importe inventado. Sin pago online.
- Imágenes privadas por defecto, validadas en servidor y asociadas al pedido.
- Los controles privilegiados y transiciones se autorizan en backend y dejan historial/auditoría sin secretos.

## Datos de negocio pendientes
Textos, catálogo, categorías, imágenes públicas autorizadas, descripciones/alérgenos, precios/moneda/impuestos o cotización, disponibilidad, entrega/recogida, anticipación, cancelación, contacto/ubicación/horarios, privacidad/retención, popularidad, límites/obligatoriedad de fotos y datos requeridos al entregar.

La cuenta obligatoria vs invitado, política de email verificado, fuente oficial de catálogo, aceptación de cotización, disponibilidad comercial, idempotencia/retención, límites de solicitud e imágenes son también decisiones abiertas. Las recomendaciones técnicas de 7A no son aprobaciones comerciales.

## Fuera de alcance actual
Implementación de pantallas, endpoints, persistencia, autenticación real, administración, chat en tiempo real, notificaciones automáticas y pago electrónico. El detalle se abordará solo en las etapas autorizadas.
