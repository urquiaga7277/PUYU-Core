# Transformación v0.15.0-dev — informe de desarrollo

Base comprobada en index.html: PUYU v0.14.1-dev. El directorio de origen se llama PUYU-v0.13.0-dev. Se creó en RESPALDOS un ZIP anterior a la intervención y se trabajó en PUYU-v0.15.0-dev. Las pruebas de Core de la base pasaron.

## Matriz de implementación y pruebas

| Bloque | Estado | Resultado y alcance |
|---|---|---|
| T01 | Parcial | La hoja heredada ya incluía selección rectangular, edición, portapapeles, paginación, hojas y vista conjunta. Se agregó vista previa para editar y pegar. El recorrido real crea una versión, la deshace y regresa a EDA con otra versión derivada. Faltan edición estructural, búsqueda y selector de estaciones para conjuntos numerosos. |
| T02 | Parcial | Indicador compacto por variable. Diagnóstico configurable de códigos, tipo y decimal mediante EDAMath. Cero, traza, vacío, nulo, S/D e inválido se comprobaron con entrada sintética. El recorrido de Chosica confirma cinco faltantes de nivel del río. Sin matrices temporales ni diagnóstico físico. |
| T03 | Parcial | Operaciones de texto, reemplazo literal, Min-Max, Z-score, diferencias, acumulado y media móvil sobre rangos. Estas últimas tres siguen el orden del rango, informado al usuario. La conversión de unidades requiere actualizar sus metadatos. Pendientes uniones, anexado, calendario, agregaciones, tablas dinámicas y fórmulas. |
| T04 | Parcial | Media, mediana y moda única con vista previa y registro de configuración. Los métodos lineales de centro se abstienen en variables circulares. Faltan interpolaciones, KNN, MICE, MissForest, regresiones e imputación cooperativa y geoespacial. |
| T05 | Parcial | Evaluación dispersa de media, mediana y moda con la misma muestra oculta. Cálculo de MAE, RMSE, sesgo, R² y cobertura. Resultado reproducible con semilla. Faltan bloques temporales, validación más amplia y gráficos de evaluación. |
| T06 | Pendiente | Gráficos rápidos interactivos. Los indicadores de encabezado representan conteos de calidad, incluido el estado imputado de la versión inmediata. |
| T07 | Pendiente | La hoja abre el Desarrollador compartido heredado. Faltan motores Python y R, aislamiento de ejecución y contrato de conjuntos derivados. |
| T08 | Parcial | Core y el recorrido de edición, diagnóstico, evaluación, imputación, EDA y original idéntico fueron ejecutados. No se completó la matriz de 28 casos, incluida la adquisición Garúa en vivo, la carga de 50 estaciones, las uniones incompatibles y la ejecución de ambos motores. |

## Convenciones

Los faltantes confirmados de Chosica se tratan por variable y se conserva el valor textual de origen. La regla S/D automática requiere procedencia SENAMHI. Las trazas de precipitación reconocidas por esa procedencia conservan estado propio. Los indicadores indican validez de formato y las señales IQR son exploratorias. La evaluación calcula el sesgo como estimado menos observado. R² queda indefinido si el conjunto oculto carece de varianza. Los métodos comparten el mismo conjunto de observaciones retenidas y la moda se abstiene cuando existe empate.

El estudio de Schmidt y colaboradores utilizó escenarios con omisiones generadas y distinguió métodos autónomos de cooperativos. La evaluación dispersa local usa los tres métodos de centro disponibles en este desarrollo y sus resultados se calculan a partir del archivo activo. Referencia: https://cenamet.org.ar/congremet/wp-content/uploads/2018/10/A078_Schmidt.pdf

## Estado de entrega

La copia de desarrollo se ejecuta con index.html o el iniciador local existente. El parche acumulativo de liberación y el actualizador quedan pendientes de los bloques y las pruebas obligatorias indicados. La evidencia de navegador está en docs/EVIDENCIAS y los registros en REPORTES.
