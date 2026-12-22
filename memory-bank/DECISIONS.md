# Registro de decisiones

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
| GridFS como opción inicial local para imágenes, pendiente de validar en fase backend | No equivale a decisión productiva; mantener archivos privados. |
| MVP sin pagos online | Cotizaciones no implican proceso de cobro. |
| Dinero en unidad menor entera + moneda o Decimal exacto | Evitar floats. |
| Logo preservado; paleta actual es propuesta basada en referencia de marca | Contraste y tokens requieren validación visual. |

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
