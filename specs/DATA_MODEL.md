# Contratos conceptuales de datos

Estos contratos describen intención; no son schemas ejecutables ni migraciones. Identificadores y fechas se serializarán en la API de forma consistente (por acordar; ISO 8601 UTC recomendado).

## Product
- `id`: identificador persistente.
- `name`, `description`: texto validado; contenido comercial confirmado.
- `category_id`: referencia a Category.
- `pricing`: unión discriminada: `{type: "fixed", amount_minor: integer, currency: ISO-4217}` o `{type: "quote"}`. En dinero, unidades menores enteras con moneda explícita; si se necesita fracción no representable por unidad menor, usar Decimal exacto con escala/reglas definidas. No usar float binario.
- `image_refs`: lista de IDs/rutas de activos públicos autorizados, no contenido base64.
- `availability`: estado controlado a definir.
- `created_at`: fecha/hora.
- `popularity`: opcional; solo valor o señal derivada de una métrica real documentada, con actualización/ventana definida. No asumir contador.

## Category
- `id`, `name`, `slug` único, `active` booleano.

## Order
- `id`: identificador público no secuencial/unguessable recomendado, distinto del ID interno si se requiere.
- `created_at`.
- `customer`: datos mínimos necesarios, campos por decidir (p. ej. nombre y un medio de contacto; confirmar minimización y privacidad). Sin datos de ejemplo reales.
- `items[]`: `product_id`, referencia/nombre y precio acordado como snapshot cuando aplique, `quantity` entero positivo, `custom_options` validadas y comentario por producto opcional.
- `special_comments`: comentario de pedido opcional.
- `reference_image_ids[]`: identificadores persistentes de OrderReferenceImage.
- `status`: estado inicial `received`; estados posteriores y transiciones pendientes.
- `amounts`: opcional y explícito; totales/moneda solo si existe precio conocido y regla de cálculo; cotización no se convierte en total inventado. Sin pago electrónico en MVP.
- `requested_delivery_at`: opcional, si corresponde; zona horaria y viabilidad se validan.

## OrderReferenceImage
- `id`: ID del objeto GridFS o proveedor elegido.
- `order_id`: asociación persistente.
- `original_filename`: opcional, sanitizado y solo si se necesita; preferible conservar nombre visible mínimo y nunca usarlo como ruta.
- `media_type`: tipo verificado (JPG/PNG/WebP).
- `size_bytes`: entero comprobado.
- `storage_ref`: referencia interna persistente, no URL pública.
- `uploaded_at`.
- No almacenar base64 ni bytes en el documento Order. Metadata no incluye contenido ni información personal innecesaria.

## Integridad y seguridad
Validar referencias y cantidades; índice único para slug y claves de consulta justificadas. Crear/confirmar Order y asociar referencias como operación coordinada con compensación ante fallo. Archivos privados por defecto, cuota/límites configurables, acceso administrativo futuro autenticado y limpieza de huérfanos. Definir retención/eliminación y auditoría sin PII.

## Pendientes
Moneda, redondeo, campos exactos de contacto, snapshots de precio/impuestos/descuentos, opciones permitidas por producto, estados/transiciones, estrategia ID, índices, zona horaria, retención, método real de popularidad, límites de cargas y decisión GridFS vs. object storage productivo.