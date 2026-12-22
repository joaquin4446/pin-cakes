# Arquitectura propuesta

```text
Frontend Next.js (React/JSX)
          | HTTP / JSON + uploads controlados
          v
Backend FastAPI (routers → schemas → servicios)
          | repositorios/acceso a datos
          v
MongoDB (catálogo, categorías, pedidos, metadatos)
          |
          +-- GridFS (referencias privadas en desarrollo local)
```

Next.js presenta landing, catálogo, carrito y solicitud; componentes reusables y lógica de carrito desacoplada de UI. Cliente API centralizado comunica con REST sin secretos en navegador. FastAPI valida contratos Pydantic; routers manejan HTTP, servicios aplican reglas de negocio y coordinan persistencia/archivos; capa de acceso a datos queda simple y no se añade si no aporta. Errores seguros y coherentes.

GridFS almacena bytes por separado del documento de pedido, con IDs persistentes y metadata. Pedido se confirma solo si el pedido y las asociaciones requeridas quedan guardados; diseñar compensación y limpieza de huérfanos. Alternativa productiva pendiente: almacenamiento privado de objetos con URLs firmadas cortas o servicio administrado.

Rutas y modelos conceptuales están en `specs/FRONTEND_SPEC.md`, `specs/BACKEND_SPEC.md` y `specs/DATA_MODEL.md`. Nada de esto está implementado. No hay autenticación/admin ni endpoint en esta etapa.