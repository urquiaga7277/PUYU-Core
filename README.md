# 🇵🇪 PUYU

### Raíces ancestrales. Ciencia del futuro.

![Versión](https://img.shields.io/badge/Versión-0.26.6-00897B)
![Windows](https://img.shields.io/badge/Windows-x64-0078D4)
![Python](https://img.shields.io/badge/Python-Programación-3776AB)
![R](https://img.shields.io/badge/R-Estadística-276DC3)
![Perú](https://img.shields.io/badge/Desarrollado_en-Perú-red)
![Distribución](https://img.shields.io/badge/Distribución-Gratuita-success)

## Acerca de PUYU

PUYU es una plataforma peruana de investigación científica y aprendizaje ambiental, desarrollada para facilitar la adquisición, procesamiento, análisis y modelamiento de datos mediante herramientas interactivas y reproducibles.

Nace con el propósito de acercar la ciencia de datos a estudiantes, docentes, ingenieros, profesionales e investigadores, integrando la identidad cultural del Perú con las tecnologías contemporáneas.

## 📥 Descarga PUYU

| Producto | Versión | Descarga |
|---|---|---|
| Instalador completo para Windows x64 | 0.26.5 | [Descargar instalador](https://github.com/urquiaga7277/PUYU-Core/releases/tag/v0.26.5) |
| Actualización del entorno Desarrollador | 0.26.6 | [Descargar actualización](https://github.com/urquiaga7277/PUYU-Core/releases/tag/v0.26.6) |

[Consultar todas las versiones](https://github.com/urquiaga7277/PUYU-Core/releases)

## 🌎 Funcionalidades

| Módulo | Características |
|---|---|
| Explora | Exploración geográfica y selección de estaciones meteorológicas |
| Adquisición | Descarga de información hidrometeorológica del SENAMHI |
| Datos — EDA | Análisis exploratorio, diagnóstico y estadística descriptiva |
| Transformación | Limpieza, imputación y procesamiento de datos |
| Visualización | Gráficos científicos e interactivos |
| Métodos científicos | Aplicación de procedimientos estadísticos y científicos |
| Modelamiento | Modelos estadísticos y aprendizaje automático |
| Desarrollador | Programación científica en R y Python |
| Guía de código | Ejemplos e instrucciones integradas de programación |
| Asistente IA | Herramientas de apoyo al investigador |
| Bitácora | Registro y trazabilidad de operaciones |
| Exportar | Exportación de datos y resultados |

## 💻 Instalación

1. Descargar el instalador de PUYU v0.26.5.
2. Ejecutar el archivo de instalación.
3. Completar el asistente.
4. Abrir PUYU desde el acceso directo del escritorio.

No es necesario instalar Python, Git ni Node.js por separado para utilizar la distribución Windows.

### Actualización a v0.26.6

1. Descargar el parche de actualización.
2. Descomprimir el archivo ZIP.
3. Cerrar completamente PUYU.
4. Ejecutar APLICAR.cmd.
5. Abrir nuevamente PUYU.

El actualizador verifica la compatibilidad de los archivos antes de modificarlos e incluye un mecanismo de restauración.

## 📊 Programación científica

PUYU integra entornos de programación en R y Python para el análisis de datos.

La actualización v0.26.6 incorpora el acceso a múltiples conjuntos de datos mediante alias personalizados.

### Ejemplo en R

```r
names(puyu)

datos <- rbind(
    puyu$enero,
    puyu$febrero,
    puyu$marzo
)

summary(datos)
```

### Ejemplo en Python

```python
import pandas as pd

datos = pd.concat([
    puyu["enero"],
    puyu["febrero"],
    puyu["marzo"]
], ignore_index=True)

print(datos.describe())
```

Los alias deben corresponder a los conjuntos cargados por el investigador.

## 🔬 Investigación y reproducibilidad

PUYU promueve la conservación de los datos originales, la trazabilidad de las transformaciones y la interpretación responsable de los resultados científicos.

Los usuarios deben verificar los supuestos, unidades, referencias, limitaciones y pertinencia de los métodos empleados.

## 🖥️ Requisitos del sistema

- Windows 10 u 11 de 64 bits, sujetos a compatibilidad.
- Navegador Chrome o Microsoft Edge compatible.
- Conexión a Internet para la adquisición de datos y determinados motores o servicios.
- Espacio de almacenamiento suficiente para los conjuntos de datos y resultados.

El instalador base fue probado satisfactoriamente en dos computadoras, incluyendo un equipo sin Python instalado.

La compatibilidad del parche con todas las variantes de instalación continúa en evaluación.

## 📚 Citación científica

Si utilizas PUYU en una tesis, investigación, artículo o publicación científica, se recomienda reconocer su contribución.

Urquiaga Casahuaman, J. R. (2026). PUYU: Plataforma peruana de investigación científica y aprendizaje ambiental [Software].

https://github.com/urquiaga7277/PUYU-Core

Consultar también el archivo CITATION.cff.

## 🤝 Reconocimientos

- Dany Daniel Neyra, autor original de Garúa.
- Servicio Nacional de Meteorología e Hidrología del Perú (SENAMHI).
- Desarrolladores y colaboradores de las bibliotecas y tecnologías incorporadas.

PUYU es un proyecto independiente y no representa oficialmente al SENAMHI.

## ⚖️ Licencias

Consultar el archivo LICENSE y los avisos de terceros en THIRD_PARTY_NOTICES.md.

Los componentes de terceros conservan sus respectivas licencias. La licencia académica de PUYU permanece como borrador para revisión jurídica.

La revisión del cumplimiento de las obligaciones de distribución, incluyendo AGPL y el código fuente correspondiente a los ejecutables, continúa pendiente.

## 👨‍💻 Autor

**Ing. Jhony Raphael Urquiaga Casahuaman**

Fundador, creador y desarrollador principal de PUYU.

Perú — 2026.

---

### PUYU

**Raíces ancestrales. Ciencia del futuro.**

🇵🇪 Ciencia y tecnología desarrolladas en el Perú.
