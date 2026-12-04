# Matriz de aceptación de Datos — EDA

El guion tests/eda-browser-test.js ejecutó los recorridos en Edge y Chrome a 1366 × 768 y 1920 × 1080 y escala 1. Los archivos de referencia fueron Cochamarca, Chosica y una tabla económica sintética identificada en el guion. Las 48 capturas EDA corresponden a las doce pestañas por navegador y resolución.

| Prueba | Estado | Evidencia |
|---|---|---|
| 01 | Aprobada | Importación de Cochamarca previamente adquirido por Garúa |
| 02 | Aprobada | CSV de Chosica con cabecera y pie explícitos |
| 03 | Aprobada | Dashboard al entrar a Investiga |
| 04 | Aprobada | Cambio entre Cochamarca y Chosica y actualización del conjunto |
| 05 | Aprobada | Doce paneles recorridos y fotografiados |
| 06 | Aprobada | Búsqueda, orden y filtro por sector en datos económicos de prueba |
| 07 | Aprobada | Cambio de nominal a ordinal y registro en bitácora |
| 08 | Aprobada | Configuración de S/D en Chosica y validación del motor con Cochamarca |
| 09 | Aprobada | Motor y registro cero original de Cochamarca |
| 10 | Aprobada | Descriptivos y contraste con Python |
| 11 | Aprobada | Siete opciones gráficas recorridas con una variable compatible |
| 12 | Aprobada | Matriz de ausencia y gráfico de faltantes |
| 13 | Aprobada | Tres métodos en navegador y casos de referencia del motor |
| 14 | Aprobada | Constante en navegador y casos indefinidos en el motor |
| 15 | Aprobada | Configuración horaria y gráfico real de Chosica |
| 16 | Aprobada | Brecha de 144 horas esperadas en Chosica visible en evidencia de cobertura |
| 17 | Aprobada | Un grupo y dos filas detectadas sin cambiar el conjunto |
| 18 | Aprobada | Tres métodos recorridos y límites probados con datos sintéticos |
| 19 | Aprobada | Versión derivada por deduplicación existente y comparación con historial |
| 20 | Aprobada | Gráfico guardado y abierto desde Resultados |
| 21 | Aprobada | SVG descargado y parseado en el navegador |
| 22 | Aprobada | Registro de interpretación y guardado en Resultados |
| 23 | Aprobada | Exportación de Chosica idéntica byte a byte |
| 24 | Aprobada | Navegación y conservación de cuatro conjuntos y versiones |
| 25 | Aprobada | Importación y descriptivos de un conjunto económico sintético |
| 26 | Pendiente | Se ejecutaron los controles del recorrido. Falta auditoría exhaustiva de todos los controles y estados vacíos |

Pendiente no se contabiliza como aprobado. El registro completo queda en REPORTES/EDA-v0.11-final.txt.
