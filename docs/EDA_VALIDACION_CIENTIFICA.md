# Validación científica

La prueba tests/eda-math-test.js contrasta suma, media, mediana, varianzas, desviaciones, cuartiles y Pearson con statistics de Python. La tolerancia absoluta 10⁻¹¹ cubre redondeo de doble precisión en los ejemplos de escala pequeña. Spearman y Kendall se comprobaron con empates y valores esperados calculables a mano. Se verificaron límites IQR, casos degenerados, fechas, duplicados y clasificación de celdas.

Cuantiles con interpolación lineal (n−1)p. Varianza poblacional con n y muestral con n−1. Asimetría por momentos y curtosis de exceso. CV únicamente con media positiva. Pearson sobre pares válidos, Spearman sobre rangos medios y Kendall tau-b con ajuste por empates. Resultados de asociación indefinidos para variables constantes. KDE gaussiana con ancho explícito o regla 1,06·s·n⁻¹⁄⁵. El Q-Q usa posiciones (i−0,5)/n.

Cochamarca-202501.csv aportó 742 filas reales. Contiene S/D y ceros de dirección del viento que permanecen válidos. Medición local del núcleo para descriptivos y Pearson: aproximadamente 3, 10 y 38 ms para 1.000, 10.000 y 100.000 valores. Son tiempos de cálculo en Node, excluida la interfaz. Los cálculos de navegador siguen en el hilo principal. Kendall está limitado a 5.000 filas y doce variables por su coste cuadrático. La matriz de ausencia se pagina en bloques de 100 filas.

Referencias verificadas para convenciones de momentos y empates: https://www.itl.nist.gov/div898/handbook/eda/section3/eda35b.htm y https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.kendalltau.html

