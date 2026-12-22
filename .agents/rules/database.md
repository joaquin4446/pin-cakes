# Regla: datos y persistencia

- Usar MongoDB inicialmente; GridFS se propone para referencias fotográficas en desarrollo local. Mantener imágenes fuera del documento de pedido y referenciarlas por identificadores persistentes.
- Representar importes como unidades monetarias menores enteras con moneda explícita o decimal exacto validado; nunca usar coma flotante binaria para dinero.
- Definir relaciones e índices según consultas reales, y estados con vocabulario controlado; no inventar datos.
- Identidad conceptual: `User` con rol `CUSTOMER`/`EMPLOYEE`/`ADMIN`, `CustomerProfile` opcional, pedidos vinculados por `customer_id`, historial y mensajes separados solo si el volumen/consulta lo justifica; verificar propiedad en cada lectura.
- Indexar email normalizado como único; planificar índices por propietario/estado/fecha, referencias de pedido y asignación según consultas. Mantener IDs consistentes en MongoDB, FastAPI y Next.js.
- Archivos privados por defecto; prever compensación/limpieza de huérfanos y consistencia de pedido + archivos. No conectar una base en Etapa 1.