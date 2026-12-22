# Regla: backend

- Usar Python, FastAPI, Pydantic y REST, con routers, schemas, servicios y acceso a datos solo donde separen responsabilidades reales.
- Validar entradas y archivos en el servidor; errores previsibles con respuestas seguras, sin stack traces ni datos privados.
- No conectar servicios, definir endpoints ejecutables ni instalar dependencias sin autorización de etapa.
- Probar los contratos y errores relevantes; no confirmar un pedido si falla su persistencia o asociación obligatoria de archivos.