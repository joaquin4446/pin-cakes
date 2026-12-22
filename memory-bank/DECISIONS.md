# Etapa 5A — backend mínimo

- Adoptar Python 3.13 para el scaffold, con entorno local `.venv`, FastAPI, Pydantic Settings y Pytest/httpx para pruebas.
- Mantener FastAPI modular pero pequeño (`app/api/routes`, `app/schemas`, `app/core`); el endpoint implementado es solo `GET /api/health` y no señala disponibilidad de dependencias externas.
- Configurar CORS mediante una lista explícita por entorno, sin wildcard ni credenciales; documentar OpenAPI/Swagger/ReDoc y permitir desactivarlos por configuración.
- No instalar PyMongo ni conectar servicios en 5A. Para una etapa futura, elegir como primera opción a evaluar la API asíncrona oficial PyMongo `AsyncMongoClient`; comprobar capacidades/compatibilidad requeridas (incluido GridFS) antes de implementar. No adoptar Motor por defecto.
- Mantener frontend separado: no integrar API ni alterar el carrito temporal.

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

## Decisiones de implementación — Etapa 2

| Decisión | Motivo / condición |
|---|---|
| Scaffold frontend en JavaScript, React 19, Next.js 16 App Router y `src/` | Sigue el stack aprobado; sin TypeScript ni repositorio Git anidado. |
| Tailwind CSS 4.3.5 mediante `@tailwindcss/postcss` y PostCSS 8.5.35 | Dependencias locales; la hoja global importa `tailwindcss`; sin CDN. |
| Scripts `dev` y `build` ejecutan Next con `--webpack` | La documentación actual diferencia `@tailwindcss/turbopack` para Turbopack y PostCSS para Webpack/Rspack. Mantiene PostCSS como se aprobó, evitando loaders paralelos. |
| Landing inicial no indexable (`robots: noindex, nofollow`) | Página únicamente provisional, no contenido comercial completo. Revisar al lanzar páginas públicas aprobadas. |
| Logo preservado byte por byte en `frontend/public/brand/` | SHA-256 coincide con el activo oficial en `docs/assets/logo/`. |

## Decisiones de implementación — Etapa 3A

| Decisión | Motivo / condición |
|---|---|
| Landing compuesta por Server Components reutilizables en `src/components/` | Contenido estático sin estado de cliente; evita enviar JavaScript innecesario. |
| Menú móvil nativo con `<details>/<summary>` | Revela navegación con semántica/teclado nativos y no requiere hook ni `use client`. |
| Tres espacios de categoría etiquetados como próximamente, sin asignar nombres comerciales | No existen categorías confirmadas en especificaciones; placeholders visuales fáciles de reemplazar por datos aprobados. |
| CTA y contacto limitados a navegación por anchors y aviso de datos pendientes | No hay canales ni rutas comerciales confirmados; no inventar enlaces ni simular envío. |
| Se conserva `noindex, nofollow` | Contenido de negocio y condiciones de lanzamiento aún en desarrollo; no hay dominio confirmado. |
| El recorrido de solicitud es informativo e indica que el sistema futuro aún no recibe ni guarda pedidos | Evita falsa expectativa de persistencia sin backend. |

## Decisiones de implementación — Etapa 3B

| Decisión | Motivo / condición |
|---|---|
| Catálogo en `/productos` con controles de cliente mínimos y datos/consulta renderizados en Server Components | El servidor puede producir el estado inicial rastreable; la UI solo hidrata búsqueda, categoría y orden, sin servicio ni estado global. |
| Estado de filtros reflejado en `searchParams` (`categoria`, `buscar`, `orden`) mediante App Router | Permite compartir/restaurar filtros con historial de URL; valores desconocidos se normalizan a defaults. Se omiten defaults al actualizar. |
| Datos en `src/data/demo-catalog.js`, separados de `src/lib/catalog.js` y UI | Marca explícitamente el límite demo y hace que filtrado/ordenamiento sea puro y reemplazable por adaptador/API futura. |
| Mostrar nombres/importes/estado sintéticos solo junto a aviso destacado de que no son ofertas | No existe catálogo confirmado. Fechas y popularidad también son valores de prueba, no métricas/ventas comerciales. |
| Precios demo modelados como entero en unidad menor y moneda `MXN`; cotización como `null` | Sigue conceptualmente el contrato Product y evita float. `MXN` y montos son ficticios, no confirmación de moneda ni precio de negocio. |
| Búsqueda normalizada sin tildes, case ni espacios repetidos; orden numérico/fecha con desempate por ID y sin mutar entrada | Resultado predecible en datos demo, estable para pruebas y compatible con requerimientos. |
| Suite `node --test` para las funciones puras; no se agrega framework de pruebas | Cobertura suficiente para funciones de datos sin costo de dependencia. |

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
