"""Try the ordinary public export control in the current station page. No access workarounds."""
from __future__ import annotations
import asyncio
import json
import secrets
from pathlib import Path
from garua.utils.puyu_csv import official_csv, MAX_BYTES


class ExportReviewRequired(Exception):
    """Do not try an alternate acquisition to work around an explicit restriction or ambiguous export."""


# Only the documented, visible export button; never invoke private endpoints or hidden controls.
# Search same-origin frames that are visibly displayed, and verify the selected month.
CONTROL = r'''(() => {
const wanted = __PERIOD__, click = __CLICK__;
const visible = e => !!e && e.getClientRects().length > 0 &&
  e.ownerDocument.defaultView.getComputedStyle(e).visibility !== 'hidden' &&
  e.ownerDocument.defaultView.getComputedStyle(e).display !== 'none';
const docs = [document];
for (let i=0;i<docs.length && i<20;i++) {
  for (const f of docs[i].querySelectorAll('iframe,frame')) {
    try {if (visible(f) && f.contentDocument && !docs.includes(f.contentDocument)) docs.push(f.contentDocument);} catch (_) {}
  }
}
const selects=docs.flatMap(d=>Array.from(d.querySelectorAll('select#CBOFiltro')));
if (!selects.some(s=>s.value===wanted || s.value===wanted.slice(0,4)+'-'+wanted.slice(4))) return 'waiting';
const tables=docs.flatMap(d=>Array.from(d.querySelectorAll('table#dataTable'))).filter(visible);
const hasMonth=tables.some(t=>Array.from(t.rows).some(r=>{
 const a=(r.cells[0]?.textContent||'').trim();
 const iso=a.match(/^(\d{4})[-/](\d{2})[-/]\d{2}$/), local=a.match(/^\d{2}[-/](\d{2})[-/](\d{4})$/);
 return iso ? iso[1]+iso[2]===wanted : local ? local[2]+local[1]===wanted : false;
}));
if(!hasMonth) return 'waiting';
const controls=docs.flatMap(d=>Array.from(d.querySelectorAll('button,a,input[type=button],input[type=submit]')))
 .filter(e=>visible(e)&&/^exportar\s+(?:a\s+)?csv$/i.test((e.value||e.textContent||'').trim().replace(/\s+/g,' ')));
if(!controls.length) return 'absent';
if(controls.length!==1 || controls[0].disabled || controls[0].getAttribute('aria-disabled')==='true' || controls[0].classList.contains('disabled')) return 'blocked';
if(click) controls[0].click();
return click ? 'clicked' : 'ready';
})()'''


async def try_official_export(page, manager, option_value):
    """Return path if export succeeds, None if no export control can be located.
    Once an explicit control is located, failures are surfaced, not bypassed.
    """
    if not (len(option_value) == 6 and option_value.isdigit()):
        raise ExportReviewRequired('Periodo no reconocido para exportación oficial')
    async def evaluate(click=False):
        script = CONTROL.replace('__PERIOD__', json.dumps(option_value)).replace('__CLICK__', 'true' if click else 'false')
        return await page.evaluate(script, return_by_value=True)
    try:
        state = 'waiting'
        for _ in range(10):
            state = await evaluate()
            if state in ('ready', 'blocked'):
                break
            await asyncio.sleep(0.5)
    except Exception as exc:
        raise ExportReviewRequired(f'No se pudo verificar el control oficial: {exc}') from exc
    if state == 'blocked':
        raise ExportReviewRequired('Control de exportación deshabilitado o ambiguo; se requiere revisión')
    if state not in ('ready','absent','waiting'):
        raise ExportReviewRequired(f'Estado no reconocido del control oficial: {state!r}')
    if state != 'ready':
        # Existing Garúa response has already returned a public table. No new request here.
        return None
    folder = Path(manager.output_dir) / 'originales_senamhi' / (option_value+'-'+secrets.token_hex(4))
    folder.mkdir(parents=True, exist_ok=False)
    try:
        await page.set_download_path(folder)
        if await evaluate(True) != 'clicked':
            raise ExportReviewRequired('Cambió el estado de la exportación oficial antes de descargar')
        previous = None
        for _ in range(40):
            await asyncio.sleep(0.5)
            entries = [p for p in folder.iterdir() if p.is_file() and not p.is_symlink()]
            candidates = [p for p in entries if p.suffix.lower()=='.csv']
            if len(candidates)>1:
                raise ExportReviewRequired('Se obtuvieron varios CSV para un solo periodo')
            if len(candidates)==1 and len(entries)==1:
                path=candidates[0]; size=path.stat().st_size
                if size>MAX_BYTES:
                    raise ExportReviewRequired('CSV oficial supera el límite de tamaño')
                if size and previous==(path,size):
                    official_csv(path.read_bytes(), manager.station.code, option_value[:4]+'-'+option_value[4:])
                    manager.saved_files.append(str(path.resolve()))
                    return str(path)
                previous=(path,size)
            else:
                previous=None
        raise ExportReviewRequired('El portal no completó la exportación oficial. No se sustituyó por otra descarga.')
    except ExportReviewRequired:
        raise
    except Exception as exc:
        raise ExportReviewRequired(f'Exportación oficial requiere revisión: {exc}') from exc
