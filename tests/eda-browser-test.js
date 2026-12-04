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
      const event=JSON.parse(data); if(event.method==="Runtime.exceptionThrown") console.error(event.params.exceptionDetails.exception?.description?.slice(0,1250)||JSON.stringify(event.params.exceptionDetails).slice(0,1200));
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
    await cmd('Runtime.enable');

    await cmd('DOM.enable');
    await mkdir(path.join(root,'docs','EVIDENCIAS'),{recursive:true});


    for(const [width,height] of [[1366,768],[1920,1080]]){
      await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await cmd('Page.navigate',{url:(process.env.PUYU_EDA_URL||pathToFileURL(path.join(root,'index.html')).href)+'?eda='+width+'#importar'});
      await until('document.body.dataset.page==="importar" && typeof EDA==="object"'); if(!await evaluate('typeof Plotly === "object"')) throw Error('Plotly no cargado');
      const {root:node}=await cmd('DOM.getDocument');
      const {nodeId}=await cmd('DOM.querySelector',{nodeId:node.nodeId,selector:'#files'});
      await cmd('DOM.setFileInputFiles',{nodeId,files:process.argv.slice(2)});
      await until('previews.querySelectorAll("table").length===2');
      await evaluate('(()=>{const f=previews.children[1].querySelectorAll("input");f[0].value=",";f[1].value="2";f[2].value="541";f[2].dispatchEvent(new Event("input"));})()');
      await until('[...previews.querySelectorAll("button")].length===2&&[...previews.querySelectorAll("button")].every(b=>!b.disabled)');
      await evaluate('[...previews.querySelectorAll("button")].forEach(b=>b.click())');
      await click('#continueImport');
      await until('work.querySelectorAll(".eda-tabs button").length===12 && current().rows.length===539');
      async function tab(i){await click('.eda-tabs button:nth-child('+(i+1)+')');}
      assert.equal(await evaluate('dataset.options.length'),2);
      await evaluate('dataset.selectedIndex=0;dataset.dispatchEvent(new Event("change"))');
      assert.notEqual(await evaluate('current().rows.length'),539);
      await evaluate('dataset.selectedIndex=1;dataset.dispatchEvent(new Event("change"))');
      await tab(2);
      await evaluate('(()=>{const s=work.querySelector(".eda-content select");s.value="2";s.dispatchEvent(new Event("change"));})()');
      await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Usar códigos detectados").click();[...work.querySelectorAll("button")].find(b=>b.textContent==="Guardar interpretación").click()');
      assert.ok(await evaluate('logs.some(l=>l.action==="Interpretación EDA")'));
      for(let i=0;i<12;i++){
        await tab(i);
        assert.equal(await evaluate('work.querySelectorAll(".eda-content").length'),1);
        await shot(width+'-EDA-'+String(i+1).padStart(2,'0'));
      }

      await tab(1);
      await evaluate('(()=>{const q=work.querySelector(".eda-content input");q.value="sin coincidencias 9317";q.dispatchEvent(new Event("input"));})()');
      assert.ok(await evaluate('work.innerText.includes("0 filtrados")'));
      await evaluate('(()=>{const q=work.querySelector(".eda-content input");q.value="";q.dispatchEvent(new Event("input"));const s=work.querySelectorAll(".eda-content select")[1];s.value="desc";s.dispatchEvent(new Event("change"));})()');
      await tab(5);
      await until('work.querySelectorAll(".js-plotly-plot").length>=2');
      await tab(6);
      for(const method of ['Pearson','Spearman','Kendall tau-b']){
        await evaluate('(()=>{work.querySelector(".eda-content select").value='+JSON.stringify(method)+';[...work.querySelectorAll("button")].find(b=>b.textContent==="Calcular correlaciones").click();})()');
        assert.ok(await evaluate('work.innerText.includes(" · n=")'));
      }
      await tab(7);
      await evaluate('(()=>{const q=work.querySelectorAll(".eda-content input")[1];q.value="60";[...work.querySelectorAll("button")].find(b=>b.textContent==="Aplicar configuración temporal").click();})()');
      await until('work.querySelector(".js-plotly-plot")?.data?.length>=1');
      await tab(8);
      await until('work.querySelector(".js-plotly-plot")?.data?.length>=1');
      await tab(10);
      for(const method of ['IQR','Z-score','MAD']){
        await evaluate('(()=>{const s=work.querySelectorAll(".eda-content select")[1];s.value='+JSON.stringify(method)+';s.dispatchEvent(new Event("change"));})()');
        assert.ok(await evaluate('work.innerText.includes("válidas")||work.innerText.includes("indefinido")'));
      }
      await tab(4);
      for(const kind of ['Histograma','KDE','Caja','Violín','ECDF','Q-Q normal','Frecuencias']){
        await evaluate('(()=>{const s=work.querySelectorAll(".eda-content select")[1];s.value='+JSON.stringify(kind)+';s.dispatchEvent(new Event("change"));})()');
        await until('work.querySelector(".js-plotly-plot")?.data?.length===1');
      }

      const downloads=path.join(profile,'eda-'+width);
      await cmd('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
      await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Exportar SVG").click()');
      let svg;
      for(let i=0;i<100&&!svg;i++){try{svg=await readFile(path.join(downloads,'puyu-eda.svg'),'utf8');}catch{await new Promise(r=>setTimeout(r,100));}}
      assert.ok(svg?.includes('<svg'));
      assert.ok(await evaluate('new DOMParser().parseFromString('+JSON.stringify(svg)+',"image/svg+xml").documentElement.localName==="svg"'));
      await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Guardar gráfico en Resultados").click()');
      await until('products.some(p=>p.eda)');
      await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Resultados").click();work.querySelector("summary").click()');
      await until('work.querySelector(".js-plotly-plot")?.data?.length===1');
      assert.equal(await evaluate('current().rows.length'),539);
      await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Transformación").click();[...work.querySelectorAll("button")].find(b=>b.textContent.startsWith("Previsualizar")).click();[...work.querySelectorAll("button")].find(b=>b.textContent==="Aceptar nueva versión").click();[...menu.querySelectorAll("button")].find(b=>b.textContent==="Datos — EDA").click()');
      await tab(11);
      await until('work.innerText.includes("registros eliminados según el historial")');

      await shot(width+'-EDA-12');
      await evaluate('dataset.selectedIndex=1;dataset.dispatchEvent(new Event("change"));[...menu.querySelectorAll("button")].find(b=>b.textContent==="Exportar").click();[...work.querySelectorAll("button")].find(b=>b.textContent==="Archivo original intacto").click()');
      const source=process.argv.at(-1),original=path.join(downloads,path.basename(source));
      let bytes;
      for(let i=0;i<120&&!bytes;i++){try{bytes=await readFile(original);}catch{await new Promise(r=>setTimeout(r,100));}}
      assert.deepEqual(bytes,await readFile(source));
      const economic=path.join(profile,'prueba-sintetica-economia.csv');
      await writeFile(economic,'Sector,Gasto,Periodo,Constante\nEducación,0,2024-01-01,1\nSalud,15,2024-01-02,1\nSalud,15,2024-01-02,1');
      await evaluate('go("importar")');
      await until('document.body.dataset.page==="importar"');
      await cmd('DOM.setFileInputFiles',{nodeId,files:[economic]});
      await until('previews.lastElementChild.querySelector("button")?.disabled===false');
      await evaluate('previews.lastElementChild.querySelector("button").click()');
      await click('#continueImport');
      await until('document.body.dataset.page==="investiga" && current().rows.length===3');
      await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Datos — EDA").click()');
      await until('work.querySelector(".eda-cards") && dataset.options.length===4');
      await tab(3);

      assert.ok(await evaluate('work.innerText.includes("Sector")&&work.innerText.includes("Gasto")'));
      await tab(1);
      await evaluate('(()=>{const f=work.querySelectorAll(".eda-content input")[1];f.value="Salud";f.dispatchEvent(new Event("input"));})()');
      assert.ok(await evaluate('work.innerText.includes("2 filtrados / 3")'));
      await tab(2);
      await evaluate('(()=>{const t=work.querySelectorAll(".eda-content select")[1];t.value="Ordinal";[...work.querySelectorAll("button")].find(b=>b.textContent==="Guardar interpretación").click();})()');
      assert.ok(await evaluate('logs.some(l=>l.action==="Interpretación EDA"&&l.detail.configuration.type==="Ordinal")'));
      await tab(6);
      assert.ok(await evaluate('work.innerText.includes("Indefinido · n=3")'));
      await tab(9);
      assert.ok(await evaluate('work.innerText.includes("1 grupos · 2 registros afectados · 1 repeticiones adicionales") && current().rows.length===3'));
      console.log(name+' '+width+'×'+height+' · importación de Cochamarca y Chosica, doce pestañas, siete distribuciones y Resultados');
    }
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












