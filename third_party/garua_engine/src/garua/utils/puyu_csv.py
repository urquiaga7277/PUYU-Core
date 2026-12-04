"""PUYU fork: lossless field alignment and strict interpretation of SENAMHI exports.
Original Garúa copyright/license: see LICENSE. No network requests in this module.
"""
from __future__ import annotations

import csv
import io
import json
from pathlib import Path
from functools import lru_cache
import re
import unicodedata
from datetime import date

MAX_BYTES = 20 * 1024 * 1024
META = re.compile(r"^Estación:\s*(.+?)\s*-\s*Código:\s*([A-Z0-9]+)\s*-\s*Periodo:\s*(\d{4}-\d{2})\s*$", re.I)


def key(value):
    return ''.join(c for c in unicodedata.normalize('NFD', str(value)) if unicodedata.category(c) != 'Mn').casefold().strip()


def parse_day(value):
    s = str(value).strip()
    if re.fullmatch(r'\d{4}[-/]\d{2}[-/]\d{2}', s):
        y, m, d = map(int, re.split('[-/]', s))
    elif re.fullmatch(r'\d{2}[-/]\d{2}[-/]\d{4}', s):
        d, m, y = map(int, re.split('[-/]', s))
    else:
        raise ValueError(f'Fecha no reconocida: {s[:80]!r}')
    return date(y, m, d)


def is_date_header(value):
    k = re.sub(r'[^a-z]', '', key(value))
    return k in {'fecha', 'anomesdia', 'diamesano'}


def canonical_headers(headers):
    if not headers or not is_date_header(headers[0]):
        raise ValueError('No se encontró un encabezado explícito de fecha; no se inventarán columnas')
    aliases = {
        'hora': 'Hora',
        'temperatura maxima (°c)': 'Temp. Máx (°C)',
        'temperatura minima (°c)': 'Temp. Mín (°C)',
        'temp. max (°c)': 'Temp. Máx (°C)',
        'temp. min (°c)': 'Temp. Mín (°C)',
        'temperatura (°c)': 'Temperatura (°C)',
        'humedad (%)': 'Humedad (%)',
        'humedad relativa (%)': 'Humedad (%)',
        'precipitacion (mm)': 'Precipitación (mm)',
        'precipitacion (mm/h)': 'Precipitación (mm/h)',
        'direccion del viento (°)': 'Dir. Viento (°)',
        'velocidad del viento (m/s)': 'Vel. Viento (m/s)',
        'indice uv (iuv)': 'Índice UV (IUV)',
        'nivel promedio diario (m)': 'Nivel promedio diario (m)',
    }
    def label(h):
        k = key(h)
        if k in aliases:
            return aliases[k]
        # Explicit time and unit only; never infer a measurement from its position.
        hour = re.fullmatch(r'nivel del rio\s+(06|10|14|18)\s*h?\s*\(m\)', k)
        if hour:
            return 'Nivel del río (m) '+hour.group(1)
        temp = re.fullmatch(r'temperatura \(°c\) · (max(?:ima)?\.?|min(?:ima)?\.?)', k)
        if temp:
            return ('Temp. Máx (°C)' if temp.group(1).startswith('max') else 'Temp. Mín (°C)')
        return str(h).strip()
    tail = [label(h) for h in headers[1:]]
    cols = ['Año', 'Mes', 'Día', *tail]
    if any(not c for c in cols) or len({key(c) for c in cols}) != len(cols):
        raise ValueError('Encabezados vacíos o duplicados: se requiere revisión de la fuente')
    return cols


def data_row(row, width):
    if len(row) != width:
        raise ValueError(f'Fila de {len(row)} campos; se esperaban {width}. No se rellenan ni desplazan campos automáticamente.')
    d = parse_day(row[0])
    return [f'{d.year:04d}', f'{d.month:02d}', f'{d.day:02d}', *row[1:]]


def footer(row):
    return bool(row and all(not c.strip() for c in row[1:]) and re.match(r'^\s*(?:Fuente|Leyenda)\s*:', row[0], re.I))


@lru_cache(maxsize=1)
def station_catalog():
    return json.loads((Path(__file__).resolve().parents[1] / 'data' / 'estaciones.json').read_text(encoding='utf-8'))

def station_matches(expected, actual, name):
    expected, actual = str(expected).upper(), str(actual).upper()
    if expected == actual:
        return True
    catalog = station_catalog()
    targets = [s for s in catalog if str(s.get('cod','')).upper() == expected]
    owners = [s for s in catalog if actual in {str(s.get(k,'')).upper() for k in ('cod','cod_ui','cod_old')}]
    return len(targets)==1 and len(owners)==1 and owners[0] is targets[0] and key(name)==key(targets[0]['nom'])

def official_csv(raw, expected_code=None, expected_month=None):
    """Read the exact public-export format supplied by the PUYU user; preserve raw bytes elsewhere."""
    if not 0 < len(raw) <= MAX_BYTES:
        raise ValueError('Tamaño CSV inválido')
    text = raw.decode('utf-8-sig')
    first, sep, rest = text.partition('\n')
    match = META.fullmatch(first.rstrip('\r')) if sep else None
    lines = csv.reader(io.StringIO(rest, newline=''), delimiter=',', strict=True)
    if not match:
        raise ValueError('Formato oficial no reconocido: faltan estación, código y periodo')
    station, code, month = match.groups()
    date.fromisoformat(month + '-01')
    if expected_code and not station_matches(expected_code, code, station):
        raise ValueError(f'Código de estación inesperado: {code} (solicitado {expected_code})')
    if expected_month and month != expected_month:
        raise ValueError(f'Periodo del CSV inesperado: {month} (solicitado {expected_month})')
    headers = next(lines, [])
    cols = canonical_headers(headers)
    rows, notes, ended = [], [], False
    for row in lines:
        if not row or (len(row) == 1 and not row[0].strip()):
            if rows:
                ended = True
            continue
        if re.match(r'^\s*(?:Fuente|Leyenda)\s*:', row[0], re.I):
            notes.append(','.join(row)); ended = True; continue
        if ended:
            raise ValueError(f'Registro posterior al pie de tabla, línea {lines.line_num+1}')
        try:
            rows.append(data_row(row, len(headers)))
        except ValueError as exc:
            raise ValueError(f'Línea {lines.line_num+1}: {exc}') from exc
    if not rows or not any('-'.join(r[:2]) == month for r in rows):
        raise ValueError('No hay registros del periodo declarado')
    return {'station': station, 'code': code, 'month': month, 'headers': headers, 'cols': cols, 'rows': rows, 'notes': notes}


def is_official(raw):
    return bool(re.match(r'^Estación:', raw[:80].decode('utf-8-sig',errors='ignore'), re.I))


def csv_text(cols, rows, separator=';'):
    out = io.StringIO(newline='')
    writer = csv.writer(out, delimiter=separator, lineterminator='\n')
    writer.writerow(cols); writer.writerows(rows)
    return out.getvalue()


def html_table(html):
    """Use the actual header grid, not fixed station schemas. Preserve all data rows and empty cells.
    Reject ambiguous cell merges in data. Recognize only explicit footers, never discard arbitrary rows.
    """
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(html, 'html.parser')
    table = soup.find('table', id='dataTable') or soup.find('table')
    if not table:
        raise ValueError('Tabla ausente')
    trs = [r for r in table.find_all('tr') if r.find_parent('table') is table]
    def cells(tr):
        return tr.find_all(['td','th'], recursive=False)
    def text(cell):
        return cell.get_text(' ', strip=True)
    header_rows, rows, notes = [], [], []
    start_header = False; started = False; ended = False
    for idx, tr in enumerate(trs, 1):
        cs = cells(tr)
        if not cs:
            if started:
                raise ValueError(f'Fila HTML vacía después de los datos: {idx}')
            continue
        vals = [text(c) for c in cs]
        if any(re.search(r'(?:Fatal error|Warning|Parse error|thrown in)\s*[: ]', s, re.I) for s in vals):
            raise ValueError(f'Error del servidor en fila {idx}')
        try:
            parse_day(vals[0]); is_data = True
        except ValueError:
            is_data = False
        if is_data:
            if ended:
                raise ValueError(f'Dato posterior al pie de tabla (fila HTML {idx})')
            if any(int(c.get('rowspan', 1)) != 1 or int(c.get('colspan', 1)) != 1 for c in cs):
                raise ValueError(f'Celdas combinadas en datos (fila HTML {idx})')
            if not start_header:
                raise ValueError('No se encontró encabezado de fecha antes de los registros')
            started = True
            rows.append((idx, vals))
        elif started:
            if footer(vals):
                notes.append(vals[0]); ended = True
            else:
                raise ValueError(f'Fila no reconocida dentro de la tabla (fila HTML {idx})')
        else:
            if is_date_header(vals[0]):
                start_header = True
            if start_header:
                header_rows.append(cs)
    if not rows or not header_rows:
        raise ValueError('Tabla sin registros verificables o encabezado explícito')
    # Expand only actual header spans; never create fields for data rows.
    grid = {}
    height = len(header_rows)
    for i, cs in enumerate(header_rows):
        col = 0
        for c in cs:
            while (i,col) in grid: col += 1
            rs, span = int(c.get('rowspan', 1)), int(c.get('colspan', 1))
            if not 1 <= rs <= height-i or not 1 <= span <= 256:
                raise ValueError('Combinación de encabezados fuera de rango')
            for yy in range(i,i+rs):
                for xx in range(col,col+span):
                    if (yy,xx) in grid:
                        raise ValueError('Encabezados combinados ambiguos')
                    grid[yy,xx] = text(c)
            col += span
    width = max(j for _,j in grid)+1
    if width > 256 or any((i,j) not in grid for i in range(height) for j in range(width)):
        raise ValueError('Encabezados HTML incompletos o desalineados')
    headers=[]
    for j in range(width):
        parts=[]
        for i in range(height):
            v=grid[i,j]
            if v and (not parts or v!=parts[-1]): parts.append(v)
        headers.append(' · '.join(parts))
    cols=canonical_headers(headers)
    result=[]
    for idx, row in rows:
        try: result.append(data_row(row,width))
        except ValueError as exc: raise ValueError(f'Fila HTML {idx}: {exc}') from exc
    return {'headers':headers,'cols':cols,'rows':result,'notes':notes}
