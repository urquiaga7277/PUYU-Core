import garua.settings as settings
from garua.utils.puyu_csv import html_table, csv_text
import hashlib
import json
from garua.utils.ui_console import ui
from garua.models.station import Station
from garua.models.scraping import ScrapingQueryBaseParams
from garua.utils.helpers import build_station_folder_name, check_dir_output_path


class CSVManager:
    """
    Maneja la creación y escritura de archivos CSV
    """

    def __init__(self, station: Station, output_dir: str | None = None):
        self.station = station
        self.station_name = station.name.strip().title().replace(" ", "")
        self.station_folder_name = build_station_folder_name(station)
        self.filename = None
        self.output_dir = check_dir_output_path(output_dir) / self.station_folder_name
        self.csv_data_buffer = []
        self.saved_files: list[str] = []
        self.headers = []
        self.start_line = 1  # Línea inicial para procesar (después de encabezados)

    def _extract(self, table_html: str, option_value: str):
        self.output_dir.mkdir(parents=True, exist_ok=True)
        evidence = self.output_dir / (self._generate_filename(option_value) + '.fuente.html')
        raw = table_html.encode('utf-8')
        evidence.write_bytes(raw)
        data = html_table(table_html)
        month = option_value[:4]+'-'+option_value[4:6]
        if len(option_value) == 6 and not any('-'.join(r[:2]) == month for r in data['rows']):
            raise ValueError('La tabla no contiene registros del periodo solicitado')
        return data, evidence, hashlib.sha256(raw).hexdigest()

    def add_table_data(self, table_html: str, option_value: str) -> None:
        data, _, _ = self._extract(table_html, option_value)
        if self.csv_data_buffer and self.headers != data['cols']:
            raise ValueError('Cambió el esquema de columnas entre periodos; descarga archivos mensuales independientes')
        self.headers = data['cols']
        content = csv_text(data['cols'], data['rows'], settings.CSV_SEPARATOR)
        # Keep quoted multiline cells intact; remove only the serialized header.
        first = csv_text(data['cols'], [], settings.CSV_SEPARATOR)
        if not self.csv_data_buffer:
            self.csv_data_buffer.append(first.rstrip('\n'))
        self.csv_data_buffer.append(content[len(first):].rstrip('\n'))
        ui.success(f"Datos añadidos al buffer para periodo {option_value}: {len(data['rows'])} filas")

    def _generate_option_value(
        self,
        params: ScrapingQueryBaseParams,
    ) -> str:
        """
        Genera un valor de opción para nombrar archivos basado en el modo y periodo
        """
        if params.mode == "month" and params.year and params.month:
            return f"{params.year:04d}{params.month:02d}"
        elif params.mode == "year" and params.year:
            return f"{params.year:04d}"
        elif params.mode == "period" and params.start_year and params.end_year:
            return f"{params.start_year:04d}-{params.end_year:04d}"
        else:
            return "unknown_period"

    def _generate_filename(self, option_value: str) -> str:
        """
        Genera un nombre de archivo basado en la estación y el periodo
        """
        return f"{self.station_name}-{option_value}.csv"

    def save_individual_file(self, table_html: str, option_value: str) -> str:
        data, evidence, digest = self._extract(table_html, option_value)
        filename = self._generate_filename(option_value)
        filepath = self.output_dir / filename
        content = csv_text(data['cols'], data['rows'], settings.CSV_SEPARATOR)
        temp = filepath.with_suffix('.tmp')
        temp.write_bytes(content.encode(settings.CSV_ENCODING))
        temp.replace(filepath)
        filepath.with_suffix('.procedencia.json').write_text(json.dumps({
            'method':'garua-html-dynamic', 'headers':data['headers'], 'notes':data['notes'],
            'html':evidence.name, 'htmlSha256':digest,
            'code':str(self.station.code),'month':option_value[:4]+'-'+option_value[4:6]
        }, ensure_ascii=False, indent=2), encoding='utf-8')
        self.saved_files.append(str(filepath.resolve()))
        ui.success(f"CSV de tabla con encabezados de origen: {filename}")
        return str(filepath)

    def save_consolidated_file(self, params: ScrapingQueryBaseParams) -> str:
        """
        Guarda todos los datos del buffer en un archivo consolidado
        """
        if not self.csv_data_buffer:
            ui.error("No hay datos en el buffer para guardar")
            return ""

        option_value = self._generate_option_value(params)
        filename = self._generate_filename(option_value)

        filepath = self.output_dir / filename

        try:
            self.output_dir.mkdir(parents=True, exist_ok=True)

            filepath.write_text(
                "\n".join(self.csv_data_buffer), encoding=settings.CSV_ENCODING
            )  # Crear archivo vacío

            self.saved_files.append(str(filepath.resolve()))
            ui.success(f"Archivo consolidado guardado: {filename}")
            ui.info(f"Contiene {len(self.csv_data_buffer)} líneas")
            return str(filepath)

        except Exception as e:
            ui.error(f"Error guardando archivo consolidado: {e}")
            return ""

    def clear_buffer(self):
        """
        Limpia el buffer de datos
        """
        self.csv_data_buffer.clear()
