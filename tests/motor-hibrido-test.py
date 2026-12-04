"""Pruebas aisladas, sin red: archivo oficial real y tablas/descargas simuladas."""
import asyncio
import csv
import hashlib
import html
import io
import json
import runpy
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'third_party/garua_engine/src'))
from garua.utils.puyu_csv import official_csv, html_table, csv_text
from garua.scraping.puyu_export import try_official_export, ExportReviewRequired
fixture=ROOT/'tests/fixtures/111286_202601.csv'
raw=fixture.read_bytes()
connector=runpy.run_path(str(ROOT/'conector.py'))
inspect_csv=connector['inspect_csv']


def make_html(headers, rows):
    tag=lambda k,c:f'<{k}>'+html.escape(c)+f'</{k}>'
    return '<table id="dataTable"><tr>'+''.join(tag('th',c) for c in headers)+'</tr>'+''.join('<tr>'+''.join(tag('td',c) for c in r)+'</tr>' for r in rows)+'</table>'


class Integrity(unittest.TestCase):
    def test_real_original_full_cell_comparison(self):
        d=official_csv(raw,'111286','2026-01')
        reader=csv.reader(io.StringIO(raw.decode('utf-8-sig')))
        next(reader); hdr=next(reader); source=[r for r in reader if r and len(r)==8]
        self.assertEqual(len(d['rows']),737)
        self.assertEqual(d['headers'],hdr)
        self.assertEqual([r[3:] for r in d['rows']],[r[1:] for r in source])
        self.assertTrue(all(r[5]=='S/D' for r in d['rows']))
        self.assertEqual(d['cols'][-1],'Índice UV (IUV)')
        self.assertEqual(d['rows'][0],['2026','01','01','00:00','20.1','S/D','87','250','0.1','0.32'])
        self.assertEqual(len(d['notes']),2)
        meta=inspect_csv(fixture,'2026-01','111286')
        self.assertEqual(meta['rows'],737)
        self.assertEqual(meta['acquisitionMethod'],'senamhi-official')
        self.assertEqual(meta['sha256'],hashlib.sha256(raw).hexdigest())
        self.assertEqual(fixture.read_bytes(),raw)
    def test_python_js_parity_all_cells(self):
        text=subprocess.check_output(['node','-e',"const fs=require('fs'),S=require('./senamhi-csv');console.log(JSON.stringify(S.parse(fs.readFileSync('tests/fixtures/111286_202601.csv','utf8'),{code:'111286',month:'2026-01'})));"],cwd=ROOT,encoding='utf-8')
        self.assertEqual(json.loads(text),official_csv(raw,'111286','2026-01'))
    def test_official_wrong_station_month_rejected(self):
        for code,month in [('240108','2026-01'),('111286','2026-02')]:
            with self.assertRaises(ValueError): official_csv(raw,code,month)
    def test_html_same_737_rows_as_reference(self):
        reader=csv.reader(io.StringIO(raw.decode('utf-8-sig'))); next(reader); headers=next(reader)
        rows=[r for r in reader if r and len(r)==len(headers)]
        d=html_table(make_html(headers,rows)); o=official_csv(raw)
        self.assertEqual(d['headers'],headers); self.assertEqual(d['cols'],o['cols']); self.assertEqual(d['rows'],o['rows'])
    def test_hydrological_schema_not_fixed(self):
        headers=['AÑO / MES / DÍA','NIVEL DEL RIO 06H (m)','NIVEL DEL RIO 10H (m)','NIVEL DEL RIO 14H (m)','NIVEL DEL RIO 18H (m)','NIVEL PROMEDIO DIARIO (m)']
        rows=[['2026-01-01','7.32','7.33','7.30','7.29','7.31']]
        result=html_table(make_html(headers,rows)); self.assertEqual(len(result['cols']),8); self.assertEqual(result['cols'][-1],'Nivel promedio diario (m)'); self.assertEqual(result['rows'][0][-1],'7.31')
    def test_multirow_header(self):
        source='<table id="dataTable"><tr><th rowspan="2">AÑO / MES / DÍA</th><th colspan="2">Temperatura (°C)</th><th rowspan="2">Humedad (%)</th></tr><tr><th>Máxima</th><th>Mínima</th></tr><tr><td>2026-01-01</td><td>20</td><td>10</td><td>70</td></tr></table>'
        d=html_table(source); self.assertEqual(d['cols'],['Año','Mes','Día','Temp. Máx (°C)','Temp. Mín (°C)','Humedad (%)']); self.assertEqual(d['rows'][0][-3:],['20','10','70'])
    def test_blank_duplicate_codes_preserved(self):
        row=['2026-01-01','','999','-999','-888','T','S/D','a;"b"']
        d=html_table(make_html(['Fecha','V1','Humedad (%)','V3','V4','Precipitación (mm)','V6','V7'],[row,row])); self.assertEqual(len(d['rows']),2); self.assertEqual(d['rows'][0][3:],row[1:]); self.assertEqual(list(csv.reader(io.StringIO(csv_text(d['cols'],d['rows'])),delimiter=';'))[1],d['rows'][0])
    def test_short_row_not_shifted(self):
        with self.assertRaises(ValueError): html_table(make_html(['Fecha','Lluvia','Humedad'],[['2026-01-01','87']]))
    def test_extra_row_not_truncated(self):
        with self.assertRaises(ValueError): html_table(make_html(['Fecha','Lluvia'],[['2026-01-01','S/D','87']]))
    def test_ambiguous_header_not_guessed(self):
        for hdr in [['Fecha',''],['Fecha','A','A'],['Desconocido','A']]:
            with self.subTest(hdr=hdr),self.assertRaises(ValueError): html_table(make_html(hdr,[['2026-01-01']+['1']*(len(hdr)-1)]))
    def test_invalid_date_and_interleaved_footer(self):
        for rows in [[['2026-02-30','1']],[['2026-01-01','1'],['Fuente: SENAMHI',''],['2026-01-02','2']]]:
            with self.assertRaises(ValueError): html_table(make_html(['Fecha','A'],rows))
    def test_no_range_filter(self):
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/'sample.csv'; path.write_text('Año;Mes;Día;Humedad (%)\n2026;01;01;999\n2026;01;02;-999\n2026;01;03;-888\n',encoding='utf-8'); self.assertEqual(inspect_csv(path,'2026-01')['rows'],3)
    def test_evidence_and_queue_download(self):
        # Fake CLI writes the real official export; exercises actual subprocess/connector.
        with tempfile.TemporaryDirectory() as td:
            p=Path(td); fake=p/'fake.py'; fake.write_text('''import sys,pathlib,shutil\nif '--version' in sys.argv:print('Motor de prueba local');sys.exit(0)\nout=pathlib.Path(sys.argv[sys.argv.index('-o')+1]);shutil.copyfile(%r,out/'111286_202601.csv')\n''' % str(fixture),encoding='utf-8')
            a=connector['Acquisition']([sys.executable,str(fake)],p/'work',{'111286':'CARABAYLLO'}); a.queue='test'; job={'code':'111286','station':'CARABAYLLO','month':'2026-01','from':'2026-01-01','to':'2026-01-31'}
            state,files=a.download(0,job); self.assertEqual(state,'ok'); self.assertEqual(files[0]['rows'],737); self.assertEqual(files[0]['acquisitionMethod'],'senamhi-official'); self.assertEqual(a.files[files[0]['id']][0].read_bytes(),raw)
    def test_fallback_evidence_required(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td); path=p/'sample.csv'; path.write_text('Año;Mes;Día;Humedad (%)\n2026;01;01;87\n',encoding='utf-8'); ev=p/'sample.csv.fuente.html'; ev.write_text('<table>evidence</table>',encoding='utf-8'); side=path.with_suffix('.procedencia.json'); side.write_text(json.dumps({'method':'garua-html-dynamic','code':'111286','month':'2026-01','html':ev.name,'htmlSha256':hashlib.sha256(ev.read_bytes()).hexdigest(),'headers':['Fecha','Humedad (%)']}),encoding='utf-8'); self.assertEqual(inspect_csv(path,'2026-01','111286')['acquisitionMethod'],'garua-html-dynamic'); ev.write_text('altered',encoding='utf-8');
            with self.assertRaises(ValueError): inspect_csv(path,'2026-01','111286')

class SimulatedExport(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory(); self.manager=SimpleNamespace(output_dir=Path(self.temp.name),station=SimpleNamespace(code='111286'),saved_files=[])
    async def asyncTearDown(self):self.temp.cleanup()
    async def test_download_exact_bytes(self):
        class Page:
            async def evaluate(self,script,return_by_value=True):
                if 'click = true' in script:
                    (self.path/'111286_202601.csv').write_bytes(raw); return 'clicked'
                return 'ready'
            async def set_download_path(self,path):self.path=path
        path=await try_official_export(Page(),self.manager,'202601'); self.assertEqual(Path(path).read_bytes(),raw); self.assertEqual(len(self.manager.saved_files),1)
    async def test_blocked_not_fallback(self):
        class Page:
            async def evaluate(self,*a,**k):return 'blocked'
            async def set_download_path(self,*a):raise AssertionError('No debe descargar')
        with self.assertRaises(ExportReviewRequired):await try_official_export(Page(),self.manager,'202601')
        self.assertEqual(self.manager.saved_files,[])
    async def test_absent_uses_existing_table(self):
        class Page:
            async def evaluate(self,*a,**k):return 'absent'
        async def fast(*args):return None
        with patch('garua.scraping.puyu_export.asyncio.sleep',fast):
            self.assertIsNone(await try_official_export(Page(),self.manager,'202601'))
    async def test_wrong_file_kept_but_rejected(self):
        class Page:
            async def set_download_path(self,path):self.path=path
            async def evaluate(self,script,return_by_value=True):
                if 'click = true' in script:
                    (self.path/'bad.csv').write_bytes(raw.replace(b'111286',b'240108',1));return 'clicked'
                return 'ready'
        with self.assertRaises(ExportReviewRequired):await try_official_export(Page(),self.manager,'202601')
        self.assertEqual(self.manager.saved_files,[]); self.assertEqual(len(list(Path(self.temp.name).rglob('bad.csv'))),1)

if __name__=='__main__':unittest.main(verbosity=2)
