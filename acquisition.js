'use strict';

const Acquisition = (() => {
  let token, status, timer, busy = false;
  let coverageSignature;
  const registered = new Set();
  const rejected = new Map();

  async function request(path, body) {
    const headers = {'X-Puyu-Token':token};
    const options = {headers, credentials:'omit', cache:'no-store'};
    if (body) {
      options.method = 'POST';
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const response = await fetch('/api/' + path, options);
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Error del conector');
    return data;
  }

  async function setup() {
    if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') return;
    try {
      const session = await fetch('/api/session',{credentials:'omit',cache:'no-store'}).then(r=>r.json());
      token = session.token;
      if (!token) return;
      $('local-acquisition').hidden = false;
      $('static-acquisition').hidden = true;
      $('start-acquisition').onclick = () => {
        const items = Periods.requests();
        if (!items.length) {
          $('acquisition-message').textContent = 'Completa el intervalo de cada estación.';
          return;
        }
        const dialog=$('confirm-acquisition');
        $('confirm-acquisition-summary').textContent=items.length+' estación(es). PUYU consultará el portal oficial de SENAMHI y conservará los archivos completos.';
        const early=items.filter(item=>{const since=selected.get(item.code)?.data_since;return since && item.from.slice(0,7)<since.slice(0,7)});
        if(early.length) document.getElementById('confirm-acquisition-summary').append(' El periodo empieza antes del inicio anunciado para '+early.map(i=>i.name).join(', ')+'. Puedes consultar igualmente.');
        dialog.returnValue='';
        dialog.onclose=()=>{if(dialog.returnValue==='accept') act('start',{items});};
        dialog.showModal();
      };
      await refresh();
    } catch (error) {
      $('acquisition-message').textContent = error.message;
    }
  }

  async function act(path, body) {
    if (busy) return;
    busy = true;
    $('acquisition-message').textContent = '';
    try {
      status = await request(path,body);
      await update();
    } catch (error) {
      $('acquisition-message').textContent = error.message;
    } finally {
      busy = false;
    }
  }

  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      status = await request('status');
      await update();
    } catch (error) {
      $('acquisition-message').textContent = 'No se pudo consultar el conector: '+error.message;
    } finally {
      busy = false;
    }
  }

  async function ingest(meta) {
    if (registered.has(meta.id)) return;
    rejected.delete(meta.id);
    try {
      const response = await fetch('/api/file/'+meta.id,{
        headers:{'X-Puyu-Token':token},credentials:'omit',cache:'no-store'
      });
      if (!response.ok) throw Error('No se pudo leer el archivo');
      const bytes = await response.arrayBuffer();
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
        b=>b.toString(16).padStart(2,'0')).join('');
      if (bytes.byteLength !== meta.bytes || digest !== meta.sha256) throw Error('Integridad no confirmada');
      const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      const data = meta.acquisitionMethod==='senamhi-official' ? SenamhiCSV.parse(text,{code:meta.code,month:meta.month}) : Core.parse(text,{separator:';'});
      if (data.rows.length !== meta.rows) throw Error('Número de registros inesperado');
      const existing=datasets.find(d=>!d.parent&&d.provenance?.code===meta.code&&d.provenance?.month===meta.month&&d.provenance?.sha256===meta.sha256);
      if(existing){registered.add(meta.id);return;}
      const id = add({cols:data.cols,rows:data.rows,provenance:meta},meta.name,null,new File([bytes],meta.name,{type:'text/csv'}));
      log('Adquisición Garúa',{id,station:meta.station,code:meta.code,requested:[meta.requestedFrom,meta.requestedTo],
        obtained:[meta.first,meta.last],fileCoverage:[meta.fileFirst||meta.first,meta.fileLast||meta.last],outsideRows:meta.outsideRows||0,outsideDays:meta.outsideDays||[],source:meta.source,acquisitionMethod:meta.acquisitionMethod,sourceHeaders:meta.sourceHeaders,sha256:meta.sha256,garua:meta.garua});
      registered.add(meta.id);
    } catch (error) {
      rejected.set(meta.id,error.message);
    }
  }

  async function recoverOriginal(meta, openPreview=false) {
    try {
      const response=await fetch('/api/file/'+meta.id,{headers:{'X-Puyu-Token':token},credentials:'omit',cache:'no-store'});
      if(!response.ok) throw Error('Archivo no disponible');
      const bytes=await response.arrayBuffer();
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      if(bytes.byteLength!==meta.bytes||digest!==meta.sha256) throw Error('Integridad no confirmada');
      if(openPreview){go('importar');previewFile(new File([bytes],meta.name,{type:'text/csv'}),meta);}
      else download(meta.name,bytes,'text/csv');
    } catch(e){alert('No se pudo recuperar el CSV: '+e.message);}
  }

  async function update() {
    clearTimeout(timer);
    if (!status?.queue) return;
    const jobs = status.jobs;
    const previousActive=active;
    for (const job of jobs) for (const meta of job.files) await ingest(meta);
    if(previousActive&&datasets.some(d=>d.id===previousActive))active=previousActive;
    if(document.body.dataset.page==='investiga')render();
    const panel = $('acquisition-panel');
    panel.hidden = false;
    const done = jobs.filter(job=>!['pending','running'].includes(job.state)).length;
    const files = jobs.flatMap(job=>job.files);
    panel.replaceChildren(el('h3','Adquisición desde SENAMHI'),
      el('p',done+' de '+jobs.length+' meses por estación procesados · '+status.elapsed+' s'+(status.paused?' · Cola en pausa':'')));
    const list = el('div');
    list.className = 'acquisition-list';
    for (const job of jobs) {
      const item = el('div');
      item.append(el('strong',job.station+' · '+job.code),
        el('p',job.month+' · '+status.labels[job.state]+' · Solicitado '+job.from+' → '+job.to));
      if (job.detail) item.append(el('p',job.detail));
      for (const file of job.files) item.append(el('p',file.name+' · '+(file.acquisitionMethod==='senamhi-official'?'CSV oficial SENAMHI':'Tabla SENAMHI — Garúa')+' · '+file.rows+' filas totales · '+(file.monthRows??file.rows)+' del mes · '+file.first+' → '+file.last+
        (file.outsideRows?' · Aviso: '+file.outsideRows+' filas de otro mes ('+file.outsideDays.join(', ')+'). CSV completo conservado e incorporado; revisa el periodo antes de analizar.':'')+
        (rejected.has(file.id)?' · Error al importar: '+rejected.get(file.id):'')));
      for(const file of job.recoveryFiles||[]){
        item.append(el('p',file.name+' · Original recuperable · '+file.error),btn('Descargar CSV original',()=>recoverOriginal(file)),btn('Revisar importación',()=>recoverOriginal({...file,station:job.station,code:job.code,month:job.month,requestedFrom:job.from,requestedTo:job.to,source:'https://www.senamhi.gob.pe/?p=estaciones'},true)));
      }
      list.append(item);
    }
    panel.append(list,el('p',files.filter(f=>registered.has(f.id)).length+' de '+files.length+' archivos incorporados · '+datasets.length+' conjuntos en la sesión'));
    if(files.some(f=>rejected.has(f.id)))panel.append(btn('Reintentar incorporación',refresh));
    if (status.running && !status.paused && !status.cancelled) panel.append(btn('Pausar cola',()=>act('control',{action:'pause'})));
    if (status.paused && !status.cancelled && jobs.some(job=>job.state==='pending')) panel.append(btn('Reanudar cola',()=>act('control',{action:'resume'})));
    if (!status.cancelled && jobs.some(job=>job.state==='pending')) panel.append(btn('Cancelar pendientes',()=>act('control',{action:'cancel'})));
    if (!status.running && jobs.some(job=>['access','invalid','cancelled'].includes(job.state))) panel.append(btn('Reintentar pendientes o fallidas',()=>act('control',{action:'retry'})));
    if (!status.running && !jobs.some(j=>j.state==='pending') && files.some(file=>registered.has(file.id))) panel.append(btn('Ir a Investiga',()=>go('investiga')));
    if (!status.running && !jobs.some(j=>j.state==='pending') && !files.some(file=>registered.has(file.id))) panel.append(el('p','No se incorporaron archivos automáticamente. Si hay CSV recuperables, descarga o revisa el original antes de reintentar.'),btn('Cambiar periodo',()=>{panel.hidden=true;document.getElementById('calendar').scrollIntoView()}),btn('Volver a las estaciones',()=>go('explora')),btn('Abrir mis datos',()=>go('importar')));
    if(!status.running && jobs.some(j=>j.state==='pending'))panel.append(el('p','Hay estaciones o meses pendientes. Reanuda la cola o cancela los pendientes antes de finalizar.'));
    $('start-acquisition').disabled = status.running || jobs.some(job=>job.state==='pending');
    const signature=JSON.stringify(jobs.map(job=>[job.code,job.month,job.state]));
    if (signature!==coverageSignature && document.body.dataset.page==='adquiere') Periods.render();
    coverageSignature=signature;
    if (status.running) timer = setTimeout(refresh,1500);
  }

  return {setup, jobs:()=>status?.jobs || []};
})();


