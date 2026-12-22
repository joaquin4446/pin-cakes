# Frontend Spec

## Stack y restricciones
JavaScript, React, Next.js App Router y JSX; componentes reutilizables, diseño responsive, SEO y metadatos. Tailwind CSS exclusivamente por Play CDN durante la fase de práctica, URL actual indicada por la documentación oficial: `https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4`. Es herramienta de desarrollo y no está prevista para producción. No instalar/configurar en Etapa 1.

## Rutas conceptuales (no implementadas)
- `/`: landing y navegación principal.
- `/catalogo`: listado, filtros, búsqueda y orden.
- `/catalogo/[slug]`: ficha opcional por producto, sujeto a decisión de alcance.
- `/carrito`: resumen y edición de selección.
- `/pedido`: captura y confirmación de solicitud (puede ser un flujo dentro de carrito; decidir antes de construir).
- Futuro `/admin/...`: reservado, protegido, fuera del MVP inicial.

Los slugs son conceptuales; acordar nombres finales y URL pública antes de publicar.

## Presentación y estado
Componentes sugeridos cuando se implemente: `SiteHeader`, `SiteFooter`, `Hero`, `CategoryList`, `ProductCard`, `ProductGrid`, controles de filtro/orden/búsqueda, resumen de carrito y formulario. Son conceptos, no archivos que deban crearse ahora. Lógica de carrito aislada de la presentación; almacenamiento local solo si se decide y nunca como fuente persistente de pedidos. Cliente HTTP centralizado contra API configurada por entorno, con estados de carga, vacío y error; no exponer secretos en cliente.

## Identidad visual
Logo oficial preservado en `docs/assets/logo/pincakes-logo.png` (ver `docs/ASSETS.md`); no modificarlo. Paleta propuesta inicial, revisable: rosa base `#F7CDE2`, rosa pastel `#F9B3B1`, rosa intenso `#E69594`, crema `#FEF4F1`, texto oscuro `#6D4051`. Verificar contraste de cada combinación antes de uso.

## SEO, idioma y accesibilidad
Metadata Next.js con títulos/descripciones por página, Open Graph sin URL canónica hasta confirmar dominio, `lang="es"`, favicon derivado solo con permiso del logo, rutas legibles y sitemap/robots cuando exista dominio y contenido público definido. Semántica HTML, jerarquía de encabezados, alt útil para imágenes, controles etiquetados, foco visible, teclado completo, estados comunicados y contraste suficiente.

## Criterios de aceptación
- Presentación coherente con logo oficial aportado y colores aprobados, sin inventar activos comerciales.
- Vistas adaptables a móvil/escritorio y controles operables con teclado.
- Catálogo refleja únicamente datos confirmados y distingue precio fijo/cotización/disponibilidad.
- Metadata en español por página, sin dominio inventado; contenido público indexable decidido conscientemente.
- Manejo visible de errores de API; éxito de pedido solo después de confirmación persistente del backend.

## Pendiente
Confirmar textos, logo, contenido y dominio; estrategia de estado/carrito; rutas finales; idiomas adicionales; política indexación de catálogo; canal de contacto; objetivos de accesibilidad; variantes de Tailwind para producción.