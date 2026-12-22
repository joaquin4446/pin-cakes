# Progreso

## Etapa actual: 1B — actualización documental de arquitectura, autenticación y roles
Estado: en curso hasta validar el diff y crear commit local. Rama de trabajo prevista: `main`; no hay remoto.

## Etapa 1 — inicialización y documentación
Completada en commit `12ba8aeabba3c5e24c7cbd2d03f4813691ed1ee7`. Se inicializó Git local y se crearon estructura mínima, reglas y especificaciones conceptuales. No se creó aplicación ejecutable ni se instalaron dependencias.

## Verificado al inicio de Etapa 1B
- Directorio `C:\Users\joaqu\Desktop\Proyectos\Pin-cakes`, rama `main`, árbol limpio.
- Último commit: `12ba8aeabba3c5e24c7cbd2d03f4813691ed1ee7`.
- Sin remotos configurados.
- Logo `docs/assets/logo/pincakes-logo.png` existe y conserva SHA-256 `45192DA5297C8003594A62F677D7727F10F9576A248819335CD52573DEFB48EC`.

## Cambios documentales Etapa 1B
Actualizar Tailwind a npm + PostCSS local; agregar roles CUSTOMER/EMPLOYEE/ADMIN, registro solo cliente, sesión segura propuesta, RBAC/propiedad, pedidos con estados e historial, mensajes, asignaciones, rutas y contratos API conceptuales; proteger datos y ampliar roadmap. Todo sigue sin implementación.

## Etapas aprobadas en roadmap
1. Inicialización y documentación — completada.
1B. Actualización de arquitectura y usuarios — actual.
2. Frontend base Next.js y Tailwind.
3. Landing y catálogo.
4. Carrito y personalización.
5. Backend FastAPI y MongoDB.
6. Persistencia de pedidos e imágenes.
7. Autenticación, registro y perfiles.
8. Paneles de cliente, empleado y administrador.
9. Integración integral.
10. Auditoría y entrega.

Dependencias: 2 prepara aplicación y estilos; 3 construye presentación pública sobre datos aprobados; 4 concreta contrato/flujo de solicitud; 5 prepara API y persistencia; 6 depende de pedidos e infraestructura de archivos; 7 depende de backend/almacenamiento de sesiones y decisiones de seguridad; 8 depende de autenticación, RBAC y modelos/operaciones; 9 integra componentes previamente probados; 10 requiere decisiones de privacidad y operación. Son orden de planificación, no autorización automática ni compromiso de alcance detallado.

## No hecho
No hay pantallas, endpoints, paquete instalado, autenticación real, modelos ejecutables, conexión MongoDB/GridFS ni datos reales de clientes. No crear remoto ni hacer push.
