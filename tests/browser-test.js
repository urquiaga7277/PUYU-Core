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

    if(process.env.PUYU_QA_LIVE==='1') {
      await cmd('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
      await cmd('Page.navigate',{url:process.env.PUYU_QA_URL||'http://127.0.0.1:8765/'});
      await until('document.body.dataset.page==="inicio"');
      await click('.art-entry.explore');
      await until('document.querySelectorAll("[data-station]").length===1032');
      await evaluate('search.value="108047";search.dispatchEvent(new Event("input"));');
      await chooseStation('108047');
      await click('#dates');
      await until('document.body.dataset.page==="adquiere" && !document.getElementById("local-acquisition").hidden');
      await click('[id="period-common-Año-2024"]');
      await click('#period-common-Mes-9');
      await evaluate('[...calendar.querySelectorAll("button")].find(b=>b.textContent==="Mes completo").click()');
      await click('#start-acquisition');
      await click('#accept-acquisition');
      try {
        for(let i=0;i<120;i++){
          if(await evaluate('[...document.querySelectorAll("#acquisition-panel button")].some(b=>b.textContent==="Ir a Investiga")')) break;
          const terminal=await evaluate('!document.getElementById("acquisition-panel").hidden && document.getElementById("acquisition-panel").textContent.includes("Sin archivos válidos")');
          if(terminal) throw Error(await evaluate('document.getElementById("acquisition-panel").innerText'));
          await new Promise(resolve=>setTimeout(resolve,1000));
        }
        await shot('adquisicion-real');
        await evaluate('[...document.querySelectorAll("#acquisition-panel button")].find(b=>b.textContent==="Ir a Investiga").click()');
        await until('document.body.dataset.page==="investiga" && work.textContent.includes("30 registros") && work.textContent.includes("SHA-256")');
        const provenance=await evaluate('current().provenance');
        assert.equal(provenance.code,'108047');
        assert.equal(provenance.first,'2024-09-01');
        assert.equal(provenance.last,'2024-09-30');
        assert.equal(await evaluate('logs.some(e=>e.action==="Adquisición Garúa")'),true);
        await shot('adquisicion-eda');
        const downloads=path.join(profile,'downloads');
        await cmd('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
        await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Exportar").click();[...work.querySelectorAll("button")].find(b=>b.textContent==="Archivo original intacto").click();');
        const exported=path.join(downloads,provenance.name);
        let bytes;
        for(let i=0;i<50&&!bytes;i++){
          try {bytes=await readFile(exported);}catch{await new Promise(r=>setTimeout(r,100));}
        }
        assert.ok(bytes);
        assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),provenance.sha256);
        console.log('Garúa real, 30 registros, EDA, bitácora y exportación íntegra: '+JSON.stringify(provenance));
      } catch(error) {
        await shot('adquisicion-incidencia');
        throw error;
      }
      return;
    }
    for (const [width,height] of [[1366,768],[1920,1080]]) {
      if(process.env.PUYU_QA_WIDTH && Number(process.env.PUYU_QA_WIDTH)!==width) continue;

      await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await cmd('Page.navigate',{url:pathToFileURL(path.join(root,'index.html')).href+'?qa='+width});
      await until('document.body.dataset.page === "inicio" && document.querySelector(".approved-art").naturalWidth > 0');
      await evaluate('document.querySelector(".approved-art").decode().then(()=>true)'); await shot(width+'-portada');
      await evaluate('go("explora")');

      await until('document.querySelectorAll("[data-station]").length===1032');
      assert.ok(await evaluate('!document.querySelector(".station-cluster") && new Set([...document.querySelectorAll("[data-station]")].map(m=>m.dataset.station)).size===1032'));
      const sizes=await evaluate('[map.clientHeight,innerHeight,shell.scrollHeight,shell.clientHeight]');
      assert.ok(sizes[0]>sizes[1]*.8&&sizes[2]===sizes[3],JSON.stringify(sizes));
      await shot(width+'-mapa');
      await click('.leaflet-control-zoom-in');
      await click('.leaflet-control-zoom-out');
      await evaluate('function setTest(id,value){const element=document.getElementById(id);element.value=value;element.dispatchEvent(new Event(element.tagName==="SELECT"?"change":"input"));}setTest("dep","ICA");setTest("prov","CHINCHA");setTest("dist","ALTO LARAN");');
      await until('document.querySelector("#count").textContent==="3 estaciones" && document.querySelectorAll("[data-station]").length===3');
      assert.deepEqual(await evaluate('[...document.querySelectorAll("[data-station]")].map(m=>m.dataset.station).sort()'),['203501','4728A26A','4728B11C']);
      await until('Math.abs(document.querySelector("[data-station]").getBoundingClientRect().x-[...document.querySelectorAll("[data-station]")].at(-1).getBoundingClientRect().x)>100');
      for(const code of ['203501','4728A26A','4728B11C']) await chooseStation(code);
      await shot(width+'-alto-laran');
      assert.equal(await evaluate('document.querySelectorAll("#basket button").length'),3);
      await click('#basket button');
      assert.equal(await evaluate('document.querySelectorAll("#basket button").length'),2);
      await evaluate('[...basket.querySelectorAll("button")].forEach(button=>button.click());setTest("dep","");setTest("search","CHUGUR");');
      await until('document.querySelectorAll("[data-station]").length===2');
      for(const code of ['106077','4727F484']) await chooseStation(code);
      await shot(width+'-chugur');
      await click('#dates');
      await until('document.body.dataset.page==="adquiere" && !!document.getElementById("period-common-Año-2024")');
      assert.ok(await evaluate('!calendar.querySelector("select")'));
      await click('[id="period-common-Año-2024"]');
      await click('#period-common-Mes-2');
      await click('[aria-label="2024-02-01"]');
      await click('[aria-label="2024-02-29"]');
      assert.ok(await evaluate('Periods.requests().length===2 && Periods.requests()[0].to==="2024-02-29"'));
      await shot(width+'-periodos');
      await click('#individual');
      for(const code of ['106077','4727F484']) {
        await click('details:has([id="period-'+code+'-Año-2023"]) summary');
        await click('[id="period-'+code+'-Año-2023"]');
        await click('#period-'+code+'-Mes-2');
        assert.ok(await evaluate('document.getElementById('+JSON.stringify('period-'+code+'-Mes-2')+').ariaPressed==="true" && document.getElementById('+JSON.stringify('period-'+code+'-Año-2023')+').ariaPressed==="true"'));
        await evaluate('Array.from(document.getElementById('+JSON.stringify('period-'+code+'-Mes-2')+').closest("details").querySelectorAll("button")).find(b=>b.textContent==="Mes completo").click()');
      }
      assert.deepEqual(await evaluate('Periods.requests().map(x=>x.to)'),['2023-02-28','2023-02-28'],await evaluate('calendar.innerText'));
      await click('#back');
      await until('document.body.dataset.page==="explora" && document.querySelectorAll(".station-pin.chosen").length===2');
      await click('#dates');
      await until('document.body.dataset.page==="adquiere" && Periods.requests().length===2');
      await evaluate('go("importar")');
      await until('document.body.dataset.page==="importar"');
      const {root: node} = await cmd('DOM.getDocument');
      const {nodeId} = await cmd('DOM.querySelector',{nodeId:node.nodeId,selector:'#files'});
      await cmd('DOM.setFileInputFiles',{nodeId,files:[path.join(root,'tests','Sihuas-202409.csv')]});
      await until('document.body.dataset.page === "investiga" && document.querySelector("#work table")');
      await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Transformación").click();work.querySelector("button").click()');
      await until('[...work.querySelectorAll("button")].some(b=>b.textContent==="Aceptar nueva versión")');
      await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Aceptar nueva versión").click()');
      assert.ok(await evaluate('dataset.options.length===2'));
      await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Datos — EDA").click()');
      await until('work.textContent.includes("Comparación con versión anterior")');
      await until('work.textContent.includes("Tabla de datos") && work.textContent.includes("Filas eliminadas")');
      await evaluate('const q=work.querySelector("input[type=search]");q.value="texto sin coincidencia";q.dispatchEvent(new Event("input"));');
      assert.ok(await evaluate('work.textContent.includes("Sin coincidencias")'));
      await evaluate('q.value="";q.dispatchEvent(new Event("input"));');
      await shot(width+'-eda');
      await evaluate('[...menu.querySelectorAll("button")].find(b=>b.textContent==="Visualización").click();[...work.querySelectorAll("button")].find(b=>b.textContent==="Histograma").click();');
      await until('work.querySelector("svg") && work.querySelector("table")');
      assert.ok(await evaluate('[...work.querySelectorAll("table tr td:nth-child(2)")].reduce((sum,cell)=>sum+Number(cell.textContent),0)===30'));
      await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Guardar en Resultados").click();[...menu.querySelectorAll("button")].find(b=>b.textContent==="Resultados").click();work.querySelector("summary").click()');
      await until('work.querySelector("svg")');
      const downloads = path.join(profile,'downloads',String(width));
      await cmd('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
      await shot(width+'-histograma');
      await evaluate('[...work.querySelectorAll("button")].find(b=>b.textContent==="Descargar SVG").click()');
      await evaluate('dataset.selectedIndex=0;dataset.dispatchEvent(new Event("change"));[...menu.querySelectorAll("button")].find(b=>b.textContent==="Exportar").click();[...work.querySelectorAll("button")].find(b=>b.textContent==="Archivo original intacto").click()');
      const fs=require('node:fs');
      const actual=path.join(downloads,'Sihuas-202409.csv');
      for(let i=0;i<120&&!fs.existsSync(actual);i++) await new Promise(r=>setTimeout(r,100));
      assert.deepEqual(fs.readFileSync(actual),fs.readFileSync(path.join(root,'tests','Sihuas-202409.csv')));
      const svgPath=path.join(downloads,'grafico-puyu.svg');
      for(let i=0;i<150&&!fs.existsSync(svgPath);i++) await new Promise(r=>setTimeout(r,100));
      assert.ok(fs.existsSync(svgPath),'No se completó la descarga del SVG');
      await cmd('Page.navigate',{url:pathToFileURL(svgPath).href});
      await until('document.documentElement.localName==="svg" && document.querySelector("title").textContent.includes("Histograma")');
      console.log(name+' '+width+'×'+height+': 1032 marcadores individuales, Alto Larán, Chugur, fechas, EDA, versión y exportaciones');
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









