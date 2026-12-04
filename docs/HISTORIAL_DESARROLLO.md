# PUYU v0.9.0-dev

**Raíces ancestrales. Ciencia del futuro.**

## Abrir en Windows

- Para probar la adquisición, ejecuta INICIAR_PUYU.bat con Python 3.11 o posterior y Garúa en PATH. Abre Edge o Chrome en http://127.0.0.1:8765. Cierra la consola al terminar una vez completada la cola.
- Para explorar estaciones e importar archivos propios, abre index.html en Edge o Chrome. Leaflet y los límites naturales son locales. El relieve de Esri usa Internet.
- Para desplegar sólo la interfaz estática, mantén las rutas de los archivos y directorios de esta versión. La adquisición real se habilita desde el conector local de desarrollo.

## Recorrido

En Consultar datos, filtra y selecciona los marcadores individuales. Elige periodos mediante botones. En la sesión local, confirma la adquisición. Garúa solicita meses completos y PUYU conserva los CSV recibidos y su procedencia. El resumen permite entrar a Investiga cuando hay archivos registrados. Investiga también acepta CSV y TXT local, compara versiones de deduplicación, genera histogramas y exporta originales.

## Pruebas

- `node tests/core-test.js`
- `python -B tests/connector-test.py`
- `node tests/browser-test.js` con Node.js 24 y Edge y Chrome instalados.
- La prueba de red opcional usa `PUYU_QA_LIVE=1` y solicita Sihuas 108047 en septiembre de 2024. Ejecutar sólo de forma puntual con el conector local iniciado. `PUYU_QA_URL` permite indicar otro puerto local.

Consulta docs/VIABILIDAD.md, docs/CONTROL_CALIDAD.md y docs/LIMITACIONES.md. Código propio MIT. Véanse LICENSE, THIRD_PARTY_NOTICES y CITATION.cff.


## Datos — EDA v0.11

Abre INICIAR_PUYU.bat para el entorno local, o index.html para importar archivos propios. Consulta docs/EDA_MANUAL_USUARIO.md y la matriz EDA_PRUEBAS_ACEPTACION.md. Plotly se incluye localmente.

Para la validación numérica usa node tests/eda-math-test.js. Para la prueba de navegador usa node tests/eda-browser-test.js con las rutas a Cochamarca-202501.csv y 47278214_202510.csv, en ese orden.

## Versión 0.17.0-dev
Consultar docs/ESTADO_v0.16.md antes de usar.

## Versión 0.18.0-dev
- IDE compacto de cuatro paneles; pestañas de scripts, consola, objetos y resultados.
- Sugerencias de columnas de objetos en memoria: `datos$` (R), `df[` (Python). No es un servidor de lenguaje ni autocompletado general.
- Conversión de resultados tabulares a vista previa de hasta 100 filas, inspección de objetos y exportación CSV completa de tablas desde el entorno.
- Transformación: Elegir columnas crea una versión derivada con todas las filas y solo las columnas marcadas. Deshacer permite volver a la versión anterior. Exportar descarga la versión activa. No se modifica el archivo original.
- Se conservan los motores separados y la carga inicial por internet. Variables temporales hasta cerrar o reiniciar.
- Pruebas ejecutadas: sintaxis JavaScript, core-test, eda-math-test, runtime-table-test. La navegación Chromium local fue bloqueada (ERR_BLOCKED_BY_ADMINISTRATOR); no se verificaron en navegador los cambios de interfaz ni la ejecución real de las nuevas rutas R/Python. La captura de gráficos heredada sigue pendiente de validación. No se declara cierre del módulo.

## Versión 0.19.0-dev
Consulta docs/CAMBIOS_V019.md para cambios y límites.

## Versión 0.20.0-dev

Base 0.19.1. Tratamiento mediante tarjetas descriptivas, reconocimiento de variables circulares, normalización angular, diferencia angular y media móvil circular. Gestor de paquetes de R y Python con instalación solicitada e inventario de versiones. Resultados separados en gráficos, tablas y archivos; navegación, ampliación y descarga PNG. Conversión tolerante a objetos complejos de R y autoprint. Ayuda contextual ampliada. Los motores remotos y sus paquetes requieren Internet; la compatibilidad de paquetes, el flujo ggplot2 y la interfaz en navegador requieren validación efectiva. No incluye todavía un servidor completo de lenguaje, búsqueda remota de paquetes, todos los métodos científicos avanzados ni persistencia de sesiones al cerrar. Los archivos se listan en el directorio de trabajo virtual, hasta 500 entradas.

## Versión 0.21.0-dev
Incluye el parche de adquisición 0.20.1. Desarrollador conserva la salida de cada script y permite volver a gráficos, tablas y archivos tras inspeccionar variables. Transformación incorpora Laboratorio científico con diagnóstico por variable, evaluación reproducible de media, mediana, moda e interpolación lineal (requiere confirmar regularidad temporal), vista previa de imputaciones y comparación con la versión original. No modifica originales ni aplica tratamientos automáticamente. La evaluación por bloques usa observaciones válidas consecutivas, no necesariamente horas consecutivas. No se incorporan nuevos métodos cooperativos ni agregaciones temporales en esta versión.
Pruebas: sintaxis JavaScript, núcleo, matemática, ayuda contextual, conversión tabular y seis controles del conector correctos. La prueba visual de Chromium no pudo ejecutarse por ERR_BLOCKED_BY_ADMINISTRATOR; quedan pendientes los recorridos reales en Edge y los motores externos.

## Versión 0.22.0-dev
Visualización: 34 tipos de gráficos mediante Plotly local, selección de conjuntos y versiones, filtros, propiedades gráficas, galería temporal, composición y exportación PNG/SVG/CSV/JSON. Desarrollador permite publicar objetos tabulares y añadir imágenes a la galería. Los conjuntos originales se conservan. Las figuras guardadas permanecen en memoria durante la sesión. Algunas familias requieren un único conjunto o grupo; no se armonizan automáticamente unidades ni frecuencias. Mapas geográficos, código gráfico equivalente en R/Python, exportación PDF/TIFF y persistencia .puyu pendientes.
Referencia conceptual: Alonso, J. C. y González, A. (2012). Ggplot: gráficos de alta calidad. Apuntes de Economía 33, Universidad Icesi.
Controles repetidos: sintaxis JS, core-test, eda-math-test, guidance-test, runtime-table-test, connector-test (6 casos). Validación visual integral y publicación real desde ambos motores pendientes.

## Versión 0.23.0-dev

Biblioteca de 34 gráficos con miniaturas esquemáticas, búsqueda, familias y recomendaciones calculadas a partir de las columnas comunes y valores disponibles. Las recomendaciones son orientativas: no validan por sí solas unidades, frecuencia, representatividad ni compatibilidad científica completa. Arrastrar o pulsar variables para asignar ejes; edición de etiqueta, color y grosor por traza compatible. Quitar conjuntos de la sesión no borra archivos del equipo y se bloquea si hay versiones dependientes. Los mensajes de error sustituyen el lienzo vacío.

Validación: pruebas unitarias del núcleo, estadística, ayuda contextual, conversión, recomendaciones, trazas temporales y seis pruebas del conector. No se ha validado integralmente la interacción en navegador ni el funcionamiento de los 34 gráficos en situaciones reales. No incluye nuevos mapas geográficos, exportación PDF/TIFF, generación de código R/Python ni persistencia de proyectos. La paleta de sectores de gráficos de composición y ajustes avanzados por eje siguen pendientes.

## v0.23.1
Variables a la izquierda, asignación encima del gráfico y opciones en ventanas contextuales. Pruebas de núcleo, recomendaciones y conector superadas; interfaz Edge no verificada.

## PUYU v0.24.6-dev — motor híbrido

Consulta `LEEME-0.24.6.txt` antes de instalar. Se incluye una copia local de Garúa modificada, un lector del formato CSV oficial SENAMHI y una ruta de adquisición de tabla con encabezados dinámicos. El inicio y los módulos científicos mantienen su flujo. `PREPARAR_MOTOR.bat` solamente es necesario si no se detectan las dependencias requeridas. Estado de validación y limitaciones: `docs/CONTROL_CALIDAD_ADQUISICION_V0246.md`.
