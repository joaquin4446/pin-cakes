# Regla: pruebas y calidad

- Para cambios futuros, añadir pruebas unitarias, de endpoints y componentes según corresponda; verificar lint y build.
- Revisar consola del navegador, responsive, accesibilidad básica y seguridad; registrar alcance y resultado, no afirmar pruebas no ejecutadas.
- Probar límites y errores: entradas inválidas, persistencia fallida, tipo/tamaño de archivo y asociación con pedidos.
- Para auth/RBAC, probar acceso cruzado a pedidos ajenos, inactividad/cuenta deshabilitada, transiciones no autorizadas, CSRF cuando corresponda y recuperación/verificación sin filtrar existencia de cuentas.
- En documentación solamente, comprobar enlaces/rutas declarados y `git diff --check`; no instalar paquetes para aparentar validación.