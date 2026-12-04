# PUYU v0.24.6-dev: control de cambios y calidad

## Base y alcance

- Base exacta: `PUYU-v0.24.5-ACTUAL.zip` suministrado por el usuario. Sus archivos `index.html`, `explorer.js` y `lab.js` coinciden byte a byte con el parche 0.24.4, por lo que se restauraron solamente los cambios previamente acordados de SIG y Asistente IA/Resultados de 0.24.5. No se restauró el bloqueo de humedad.
- Motor: `garua-main(1).zip`, versión 0.32.0. Copia local diferenciada `0.32.0+puyu.1`. Autor original Dany Daniel Neyra; licencia MIT y atribución originales incluidas. No se reemplaza la instalación global. El fork incluido se integra con el CLI mensual de PUYU; no se ha certificado el resto de la CLI ni MCP.
- Sin nuevas pantallas, sin cambios en EDA, Transformación, Visualización, Desarrollador, Métodos científicos o Modelamiento. Se conserva la cola mensual, no se implementa agrupación de varios meses en una sesión en esta entrega.

## Cambios técnicos

1. `puyu_export.py`: busca el botón público visible **Exportar a CSV** en la página de estación, comprueba el mes seleccionado y la tabla, intenta descargar el archivo a una carpeta independiente. Valida código, mes y estructura antes de aceptar los bytes. Si el botón no está disponible, utiliza únicamente la tabla que ya obtuvo Garúa, sin realizar otra solicitud para eludir un control. Si el botón está deshabilitado, es ambiguo o la descarga iniciada falla, no se cambia silenciosamente de método. La detección del botón depende de la estructura actual del DOM y se debe probar con SENAMHI real.
2. `puyu_csv.py` y `CSVManager`: lectura dinámica de encabezados, incluyendo combinaciones explícitas de filas y columnas de encabezados; serialización mediante el módulo estándar csv. Las filas con anchura incorrecta se rechazan para revisión sin desplazar, truncar o rellenar. Se conservan celdas vacías, S/D, T, códigos especiales y duplicados, además del HTML de la tabla capturada y huella SHA-256. Los encabezados de origen quedan registrados. No se hace control de calidad de mediciones durante la descarga.
3. `conector.py`: usa exclusivamente la copia local del motor con el intérprete y dependencias compatibles que detecte; no ejecuta el binario global. Verifica procedencia, código, mes, filas y huellas. La cola se pausa ante problemas de acceso. Los archivos rechazados permanecen en la carpeta de adquisición. Los casos estructurales no se presentan como datos correctos.
4. `senamhi-csv.js`, `acquisition.js` e `importer.js`: lectura del formato oficial observado (UTF-8 BOM, coma, metadatos y notas explícitas), fecha dividida en Año/Mes/Día para compatibilidad, alias explícitos de encabezados sin cambiar unidades y conservación de las mediciones. La versión de trabajo es separada del archivo original. No se admite de forma automática cualquier variante futura de formato.

## Pruebas ejecutadas

| Prueba | Resultado |
|---|---|
| Archivo oficial Carabayllo 111286 enero 2026: comparación de todos los campos y valores, 737 registros, precipitación S/D, índice UV y notas | Superada |
| Paridad entre parser Python y JavaScript sobre todas las celdas del archivo real | Superada |
| 18 pruebas nuevas: tabla HTML sintética con los datos de Carabayllo, encabezados hidrológicos, combinados, filas cortas/largas, valores 999/-999/-888, duplicados, código y mes incorrectos, evidencia y exportación simulada | Superadas |
| CSVManager real en Python: archivo de tabla, procedencia HTML y valor 999 | Superada |
| 6 pruebas existentes del conector | Superadas |
| Conector HTTP real con CLI de prueba: sesión, cola, descarga, SHA-256 del archivo oficial | Superada |
| Core, EDA matemática, ayuda contextual, tablas de runtime y recomendaciones Visualización (pruebas existentes) | Superadas |
| Sintaxis Python y JS modificados, integridad ZIP | Superadas |
| Chromium: reconocimiento del control visible, clic DOM, ausencia y deshabilitado en página local simulada | Superada |
| Chromium: navegación a 127.0.0.1 | No completada: ERR_BLOCKED_BY_ADMINISTRATOR |
| Chromium: descarga Blob de prueba a disco | No completada: el archivo no apareció en la ruta de descarga antes del límite |
| Zendriver instalado y ejecución real de Garúa en Windows | Pendiente; Zendriver no está instalado en el entorno de verificación |
| Consulta y descarga oficial real en SENAMHI | Pendiente; la página de estación no fue accesible desde el entorno de verificación |
| Validación completa en Edge del usuario y casos oficiales de otras estaciones | Pendiente |

Las pruebas de transporte simulado verifican la lógica y los bytes del archivo conocido, no prueban que el portal remoto permita, ejecute o complete una nueva descarga. El producto es candidato de desarrollo, no una versión estable certificada.

## Repetir pruebas sin red

Desde la carpeta raíz (Python, Node.js y dependencias de prueba, incluyendo beautifulsoup4):

```
python -B tests/connector-test.py
python -B tests/motor-hibrido-test.py
python -B tests/motor-http-test.py
node tests/core-test.js
node tests/eda-math-test.js
node tests/guidance-test.js
node tests/runtime-table-test.js
node tests/visual-recommend-test.js
```

`tests/motor-browser-test.py` es una prueba de aceptación opcional que necesita Playwright, Chromium/Edge y navegación al servidor local; su resultado quedó pendiente. `PUYU_QA_BROWSER` puede indicar el ejecutable.

## Aceptación pendiente con SENAMHI real

Primero Carabayllo 111286 enero de 2026, comparar cada campo con el CSV oficial vigente. Si la fuente cambia, documentar fecha de adquisición y comparar dos exportaciones del mismo momento. Luego Santa Rosa 240108 (promedio diario), Huancata (códigos especiales), Cerro de Pasco (fechas) y al menos una estación meteorológica convencional e hidrológica automática. No aprobar como versión estable si el motor no obtiene fielmente los registros y variables publicadas, o si no se identifica la procedencia.

## Verificación de regresión por huellas

Los 17 archivos científicos, visuales, catálogo, periodos y exportación siguientes son byte a byte idénticos al ZIP del usuario: `eda.js`, `eda-math.js`, `scientific.js`, `transformation.js`, `visualization.js`, `notebook.js`, `runtime-worker.js`, `methods.js`, `modeling.js`, `exports.js`, `core.js`, `data-view.js`, `charts.js`, `style.css`, `lab.css`, `catalog.js`, `periods.js`.
