# Frontend Spec

## Stack y estilos
Frontend previsto: JavaScript, React, Next.js App Router y JSX; diseño responsive, SEO y metadatos en español. Tailwind CSS se instalará localmente mediante npm y se configurará con PostCSS, preparado para builds de producción; no usar Play CDN, CDN externo ni script de navegador.

En el scaffold futuro, verificar versiones estables compatibles de Next.js, `tailwindcss`, `@tailwindcss/postcss` y `postcss` en sus fuentes oficiales antes de instalarlas. Configuración conceptual: plugin `@tailwindcss/postcss` en `postcss.config.mjs`; `@import "tailwindcss";` en `app/globals.css`; importación de `./globals.css` desde el layout raíz App Router. Mantener hoja global para Tailwind y reglas realmente globales. No instalar ahora.

Referencias oficiales consultadas para el diseño: [guía Tailwind + Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs) y [CSS en Next.js App Router](https://nextjs.org/docs/app/getting-started/css). La documentación Tailwind consultada muestra v4.3; no se fija versión de paquetes en Etapa 1B. Confirmar versiones estables compatibles entre sí y el bundler de Next.js seleccionado antes del scaffold, ya que la guía Next documenta distintas integraciones según bundler.

## Rutas conceptuales (no crear carpetas de páginas todavía)
Rutas públicas:
- `/` landing.
- `/productos` catálogo.
- `/productos/[slug]` detalle.
- `/nosotros`, `/contacto`, `/carrito`.

Autenticación:
- `/registro`, `/iniciar-sesion`, `/recuperar-contrasena`.

Cliente autenticado:
- `/mi-cuenta`, `/mi-cuenta/perfil`, `/mi-cuenta/pedidos`, `/mi-cuenta/pedidos/[id]`.

Empleado:
- `/empleado`, `/empleado/pedidos`, `/empleado/pedidos/[id]`.

Administrador:
- `/admin`, `/admin/pedidos`, `/admin/productos`, `/admin/usuarios`.

La organización física posterior puede usar route groups de Next.js App Router (por ejemplo, grupos públicos y protegidos sin afectar URL) cuando el scaffold sea autorizado. Guards de UI y redirects mejoran experiencia; backend decide permisos. Las rutas protegidas requieren contexto autenticado y comprobación del rol, y cada recurso vuelve a verificarse en API.

## Identidad visual y tokens
El logo original está preservado en `docs/assets/logo/pincakes-logo.png` y es referencia visual, sin edición. La paleta provisional documentada (rosa base `#F7CDE2`, rosa pastel `#F9B3B1`, rosa intenso `#E69594`, crema `#FEF4F1`, texto `#6D4051`) debe contrastarse con el logo y aprobarse; no afirmar que se extrajo automáticamente del archivo. En la futura hoja global se definirán variables CSS/tokens semánticos (por ejemplo, fondo, superficie, texto, marca, acento, borde, foco y estados) para que los componentes no codifiquen colores dispersos. Verificar contraste WCAG aplicable.

## Presentación, sesión y estado
Componentes sugeridos: navegación pública, landing/catálogo, controles, resumen de carrito, formularios y áreas de cuenta/operación. Son conceptos, no archivos actuales. Un cliente HTTP centralizado usa URL pública no secreta configurada por entorno; secretos nunca llegan al navegador. No guardar tokens de sesión sensibles en `localStorage`. Para la arquitectura propuesta con cookie HttpOnly, la UI obtiene el usuario/sesión desde backend mediante flujo protegido; no decide autorización.

Estados de carga, vacío, error y sesión expirada deben comunicarse. El carrito no es persistencia de pedidos. Mensajería inicial por solicitudes HTTP y actualización de pantalla, no chat en tiempo real. Las imágenes privadas solo se solicitan vía backend autorizado.

### Implementación demostrativa temporal (Etapa 4B)
La ruta `/carrito` implementa exclusivamente una vista previa cliente no persistente. `CartProvider` mantiene líneas en Context en memoria; cada adición tiene ID propio y conserva cantidad, indicaciones y referencias `File`, sin combinar personalizaciones ni usar storage, cookies o API. Al recargar, el carrito se pierde. Las previews `blob:` se crean y limpian localmente en la vista.

La cantidad se limita a 1–20. Solo se pueden añadir productos de demo disponibles o sujetos a cotización; los no disponibles se rechazan. El subtotal suma únicamente precios demo numéricos en unidades menores y excluye líneas por cotizar, mostradas como “Precio por confirmar”. La interfaz ofrece vacío, ajuste de cantidad, eliminación individual y vaciado con confirmación; no ofrece edición de texto/imágenes, checkout, envío ni creación de pedido. No usar esta implementación como contrato comercial ni sustituir persistencia de servidor.

### Autenticación cliente (Etapa 6C)
El frontend usa Client Components para llamar directamente a FastAPI desde el navegador. La URL se configura con `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL`; el origen de frontend y backend debe coincidir con la lista CORS explícita. El navegador administra la cookie HttpOnly de sesión con `credentials: "include"`; la aplicación no la lee, no crea BFF ni sesión Next/JWT y no guarda contraseña, identidad, token de sesión o CSRF en Web Storage. El token CSRF queda en memoria React y acompaña logout mediante `X-CSRF-Token`.

El estado inicial consulta `/api/auth/me`; 401 representa anónimo. Fallos de transporte/503 mantienen la sesión como indeterminada, no como anónima. La recarga vuelve a validar cookie con backend. Registro crea una cuenta CUSTOMER sin autenticarla y el cliente inicia sesión explícitamente después. El menú adapta enlaces según estado, pero ocultarlos no autoriza recursos: FastAPI debe validar usuario, rol y propiedad en toda operación. En Etapa 6D.2, `/mi-cuenta` permite a CUSTOMER consultar/registrar/editar/quitar solo su teléfono mediante `GET/PATCH /api/customers/me/profile`. La identidad y CSRF viven en memoria React; cookie HttpOnly incluida en solicitudes y CSRF solo en header al guardar. No se implementan edición de otros datos, recuperación/verificación de correo, pedidos, pagos o administración. Las rutas de auth/cuenta son noindex.

## Accesibilidad y SEO
Semántica HTML, `lang="es"`, etiquetas, jerarquía de encabezados, foco visible, teclado, contraste, alt útil, estados anunciables y responsive. Metadata por página; no inventar dominio/canonical, favicon derivado sin permiso ni contenido indexable privado. Paneles, perfiles, pedidos y recuperación no deben indexarse como contenido público.

## Solicitudes de pedido (diseño 7A/7B; laboratorio aislado 7C.2)
El carrito actual continúa como Context volátil en memoria, con snapshot de catálogo, personalización y `File` local. No se persiste al recargar ni se envía. No convertir “Añadir al carrito temporal” en checkout sin autorización de etapa. Los límites actuales de cantidad/texto/archivos son de demostración; el servidor futuro deberá validar sus límites propios.

La UI real de pedidos y las rutas `/mi-cuenta/pedidos` y `/mi-cuenta/pedidos/[id]` siguen sin implementarse. El laboratorio aislado `/laboratorio/solicitudes` de 7C.2 sí existe, únicamente para fixtures y solicitudes sintéticas contra el API TEST; no usa el carrito ni habilita flujo comercial. Requiere el launcher separado `npm run dev:test-lab`, flags explícitos y un backend configurado y verificado independientemente para entorno `test` y Mongo local `_test`. El launcher solo valida sus propios flags/URLs loopback y arranca Next en `127.0.0.1`; no comprueba el destino Mongo real ni inicia FastAPI/Mongo.

El laboratorio envía el marcador `X-PinCakes-Test-Session: true` en autenticación y el backend utiliza la cookie distinta `pin_cakes_test_session`; nunca seleccionar la sesión TEST solo por el estado visual del frontend. Los controles backend de entorno, gate, peer HTTP, Origin y CSRF continúan siendo autoridad. La respuesta `RECEIVED` del laboratorio indica persistencia de una muestra sintética, no recepción comercial ni aceptación.

Las pruebas automatizadas actuales pasan (45 frontend; 106 backend), además de lint, build y auditoría npm high sin vulnerabilidades, Ruff y pip check. No se completaron en esta continuación integración HTTP/Mongo, E2E navegador, A↔B visual, responsive 390/768/1440 ni accesibilidad. El preflight encontró configuración development con base `pin_cakes_catalog_demo`, por lo que no se inició conexión/escritura ni se considera validado el laboratorio de extremo a extremo. No conectarse hasta verificar target aislado `_test`.

El adaptador futuro traduce `productId` a `product_id`, conserva `quantity` y mapea `specialInstructions` a la personalización aprobada; no envía `itemId` ni confía en `cartProduct`. Los `referenceFiles` actuales son objetos `File` locales y quedan excluidos: la UI debe advertir que no se adjuntarán ni enviarán, sin ocultar la omisión. Límites UI actuales siguen siendo demo, no contrato server-side.

El único estado del MVP es `RECEIVED`; revisión, cotización, aceptación, preparación, listo, entregado y cancelado son posibles extensiones no incluidas ni aprobadas. Mensajes/acciones de empleados, cancelación, carga de imagen, notificaciones y pantallas operativas quedan fuera. Cuenta requerida, correo verificado, catálogo comercial, campos, contenido, retención y límites esperan aprobación. El contrato y gates están en [`ORDER_SPEC.md`](ORDER_SPEC.md) y [`ORDER_MVP_DECISIONS.md`](ORDER_MVP_DECISIONS.md).

## Aceptación y pendientes
Solo construir rutas/pantallas tras autorización. Antes de implementar confirmar contenido, políticas de indexación, dominio, tokens definitivos/contraste, flujo de sesión, comportamiento del carrito, accesibilidad y datos comerciales. No instalar dependencias en esta etapa documental.
