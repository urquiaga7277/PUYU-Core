# Limitaciones y pendientes

- Garúa local ofrece adquisición por mes. La prueba con SENAMHI cubrió Sihuas, septiembre de 2024. Quedan por validar en vivo estaciones automáticas e hidrológicas, restricciones de acceso, ausencia de datos y errores de fuente.
- La pausa y la cancelación operan entre trabajos. El trabajo del mes en curso finaliza o agota su tiempo máximo. Los archivos completos se conservan. El reintento relanza solicitudes pendientes, canceladas o fallidas y conserva las exitosas de la cola actual. Las colas y los resultados activos se pierden al detener el conector. Los archivos generados quedan en REPORTES/adquisiciones.
- La línea temporal diferencia el anuncio, el periodo elegido, el estado de consulta y los días observados en archivos válidos. Una descarga de un mes no verifica los meses vecinos ni certifica completitud científica.
- CSV y TXT delimitado siguen disponibles. XLSX, Parquet y formatos espaciales quedan pendientes, al igual que guardado y restauración .puyu.
- EDA amplía la inspección de filas y la comparación de deduplicación. Las otras transformaciones, la biblioteca de imputación y los métodos avanzados requieren implementación y validación científica.
- Modelamiento, notebooks ejecutables, IA, exportaciones avanzadas y arquitectura pública de adquisición pendientes.
- El sombreado remoto está sujeto a disponibilidad. La portada conserva el recurso original. Las animaciones independientes requieren capas gráficas aprobadas.

