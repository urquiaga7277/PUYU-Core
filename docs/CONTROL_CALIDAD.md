# Control de calidad v0.9.0-dev

Cierre: 2026-11-30 15:53:26 -05:00 (America/Lima).

- Pasaron 24 controles de JavaScript, 5 pruebas de Python y la comprobación de acceso HTTP local, origen, token, rutas y entradas inválidas. Estas comprobaciones no consultaron SENAMHI.
- Pasaron cuatro recorridos con Edge y Chrome a 1366 × 768 y 1920 × 1080. Se comprobó el catálogo nacional de 1.032 marcadores individuales. En Alto Larán se consultaron y seleccionaron CONTA (203501), CONTA M (4728A26A) y FONAGRO (4728B11C). En Chugur se seleccionaron los códigos 106077 y 4727F484 con coordenadas idénticas.
- Los recorridos comprobaron los botones del calendario, febrero bisiesto y ordinario, los periodos comunes y por estación, el retorno al mapa, la importación de CSV, la búsqueda de filas, el EDA, la deduplicación, el histograma, el SVG y la descarga íntegra del CSV.
- La prueba integral en Chrome a 1366 × 768 obtuvo Sihuas-202409.csv mediante Garúa 0.31.0. Verificó 30 filas, 7 variables, 30 días observados, procedencia, bitácora y exportación con el mismo SHA-256. CSV, log y metadatos quedaron en REPORTES/adquisiciones.
- Se corrigió el apilamiento de la leyenda con ventanas emergentes, el encuadre al cambiar filtros durante una transición y la espera al abrir el SVG exportado.
- Pendientes de validación: descargas en vivo por otras categorías, ausencia de datos y errores de fuente, controles de cola en descargas múltiples, resolución móvil y restauración.
