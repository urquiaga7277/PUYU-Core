# Conector local Garúa

La CLI instalada es Garúa 0.31.0. `garua --doctor` detectó Python 3.13.18 en el entorno de Garúa, Windows y Chrome mediante zendriver. El conector se ejecutó con Python 3.14.3. Se inspeccionaron ayuda, catálogo y código instalado, sin actualizar Garúa. Se comprobó `garua --search 108047` con UTF-8 en Windows. El primer intento en la consola CP1252 falló al imprimir un símbolo de Rich.

La CLI acepta modos month, year y period. El conector usa únicamente el modo month con el contrato comprobado `garua -s 108047 -m month -y 2024 --month 9 -o DIRECTORIO`. Los intervalos de días se convierten en meses completos. Los archivos resultantes conservan sus fechas reales y no se recortan. La compatibilidad de entradas con códigos automáticos alfanuméricos se verificó localmente. La adquisición real sólo se comprobó para una estación meteorológica convencional en tiempo real.

Se eligió Python estándar con ThreadingHTTPServer y subprocess sin shell. Flask y FastAPI requerirían paquetes adicionales para un único servidor temporal. La interfaz recibe estados reales mediante REST con sondeo cada 1,5 segundos. SSE y WebSocket no son necesarios para informar el estado de operaciones por mes. La concurrencia es uno y se admite un máximo de 12 combinaciones de estación y mes. Se verifica estación, rango de fechas, tamaño de solicitud y salida. El conector deriva las rutas y los comandos. Las solicitudes de API verifican Host, origen cuando corresponde, metadatos de la solicitud del navegador y un token efímero. El servidor escucha sólo en IPv4 de loopback y no proporciona CORS.

Garúa 0.31.0 escribe CSV UTF-8 con punto y coma. Se conserva el archivo que entrega Garúa y se valida su estructura y cobertura. El conector registra archivo, tamaño, SHA-256, estación, solicitud, días observados, hora y versión. Los archivos y registros de operación se guardan debajo de REPORTES/adquisiciones. Un error de acceso o ejecución pausa la cola. Para restricciones que exijan intervención humana, se mantiene el enlace al portal oficial y la importación manual. No se añadió evasión ni cambio a la instalación de Garúa.

La prueba directa y la integrada obtuvieron Sihuas-202409.csv de SENAMHI. El recorrido integrado produjo 966 bytes, 30 filas entre el 1 y el 30 de septiembre de 2024 y SHA-256 be5b189610947de91f88ecf55ea3eeb2d1bf874a93231afa1465c0db47fcc256. La evidencia incluye consola de Garúa, metadatos, capturas y exportación comprobada.

El conector es un mecanismo de desarrollo en la computadora del usuario. La arquitectura pública, CORS de una API autorizada y condiciones de un intermediario remoto son decisiones pendientes.

Referencias: https://garua.danyneyra.dev/ · https://github.com/danyneyra/garua · https://www.senamhi.gob.pe/?p=descarga-datos-hidrometeorologicos

