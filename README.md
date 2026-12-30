# Pin Cakes — Cakes & Desserts

Proyecto personal de AI Engineering para planificar y construir, por etapas, una experiencia web de repostería y postres personalizados. El logo encontrado en el workspace se conserva sin modificaciones en `docs/assets/logo/pincakes-logo.png`.

## Objetivos conceptuales
- Presentación de marca y catálogo responsive, sin inventar contenido comercial.
- Solicitudes personalizadas y referencias de imagen privadas, sin pagos en línea durante el MVP.
- Cuentas CUSTOMER para perfil y seguimiento de pedidos; panel EMPLOYEE para operaciones autorizadas y ADMIN para gestión del negocio.
- Autenticación y autorización verificadas por FastAPI en cada operación; el frontend no es frontera de seguridad.

## Tecnologías
- Frontend implementado: JavaScript, React 19, Next.js 16 App Router, JSX y Tailwind CSS 4 instalado localmente con npm y configurado con PostCSS. Sin Play CDN ni scripts externos. Véase [`frontend/README.md`](frontend/README.md) para comandos, versiones, arquitectura y decisión del bundler.
- Backend: Python 3.13, FastAPI, Pydantic y REST; la API usa PyMongo Async (`AsyncMongoClient`).
- Datos: MongoDB almacena categorías/productos sintéticos, sesiones y perfiles básicos persistentes de clientes. Etapa 8E.1 añade GridFS privado solo para la foto primaria administrativa de productos aprobados; no está publicado ni se usa para fotos de clientes.

La aplicación actual contiene una landing responsive, catálogo demostrativo, fichas por slug, carrito temporal frontend y los flujos básicos de autenticación cliente (`/registro`, `/iniciar-sesion`, `/mi-cuenta`). En Etapa 5C el catálogo consulta server-side FastAPI; configura `PINCAKES_API_BASE_URL` en el entorno privado de Next.js. Para autenticación, el navegador consulta FastAPI directamente mediante `NEXT_PUBLIC_PINCAKES_AUTH_API_BASE_URL` (default `http://localhost:8000`); copia `frontend/.env.example` a `.env.local` y permite CORS solo para el origen exacto `http://localhost:3000`. FastAPI sigue siendo la autoridad de identidad/sesión y gestiona la cookie HttpOnly; el frontend no guarda credenciales, tokens ni cookie en storage. El estado React y CSRF son volátiles y tras recargar se consulta `/api/auth/me`. Registro crea solo CUSTOMER y requiere login posterior. En 6D.1/6D.2 el cliente consulta y gestiona únicamente su teléfono de contacto en `/mi-cuenta`; la cuenta no crea pedidos ni habilita otras operaciones de backend.

Etapa 8A incorpora API y dashboard de catálogo para ADMIN en `/admin/catalogo`. Productos y categorías demo siguen siendo de solo lectura; 8A.3 añade borradores privados en `catalog_product_drafts` y 8A.4 permite editarlos sin publicarlos ni escribir en `products`. Crear/listar/editar borradores requiere ADMIN y un gate local apagado por defecto, además de configuración no productiva y Mongo loopback permitido. La gestión de cuentas ADMIN sigue fuera de alcance.

Etapa 8C.3 estructura el inventario inicial aprobado como categorías, subcategorías y productos privados `draft`, visible en la pestaña «Estructura privada» de `/admin/catalogo`. En 8C.4 se importaron y verificaron en MongoDB local 3 categorías, 2 subcategorías y 18 productos en `pin_cakes_catalog_8c3_test`; la verificación visual autenticada pendiente entonces se completó en 8C.5 con un ADMIN sintético temporal: el árbol, alias, opciones y etiquetas privadas coincidieron con lo esperado. Tras la sesión se limpió esa cuenta y sus sesiones; la comprobación final mantuvo 3/2/18 documentos privados y cero documentos públicos en `products`/`categories`. 8C.5 no reimportó ni modificó el catálogo, no publicó contenido y mantuvo apagada la API de pedidos TEST. 8D.1 añadió descripciones editoriales preliminares privadas y 8D.2 reorganizó esa sección como bandeja con avance, filtros y un editor enfocado. 8D.2 pasó checks automatizados y se verificó en navegador autenticado el guardado privado, persistencia tras recarga y filtros combinados; su commit `ead8543b45162d23f02e4811327d8a7868fc7a00` se integró posteriormente a `main` por fast-forward y se confirmó en `origin/main`. 8D.2.1 endurece la integridad del conteo de los 18 `source_id` aprobados (faltantes/duplicados visibles, manuales excluidos), la búsqueda sin acentos, la conservación de cambios locales al cambiar filtros/producto y el guardado sin PATCH redundante. Esta continuación solo cambia frontend, pruebas y documentación; no repite validaciones históricas de Mongo, no modifica el manifiesto ni colecciones públicas. Los pedidos TEST permanecieron apagados. El manifiesto autorizado está en `specs/PIN_CAKES_CATALOG_V1.json`; importador dry-run por defecto y `--apply` acotado a entorno `test`, Mongo loopback y API de pedidos TEST apagada. Ver evidencia y workflow aislado en `backend/README.md`.

Etapa 8E.1 añade foto primaria privada para productos aprobados mediante GridFS; 8E.2 separa selección local de guardado explícito y exige el draft aprobado real. La suite automatizada de 8E.2 pasó (backend 193, frontend 87, Ruff, pip check, lint y build), pero su primer pase manual no completó autenticación. La verificación separada 8E.2.1 completó después el flujo E2E autenticado en navegador —guardar, reemplazar, recuperar tras recarga y borrar— con ADMIN sintético, Mongo local y pedidos TEST deshabilitados. La evidencia y la limpieza selectiva se detallan en [`backend/README.md`](backend/README.md) y [`memory-bank/PROGRESS.md`](memory-bank/PROGRESS.md); esta verificación no es una suite automatizada ni integra su rama a `main`.

Etapa 8F.1 define presentaciones privadas versionadas para diez tortas redondas y Brazo gitano, con rangos de porciones explícitamente estimados; las dimensiones físicas de Brazo gitano siguen pendientes. El modelo y el importador las almacenan únicamente en borradores privados, la jerarquía ADMIN las expone en lectura y el dashboard las presenta separadas de rellenos/coberturas. Estos últimos solo se asignan a Vainilla, Chocolate y Marmoleada. No hay publicación ni venta autorizada, ni precios, variantes comerciales o pedidos reales. La definición está automatizada y cubierta por pruebas con dobles; **la persistencia y verificación visual autenticada se completaron en la validación aislada 8F.2**, descrita a continuación. El manifiesto V1 original permanece intacto; véase [`memory-bank/PROGRESS.md`](memory-bank/PROGRESS.md).

En 8F.2 se aplicó el importador contra MongoDB local `127.0.0.1:27017`, base TEST exacta `pin_cakes_catalog_8c3_test`, con la API de pedidos TEST deshabilitada. La lectura directa posterior confirmó 3 categorías, 2 subcategorías y 18 productos privados con `source_id` únicos; 11 productos tienen presentaciones (diez tortas redondas con seis tamaños/rangos cada una y Brazo gitano con Pequeño/Mediano/Grande), y los otros siete no tienen ese campo. Un dry-run posterior encontró los registros existentes y no planeó inserciones. La jerarquía autenticada respondió HTTP 200 y mostró en ADMIN los diámetros/rangos de Chocolate y los tamaños de Brazo gitano junto con el aviso de dimensiones físicas pendientes. Las colecciones públicas `categories` y `products` siguieron en cero; no se escribieron fotos (GridFS files/chunks en cero y sin punteros en los productos inspeccionados), ni precios u otros campos comerciales. Gelatina Arcoíris conservó `editorial_description_draft: null` con el campo presente. La cuenta ADMIN sintética se limpió selectivamente junto con una sesión; la sesión fue revocada por borrado del documento y la cookie de navegador que pudiera quedar no representa una sesión válida. Gate de borradores apagado en el proceso de cleanup; Uvicorn y Next iniciados para la prueba se detuvieron y Mongo local preexistente quedó activo. No se hizo logout HTTP después de la limpieza. El detalle y las limitaciones están en [`memory-bank/PROGRESS.md`](memory-bank/PROGRESS.md). Esta validación no publica contenido ni integra la rama 8F.2 a `main`.

La etapa 8F.3 añade una especificación privada y versionada para los otros siete productos: unidades en Galletas New York y Tartaleta de frutas; pesos en Pasta seca; diámetros/rangos aprobados para Quesillo y tres gelatinas. Las estimaciones de porciones solo se presentan donde existen rangos. La validación 8F.4 completó la persistencia real y la consulta desde sesión ADMIN en el entorno local TEST; evidencia y límites en `backend/README.md` y [`memory-bank/PROGRESS.md`](memory-bank/PROGRESS.md). La rama de verificación 8F.4 no se integra a `main`. No se modifican los manifiestos V1, no se añaden precios, disponibilidad comercial ni se autoriza publicación, ventas o pedidos reales. Ver `backend/README.md`, [`specs/DATA_MODEL.md`](specs/DATA_MODEL.md) y [`memory-bank/PROGRESS.md`](memory-bank/PROGRESS.md).

### Auditoría responsive privada — Etapa 8G.1

La auditoría revisó `/admin/catalogo` a 375, 390, 768 y 1280 px. En 768 px se reprodujo overflow horizontal causado por mostrar el menú ancho de escritorio desde `md`; el menú compacto se mantiene ahora hasta `lg` (`frontend/src/components/site-header.js`). Tras el ajuste no hubo overflow en los cuatro viewports. Se inspeccionaron filtros, borradores, presentaciones y panel de foto con sesión ADMIN: los 18 borradores permanecen privados y sin descripción preliminar; las presentaciones inspeccionadas coinciden con las definiciones, sin agregar opciones comerciales. La ausencia de fotos muestra el estado vacío esperado; no se cargaron imágenes. El ADMIN temporal y sus sesiones se limpiaron selectivamente y logout completó con 204. Esta rama de auditoría no se integra a `main`; la evidencia detallada está en [`memory-bank/PROGRESS.md`](memory-bank/PROGRESS.md).

## Organización
```text
.agents/rules/  reglas accionables por ámbito
backend/        FastAPI + PyMongo Async: catálogo, auth/sesiones, perfil y borradores privados (Etapas 5B–6D.1 y 8A.3)
frontend/       Next.js + Tailwind/PostCSS (Etapas 2, 3A, 3B, 5C y 8A.3)
docs/           documentación auxiliar y activos oficiales
memory-bank/    contexto, arquitectura, decisiones y progreso
specs/          requisitos y contratos conceptuales
AGENTS.md       instrucciones generales para agentes
```

## Roadmap
1. Inicialización y documentación — **completada**.
1B. Actualización de arquitectura y usuarios — **completada**.
2. Frontend base Next.js y Tailwind — **completada**.
3A. Landing comercial — **implementada**.
3B. Catálogo frontend demostrativo con búsqueda, categorías y orden — **implementado**.
4A. Detalle de producto y personalización inicial local — **completada y publicada**.
4B. Carrito temporal frontend con líneas personalizadas — **completada y publicada**.
5A. Inicialización backend Python/FastAPI/Pydantic — **completada; validada localmente**.
5B. Catálogo sintético en MongoDB y API pública de lectura — **completada y publicada**.
6A–6D.3. Registro, sesión, frontend de autenticación y perfil privado CUSTOMER — **implementados; validación de aislamiento API/Mongo de 6D.3 publicada**. La matriz UI A↔B y otras limitaciones están registradas en `memory-bank/PROGRESS.md`.
7A. Diseño funcional y arquitectura de solicitudes de pedido — **documentado; no implementado**.
7B. MVP y contrato técnico de solicitudes — **documentación cerrada; no implementado**. Véanse [`specs/ORDER_SPEC.md`](specs/ORDER_SPEC.md), [`specs/ORDER_MVP_DECISIONS.md`](specs/ORDER_MVP_DECISIONS.md) y [`specs/FRONTEND_SPEC.md`](specs/FRONTEND_SPEC.md). Las rutas son conceptuales, no existentes. Gates P0/P1 siguen pendientes; catálogo demo no se usa para pedidos reales.
7C. Solicitudes — **7C.1/7C.1.1 implementadas y publicadas; interfaz de laboratorio 7C.2 en validación parcial**. La UI usa únicamente sesiones TEST y solicitudes sintéticas; no habilita el carrito ni flujos comerciales. No se ha completado E2E con FastAPI/Mongo para esta continuación. Imágenes permanecen diferidas.
8A.1. API privada de lectura paginada de catálogo ADMIN — **integrada en `main`**. 8A.2. Dashboard de solo lectura — **implementado**. 8A.3 borradores y 8A.4 edición privada — **implementados**; gate apagado por defecto, sin publicación ni escritura en `products`. 8C.4 comprobó persistencia local y 8C.5 validó visualmente el árbol privado con sesión ADMIN temporal; cuenta y sesiones de validación eliminadas al cierre. 8D.1/8D.2 agregan edición editorial privada y bandeja para 18 productos aprobados; 8D.2 quedó integrada en `main` por fast-forward. 8D.2.1 agrega controles de integridad editorial, búsqueda tolerante a acentos, protección de cambios no guardados y evita PATCH idéntico; su publicación corresponde a su rama feature.
8. Paneles de cliente, empleado y administrador.
9. Integración integral.
10. Auditoría y entrega.

El orden refleja dependencias: el scaffold precede a páginas; las decisiones de solicitud informan contratos; pedidos/archivos preceden a seguimiento completo; autenticación y RBAC deben estar listos antes de paneles privados; integración y auditoría vienen después. El carrito 4B es una vista previa solo frontend, no constituye persistencia ni autorización para implementar etapas futuras; alcance y decisiones pendientes se revisan al comenzar cada fase.

## Colaboración
Leer `AGENTS.md`, reglas de `.agents/rules/`, `specs/` y `memory-bank/`. Confirmar datos de negocio; proteger secretos y datos de clientes. Hacer commits frecuentes, revisar diff y ejecutar pruebas aplicables antes de publicar. Configurar remoto o hacer push solo con autorización expresa y comprobación previa de identidad, destino y secretos.

El backend se ejecuta y prueba de forma independiente desde `backend/`; consultar [`backend/README.md`](backend/README.md). Estado y decisiones: `memory-bank/PROGRESS.md` y `memory-bank/DECISIONS.md`.
