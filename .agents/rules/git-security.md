# Regla: Git y seguridad

- Nunca versionar secretos, `.env`, dumps, datos personales, pedidos reales ni archivos privados de clientes. No hacer push ni configurar remotos sin autorización expresa.
- Antes de commit: revisar `git status`, diff completo, `git diff --check` y buscar patrones de secretos; confirmar que los activos versionados son autorizados.
- Mantener el logo oficial y futuras imágenes públicas del catálogo versionables; excluir únicamente ubicaciones/formatos de archivos privados y temporales, no una carpeta genérica de activos.
- Nunca añadir datos reales de clientes a fixtures ni repositorio; evitar registros que expongan credenciales, direcciones, mensajes o contenido de imágenes.
- Usar commits pequeños con mensaje descriptivo; no afirmar revisión de secretos como infalible.