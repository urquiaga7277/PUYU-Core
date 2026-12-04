'use strict';
const {spawn} = require('node:child_process');
const {mkdir,writeFile,readFile,mkdtemp} = require('node:fs/promises');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');

async function run(name, executable) {
  const root = path.resolve(__dirname,'..');
  const profile = await mkdtemp(path.join(root,'.qa-'+name+'-'));
  const proc = spawn(executable,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
    '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let socket;
  try {
    let target;
    for (let i=0;i<60&&!target;i++) {
      try { const [debugPort] = (await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/); target = (await fetch('http://127.0.0.1:'+debugPort+'/json/list').then(r=>r.json())).find(item=>item.type==='page' && item.url==='about:blank'); }
      catch {await new Promise(r=>setTimeout(r,250));}
    }
    assert.ok(target,'El navegador no abrió DevTools');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    let next = 0;
    const pending = new Map();
    socket.onmessage = ({data}) => {
      const event=JSON.parse(data);
      const request=pending.get(event.id);
      if (!request) return;
      pending.delete(event.id);
      if(event.error) request.reject(Error(event.error.message));
      else request.resolve(event.result);
    };
    function cmd(method,params={}) {
      return new Promise((resolve,reject)=>{
        const id=++next;
        pending.set(id,{resolve,reject});
        socket.send(JSON.stringify({id,method,params}));
      });
    }
    async function evaluate(expression) {
      const {result,exceptionDetails} = await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    }
    async function until(expression) {
      for(let i=0;i<80;i++){
        try {if(await evaluate(expression)) return;} catch {}
        await new Promise(r=>setTimeout(r,125));
      }
      throw Error('Condición pendiente: '+expression+' · '+await evaluate('JSON.stringify([location.href,document.title,document.body?.dataset.page])'));
    }
    async function shot(label) {
      await evaluate('Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))) .then(()=>true)');
      const screenshot=await cmd('Page.captureScreenshot',{format:'png'});
      await writeFile(path.join(root,'docs','EVIDENCIAS',name+'-'+label+'.png'),Buffer.from(screenshot.data,'base64'));
    }

    async function click(query) {
      await new Promise(resolve=>setTimeout(resolve,400));
      const point=await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(query)+');if(!e)return null;e.scrollIntoView({block:"nearest",behavior:"instant"});const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:e.contains(document.elementFromPoint(x,y)),target:document.elementFromPoint(x,y)?.outerHTML.slice(0,170)};})()');
      assert.ok(point?.hit,query+' · '+JSON.stringify(point));
      delete point.hit;delete point.target;
      for(const type of ['mousePressed','mouseReleased']) await cmd('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    }
    async function chooseStation(code) {
      await click('[data-station="'+code+'"]');
      await until('document.querySelector(".leaflet-popup strong")?.textContent.endsWith('+JSON.stringify(code)+')');
      await click('.leaflet-popup button');
      await until('document.querySelector('+JSON.stringify('[data-station="'+code+'"].chosen')+')');
      await click('.leaflet-popup-close-button');
    }
    await cmd('Page.enable');

    await cmd('DOM.enable');
    await mkdir(path.join(root,'docs','EVIDENCIAS'),{recursive:true});

    await cmd('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
    const source=process.argv[2];
    assert.ok(source,'Proporciona la ruta del CSV de Chosica');
    await cmd('Page.navigate',{url:pathToFileURL(path.join(root,'index.html')).href});
    await until('document.body.dataset.page==="inicio"');
    await click('.art-entry.open');
    await until('document.body.dataset.page==="importar"');
    const {root:node}=await cmd('DOM.getDocument');
    const {nodeId}=await cmd('DOM.querySelector',{nodeId:node.nodeId,selector:'#files'});
    await cmd('DOM.setFileInputFiles',{nodeId,files:[source]});
    await until('previews.querySelector("table")');
    await evaluate('const fields=previews.querySelectorAll("input");fields[0].value=",";fields[1].value="2";fields[2].value="541";fields[2].dispatchEvent(new Event("input"))');
    await until('!previews.querySelector("button").disabled && previews.textContent.includes("539 registros")');
    await shot('PA07-previa');
    await click('#previews button');
    await click('#continueImport');
    await until('document.body.dataset.page==="investiga" && current().rows.length===539 && current().cols.length===4');

    await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Transformación").click()');
    await until('work.querySelector(".tx-grid table")');
    await evaluate('const before=current();const b=work.querySelector(".tx-formula input");b.value="2025-10-03";work.querySelector(".tx-formula button").click();');
    await until('work.querySelector("dialog[open]") && current().id===before.id');
    await evaluate('[...work.querySelectorAll("dialog button")].find(b=>b.textContent==="Confirmar versión").click()');
    await until('current().parent===before.id && current().rows[0][0]==="2025-10-03"');
    await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent.includes("Deshacer")).click()');
    await until('current().id===before.id');

    await shot('T01-hoja');
    await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Operar sobre el rango").click()');
    await until('work.querySelector("dialog[open] select")');
    await evaluate('(()=>{const s=work.querySelector("dialog select");s.value="Buscar y reemplazar";s.dispatchEvent(new Event("change"));const f=work.querySelectorAll("dialog input");f[0].value="03/10";f[1].value="04/10";[...work.querySelectorAll("dialog button")].find(b=>b.textContent==="Ver cambios").click();})()');
    await until('work.querySelector("dialog[open] table")?.textContent.includes("04/10")');
    await evaluate('[...work.querySelectorAll("dialog[open] button")].find(b=>b.textContent==="Cancelar").click()');
    await until('!work.querySelector("dialog[open]") && current().id===before.id');
    await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Calidad de datos").click()');
    await until('Array.from(work.querySelectorAll("select")).some(e=>e.ariaLabel==="Variable de calidad")');
    await evaluate('(()=>{const q=Array.from(work.querySelectorAll("select")).find(e=>e.ariaLabel==="Variable de calidad");q.value="2";const c=work.querySelector("input");c.value="S/D";[...work.querySelectorAll("button")].find(b=>b.textContent==="Actualizar diagnóstico").click();})()');
    await until('work.innerText.includes("5 de 539 registros")');
    await shot('T02-calidad');
    await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Evaluar").click()');
    await until('logs.some(l=>l.action==="Evaluación de imputación") && work.textContent.includes("RMSE")');
    await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Previsualizar imputación").click()');
    await until('work.querySelector("dialog[open]") && current().id===before.id');
    await shot('T02-imputacion');
    await evaluate('[...work.querySelectorAll("dialog button")].find(b=>b.textContent==="Confirmar versión").click()');
    await until('current().parent===before.id && current().transformation.changes.length===5');
    assert.ok(await evaluate('before.rows.some(r=>r[2]==="S/D")'));
    await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Datos — EDA").click()');
    await until('work.querySelector(".eda-workspace")&&current().parent===before.id');
    await shot('PA07-investiga');
    const downloads=path.join(profile,'downloads');
    await cmd('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
    await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Exportar").click();[...work.querySelectorAll("button")].find(b=>b.textContent==="Archivo original intacto").click()');
    const exported=path.join(downloads,path.basename(source));
    let bytes;
    for(let i=0;i<150&&!bytes;i++){try{bytes=await readFile(exported);}catch{await new Promise(r=>setTimeout(r,100));}}
    assert.deepEqual(bytes,await readFile(source));
    console.log(name+' 1366x768: edición con confirmación, deshacer, diagnóstico, evaluación, imputación, retorno a EDA y original idéntico.');
  } finally {
    socket?.close();
    spawn('taskkill',['/F','/T','/PID',String(proc.pid)],{windowsHide:true,stdio:'ignore'});
  }
}
(async()=>{
  const results=await Promise.allSettled([
    ...(process.env.PUYU_QA_LIVE==='1'||process.env.PUYU_QA_CHROME_ONLY==='1'?[]:[run('edge','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')]),
    run('chromium','C:/Program Files/Google/Chrome/Application/chrome.exe')
  ]);
  for(const result of results) if(result.status==='rejected'){console.error(result.reason);process.exitCode=1;}
})();












