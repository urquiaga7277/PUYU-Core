# PUYU 0.17.0-dev
- IDE de paneles, pestañas, consola, numeración de líneas, revisión explícita de sintaxis, variables e inspección, exportación de scripts y sesión JSON.
- Workers independientes para R y Python. Captura PNG implementada para gráficos R y Matplotlib, pendiente de prueba con los motores descargados.
- Transformación: una operación con selector de variable y alcance; descripción de cada operación; restricciones para fechas, variables circulares y rangos insuficientes; acceso directo a diagnóstico; anexado de tablas de esquema idéntico con procedencia.
- No se cambió EDA ni adquisición. Originales y versionado heredados.
- Verificado: node --check notebook.js, runtime-worker.js, transformation.js; tests/core-test.js y tests/eda-math-test.js. Chromium bloqueó navegación local por política del entorno (ERR_BLOCKED_BY_ADMINISTRATOR), tanto file como HTTP. No se verificó ejecución gráfica, IDE en navegador ni motores en esta versión.
- Pendientes: editor Monaco, resaltado y autocompletado, revisión continua, gestor de paquetes, exportación de objetos derivados al laboratorio, métodos cooperativos, uniones por claves y validación científica completa. La integración actual anexa registros y no comprueba unidades automáticamente.
