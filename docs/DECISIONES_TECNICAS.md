# Decisiones técnicas de v0.9.0-dev

- Mantener HTML y Leaflet. Usar una cuadrícula para detectar colisiones de símbolos, sin agrupación visual. Desplazar sólo el símbolo y dibujar una referencia a su ubicación.
- Paginar años en bloques de ocho botones. Mantener meses y días como botones y preservar las fechas al navegar.
- Emplear Python estándar en localhost para desarrollo, sin cambios a Garúa ni infraestructura pública. Procesar un mes por operación para separar estados, conservar originales y limitar la concurrencia.
- Conservar el CSV completo aun si se elige parte del mes. Publicar el intervalo solicitado y los días de las filas obtenidas como atributos separados.

