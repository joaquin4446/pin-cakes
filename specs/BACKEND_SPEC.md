# Backend Spec

## Stack y rol
Python, FastAPI, Pydantic, API REST y MongoDB. Recibe consultas de catálogo y solicitudes, valida reglas y persiste pedidos; GridFS es la opción inicial para almacenar referencias fotográficas privadas durante desarrollo local. No hay conexión ni endpoints implementados.

## Routers conceptuales
- `products`: listar/consultar productos públicos con filtros, búsqueda y orden permitidos.
- `categories`: categorías activas.
- `orders`: validar y recibir solicitud; devolver identificador y estado inicial solo cuando persistencia y archivos obligatorios estén resueltos.
- Futuro `admin`: operaciones de pedido y catálogo protegidas por autenticación/autorización; no publicar antes de diseñar seguridad.

## Organización lógica mínima
Routers HTTP → schemas Pydantic para validación/serialización → servicios de negocio para reglas de pedido y consistencia de archivos → repositorios/acceso a MongoDB. Un servicio de archivos encapsula GridFS y metadatos. Cliente API del frontend maneja transporte; no duplicar reglas de negocio en UI. Añadir capas solo si necesidades reales lo justifican.

## Archivos de referencia
Aceptar JPG, PNG y WebP inicialmente; límites máximos de cantidad y tamaño configurables, aún por definir. Validar extensión declarada, MIME y firma/contenido real mediante decodificador seguro en servidor; no confiar en navegador, nombre ni `Content-Type`. Generar nombres internos aleatorios; guardar metadata mínima, asociar cada archivo al pedido. Privados por defecto, servir solo mediante autorización o flujo controlado. Aplicar límites de petición, timeouts y protección frente a archivos malformados; evaluar antivirus/reescritura de imagen según riesgo y recursos.

Escritura de archivos + pedido debe tener estrategia de consistencia: almacenar temporalmente, validar, persistir, asociar y confirmar; si falla, compensar eliminando objetos temporales y registrar resultado técnico sin contenido personal. Diseñar reconciliación de huérfanos como salvaguarda. Si falla persistencia/asociación obligatoria, devolver error y no confirmar éxito. Nunca registrar datos de contacto, contenido, nombre original sensible ni bytes del archivo.

## GridFS y alternativas
GridFS divide archivos grandes en chunks dentro de MongoDB y permite conservar metadatos/ID referenciable; útil para desarrollo local integrado con pedido. No hace automáticamente públicos, seguros ni transaccionales los archivos. Revisar límites, backups, controles de acceso y capacidad. Producción: evaluar object storage privado (p. ej. almacenamiento compatible con S3 o servicio equivalente) con URLs firmadas de corta duración, o almacenamiento administrado de imágenes; decidir según despliegue, coste, privacidad, residencia, retención y backups. Nunca cambiar a URLs públicas por defecto.

## Errores y privacidad
Respuestas HTTP coherentes para validación, ausencia de recursos, conflictos y fallos temporales; detalle público mínimo y trazas internas sin PII/secrets. Limitar tamaño/cantidad, rate limiting según exposición, CORS por orígenes conocidos, configuración externa de secretos, controles de acceso, retención y eliminación de datos por definir. No aceptar administración anónima.

## Criterios de aceptación futuros
- Pydantic rechaza entradas fuera del contrato; precios usan unidades menores enteras y moneda o decimal exacto, nunca float.
- Operaciones de pedido devuelven ID y estado de recepción solo tras persistir datos y asociaciones exigidas.
- Tipos/tamaño/firmas de imágenes se comprueban en servidor; nombres internos seguros, asociación verificable y acceso privado.
- Fallos compensan archivos o quedan registrados para limpieza/reconciliación sin filtrar PII.
- Pruebas cubren éxito, validación, fallos Mongo/GridFS y asociaciones.

## Pendiente
Versiones compatibles, entorno de despliegue, autenticación/roles, contratos HTTP detallados, moneda/precisión, campos de contacto y consentimiento, límites de upload, política de retención, copias de seguridad, proveedor productivo, CORS, rate limit, observabilidad y requisitos regulatorios.