# Arquitectura técnica v0.9.0-dev

La interfaz sigue siendo estática y se puede ejecutar de forma independiente. explorer.js dibuja un símbolo por estación y, ante proximidad en pantalla, busca una posición libre y la une al punto geográfico mediante una línea. Recalcula al filtrar o cambiar el zoom. El catálogo no cambia. periods.js mantiene los intervalos en memoria por estación o para la selección común.

core.js analiza CSV y calcula descriptivos. lab.js conserva File originales y relaciones entre versiones. data-view.js presenta búsqueda y comparaciones. charts.js genera gráficos y acquisition.js registra resultados de Garúa tras validar el hash y recuento.

conector.py sirve la interfaz y REST desde un único origen local. Conserva una cola en memoria y un directorio nuevo por intento. Usa la CLI instalada como proceso secundario. El navegador obtiene de la misma sesión el CSV íntegro y el conector conserva procedencia y log de ejecución. Los límites y controles se describen en VIABILIDAD.md. Esta arquitectura de desarrollo no determina el despliegue público.

