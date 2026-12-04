"""Integration test with Chromium and local mock SENAMHI transport, NOT a live download."""
import asyncio
import base64
import hashlib
import json
import os
import runpy
import sys
import tempfile
import threading
from pathlib import Path
from types import SimpleNamespace
from playwright.async_api import async_playwright

ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'third_party/garua_engine/src'))
from garua.scraping.puyu_export import try_official_export, ExportReviewRequired
raw=(ROOT/'tests/fixtures/111286_202601.csv').read_bytes()
con=runpy.run_path(str(ROOT/'conector.py'))

async def run():
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp)
        # Use the genuine PUYU HTTP handler with a fake CLI (no SENAMHI requests).
        fake=p/'fake.py'
        fake.write_text('''import sys,pathlib,shutil\nif '--version' in sys.argv:print('Garua 0.32.0+puyu.1 TEST');sys.exit(0)\nout=pathlib.Path(sys.argv[sys.argv.index('-o')+1]);shutil.copyfile(%r,out/'111286_202601.csv')\n''' % str(ROOT/'tests/fixtures/111286_202601.csv'),encoding='utf-8')
        state=con['Acquisition']([sys.executable,str(fake)],p/'work',{'111286':'CARABAYLLO'})
        server=con['ThreadingHTTPServer'](('127.0.0.1',0),con['Handler']);server.host=f'127.0.0.1:{server.server_port}';server.origin='http://'+server.host;server.state=state
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            async with async_playwright() as pw:
                browser=await pw.chromium.launch(executable_path=os.environ.get('PUYU_QA_BROWSER','/usr/bin/chromium' if os.name!='nt' else r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
                try:
                    ctx=await browser.new_context(accept_downloads=True, viewport={'width':1366,'height':768})
                    page=await ctx.new_page();errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
                    # Local-only network. No remote map tiles/runtime downloads required for this test.
                    await ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(server.origin) or route.request.url.startswith('blob:') else route.abort())
                    await page.goto(server.origin,wait_until='domcontentloaded',timeout=15000)
                    await page.wait_for_function("document.body.dataset.page==='inicio'",timeout=10000)
                    # Official CSV manual importer: existing screen + file input.
                    await page.evaluate("go('importar')")
                    await page.locator('#files').set_input_files(str(ROOT/'tests/fixtures/111286_202601.csv'))
                    await page.get_by_role('button',name='Confirmar importación').wait_for(timeout=10000)
                    await page.wait_for_function("document.querySelector('#previews button') && ![...document.querySelectorAll('#previews button')].find(b=>b.textContent==='Confirmar importación').disabled",timeout=10000)
                    await page.get_by_role('button',name='Confirmar importación').click()
                    await page.get_by_role('button',name='Ir a Investiga').click()
                    await page.wait_for_function("document.body.dataset.page==='investiga'",timeout=10000)
                    assert await page.evaluate("current().rows.length") == 737
                    assert await page.evaluate("current().rows[0].join('|')") == '2026|01|01|00:00|20.1|S/D|87|250|0.1|0.32'
                    assert await page.evaluate("current().provenance.acquisitionMethod") == 'senamhi-official-manual'
                    assert await page.evaluate("current().original.size") == len(raw)
                    assert await page.evaluate("current().cols.includes('Índice UV (IUV)')")
                    print('PASS: navegador real, importación manual oficial → Investiga, 737 filas, original retenido')
                    # Real HTTP API / queue / status / original bytes + acquisition frontend path.
                    # Begin queue through its public local API, then reload so Acquisition.setup resumes the queue.
                    status=await page.evaluate("""async()=>{const s=await fetch('/api/session').then(r=>r.json());const r=await fetch('/api/start',{method:'POST',headers:{'X-Puyu-Token':s.token,'Content-Type':'application/json'},body:JSON.stringify({items:[{code:'111286',from:'2026-01-01',to:'2026-01-31'}]})});return [r.status,await r.json()]}""")
                    print('API start:',status[0],str(status[1])[:150])
                    assert status[0]==200,status
                    await page.reload(wait_until='domcontentloaded')
                    await page.wait_for_function("typeof datasets!=='undefined' && datasets.some(d=>d.provenance?.acquisitionMethod==='senamhi-official')",timeout=15000)
                    assert await page.evaluate("datasets.find(d=>d.provenance?.acquisitionMethod==='senamhi-official').rows.length") == 737
                    assert await page.evaluate("datasets.find(d=>d.provenance?.acquisitionMethod==='senamhi-official').rows.every(r=>r[5]==='S/D')")
                    print('PASS: conector HTTP real + subproceso local simulado + verificación SHA-256 + ingestión automática')
                    await page.evaluate("go('investiga')")
                    assert await page.evaluate("document.body.dataset.page")=='investiga'
                    # Ensure critical approved views can render without JS errors.
                    for modname in ['Datos — EDA','Transformación','Visualización','Métodos científicos','Modelamiento','Desarrollador','Asistente IA','Bitácora','Exportar']:
                        await page.locator('#menu button').get_by_text(modname,exact=True).click(timeout=5000)
                        await page.wait_for_timeout(100)
                        assert await page.locator('#work').inner_text(),modname
                    print('PASS: nueve módulos existentes renderizados')
                    assert not errors, errors
                    # Exercise actual public-export DOM selector and normal Chromium download on a simulated station page.
                    export=await ctx.new_page()
                    blob=base64.b64encode(raw).decode()
                    await export.set_content('''<select id="CBOFiltro"><option value="202601">Enero</option></select><table id="dataTable"><tr><th>Fecha</th></tr><tr><td>01/01/2026</td></tr></table><button id="csv">Exportar a CSV</button><script>document.querySelector('#csv').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([Uint8Array.from(atob('''+json.dumps(blob)+'''),c=>c.charCodeAt(0))],{type:'text/csv'}));a.download='111286_202601.csv';a.click()};</script>''')
                    class PageAdapter:
                        async def evaluate(self,script,return_by_value=True):return await export.evaluate(script)
                        async def set_download_path(self,path):
                            self.session=await ctx.new_cdp_session(export)
                            await self.session.send('Browser.setDownloadBehavior',{'behavior':'allow','downloadPath':str(path.resolve())})
                    m=SimpleNamespace(output_dir=p/'download',station=SimpleNamespace(code='111286'),saved_files=[])
                    file=await try_official_export(PageAdapter(),m,'202601')
                    assert Path(file).read_bytes()==raw
                    print('PASS: control DOM real en Chromium + descarga CSV Blob exacta (portal simulado)')
                    await export.evaluate("document.querySelector('#csv').disabled=true")
                    try:
                        await try_official_export(PageAdapter(),m,'202601')
                    except ExportReviewRequired:pass
                    else:raise AssertionError('No debe descargar un control deshabilitado')
                    print('PASS: control deshabilitado no se elude')
                finally:
                    await browser.close()
        finally:
            server.shutdown(); server.server_close();thread.join(timeout=3)

if __name__=='__main__':asyncio.run(run())
