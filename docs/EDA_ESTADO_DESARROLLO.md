# Bitácora y limitaciones

30 de noviembre de 2026, America/Lima. Se respaldó v0.10, se consolidaron las interpretaciones del EDA por conjunto y se añadieron doce espacios de trabajo. Se reutilizaron los enlaces de Resultados y Bitácora y el historial de deduplicación.

El EDA admite formatos de fecha ISO y DD/MM/AAAA, con desfase explícito o zona incluida. La exploración estacional usa rezagos de autocorrelación cuando la serie es regular. Quedan por ampliar el tratamiento de zonas IANA, métodos estacionales, comparación de correlaciones y cobertura entre versiones, auditoría de celdas añadidas o modificadas cuando futuros procedimientos suministren esa trazabilidad, y evaluación de Web Workers. El estado EDA vive en memoria de sesión. La cobertura muestra fechas con registros y una tabla de brechas. El análisis de ausencias separado por fecha requiere una columna de fecha tipada.

El alcance quedó centrado en Datos — EDA. La matriz de aceptación distingue pruebas en navegador de validación del motor y enumera verificaciones pendientes.


La repetición final corrigió la condición de carrera al retirar un gráfico que Plotly todavía estaba dibujando. Las pruebas heredadas de datos y conector volvieron a pasar. Se corrigió una expectativa heredada de doce meses que había quedado obsoleta en v0.10.

Se implementaron tendencia exploratoria y promedio por fase estacional, además de comparaciones Pearson y fechas tipadas entre versiones. Queda pendiente ampliar las comparaciones temporales a configuraciones de columnas separadas y profundizar la validación de esos análisis.
