# Control de regresiones — auditoría en curso

La v0.9 buscaba espacio libre en anillos de 38 píxeles para cada símbolo y convertía la posición desplazada de vuelta a coordenadas. Las pruebas contaban marcadores y exigían que se pudieran pulsar separados. No comparaban sus ubicaciones con las estaciones. La copia de desarrollo coloca cada marcador en latitud y longitud del catálogo. La ventana permite acceder a estaciones superpuestas.

La lectura CSV anterior rechazaba globalmente anchos distintos y encabezados duplicados. El archivo real de Chosica contiene una línea inicial de metadatos, una cabecera de cuatro columnas, 539 registros y dos líneas finales de fuente y leyenda. El lector anterior exigía ancho uniforme desde la primera línea. En el asistente se eligió UTF-8, coma y el intervalo de filas lógicas 2 a 541 inclusive. La tabla confirmada entró a Investiga con 539 filas y 4 columnas. Se preservaron S/D y los bytes originales. PA-07 y PA-11 aprobadas en Edge y Chrome mediante tests/chosica-test.js. SHA-256 del original y la exportación: d27a3aea30308d430b65d85e91c50cf5e9b14983c01871265b50ad4e1eac451b.

La prueba positiva de Sihuas no recorría la salida sin archivos de Marcelino Serna. Se incorporaron acciones de retorno, edición de fechas e importación. Pendiente de comprobar con la fuente en esta versión.

Las capturas y actas heredadas corresponden a v0.9. La nueva versión sigue en auditoría.


## EDA v0.11

- El script heredado DataView ocultaba el constructor del navegador que utiliza Plotly. Se retiró su carga una vez reemplazado el panel. El recorrido EDA comprueba la disponibilidad de Plotly y las trazas de distribución.
- S/D se ofrece como código configurable por variable. La prueba del motor diferencia código, vacío, nulo e inválido y conserva cero y −9999 como valores hasta que exista una decisión explícita.
- La prueba del motor comprueba regresiones de rangos empatados, variables constantes, años bisiestos y duplicados sin modificaciones.
