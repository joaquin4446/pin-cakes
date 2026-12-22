# Registro de decisiones

## Aprobadas

| Decisión | Razón |
|---|---|
| Proyecto desde cero, sin plantilla 4Geeks | Alcance didáctico y control de arquitectura. |
| Frontend Next.js App Router, React, JavaScript y JSX | Stack obligatorio del proyecto; routing y metadata integrados. |
| Tailwind Play CDN durante práctica solamente | Restricción solicitada; la documentación oficial dice que el CDN es solo para desarrollo, no producción. No se instala ahora. |
| FastAPI + Pydantic + REST y MongoDB | Stack inicial obligatorio; validar contratos y persistir catálogo/pedidos. |
| Evaluar GridFS para referencias locales, con almacenamiento separado | Referenciar archivos por ID en vez de incrustar Base64; revisar alternativas para producción. |
| Montos como unidades menores enteras con moneda o Decimal exacto | Evitar errores de coma flotante; especificar moneda/reglas antes de implementación. |
| Imágenes de clientes privadas por defecto; no versionarlas | Reducir exposición de información personal. |
| MVP sin pago electrónico; admin futura protegida | Limitar alcance y requerir autenticación antes de funciones administrativas. |
| Paleta propuesta, no definitiva | Mantener dirección visual sin limitar revisiones basadas en logo. |

## Pendientes de aprobación
Logo/ruta final; contenido de marca, catálogo, precios y operación; dominio; moneda/impuestos; campos mínimos de contacto; política de fotos, retención y consentimiento; límites de upload; popularidad verificable; rutas exactas; persistencia de carrito; estados y auth/roles admin; almacenamiento productivo, despliegue, backups, seguridad operacional y obligaciones legales.