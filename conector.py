"""Conector temporal PUYU. Ejecutar desde Windows con Python y Garúa instalados."""
import argparse
import csv
import hashlib
import io
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
from datetime import UTC, date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from mimetypes import guess_type
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError

ROOT = Path(__file__).resolve().parent
MOTOR_SRC = ROOT / 'third_party' / 'garua_engine' / 'src'
sys.path.insert(0, str(MOTOR_SRC))
from garua.utils.puyu_csv import official_csv, is_official
MAX_BYTES = 20 * 1024 * 1024
MAX_JOBS = 10000
SOURCE = 'SENAMHI'
LABELS = {'pending': 'Pendiente', 'running': 'En proceso', 'ok': 'CSV obtenido',
          'no_data': 'Mes ausente en la fuente', 'access': 'Error de acceso o ejecución',
          'invalid': 'CSV no procesable', 'cancelled': 'Cancelado'}
STATIC = {'senamhi-csv.js','modeling.js','exports.js','methods.js','visualization.js','guidance.js','scientific.js','notebook.js','runtime-worker.js','transformation.js','eda.js','eda-math.js','third_party/plotly/plotly.min.js','importer.js','third_party/papaparse/papaparse.min.js','index.html', 'style.css', 'lab.css', 'lab.js', 'core.js', 'charts.js', 'data-view.js',
          'catalog.js', 'boundaries.js', 'periods.js', 'explorer.js', 'acquisition.js',
          'portada.webp', 'mascota.webp', 'mascota-55.webp','model-art-55.webp','school-art-55.webp','river-55.webp','header-55.webp','textile-55.webp','logo-55.webp','model-top-55.webp','cultura-panel.webp', 'cordillera.webp', 'manto.webp', 'andenes.webp', 'paisaje.svg', 'llamas.webp', 'third_party/leaflet/leaflet.js',
          'third_party/leaflet/leaflet.css', 'puyu-ui265.css', 'mural-investiga-integrado.webp', 'mural-modela-integrado.webp', 'mural-aprende-integrado.webp'}


def parse_date(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
        raise ValueError('Fecha inválida')
    return date.fromisoformat(value)


def expand(items, catalog, today):
    if not isinstance(items, list) or not 1 <= len(items) <= len(catalog):
        raise ValueError('Selecciona estaciones del catálogo')
    jobs, seen = [], set()
    for item in items:
        if not isinstance(item, dict):
            raise ValueError('Solicitud inválida')
        code = item.get('code')
        if not isinstance(code, str) or not re.fullmatch(r'[A-Z0-9]{5,12}', code) or code not in catalog or code in seen:
            raise ValueError('Código de estación desconocido o repetido')
        seen.add(code)
        start, end = parse_date(item.get('from')), parse_date(item.get('to'))
        if not date(2000, 1, 1) <= start <= end <= today:
            raise ValueError('El conector admite periodos desde 2000 hasta hoy')
        month = start.replace(day=1)
        while month <= end:
            jobs.append({'code': code, 'station': catalog[code], 'from': start.isoformat(), 'to': end.isoformat(),
                         'month': month.strftime('%Y-%m'), 'state': 'pending', 'files': []})
            if len(jobs) > MAX_JOBS:
                raise ValueError('Máximo 10 000 combinaciones de estación y mes por cola')
            month = (month.replace(day=28) + timedelta(days=4)).replace(day=1)
    return jobs


def inspect_csv(path, requested_month, expected_code=None):
    if not 0 < path.stat().st_size <= MAX_BYTES:
        raise ValueError('Tamaño CSV inválido')
    raw = path.read_bytes()
    extra = {}
    if is_official(raw):
        parsed = official_csv(raw, expected_code, requested_month)
        columns = parsed['cols']
        rows_in = [dict(zip(columns, r)) for r in parsed['rows']]
        extra = {'acquisitionMethod':'senamhi-official', 'sourceHeaders':parsed['headers'],
                 'sourceNotes':parsed['notes'], 'sourceStation':parsed['station'],
                 'sourceCode':parsed['code'], 'sourcePeriod':parsed['month']}
    else:
        reader = csv.DictReader(io.StringIO(raw.decode('utf-8-sig'), newline=''), delimiter=';', strict=True)
        columns = reader.fieldnames
        if not columns or len(columns) != len(set(columns)) or not all(c.strip() for c in columns) or not {'Año', 'Mes', 'Día'} <= set(columns):
            raise ValueError('Encabezados inesperados')
        rows_in = []
        for row in reader:
            if None in row or any(value is None for value in row.values()):
                received = sum(row.get(c) is not None for c in columns) + len(row.get(None, []))
                raise ValueError(f'Fila irregular (línea física final {reader.line_num}): {received} campos; se esperaban {len(columns)}')
            rows_in.append(row)
        sidecar = path.with_suffix('.procedencia.json')
        if sidecar.is_file():
            info = json.loads(sidecar.read_text(encoding='utf-8'))
            if not isinstance(info,dict):
                raise ValueError('Procedencia de tabla inválida')
            if info.get('method') != 'garua-html-dynamic' or info.get('month') != requested_month or (expected_code and str(info.get('code')) != expected_code):
                raise ValueError('Procedencia de la tabla no coincide con la solicitud')
            htmlname = info.get('html')
            if not isinstance(htmlname,str) or Path(htmlname).name != htmlname:
                raise ValueError('Ruta de evidencia HTML inválida')
            htmlpath = path.parent / htmlname
            if not htmlpath.is_file() or htmlpath.is_symlink() or hashlib.sha256(htmlpath.read_bytes()).hexdigest() != info.get('htmlSha256'):
                raise ValueError('Evidencia de tabla HTML no verificable')
            extra = {'acquisitionMethod':'garua-html-dynamic','sourceHeaders':info['headers'],
                     'sourceNotes':info.get('notes', []),'htmlSha256':info['htmlSha256'],
                     'sourceCode':info.get('code'),'sourcePeriod':info.get('month')}
        else:
            extra = {'acquisitionMethod':'legacy-csv'}
    dates, all_dates, outside_dates = set(), set(), set()
    outside_rows = 0
    for row in rows_in:
        day = date(*(int(row[key]) for key in ('Año','Mes','Día'))).isoformat()
        all_dates.add(day)
        if day[:7] != requested_month:
            outside_rows += 1
            outside_dates.add(day)
        else:
            dates.add(day)
    if not dates:
        raise ValueError('No hay filas verificables del mes solicitado; CSV conservado temporalmente')
    rows = len(rows_in)
    return {'name':path.name,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),
            'rows':rows,'first':min(dates),'last':max(dates),'observedDays':len(dates),
            'days':sorted(dates),'monthRows':rows-outside_rows,'outsideRows':outside_rows,
            'outsideDays':sorted(outside_dates),'fileFirst':min(all_dates),'fileLast':max(all_dates),**extra}


def motor_env(directory=None):
    env = {k:v for k,v in os.environ.items() if not k.startswith('GARUA_')}
    env.update(PYTHONPATH=str(MOTOR_SRC), PYTHONUTF8='1', PYTHONIOENCODING='utf-8',
               PYTHONDONTWRITEBYTECODE='1', NO_COLOR='1')
    # Respect an explicitly configured local browser; do not substitute a different service endpoint.
    if os.environ.get('GARUA_BROWSER_PATH'):
        env['GARUA_BROWSER_PATH'] = os.environ['GARUA_BROWSER_PATH']
    if directory is not None:
        env.update(GARUA_OUTPUT_DIR=str(directory), GARUA_MAX_RETRIES='1')
    return env


def motor_command():
    if not (MOTOR_SRC/'garua'/'scraping'/'puyu_export.py').is_file():
        raise RuntimeError('No se encuentra el motor incluido; extrae el ZIP completo de PUYU')
    venv = ROOT / '.venv-puyu' / ('Scripts/python.exe' if os.name=='nt' else 'bin/python')
    candidates = [venv, Path(sys.executable).resolve()]
    # Reuse dependencies of an existing Windows Garúa environment if its interpreter is nearby.
    # Never run the globally installed Garúa itself, or change that environment.
    installed = shutil.which('garua.exe') or shutil.which('garua')
    if installed:
        adjacent=Path(installed).resolve().parent
        candidates.extend([adjacent/('python.exe' if os.name=='nt' else 'python'),
                           adjacent.parent/('python.exe' if os.name=='nt' else 'bin/python')])
    details=[]
    for candidate in dict.fromkeys(candidates):
        if not candidate.is_file():
            continue
        try:
            check = subprocess.run([str(candidate),'-B','-c',
                'import garua, garua.scraping.scraper; print(garua.__file__)'],
                cwd=ROOT, env=motor_env(), capture_output=True, text=True, encoding='utf-8', timeout=45)
            if check.returncode==0 and str(MOTOR_SRC).casefold() in check.stdout.casefold():
                return [str(candidate),'-B','-m','garua']
            details.append(str(candidate)+': '+check.stderr[-800:])
        except (OSError,subprocess.SubprocessError) as exc:
            details.append(str(candidate)+': '+str(exc))
    raise RuntimeError('El motor incluido no puede iniciar. Ejecuta PREPARAR_MOTOR.bat y vuelve a abrir PUYU.\n'+'\n'.join(details)[-2200:])


class Acquisition:
    def __init__(self, garua, work, catalog):
        self.garua, self.work, self.catalog = garua, work, catalog
        self.lock = threading.Lock()
        self.jobs, self.files = [], {}
        self.token = secrets.token_urlsafe(32)
        self.queue = None
        self.paused = False
        self.cancelled = False
        self.worker = None
        self.started = self.ended = None
        self.command = list(garua) if isinstance(garua,(list,tuple)) else [garua]
        self.version = subprocess.check_output([*self.command, '--version'], cwd=ROOT, env=motor_env(), timeout=20, text=True, encoding='utf-8').strip()

    def start(self, items):
        if self.worker and self.worker.is_alive():
            raise ValueError('Ya hay una cola activa')
        today = datetime.now(timezone(timedelta(hours=-5))).date()
        jobs = expand(items, self.catalog, today)
        self.queue = secrets.token_hex(12)
        self.jobs, self.files = jobs, {}
        self.paused = self.cancelled = False
        self.started, self.ended = time.monotonic(), None
        self.launch()

    def launch(self):
        self.worker = threading.Thread(target=self.run, daemon=True)
        self.worker.start()

    def run(self):
        while True:
            with self.lock:
                pending = next((i for i, job in enumerate(self.jobs) if job['state'] == 'pending'), None)
                if pending is None or self.paused or self.cancelled:
                    if pending is None:
                        self.ended = time.monotonic()
                    self.worker = None
                    return
                job = self.jobs[pending]
                job['state'] = 'running'
            try:
                state, files = self.download(pending, job)
            except Exception as exc:
                job['detail'] = f'Error interno de adquisición: {type(exc).__name__}: {exc}'
                state, files = 'access', []
            with self.lock:
                job['state'] = state
                job['files'] = files
                if state == 'access':
                    self.paused = True
            time.sleep(1)

    def download(self, index, job):
        directory = self.work / self.queue / f'{index}-{secrets.token_hex(5)}'
        try:
            directory.mkdir(parents=True, exist_ok=False)
            year, month = job['month'].split('-')
            env = motor_env(directory)
            command = [*self.command, '-s', job['code'], '-m', 'month', '-y', year,
                       '--month', month, '-o', str(directory)]
            with (directory / 'ejecucion.txt').open('wb') as log:
                result = subprocess.run(command, cwd=directory, stdin=subprocess.DEVNULL,
                                        stdout=log, stderr=subprocess.STDOUT,
                                        env=env, shell=False, timeout=210)
            with (directory / 'ejecucion.txt').open('rb') as log:
                output = log.read(256_000).decode('utf-8', errors='replace')
            csvs = [path for path in directory.rglob('*.csv')
                    if path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(directory)]
            structural = re.findall(r'PUYU_ESTRUCTURA: ([^\r\n]+)', output)
            access = re.findall(r'PUYU_ACCESO: ([^\r\n]+)', output)
            if not csvs:
                if access:
                    job['detail'] = access[-1][:600]
                    return 'access', []
                if structural:
                    job['detail'] = structural[-1][:600]+' · Evidencia HTML conservada en REPORTES/adquisiciones.'
                    return 'invalid', []
                if 'No se encontraron opciones para los criterios especificados' in output:
                    return 'no_data', []
                if 'TimeoutError' in output or 'time ran out while waiting' in output:
                    job['detail'] = 'SENAMHI: tiempo de espera agotado al preparar la página o consultar datos. Consulta ejecucion.txt y reintenta manualmente.'
                    return 'access', []
                job['detail'] = f'El motor no generó CSV (código de salida {result.returncode}). Consulta ejecucion.txt.'
                return 'access', []
            accepted, errors, seen = [], [], set()
            job.setdefault('recoveryFiles', [])
            for path in sorted(csvs):
                try:
                    meta = inspect_csv(path, job['month'], job['code'])
                    if meta['acquisitionMethod']=='legacy-csv':
                        raise ValueError('CSV sin evidencia del motor modificado: no se incorpora automáticamente')
                except (ValueError, csv.Error, OSError, KeyError, TypeError) as exc:
                    errors.append(f'{path.name}: {exc}')
                    self.record_error(directory, exc)
                    if 0 < path.stat().st_size <= MAX_BYTES:
                        raw = path.read_bytes()
                        recovery = {'id': secrets.token_hex(16), 'name': path.name, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest(), 'error': str(exc)}
                        with self.lock:
                            self.files[recovery['id']] = (path, recovery)
                            job['recoveryFiles'].append(recovery)
                    continue
                if meta['sha256'] in seen:
                    continue
                seen.add(meta['sha256'])
                meta.update(id=secrets.token_hex(16), code=job['code'], station=job['station'],
                            requestedFrom=job['from'], requestedTo=job['to'], month=job['month'],
                            acquiredAt=datetime.now(UTC).isoformat(), source=SOURCE, garua=self.version)
                with self.lock:
                    self.files[meta['id']] = (path, meta)
                accepted.append(meta)
            notes = (access+structural+errors)[:10]
            if result.returncode != 0:
                notes.append(f'Garúa terminó con código {result.returncode}; se conservaron los CSV verificables.')
            job['detail'] = ' | '.join(notes)
            with (directory / 'procedencia.json').open('w', encoding='utf-8') as handle:
                json.dump(accepted, handle, ensure_ascii=False, indent=2)
            return ('access' if access else 'ok' if accepted else 'invalid'), accepted
        except (subprocess.SubprocessError, OSError) as exc:
            self.record_error(directory, exc)
            job['detail'] = f'{type(exc).__name__}: {exc}'
            return 'access', []
        except (ValueError, csv.Error) as exc:
            self.record_error(directory, exc)
            job['detail'] = f'{type(exc).__name__}: {exc}'
            return 'invalid', []

    @staticmethod
    def record_error(directory, error):
        try:
            with (directory / 'ejecucion.txt').open('a', encoding='utf-8') as log:
                log.write(f'\nPUYU: {type(error).__name__}: {error}\n')
        except OSError:
            pass

    def control(self, action):
        if not self.jobs:
            raise ValueError('No hay cola')
        if action == 'pause':
            self.paused = True
        elif action == 'resume' and not self.cancelled:
            self.paused = False
            if not self.worker:
                self.launch()
        elif action == 'cancel':
            self.cancelled = True
            for job in self.jobs:
                if job['state'] == 'pending':
                    job['state'] = 'cancelled'
        elif action == 'retry' and not self.worker:
            if not any(job['state'] in {'access', 'invalid', 'cancelled'} for job in self.jobs):
                raise ValueError('No hay trabajos recuperables')
            for job in self.jobs:
                if job['state'] in {'access', 'invalid', 'cancelled'}:
                    job['state'] = 'pending'
                    job.pop('detail', None)
            self.paused = self.cancelled = False
            self.ended = None
            self.launch()
        else:
            raise ValueError('Acción no disponible')

    def status(self):
        elapsed = (self.ended or time.monotonic()) - self.started if self.started is not None else 0
        return {'queue': self.queue, 'jobs': self.jobs, 'paused': self.paused, 'cancelled': self.cancelled,
                'running': bool(self.worker), 'elapsed': int(elapsed), 'labels': LABELS}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def ai_models(data):
    provider, key = data.get('provider'), data.get('key')
    urls = {'OpenAI':'https://api.openai.com/v1/models','Gemini':'https://generativelanguage.googleapis.com/v1beta/models','Claude':'https://api.anthropic.com/v1/models','DeepSeek':'https://api.deepseek.com/models','Groq':'https://api.groq.com/openai/v1/models','Mistral':'https://api.mistral.ai/v1/models','Ollama':'http://127.0.0.1:11434/api/tags'}
    if provider not in urls or not isinstance(key,str) or (provider!='Ollama' and not key.strip()) or len(key)>512 or data.get('confirmed') is not True:
        raise ValueError('Selecciona proveedor, introduce clave y autoriza la consulta.')
    headers={'Authorization':'Bearer '+key.strip()} if provider!='Claude' else {'x-api-key':key.strip(),'anthropic-version':'2023-06-01'}
    if provider == 'Ollama':
        headers = {}
    elif provider == 'Gemini':
        headers = {'x-goog-api-key':key.strip()}
    try:
        with build_opener(NoRedirect()).open(Request(urls[provider],headers=headers),timeout=25) as response:
            raw=json.loads(response.read(2_000_000))
        if provider == 'Ollama':
            models=sorted({m['name'] for m in raw.get('models',[]) if isinstance(m,dict) and isinstance(m.get('name'),str) and re.fullmatch(r'[A-Za-z0-9_./:-]{1,120}',m['name'])})
        elif provider == 'Gemini':
            models=sorted({m['name'].removeprefix('models/') for m in raw.get('models',[]) if isinstance(m,dict) and isinstance(m.get('name'),str) and 'generateContent' in m.get('supportedGenerationMethods',[]) and re.fullmatch(r'models/[A-Za-z0-9_.:-]{1,120}',m['name'])})
        else:
            models=sorted(set(m['id'] for m in raw.get('data',[]) if isinstance(m,dict) and isinstance(m.get('id'),str) and re.fullmatch(r'[A-Za-z0-9_./:-]{1,160}',m['id']) and m.get('active') is not False and (provider!='Mistral' or not isinstance(m.get('capabilities'),dict) or m['capabilities'].get('completion_chat') is not False)))
        return {'models':models,'partial':bool(raw.get('has_more') or raw.get('nextPageToken'))}
    except HTTPError as exc:
        raise ValueError(f'{provider} HTTP {exc.code}: no se pudo listar modelos. Revisa permisos, clave o cuota.') from None
    except (URLError,TimeoutError,OSError,ValueError):
        raise ValueError('No se pudo consultar el catálogo del proveedor.') from None


def ai_query(data):
    key, model, text = (data.get(k) for k in ('key', 'model', 'input'))
    probe = data.get('probe') is True
    provider = data.get('provider', 'OpenAI')
    if not isinstance(key,str) or (provider!='Ollama' and not key.strip()) or not all(isinstance(v,str) and v.strip() for v in (model,text)):
        raise ValueError('Completa la clave, modelo y consulta.')
    if len(key) > 512 or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,120}' if provider=='Gemini' else r'[A-Za-z0-9_./:-]{1,160}', model) or len(text.encode('utf-8')) > 180000:
        raise ValueError('Modelo, clave o contexto excede el formato admitido. Reduce el contexto explícitamente.')
    if data.get('confirmed') is not True:
        raise ValueError('Autoriza el envío al proveedor antes de consultar.')
    provider = data.get('provider', 'OpenAI')
    endpoints = {'OpenAI':'https://api.openai.com/v1/responses', 'Gemini':'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'DeepSeek':'https://api.deepseek.com/chat/completions', 'Groq':'https://api.groq.com/openai/v1/chat/completions', 'Mistral':'https://api.mistral.ai/v1/chat/completions', 'Claude':'https://api.anthropic.com/v1/messages','Ollama':'http://127.0.0.1:11434/api/chat'}
    if provider not in endpoints:
        raise ValueError('Proveedor no habilitado.')
    headers = {'Authorization':'Bearer '+key,'Content-Type':'application/json'}
    if provider == 'Ollama':
        headers={'Content-Type':'application/json'}
        payload={'model':model,'messages':[{'role':'user','content':text}],'stream':False,'options':{'num_predict':512 if probe else 4096}}
    elif provider == 'Gemini':
        headers = {'x-goog-api-key':key.strip(),'Content-Type':'application/json'}
        endpoints[provider] = 'https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent'
        payload = {'contents':[{'role':'user','parts':[{'text':text}]}], 'generationConfig':{'maxOutputTokens':1024 if probe else 4096}}
    elif provider == 'OpenAI':
        payload = {'model':model,'input':text,'store':False,'max_output_tokens':512 if probe else 4096}
    elif provider == 'Claude':
        headers = {'x-api-key':key,'anthropic-version':'2023-06-01','Content-Type':'application/json'}
        payload = {'model':model,'messages':[{'role':'user','content':text}],'max_tokens':512 if probe else 4096}
    else:
        payload = {'model':model,'messages':[{'role':'user','content':text}],'stream':False}
        payload['max_completion_tokens' if provider=='Groq' else 'max_tokens']=1024 if probe else 4096
    req = Request(endpoints[provider], data=json.dumps(payload).encode(), headers=headers, method='POST')
    try:
        with build_opener(NoRedirect()).open(req, timeout=90) as response:
            raw = json.loads(response.read(2_000_000))
        if provider == 'Ollama':
            parts=[raw.get('message',{}).get('content','')]
        elif provider == 'OpenAI':
            parts = [c.get('text','') for item in raw.get('output',[]) if item.get('type')=='message' for c in item.get('content',[]) if c.get('type')=='output_text']
        elif provider == 'Gemini':
            parts = [p.get('text','') for c in raw.get('candidates',[]) for p in c.get('content',{}).get('parts',[]) if not p.get('thought')]
        elif provider == 'Claude':
            parts = [c.get('text','') for c in raw.get('content',[]) if c.get('type')=='text']
        else:
            parts = [c.get('message',{}).get('content') or '' for c in raw.get('choices',[])]
        parts=[p for p in parts if isinstance(p,str) and p.strip()]
        if not parts:
            raise RuntimeError('El proveedor respondió sin texto utilizable. Comprueba si el modelo admite conversación o si bloqueó la respuesta.')
        return {'text':'\n'.join(parts), 'usage':raw.get('usage',raw.get('usageMetadata',{})), 'status':raw.get('status','recibida')}
    except HTTPError as exc:
        hints={400:'Revisa el identificador del modelo y el formato de consulta.',401:'Clave API inválida o revocada.',402:'Créditos o facturación del proveedor.',403:'La clave no tiene permiso para este servicio o modelo.',404:'Modelo o endpoint no disponible.',429:'Cuota o límite de solicitudes del modelo. Revisa tu cuenta y reintenta.',500:'Error temporal del proveedor.',503:'Proveedor temporalmente no disponible.'}
        detail=''
        try:
            body=json.loads(exc.read(64000)); err=body.get('error',{}); err=err if isinstance(err,dict) else {}; codes=[str(err.get(k,'')) for k in ('code','status','type')]; safe=[c for c in codes if re.fullmatch(r'[A-Za-z0-9_.-]{1,80}',c) and c!=key]; detail=(' · código: '+', '.join(safe)) if safe else ''
            if provider=='Gemini' and exc.code==429:
                for item in err.get('details',[]):
                    if isinstance(item,dict) and str(item.get('@type','')).endswith('QuotaFailure'):
                        ids=[v.get('quotaId','') for v in item.get('violations',[]) if isinstance(v,dict)]; ids=[x for x in ids if isinstance(x,str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,100}',x)];
                        if ids: detail+=' · cuota: '+', '.join(ids[:3])
                        for v in item.get('violations',[]):
                            val=v.get('quotaValue') if isinstance(v,dict) else None
                            if isinstance(val,(int,str)) and str(val).isdigit(): detail+=' · límite informado: '+str(val); break
                    if isinstance(item,dict) and str(item.get('@type','')).endswith('RetryInfo'):
                        delay=item.get('retryDelay','');
                        if isinstance(delay,str) and re.fullmatch(r'\d+(?:\.\d+)?s',delay): detail+=' · espera sugerida: '+delay
                msg=err.get('message','')
                zero=re.search(r'\blimit\s*:\s*0\b',msg,re.I) if isinstance(msg,str) else None
                if zero: detail+=' · el proveedor informa límite 0'
            retry=exc.headers.get('Retry-After','') if exc.headers else ''
            if retry.isdigit(): detail+=' · reintentar después de '+retry+' s'
        except Exception: pass
        raise ValueError(f'{provider} HTTP {exc.code}: '+hints.get(exc.code,'Consulta rechazada por el proveedor.')+detail) from None
    except RuntimeError as exc:
        raise ValueError(str(exc)) from None
    except (URLError, TimeoutError, OSError, ValueError):
        raise ValueError('No se pudo completar la consulta al proveedor. Comprueba la conexión.') from None


class Handler(BaseHTTPRequestHandler):
    def send(self, data, kind='application/json; charset=utf-8', status=200):
        self.send_response(status)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def json(self, data, status=200):
        self.send(json.dumps(data, ensure_ascii=False).encode(), status=status)

    def allowed(self, api=False, token=True):
        if self.headers.get('Host') != self.server.host:
            return False
        if not api:
            return True
        if self.headers.get('Sec-Fetch-Site') != 'same-origin':
            return False
        if self.command == 'POST' and self.headers.get('Origin') != self.server.origin:
            return False
        supplied = self.headers.get('X-Puyu-Token', '')
        return not token or secrets.compare_digest(supplied.encode('utf-8'), self.server.state.token.encode())

    def do_GET(self):
        path = urlsplit(self.path).path
        api = path.startswith('/api/')
        if not self.allowed(api, token=path != '/api/session'):
            self.json({'error': 'Solicitud local rechazada'}, 403)
            return
        state = self.server.state
        if path == '/api/session':
            self.json({'token': state.token, 'version': state.version})
            return
        if path == '/api/status':
            with state.lock:
                self.json(state.status())
            return
        if api:
            file_id = path.removeprefix('/api/file/')
            with state.lock:
                match = state.files.get(file_id) if path.startswith('/api/file/') else None
            if match:
                try:
                    data = match[0].read_bytes()
                    if len(data) == match[1]['bytes'] and hashlib.sha256(data).hexdigest() == match[1]['sha256']:
                        self.send(data, 'text/csv; charset=utf-8')
                        return
                except OSError:
                    pass
            self.json({'error': 'Archivo no disponible'}, 404)
            return
        name = path.lstrip('/') or 'index.html'
        if name not in STATIC:
            self.json({'error': 'Recurso no disponible'}, 404)
            return
        file = ROOT / name
        self.send(file.read_bytes(), guess_type(name)[0] or 'application/octet-stream')

    def do_POST(self):
        if not self.allowed(api=True):
            self.json({'error': 'Solicitud local rechazada'}, 403)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 256_000 or self.headers.get_content_type() != 'application/json':
                raise ValueError('Formato de solicitud inválido')
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError('Solicitud inválida')
            state = self.server.state
            if self.path == '/api/ai/models':
                self.json(ai_models(data))
                return
            if self.path == '/api/ai':
                self.json(ai_query(data))
                return
            with state.lock:
                if self.path == '/api/start':
                    state.start(data.get('items'))
                elif self.path == '/api/control':
                    state.control(data.get('action'))
                else:
                    self.json({'error': 'Ruta no disponible'}, 404)
                    return
                self.json(state.status())
        except (ValueError, UnicodeError) as exc:
            self.json({'error': str(exc)}, 400)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    try:
        garua = motor_command()
    except (RuntimeError, OSError, subprocess.SubprocessError) as exc:
        parser.error(str(exc))
    text = (ROOT / 'catalog.js').read_text(encoding='utf-8-sig')
    catalog = {station['cod']: station['nom'] for station in json.loads(text[text.index('['):text.rindex(']')+1])}
    work = (ROOT.parent / 'REPORTES' / 'adquisiciones').resolve()
    if not work.is_relative_to(ROOT.parent):
        parser.error('La carpeta de informes no está dentro del directorio de desarrollo')
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        server.host = f'127.0.0.1:{server.server_port}'
        server.origin = 'http://' + server.host
        server.state = Acquisition(garua, work, catalog)
        print(f'PUYU: {server.origin} ({server.state.version})', flush=True)
        if args.open:
            candidates = [Path(os.environ.get('ProgramFiles(x86)', r'C:\Program Files (x86)')) / 'Microsoft/Edge/Application/msedge.exe',
                          Path(os.environ.get('ProgramFiles', r'C:\Program Files')) / 'Google/Chrome/Application/chrome.exe']
            executable = next((candidate for candidate in candidates if candidate.is_file()), None)
            if executable:
                subprocess.Popen([str(executable), server.origin], shell=False)
            else:
                print('Abre la dirección indicada en Edge o Chrome.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()


