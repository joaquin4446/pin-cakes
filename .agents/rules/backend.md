# Regla: backend

- Usar Python, FastAPI, Pydantic y REST, con routers, schemas, servicios y acceso a datos solo donde separen responsabilidades reales.
- Validar entradas y archivos en el servidor; errores previsibles con respuestas seguras, sin stack traces ni datos privados.
- El backend verifica identidad, rol y pertenencia del recurso en cada operación protegida; no confiar en rutas ocultas ni IDs aportados por el cliente. Roles: `CUSTOMER`, `EMPLOYEE`, `ADMIN`.
- Mantener historial de cambios de estado y mensajes de pedido; no permitir que mensajes cambien pedidos confirmados.
- Contraseñas solo con hashing seguro (Argon2 recomendado); secretos por entorno; no exponer tokens sensibles al navegador ni registrar credenciales/PII.
- No conectar servicios, definir endpoints ejecutables ni instalar dependencias sin autorización de etapa.
- Probar los contratos y errores relevantes; no confirmar un pedido si falla su persistencia o asociación obligatoria de archivos.