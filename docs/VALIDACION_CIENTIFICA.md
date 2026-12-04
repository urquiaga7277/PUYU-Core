# Validación científica

| Procedimiento | Estado | Evidencia |
|---|---|---|
| Conteo de vacíos y media | Implementado | Pruebas con celdas vacías y datos conocidos |
| Mediana, mínimo, máximo y desviación muestral | En validación | Serie sintética 1, 2, 3 con mediana 2 y desviación muestral 1. Serie −2, 2 con mediana 0. Una sola observación produce desviación no definida. |
| Deduplicación de filas exactas | Implementado | Vista previa y creación de versión en la prueba de navegador |
| Métodos disciplinares e inferenciales | Pendientes | Falta implementar y comparar con referencias |

La desviación muestral usa la raíz cuadrada de la suma de diferencias cuadráticas respecto de la media dividida entre n−1. Las estadísticas numéricas se calculan sobre columnas cuyos valores no vacíos se pueden interpretar como números finitos. El código de ausencia debe configurarse explícitamente en una ampliación posterior.

El histograma usa intervalos de ancho uniforme, cerrados a izquierda y abiertos a derecha, con el máximo incluido en el último. Una variable constante se representa con una sola clase. Las pruebas cubren conteos esperados, valores ausentes, máximos, constantes y columnas no numéricas. Estado: en validación.
