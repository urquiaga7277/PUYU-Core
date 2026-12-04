# Matriz de funcionalidades v0.9.0-dev

| ID | Funcionalidad | Estado | Código y evidencia |
|---|---|---|---|
| EXP-01 | Marcadores individuales, filtros y leyenda | Verificado en navegador | explorer.js y capturas de alcance nacional, Alto Larán y Chugur |
| CAL-01 | Botones para años, meses y días. Periodos comunes y por estación | Verificado en navegador | periods.js y tests/browser-test.js |
| ADQ-01 | Conector local Garúa, transferencia, procedencia y exportación íntegra | Verificado en Chrome para Sihuas 108047 | conector.py, acquisition.js, REPORTES/adquisiciones |
| ADQ-02 | Pausa, reanudación, cancelación de pendientes y reintentos | Implementado, validación integral pendiente | conector.py, acquisition.js |
| ADQ-03 | Cobertura por modalidades y estados especiales de fuente | Parcial | Entrada alfanumérica probada en tests/connector-test.py. Faltan descargas en vivo por categoría y estados negativos |
| DAT-01 | Importar CSV y TXT, EDA y versiones derivadas | Parcial | core.js, lab.js y data-view.js. Prueba de CSV, descriptivos, consulta de filas y deduplicación |
| VIS-01 | Frecuencias e histogramas, Resultados, SVG | Verificado en navegador | charts.js y pruebas de exportación |
| DAT-02 | XLSX, Parquet y restauración de proyectos | Pendiente | LIMITACIONES.md |
| SCI-01 | Imputación, métodos, modelamiento, notebook e IA | Pendiente | LIMITACIONES.md |

