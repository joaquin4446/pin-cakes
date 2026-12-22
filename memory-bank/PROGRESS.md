# Progreso

## Etapa actual: 3B — catálogo demostrativo
Estado: implementación frontend finalizada y validada; publicación pendiente de commit/push. Al iniciar, rama `main` limpia; SHA local y remoto `28617571b02ba2b97cc64677674b99fd0f048751`, repositorio `joaquin4446/pin-cakes`.

## Etapas completadas
- Etapa 1 — inicialización y documentación: commit `12ba8aeabba3c5e24c7cbd2d03f4813691ed1ee7`.
- Etapa 1B — arquitectura, autenticación y roles documentados: commit `0b42ca5c5e71beb91efaf1cce8ee6b97ab4dc795`.
- Etapa 2 — frontend base Next.js, React/JavaScript, Tailwind local/PostCSS y landing provisional: commit `104f6a3`, publicado como `origin/main` al comenzar 3A.
- Etapa 3A — landing comercial responsive: commit `28617571b02ba2b97cc64677674b99fd0f048751`, publicado en `origin/main`.

## Implementado en Etapa 2
- Next.js `16.5.3`, React/React DOM `19.3.1`, JavaScript/JSX, App Router en `src/`, ESLint y npm.
- Tailwind CSS y `@tailwindcss/postcss` `4.3.5`, PostCSS `8.5.35`, con plugin PostCSS local y `@import "tailwindcss"`.
- Webpack fijado en scripts `dev` y `build`: la documentación vigente de Next separa el loader Tailwind Turbopack del flujo PostCSS/webpack. Decisión explícita para mantener PostCSS aprobado.
- Logo original copiado a `frontend/public/brand/pincakes-logo.png`; los dos archivos tienen SHA-256 `45192DA5297C8003594A62F677D7727F10F9576A248819335CD52573DEFB48EC`.
- Landing provisional en español con logo, identidad Pin Cakes, paleta provisional, texto de tienda en desarrollo y metadata noindex; sin datos de negocio inventados.
- Sin autenticación, catálogo, carrito, pedidos, backend ni conexión de base de datos.

## Implementado en Etapa 3A
- Header sticky con logo, enlaces a secciones y menú móvil nativo `<details>/<summary>`; footer con identidad y navegación interna.
- Landing compuesta en `src/components/landing-sections.js`: `HeroSection`, `CategoriesPreview`, `AboutSection`, `WhyChooseUs`, `OrderProcess` y `ContactSection`.
- Hero con CTA a categorías y al proceso de pedidos previsto. Las tarjetas son placeholders explícitos: no se inventan categorías, productos, precios ni fotos comerciales.
- Presentación prudente del emprendimiento, enfoque de marca, proceso futuro en cinco pasos y contacto marcado como pendiente. Sin testimonios, teléfonos, correos, direcciones o redes sociales inventados.
- Se mantiene `noindex, nofollow`; metadata actualizada. Anchors y CTA apuntan a secciones existentes, sin rutas rotas.
- Tailwind local, tokens actuales, tipografía de sistema, foco visible, skip link y soporte `prefers-reduced-motion`. Sin componentes cliente ni dependencias nuevas.
- Información pendiente: categorías/productos oficiales, textos e historia definitivos, equipo, fotografías autorizadas, precios/cotización, disponibilidad, entrega, anticipación, contacto, ubicación, horarios y dominio.

## Implementado en Etapa 3B (en validación)
- Ruta `/productos` reutiliza header/footer; metadata propia en español y `noindex, nofollow` mientras se muestran datos sintéticos.
- Controles de búsqueda, categoría y orden en `CatalogControls`; desktop presenta categorías laterales y búsqueda/orden sobre resultados, móvil usa un `<details>` compacto.
- Parámetros `categoria`, `buscar` y `orden` sincronizados con URL mediante `useSearchParams`/`router.replace`; invalidaciones vuelven a `all`/`popularity`.
- Filtros y búsqueda combinados en utilidades puras `src/lib/catalog.js`; búsqueda ignora mayúsculas/tildes/espacios repetidos. Orden por popularidad demo, precio entero y novedad, con desempate ID y sin mutar la lista.
- Datos de prueba únicamente en `src/data/demo-catalog.js`, todos con `isDemo`, imagen neutra CSS, categorías estables, precio ficticio en unidades menores enteras (MXN solo como convención demo) o null para cotización. Aviso visible indica que nada son ofertas reales.
- Tarjetas con categoría, descripción, precio/estado etiquetados como demo; no hay compra, carrito, backend ni pedido.
- Búsqueda con debounce y controls sincronizados con URL; cambiar categoría/orden conserva la búsqueda ingresada.
- Pruebas `node --test`: 11 tests pasaron (filtros, búsqueda, tildes, órdenes, precio ausente, combinación, no mutación y URL inválida).

## Validaciones de Etapa 2
- `npm run lint` (en `frontend/`): completado, sin errores ni warnings.
- `npm run build` (Webpack): completado; `/` y `/_not-found` se prerenderizan estáticamente.
- `npm audit` (en `frontend/`): 0 vulnerabilidades reportadas.
- `git check-ignore frontend/node_modules frontend/.next`: ambos ignorados.
- HTTP local: página `200`, metadata/idioma/texto, PNG `200` y CSS procesado con utilidades Tailwind verificados. En navegador se confirmó logo cargado y sin desbordamiento horizontal a 390, 768 y 1440 px.

## Validaciones de Etapa 3A
- `npm run lint`: completado sin errores.
- `npm run build`: build de producción Webpack exitoso; `/` y `/_not-found` estáticos.
- `npm audit`: 0 vulnerabilidades.
- Navegador a 390, 768 y 1440 px: sin overflow; una H1, idioma español, logo y política noindex comprobados, anchors internos resueltos.
- Menú móvil y navegación a sección probados; sin errores de consola o página durante la inspección.
- Header/footer y CTAs revisados. No hay formularios, envío de pedidos ni enlaces a páginas no implementadas.

## Validación 3B y próximos pasos
- Revisión final del diff y `git diff --check`: sin errores de whitespace ni hallazgos de secretos en búsqueda heurística del código fuente.
- `npm --prefix frontend run lint`: completado sin errores ni warnings.
- `npm --prefix frontend test`: 11/11 tests aprobados.
- `npm --prefix frontend run build`: build Webpack exitoso; `/productos` dinámico y `/`, `/_not-found` estáticos.
- `npm --prefix frontend audit`: 0 vulnerabilidades.
- Navegador en `/productos` a 390/768/1440 px: sin overflow; siete tarjetas iniciales; búsqueda sin resultados; combinación búsqueda/categoría/orden, URL compartible y estado restaurado tras recarga. CTA de landing navega a `/productos`; sin errores de página/consola.
- Precios mostrados desde enteros en centavos; la tarjeta convierte a unidades principales antes de formatear. Metadata `noindex, nofollow`; aviso de datos sintéticos y ausencia de pedidos visible.
- Pendiente: crear el commit autorizado `feat: implement Pin Cakes product catalog and filters`, hacer push normal y confirmar igualdad del SHA.
- El catálogo sigue siendo demostrativo: faltan confirmar productos/precios/fotos/disponibilidad; no implementar detalle de producto, carrito, pedidos, autenticación ni backend en esta etapa.