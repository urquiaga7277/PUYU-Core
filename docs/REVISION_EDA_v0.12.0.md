# PUYU v0.12.0-dev — revisión educativa EDA

Base: ZIP v0.11.0-dev proporcionado por el usuario. Cambios activos en eda.js, lab.css e index.html. Se excluyeron perfiles temporales de Chromium del paquete.

- Orientación contextual en las doce pestañas; diagnóstico y accesos directos en Vista general.
- Gráfico de calidad con colores explícitos; faltantes e inválidos separados; candidatos de códigos de ausencia visibles sin confirmación automática.
- Preferencia por variables de interés frente a componentes temporales con nombres reconocibles; no es una inferencia universal del papel científico de una columna.
- Explicaciones de correlación, controles de distribución contextuales, opciones temporales avanzadas plegables, mensajes de duplicados y comparación.
- Ajustes de legibilidad, tablas y navegación. Se conserva el motor estadístico existente y el archivo original.

Validación: node --check eda.js, tests/eda-math-test.js y tests/core-test.js satisfactorios. Chromium bloqueó la navegación local y HTTP loopback con ERR_BLOCKED_BY_ADMINISTRATOR; no se verificó la interfaz en navegador. No se certifica el cierre EDA. Pendientes: prueba visual Windows, revisión científica integral de clasificación y roles, trazabilidad de todas las transformaciones, y funcionalidades avanzadas de otros módulos. No se cambió la adquisición ni se verificó SENAMHI en vivo.
