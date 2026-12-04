'use strict';
const Transformation=(()=>{
 const redo=new Map(), positions=new Map(), chosen=new Map(); let combined=false, quality=false, qualityColumn=0, laboratory=false;
 function root(d){while(d.parent){const p=datasets.find(x=>x.id===d.parent);if(!p)break;d=p;}return d;}
 function commit(d,changes,method,parameters={}){const rows=d.rows.slice(), copied=new Set(), actual=[];for(const {r,c,value} of changes){if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||r>=rows.length||c<0||c>=d.cols.length)throw Error('La operación excede la tabla');const old=rows[r][c];if(old===value)continue;if(!copied.has(r)){rows[r]=rows[r].slice();copied.add(r);}rows[r][c]=value;actual.push({r,c,old,value});}if(!actual.length)return d.id;const base=root(d), version=datasets.filter(x=>root(x).id===base.id).length;const id=add({cols:d.cols.slice(),rows,columnTypes:d.columnTypes,provenance:d.provenance,transformation:{method,parameters,changes:actual,appliedAt:new Date().toISOString()}},base.name+' · V'+String(version).padStart(2,'0'),d.id,base.original);redo.delete(base.id);log(method,{id,origen:d.id,parameters,changes:actual});return id;}


 function inspect(d,c,codes,type,decimal){
   const meta=EDAMath.sourceMeta(d.cols[c],d.rows,c,d.provenance);
   const interpretation={...meta,type:type||d.columnTypes?.[d.cols[c]]||meta.type,decimal:decimal||meta.decimal,codes:[...new Set([...meta.codes,...codes])]};
   return d.rows.map((row,r)=>{
     const raw=row[c], [kind,value]=EDAMath.cell(raw,interpretation);
     return {r,raw,kind,value,circular:meta.circular};
   });
 }

 function estimate(values,method){
   if(!values.length)return null;
   const s=EDAMath.describe(values);
   if(method==='Media')return s.mean;
   if(method==='Mediana')return s.median;
   return s.modes.length===1?s.modes[0]:null;
 }
 function evaluateKnown(values,fraction,seed){
   const sample=values.map((_,i)=>i);
   let state=seed>>>0;
   for(let i=sample.length-1;i>0;i--){
     state=(Math.imul(1664525,state)+1013904223)>>>0;
     const j=Math.floor((state/4294967296)*(i+1));
     [sample[i],sample[j]]=[sample[j],sample[i]];
   }
   const n=Math.min(values.length-1,Math.max(1,Math.round(values.length*fraction)));
   const hidden=new Set(sample.slice(0,n)), train=values.filter((_,i)=>!hidden.has(i));
   const observed=sample.slice(0,n).map(i=>values[i]);
   const mean=observed.reduce((sum,value)=>sum+value,0)/n;
   const total=observed.reduce((sum,value)=>sum+(value-mean)**2,0);
   return ['Media','Mediana','Moda'].map(name=>{
     const predicted=estimate(train,name);
     if(predicted===null)return {name,n,covered:0,mae:null,rmse:null,bias:null,r2:null};
     const residual=observed.map(value=>predicted-value);
     const squares=residual.reduce((sum,value)=>sum+value*value,0);
     return {name,n,covered:n,mae:residual.reduce((sum,value)=>sum+Math.abs(value),0)/n,
       rmse:Math.sqrt(squares/n),bias:residual.reduce((sum,value)=>sum+value,0)/n,r2:total?1-squares/total:null};
   });
 }
 function preview(host,d,changes,method,render,parameters={}){
   const detail=el('dialog');
   const actual=changes.filter(x=>d.rows[x.r]?.[x.c]!==x.value);
   detail.append(el('h3',method),el('p',actual.length+' celdas afectadas. Muestra de hasta 50 cambios.'));
   detail.append(table(['Registro','Variable','Antes','Propuesto'],actual.slice(0,50).map(x=>[x.r+1,d.cols[x.c],d.rows[x.r]?.[x.c],x.value])));
   detail.append(btn('Cancelar',()=>detail.close()),btn('Confirmar versión',()=>{
     try{const id=commit(d,actual,method,parameters);detail.close();if(id!==d.id)render();}
     catch(error){detail.append(el('p',error.message));}
   }));
   detail.onclose=()=>detail.remove();
   host.append(detail);detail.showModal();
 }

 function showLaboratory(host,d){
   const box=el('div');box.className='tx-laboratory';host.append(box);
   const select=el('select');select.setAttribute('aria-label','Variable del laboratorio');d.cols.forEach((n,i)=>select.add(new Option(n,i)));select.value=String(Math.min(qualityColumn,d.cols.length-1));
   const label=el('label','Variable de análisis');label.append(select);box.append(el('h3','Laboratorio de transformación'),el('p','Examina, evalúa y decide. Ningún tratamiento modifica los datos sin tu confirmación.'),label);
   const content=el('div');box.append(content);let mode='examinar';const confirmedCodes=new Map();
   const missing=x=>['Código','Nulo','Vacío'].includes(x.kind);
   const temporal=n=>/^(año|ano|mes|día|dia|hora|fecha|year|month|day|time|date|origen_puyu)$/i.test(n.trim());
   function draw(){
     content.replaceChildren();const c=Number(select.value);qualityColumn=c;const name=d.cols[c],q=inspect(d,c,confirmedCodes.get(c)||[]),meta=EDAMath.sourceMeta(name,d.rows,c,d.provenance),type=columnType(d,c),miss=q.filter(missing),invalid=q.filter(v=>v.kind==='Inválido'),traces=q.filter(v=>v.kind==='Traza'),good=q.filter(v=>v.kind==='Válido'),x=q.map(v=>v.kind==='Válido'&&typeof v.value==='number'&&Number.isFinite(v.value)?v.value:null),numbers=x.filter(Number.isFinite);const linear=['Continua','Discreta'].includes(type)&&!meta.circular&&!temporal(name);const mixed=d.cols.some(n=>/^Origen_PUYU/i.test(n));
     content.append(el('h4',name+' · '+(Guidance.labels[type]||type)+(meta.circular?' · Circular':temporal(name)?' · Temporal':'')));
     const stats=el('div');stats.className='tx-lab-stats';for(const [title,count] of [['Registros',q.length],['Disponibles',good.length],['Faltantes',miss.length],['Inválidos',invalid.length],['Trazas',traces.length]]){const a=el('div');a.append(el('small',title),el('strong',String(count)));stats.append(a);}content.append(stats);const codes=el('input');codes.placeholder='Ej.: -888, -888.0';codes.value=(confirmedCodes.get(c)||[]).join(', ');const codeLabel=el('label','Códigos de ausencia verificados en la fuente (separados por coma)');codeLabel.append(codes);content.append(codeLabel,btn('Reconocer códigos de ausencia',()=>{const list=codes.value.split(',').map(v=>v.trim().toUpperCase()).filter(Boolean);if(!confirm('¿Confirmas que estos valores representan ausencia en esta variable y no mediciones reales?'))return;confirmedCodes.set(c,list);log('Interpretación de códigos',{dataset:d.id,variable:name,codes:list});draw();}));
     const meter=el('div');meter.className='tx-lab-meter';for(const [n,color] of [[good.length,'#277d78'],[miss.length,'#bc4937'],[invalid.length,'#e5ab39'],[traces.length,'#79468c']]){const b=el('span');b.style.flexGrow=n;b.style.background=color;meter.append(b);}content.append(meter);
     const actions=el('div');actions.className='tx-lab-actions';for(const [id,title,desc] of [['examinar','Examinar datos','Ubica faltantes, inválidos y alertas.'],['evaluar','Evaluar métodos','Compara estimaciones con datos conocidos.'],['tratar','Aplicar tratamiento','Revisa cambios antes de confirmar.'],['comparar','Comparar versiones','Contrasta calidad y valores con el original.']]){const b=btn('',()=>{mode=id;draw();});b.className='guided-method'+(mode===id?' selected':'');b.setAttribute('aria-pressed',String(mode===id));b.append(el('strong',title),el('small',desc));actions.append(b);}content.append(actions);const pane=el('div');pane.className='tx-lab-pane';content.append(pane);
     if(mode==='examinar'){
       pane.append(el('h4','Diagnóstico de la variable'),el('p','Los códigos de ausencia y las trazas se distinguen. Los valores atípicos son alertas, no errores confirmados.'));
       const bounds=linear?EDAMath.outliers(numbers,'IQR',1.5):null;const physical=v=>v.kind==='Válido'&&typeof v.value==='number'&&((/humedad/i.test(name)&&(v.value<0||v.value>100))||(/precipit|lluvia|vel.*viento/i.test(name)&&v.value<0)||(meta.circular&&(v.value<0||v.value>360)));
       const issues=q.flatMap(v=>{const flags=[];if(v.kind!=='Válido')flags.push(v.kind);if(physical(v))flags.push('Rango físico');if(bounds&&typeof v.value==='number'&&(v.value<bounds[0]||v.value>bounds[1]))flags.push('IQR');return flags.length?[[v.r+1,v.raw,flags.join(' · ')]]:[];});
       pane.append(el('p',issues.length+' registros con alertas o estados especiales · muestra de hasta 100'),table(['Registro','Original','Diagnóstico'],issues.slice(0,100)));
       const chart=el('div');pane.append(chart);if(q.length)Plotly.newPlot(chart,[{x:q.map(v=>v.r+1),y:q.map(v=>missing(v)?1:v.kind==='Inválido'?2:v.kind==='Traza'?3:0),mode:'markers',type:'scatter',marker:{size:5,color:q.map(v=>missing(v)?'#bc4937':v.kind==='Inválido'?'#e5ab39':v.kind==='Traza'?'#79468c':'#277d78')}}],{height:200,margin:{l:85,r:15,t:25,b:40},xaxis:{title:'Orden de registros (no tiempo verificado)'},yaxis:{tickvals:[0,1,2,3],ticktext:['Disponible','Faltante','Inválido','Traza']}},{responsive:true,displaylogo:false});
     }else if(mode==='evaluar'){
       pane.append(el('h4','Comparar métodos de imputación'));if(!linear||mixed||numbers.length<3){pane.append(el('p','Evaluación lineal no disponible: requiere una variable numérica no circular, al menos tres observaciones y una sola serie.'));return;}
       const fraction=el('select');[5,10,20,30].forEach(n=>fraction.add(new Option(n+' %',n)));fraction.value='20';const seed=el('input');seed.type='number';seed.value='2026';const pattern=el('select');pattern.add(new Option('Dispersos','random'));pattern.add(new Option('Bloque de observaciones válidas','block'));const uniform=el('input');uniform.type='checkbox';const u=el('label','Confirmo orden cronológico e intervalos uniformes (habilita interpolación)');u.prepend(uniform);const results=el('div');const field=(name,node)=>{const l=el('label',name);l.append(node);return l;};pane.append(el('p','Se ocultan las mismas observaciones para todos los métodos; no se modifica la tabla. Un bloque de observaciones válidas no necesariamente equivale a un bloque horario continuo.'),field('Proporción oculta',fraction),field('Semilla',seed),field('Patrón de ausencia',pattern),u,btn('Calcular indicadores',()=>{if(!seed.value||!Number.isSafeInteger(+seed.value)){results.textContent='Introduce una semilla entera.';return;}const methods=Scientific.methods.filter(m=>m!=='Interpolación lineal'||uniform.checked);const scores=methods.map(m=>({method:m,...Scientific.evaluate(x,m,+seed.value,+fraction.value/100,pattern.value==='block')}));const fmt=v=>Number.isFinite(v)?Number(v.toPrecision(5)):'—';results.replaceChildren(table(['Método','Cobertura %','MAE','RMSE','Sesgo','R²'],scores.map(v=>[v.method,fmt(v.coverage*100),fmt(v.mae),fmt(v.rmse),fmt(v.bias),fmt(v.r2)])),el('p','MAE y RMSE menores indican menor error en esta prueba. Si la cobertura difiere, las métricas pueden no ser directamente comparables.'));log('Evaluación de laboratorio',{dataset:d.id,variable:name,seed:+seed.value,fraction:+fraction.value/100,pattern:pattern.value,scores});}),results);
     }else if(mode==='tratar'){
       pane.append(el('h4','Elegir tratamiento'));if(miss.some(v=>v.kind==='Código'))pane.append(btn('Convertir códigos confirmados en celdas vacías',()=>preview(host,d,miss.filter(v=>v.kind==='Código').map(v=>({r:v.r,c,value:''})),'Normalizar códigos de ausencia',globalRender,{variable:name,codes:confirmedCodes.get(c)||meta.codes})));pane.append(btn('Transformaciones estadísticas y circulares',()=>columnTools(host,d,c,{start:0,end:d.rows.length-1})));if(!linear||mixed||!miss.length||!numbers.length){pane.append(el('p','No hay imputación lineal compatible con los faltantes de esta variable. Puedes conservarlos o usar las herramientas compatibles.'));return;}
       const method=el('select');Scientific.methods.forEach(m=>method.add(new Option(m)));const explanation=el('p');const notes={'Media':'Sustituye por el promedio; reduce variabilidad.','Mediana':'Sustituye por el centro robusto; reduce variabilidad.','Moda':'Usa el valor más frecuente; no estima si hay empate.','Interpolación lineal':'Estima entre observaciones vecinas; requiere orden temporal regular y no extrapola.'};method.onchange=()=>explanation.textContent=notes[method.value];method.onchange();pane.append(method,explanation,btn('Previsualizar imputación',()=>{if(method.value==='Interpolación lineal'&&!confirm('¿Confirmas que esta serie está ordenada cronológicamente, sin duplicados y con intervalos uniformes?'))return;const changes=miss.map(v=>({r:v.r,c,value:Scientific.predict(x,v.r,method.value)})).filter(v=>Number.isFinite(v.value)).map(v=>({...v,value:String(v.value)}));if(!changes.length){explanation.textContent='El método no produjo estimaciones válidas.';return;}preview(host,d,changes,'Imputar por '+method.value,globalRender,{variable:name,method:method.value,scope:'faltantes confirmados',codes:confirmedCodes.get(c)||[]});}));
     }else{
       pane.append(el('h4','Comparación con versión original'));const base=root(d),j=base.cols.indexOf(name);if(j<0){pane.append(el('p','La variable no existe en el original.'));return;}const before=inspect(base,j,[]);const counts=a=>[a.length,a.filter(v=>v.kind==='Válido').length,a.filter(missing).length,a.filter(v=>v.kind==='Inválido').length,a.filter(v=>v.kind==='Traza').length];const aa=counts(before),bb=counts(q);pane.append(table(['Indicador','Original','Actual'],['Registros','Disponibles','Faltantes','Inválidos','Trazas'].map((n,i)=>[n,aa[i],bb[i]])));if(base.rows.length===d.rows.length){pane.append(el('p','Comparación por posición de fila; no constituye una unión temporal.'),table(['Registro','Original','Actual'],q.filter(v=>String(v.raw??'')!==String(before[v.r]?.raw??'')).slice(0,100).map(v=>[v.r+1,before[v.r]?.raw,v.raw])));}else pane.append(el('p','Las versiones tienen diferente cantidad de filas; no se comparan celdas por posición.'));
     }
   }
   select.onchange=draw;draw();
 }

 function showQuality(host,d){
   const select=el('select');select.setAttribute('aria-label','Variable de calidad');
   d.cols.forEach((name,i)=>select.add(new Option(name,i)));select.value=String(Math.min(qualityColumn,d.cols.length-1));
   const extra=el('input');extra.placeholder='Códigos adicionales separados por coma';extra.setAttribute('aria-label','Códigos de ausencia adicionales');
   const pane=el('div');
   const interpretation=el('select');interpretation.setAttribute('aria-label','Tipo para diagnóstico');
   for(const name of ['Automático',...EDAMath.types])interpretation.add(new Option(name,name==='Automático'?'':name));
   const decimal=el('select');decimal.setAttribute('aria-label','Separador decimal');decimal.add(new Option('Decimal: punto','.'));decimal.add(new Option('Decimal: coma',','));
   const filter=el('select');filter.setAttribute('aria-label','Estado de calidad');
   for(const name of ['Faltantes','Inválido','Válido','Traza','Atípico'])filter.add(new Option(name));
   const button=btn('Actualizar diagnóstico',draw);
   const intro=el('div');intro.className='tx16-card';intro.append(el('h3','Diagnóstico por variable'),el('p','Selecciona una variable para revisar sus valores. Los originales no se modifican.'),table(['Variable','Válidos','Faltantes','Inválidos','Trazas'],d.cols.map((name,c)=>{const q=inspect(d,c,[]);return [name,q.filter(x=>x.kind==='Válido').length,q.filter(x=>['Código','Nulo','Vacío'].includes(x.kind)).length,q.filter(x=>x.kind==='Inválido').length,q.filter(x=>x.kind==='Traza').length]})));const bar=el('div');bar.className='tx-toolbar';bar.append(select,filter);const options=el('details');options.append(el('summary','Configurar interpretación y códigos'),extra,interpretation,decimal,button);host.append(intro,bar,options,pane);select.onchange=interpretation.onchange=decimal.onchange=filter.onchange=draw;
   function draw(){
     pane.replaceChildren();
     const c=Number(select.value);
     const codes=[...new Set([...(d.provenance?.source==='SENAMHI'?['S/D']:[]),...extra.value.split(',').map(v=>v.trim().toUpperCase()).filter(Boolean)])];
     const entries=inspect(d,c,codes,interpretation.value,decimal.value);
     const valid=entries.filter(x=>x.kind==='Válido'&&typeof x.value==='number');
     const values=valid.map(x=>x.value);
     const circular=entries.some(x=>x.circular);
     const bounds=circular?null:EDAMath.outliers(values,'IQR',1.5);
     const isMissing=x=>['Código','Nulo','Vacío'].includes(x.kind);
     const suspicious=x=>bounds&&x.kind==='Válido'&&typeof x.value==='number'&&(x.value<bounds[0]||x.value>bounds[1]);
     const selected=entries.filter(x=>filter.value==='Faltantes'?isMissing(x):filter.value==='Atípico'?suspicious(x):x.kind===filter.value);
     pane.append(el('p',selected.length+' de '+entries.length+' registros · '+(entries.length?(100*selected.length/entries.length).toFixed(2):'0')+' %'),
       el('p','Los estados evalúan formato y códigos. Los posibles valores atípicos se marcan con 1,5 × IQR.'),
       table(['Fila','Valor original','Estado'],selected.slice(0,100).map(x=>[x.r+1,x.raw,x.kind])));
     if(selected.length>100)pane.append(el('p','Se muestran los primeros 100 registros afectados.'));
     const missing=entries.filter(isMissing);
     if(!circular&&values.length>=3){showEvaluation(pane,d,c,values,codes);const graph=el('div');pane.append(graph);Plotly.newPlot(graph,[{x:valid.map(v=>v.r+1),y:values,mode:'markers',type:'scatter',marker:{color:'#277D78',size:5}}],{title:'Observaciones válidas · orden de registros',height:260,margin:{t:45,b:40,l:55,r:15},xaxis:{title:'Registro'},yaxis:{title:d.cols[c]}},{responsive:true,displaylogo:false});}
     if(circular){pane.append(el('p','La dirección del viento requiere un método circular.'));return;}
     if(!missing.length||!values.length||filter.value!=='Faltantes')return;
     const method=el('select');method.setAttribute('aria-label','Método de imputación');
     for(const name of Scientific.methods)method.add(new Option(name));
     pane.append(el('p','Métodos univariados. La media y la mediana sustituyen por una medida de centro. La moda usa la frecuencia observada y se abstiene en caso de empate. Las sustituciones pueden reducir artificialmente la variabilidad.'),method,
       btn('Previsualizar imputación',()=>{
         const x=entries.map(v=>v.kind==='Válido'&&typeof v.value==='number'?v.value:null);
         if(method.value==='Interpolación lineal'&&!confirm('Confirma que las filas están ordenadas cronológicamente y tienen intervalos uniformes. No se extrapolan extremos.'))return;
         const changes=missing.map(v=>({r:v.r,c,value:Scientific.predict(x,v.r,method.value)})).filter(v=>Number.isFinite(v.value)).map(v=>({...v,value:String(v.value)}));
         if(!changes.length){pane.append(el('p','No hay estimaciones válidas para este método.'));return;}
         preview(host,d,changes,'Imputar por '+method.value,globalRender,{variable:d.cols[c],codes,type:interpretation.value,decimal:decimal.value});
       }));
   }
   draw();
 }

 function showEvaluation(host,d,c,values,codes){
   const panel=el('details');panel.append(el('summary','Evaluar métodos con observaciones conocidas'));
   const amount=el('select');amount.setAttribute('aria-label','Proporción de valores ocultados');
   for(const n of [5,10,20,30,50])amount.add(new Option(n+' %',n));amount.value='20';
   const seed=el('input');seed.type='number';seed.value='2026';seed.setAttribute('aria-label','Semilla de evaluación');
   const result=el('div');
   panel.append(el('p','Se ocultan valores válidos dispersos con una semilla común. Los tres métodos aprenden sólo de las observaciones restantes. Las métricas describen este escenario.'),amount,seed,btn('Evaluar',()=>{
     if(!Number.isSafeInteger(Number(seed.value))||!seed.value){result.replaceChildren(el('p','La semilla debe ser entera.'));return;}
     const fraction=Number(amount.value)/100;
     const scores=evaluateKnown(values,fraction,Number(seed.value));
     const display=value=>value===null?'Indefinido':Number(value.toPrecision(6));
     result.replaceChildren(table(['Método','Evaluados','Reconstruidos','Cobertura','MAE','RMSE','Sesgo','R²'],
       scores.map(v=>[v.name,v.n,v.covered,100*v.covered/v.n+' %',...['mae','rmse','bias','r2'].map(k=>display(v[k]))])));
     log('Evaluación de imputación',{dataset:d.id,variable:d.cols[c],fraction,seed:Number(seed.value),codes,pattern:'disperso',scores});
   }),result);
   host.append(panel);
 }
 function render(host,d){
 const roots=datasets.filter(x=>!x.parent); chosen.set(root(d).id,d.id);
 const sheets=el('div');sheets.className='tx-sheets';host.append(sheets);
 const label=el('span',d.rows.length+' registros · '+d.cols.length+' variables · original protegido');sheets.append(label,btn("Visualizar esta versión",()=>window.PUYUVisualize([d.id])));
 const pick=el('select');pick.setAttribute('aria-label','Elegir hoja de trabajo');for(const r of roots){const o=el('option',r.name);o.value=r.id;pick.append(o);}pick.value=root(d).id;pick.onchange=()=>{active=chosen.get(pick.value)||pick.value;combined=false;globalRender();};pick.hidden=true;
 const qualityButton=btn(quality?'Hoja de trabajo':'Calidad de datos',()=>{quality=!quality;laboratory=false;combined=false;globalRender();});sheets.append(qualityButton,btn(laboratory?'Volver a la hoja':'Laboratorio científico',()=>{laboratory=!laboratory;quality=false;combined=false;globalRender();}));
 if(laboratory){showLaboratory(host,d);return;}
 if(quality){showQuality(host,d);return;}
 const toggle=btn(combined?'Volver a editar':'Vista conjunta · '+roots.length+' hojas',()=>{combined=!combined;globalRender();});sheets.append(toggle);
 if(combined){const sets=roots.map(r=>datasets.find(x=>x.id===chosen.get(r.id))||r);const cols=[...new Set(sets.flatMap(x=>x.cols))];const total=sets.reduce((n,x)=>n+x.rows.length,0);host.append(el('p','Vista de consulta de las versiones seleccionadas · '+total+' registros. No une ni modifica los originales. — indica columna no disponible.'));const wrap=el('div');wrap.className='tx-grid';const t=el('table'),h=el('tr');['Origen','Registro',...cols].forEach(c=>h.append(el('th',c)));t.append(h);let offset=0;const pageSize=50;const nav=el('div');nav.className='tx-toolbar';const prev=btn('‹',()=>{offset=Math.max(0,offset-pageSize);drawCombined();}),next=btn('›',()=>{offset+=pageSize;drawCombined();}),info=el('span');nav.append(prev,info,next);function drawCombined(){t.replaceChildren(h);let start=0;for(const x of sets){const from=Math.max(0,offset-start),end=Math.min(x.rows.length,offset+pageSize-start);for(let i=from;i<end;i++){const tr=el('tr');[x.name,i+1,...cols.map(c=>{const j=x.cols.indexOf(c);return j<0?'—':x.rows[i][j]??'';})].forEach(v=>tr.append(el('td',String(v))));t.append(tr);}start+=x.rows.length;}prev.disabled=offset===0;next.disabled=offset+pageSize>=total;info.textContent=`${total?offset+1:0}–${Math.min(total,offset+pageSize)} de ${total}`;}wrap.append(t);host.append(wrap,nav);drawCombined();return;}
const base=root(d), key=base.id, pos=positions.get(key)||{r:0,c:0};positions.set(key,pos);pos.r=Math.max(0,Math.min(pos.r,d.rows.length-1));pos.c=Math.max(0,Math.min(pos.c,d.cols.length-1));const pageSize=50;let page=Math.floor(pos.r/pageSize), anchor={...pos}, editing=false;
 const panel=el('div');panel.className='tx-panel';host.append(panel);const bar=el('div');bar.className='tx-toolbar';panel.append(bar);const button=(label,fn)=>{const b=btn(label,fn);bar.append(b);return b;};const undo=button('↶ Deshacer',()=>{if(!d.parent)return;const stack=redo.get(key)||[];stack.push(d.id);redo.set(key,stack);active=d.parent;log('Deshacer',{desde:d.id,hasta:active});windowRender();});undo.disabled=!d.parent;const re=button('↷ Rehacer',()=>{const stack=redo.get(key)||[], next=datasets.find(x=>x.id===stack.at(-1));if(!next||next.parent!==d.id)return;stack.pop();active=next.id;log('Rehacer',{hasta:active});windowRender();});re.disabled=datasets.find(x=>x.id===(redo.get(key)||[]).at(-1))?.parent!==d.id;button('Código · Python / R',()=>{mod='Desarrollador';windowRender();});
 button('Herramientas de tratamiento…',()=>{if(d.rows.length)columnTools(host,d,pos.c,{start:Math.min(anchor.r,pos.r),end:Math.max(anchor.r,pos.r)});});button('Tipos de datos…',()=>typeEditor(host,d));button('Elegir columnas…',()=>subset(host,d));button('Integrar hojas…',()=>integrate(host,d));
 const history=el('details');history.append(el('summary','Historial de versiones'));for(const v of datasets.filter(x=>root(x).id===key)){const b=btn(v.name+(v.id===d.id?' (activa)':''),()=>{active=v.id;redo.delete(key);windowRender();});history.append(b);}bar.append(history);
 const status=el('p');status.className='tx-status';status.setAttribute('role','status');panel.append(status);const formula=el('div');formula.className='tx-formula';const addr=el('span'), input=el('input');input.setAttribute('aria-label','Valor de celda');const apply=btn('Aplicar',()=>save(input.value));formula.append(addr,input,apply);panel.append(formula);const wrap=el('div');wrap.className='tx-grid';wrap.tabIndex=0;wrap.setAttribute('aria-label','Hoja de trabajo');panel.append(wrap);const foot=el('div');foot.className='tx-toolbar';panel.append(foot);const prev=btn('‹',()=>move(Math.max(0,(page-1)*pageSize),pos.c)), next=btn('›',()=>move(Math.min(d.rows.length-1,(page+1)*pageSize),pos.c));const info=el('span');foot.append(prev,info,next,el('span','🔒 Original protegido'));
 function windowRender(){globalRender();}function save(value){if(!d.rows.length)return;preview(host,d,[{r:pos.r,c:pos.c,value}],'Editar celda',windowRender);}function move(r,c,extend=false){pos.r=Math.max(0,Math.min(r,d.rows.length-1));pos.c=Math.max(0,Math.min(c,d.cols.length-1));if(!extend)anchor={...pos};page=Math.floor(pos.r/pageSize);draw();wrap.focus();wrap.querySelector('.tx-active')?.scrollIntoView({block:'nearest',inline:'nearest'});}
 const summaries=indicators(d), types=d.cols.map((_,c)=>columnType(d,c));
 function draw(){editing=false;const t=el('table'), h=el('tr');h.append(el('th','#'));d.cols.forEach((x,c)=>{const column=el('th',x),summary=summaries[c];const marker=btn('Calidad de '+x,()=>{quality=false;laboratory=true;qualityColumn=c;globalRender();});marker.className='tx-quality-strip';marker.title=Object.entries(summary).map(([key,n])=>key+' '+n).join(' · ');marker.setAttribute('aria-label',marker.title+' · '+x);marker.textContent='';for(const [key,value] of Object.entries(summary)){const segment=el('span');segment.dataset.status=key;segment.style.flexGrow=value;marker.append(segment);}const type=el('small',Guidance.labels[types[c]]||types[c]);type.className='tx-type';column.append(type,marker);h.append(column);});t.append(h);const end=Math.min(d.rows.length,(page+1)*pageSize);for(let r=page*pageSize;r<end;r++){const tr=el('tr');tr.append(el('th',String(r+1)));d.rows[r].forEach((v,c)=>{const td=el('td',String(v??''));if(r>=Math.min(anchor.r,pos.r)&&r<=Math.max(anchor.r,pos.r)&&c>=Math.min(anchor.c,pos.c)&&c<=Math.max(anchor.c,pos.c))td.classList.add('tx-selected');if(r===pos.r&&c===pos.c)td.classList.add('tx-active');td.onclick=e=>move(r,c,e.shiftKey);td.ondblclick=()=>{input.focus();input.select();};tr.append(td);});t.append(tr);}wrap.replaceChildren(t);addr.textContent=`F${pos.r+1} · C${pos.c+1}`;input.value=d.rows[pos.r]?.[pos.c]??'';input.disabled=apply.disabled=!d.rows.length;prev.disabled=page===0;next.disabled=end>=d.rows.length;info.textContent=`${d.rows.length? page*pageSize+1:0}–${end} de ${d.rows.length} registros · ${d.cols.length} variables`;status.textContent=d.parent?'Versión de trabajo · cambios registrados':'Original de referencia · editar crea una versión nueva';}
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save(input.value);}if(e.key==='Escape'){draw();wrap.focus();}};
 wrap.onkeydown=e=>{const delta={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1],Tab:[0,e.shiftKey?-1:1]}[e.key];if(delta){e.preventDefault();move(pos.r+delta[0],pos.c+delta[1],e.shiftKey&&e.key!=='Tab');}else if(e.key==='Enter'||e.key==='F2'){e.preventDefault();input.focus();input.select();}else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();input.value=e.key;input.focus();}};
 wrap.oncopy=e=>{const values=d.rows.slice(Math.min(anchor.r,pos.r),Math.max(anchor.r,pos.r)+1).map(r=>r.slice(Math.min(anchor.c,pos.c),Math.max(anchor.c,pos.c)+1));const text=values.map(r=>r.map(v=>{v=String(v??'');return /[\t\n\r"]/.test(v)?'"'+v.replaceAll('"','""')+'"':v;}).join('\t')).join('\n');e.clipboardData.setData('text/plain',text);e.preventDefault();};
 wrap.onpaste=e=>{e.preventDefault();try{const text=e.clipboardData.getData('text/plain');const parsed=Papa.parse(text,{delimiter:'\t',skipEmptyLines:false});if(parsed.errors.length)throw Error('Texto tabular no válido');const rows=parsed.data;if(rows.length>1&&rows.at(-1).length===1&&rows.at(-1)[0]===''&&/\r?\n$/.test(text))rows.pop();const changes=rows.flatMap((row,i)=>row.map((value,j)=>({r:pos.r+i,c:pos.c+j,value})));if(changes.some(x=>x.r>=d.rows.length||x.c>=d.cols.length))throw Error('El rango pegado excede la hoja');preview(host,d,changes,'Pegar celdas',windowRender);}catch(err){status.textContent=err.message;}};draw();
 }


 function columnType(d,c){return d.columnTypes?.[d.cols[c]]||EDAMath.sourceMeta(d.cols[c],d.rows,c,d.provenance).type;}
 function typeEditor(host,d){const dialog=el('dialog'),fields=d.cols.map((name,c)=>{const sel=el('select');for(const t of EDAMath.types)sel.add(new Option(Guidance.labels[t]||t,t));sel.value=columnType(d,c);return sel;});const notice=el('p');dialog.append(el('h3','Tipos de datos'),el('p','Confirma la interpretación de cada columna. No convierte ni borra los valores originales. Los incompatibles se muestran en Calidad de datos.'));
 d.cols.forEach((name,c)=>{const l=el('label',name);l.append(fields[c]);dialog.append(l);});dialog.append(notice,btn('Cancelar',()=>dialog.close()),btn('Guardar interpretación',()=>{const columnTypes=Object.fromEntries(d.cols.map((n,c)=>[n,fields[c].value]));const id=add({...d,columnTypes,transformation:{method:'Confirmar tipos',parameters:{columnTypes},changes:[]}},d.name+' · tipos',d.id,root(d).original);log('Confirmar tipos',{id,columnTypes});dialog.close();globalRender();}));dialog.onclose=()=>dialog.remove();host.append(dialog);dialog.showModal();}
 function columnTools(host,d,c,range){
   const dialog=el('dialog'), method=el('select'), variable=el('select'), scope=el('select'), category=el('select'), typeInfo=el('div'), cards=el('div');dialog.className='guided-tx';cards.className='guided-methods';method.hidden=true;category.hidden=true;const initial={...range};d.cols.forEach((n,i)=>variable.add(new Option(n,i)));variable.value=c;scope.add(new Option('Columna completa','all'));scope.add(new Option('Filas seleccionadas ('+(initial.start+1)+'–'+(initial.end+1)+')','range'));
   function methods(){c=Number(variable.value);range=scope.value==='all'?{start:0,end:d.rows.length-1}:{...initial};const meta=EDAMath.sourceMeta(d.cols[c],d.rows,c,d.provenance);const nums=inspect(d,c,[]).slice(range.start,range.end+1).filter(x=>x.kind==='Válido'&&typeof x.value==='number').map(x=>x.value);const temporal=/^(año|ano|mes|día|dia|hora|fecha|year|month|day|time|date)$/i.test(d.cols[c].trim());const detected=columnType(d,c);typeInfo.className='guided-info';typeInfo.replaceChildren(el('strong',(Guidance.labels[detected]||detected)+' · '+(meta.circular?'Variable circular':temporal?'Variable temporal':'Variable '+detected.toLowerCase())),el('p',nums.length+' valores numéricos válidos en el alcance'));if(meta.circular){const compass=el('div');compass.className='guided-compass';compass.innerHTML='<svg viewBox="0 0 100 100" aria-label="Brújula circular" role="img"><circle cx="50" cy="50" r="35" fill="#f6faf5" stroke="#277d78"/><path d="M50 15V85M15 50H85" stroke="#9aafa7" stroke-dasharray="3 3"/><path d="M50 50L38 22L50 29L62 22Z" fill="#277d78"/><circle cx="50" cy="50" r="3" fill="#302044"/><g font-size="9" fill="#302044" text-anchor="middle"><text x="50" y="10">N 0°</text><text x="94" y="53">E</text><text x="50" y="97">180°</text><text x="6" y="53">O</text></g></svg>';typeInfo.append(compass,el('p','359° y 1° están separados por solo 2°. Los métodos lineales pueden distorsionar las direcciones.'));}method.replaceChildren();cards.replaceChildren();let group='';for(const [option,info] of Object.entries(Guidance.methods)){if(option==='Conversión a radianes')continue;if(info[0]==='Métodos circulares'&&!meta.circular)continue;if(info[0]==='Métodos circulares'&&!nums.length)continue;if(option.startsWith('Pasar a')&&!['Texto','Nominal','Ordinal','Identificador'].includes(detected))continue;if(['Min-Max','Z-score','Acumulado','Diferencia','Media móvil'].includes(option)&&(temporal||meta.circular||nums.length<2))continue;if(['Min-Max','Z-score'].includes(option)&&nums.every(v=>v===nums[0]))continue;if(option==='Acumulado'&&/temperatura|humedad|vel.*viento/i.test(d.cols[c]))continue;if(group!==info[0]){group=info[0];cards.append(el('h4',group));}method.add(new Option(option));const item=btn('',()=>{method.value=option;configure();});item.className='guided-method';item.dataset.method=option;item.append(el('strong',option),el('small',info[1]));cards.append(item);}configure();}variable.onchange=scope.onchange=methods;
   const inputs=el('div'), notice=el('p'), a=el('input'), b=el('input');
   function label(text,field){const item=el('label',text);item.append(field);return item;}
   function configure(){
     inputs.replaceChildren();
     a.value=b.value='';
     if(method.value==='Buscar y reemplazar')inputs.append(label('Texto literal que se busca',a),label('Reemplazo',b));

     if(['Media móvil','Media móvil circular'].includes(method.value)){a.value='3';inputs.append(label('Tamaño entero de la ventana',a));}
     cards.querySelectorAll('button').forEach(x=>x.classList.toggle('chosen',x.dataset.method===method.value));notice.className='guided-explanation';const go=dialog.querySelector('.guided-preview');if(go)go.disabled=!method.value;notice.textContent=method.value?Guidance.methods[method.value][1]+' Ejemplo: '+Guidance.methods[method.value][2]+(['Diferencia','Acumulado','Media móvil'].includes(method.value)?' Comprueba el orden y frecuencia de los registros.':''):'No hay operaciones compatibles con esta variable y alcance.';
   }
   method.onchange=configure;
   dialog.append(el('h3','Transformar variable'),el('p','Elige qué variable modificar, sobre qué filas y con qué finalidad. Revisa la propuesta antes de guardarla.'),label('Variable',variable),typeInfo,label('Alcance',scope),cards,method,inputs,notice,
     btn('Cancelar',()=>dialog.close()),btn('Ver cambios',()=>{
       try{
         if(!method.value)throw Error('No hay método compatible.');const type=method.value, raw=d.rows.slice(range.start,range.end+1).map(row=>row[c]);
         const meta={...EDAMath.sourceMeta(d.cols[c],d.rows,c,d.provenance),type:columnType(d,c)};
         let transformed;
         if(type==='Recortar espacios'||type.startsWith('Pasar a')||type==='Buscar y reemplazar'){
           if(type==='Buscar y reemplazar'&&!a.value)throw Error('Especifica el texto que deseas reemplazar.');
           transformed=raw.map(v=>{
             if(v==null)return v;
             const text=String(v);
             if(type==='Recortar espacios')return text.trim();
             if(type==='Pasar a mayúsculas')return text.toLocaleUpperCase('es');
             if(type==='Pasar a minúsculas')return text.toLocaleLowerCase('es');
             return text.replaceAll(a.value,()=>b.value);
           });
         }else{
           if(meta.circular&&Guidance.methods[type][0]!=='Métodos circulares')throw Error('La variable circular requiere un método específico.');
           const x=raw.map(v=>(()=>{const [kind,value]=EDAMath.cell(v,meta);return kind==='Válido'&&typeof value==='number'?value:null;})());
           if(Guidance.methods[type][0]==='Métodos circulares'){if(type==='Media móvil circular'&&(!Number.isSafeInteger(+a.value)||+a.value<1||+a.value>x.length))throw Error('Ventana inválida.');transformed=Guidance.circular(x,type,+a.value).map((v,i)=>v===null?(x[i]===null?raw[i]:''):String(v));}else{const stats=EDAMath.describe(x.filter(v=>v!==null));
           if(!stats)throw Error('El rango carece de valores numéricos válidos.');
           if((type==='Min-Max'&&!stats.range)||(type==='Z-score'&&!stats.sd))throw Error('La dispersión del rango es insuficiente.');

           if(type==='Media móvil'&&(!Number.isSafeInteger(+a.value)||+a.value<1||+a.value>x.length))throw Error('La ventana debe caber en el rango.');
           let sum=0;
           transformed=x.map((v,i)=>{
             if(v===null){sum=0;return raw[i];}

             if(type==='Min-Max')return String((v-stats.min)/stats.range);
             if(type==='Z-score')return String((v-stats.mean)/stats.sd);
             if(type==='Acumulado'){sum+=v;return String(sum);}
             if(type==='Diferencia')return i&&x[i-1]!==null?String(v-x[i-1]):'';
             const window=x.slice(Math.max(0,i-+a.value+1),i+1);
             return window.length===+a.value&&window.every(v=>v!==null)?String(window.reduce((a,b)=>a+b,0)/window.length):'';
           });
           }if(transformed.some(v=>v==='Infinity'||v==='-Infinity'||v==='NaN'))throw Error('La transformación supera la precisión numérica disponible.');
         }
         const parameters={variable:d.cols[c],range,parameterA:a.value,parameterB:b.value};
         dialog.close();
         preview(host,d,transformed.map((value,i)=>({r:i+range.start,c,value})),type,globalRender,parameters);
       }catch(error){notice.textContent=error.message;}
     }));
   dialog.querySelectorAll('button').forEach(b=>{if(b.textContent==='Ver cambios')b.classList.add('guided-preview');});dialog.onclose=()=>dialog.remove();host.append(dialog);methods();dialog.showModal();
 }
 function subset(host,d){const dialog=el('dialog'), list=el('div'), notice=el('p');list.className='subset-list';const checks=d.cols.map((name,i)=>{const label=el('label'),check=el('input');check.type='checkbox';check.checked=true;label.append(check,document.createTextNode(name));list.append(label);check.onchange=update;return check;});const save=btn('Crear conjunto reducido',()=>{const indices=checks.flatMap((x,i)=>x.checked?[i]:[]);if(!indices.length)return;const columns=indices.map(i=>d.cols[i]);const id=add({cols:columns,rows:d.rows.map(row=>indices.map(i=>row[i])),columnTypes:d.columnTypes,provenance:d.provenance,transformation:{method:'Seleccionar columnas',parameters:{columns,source:d.id},changes:[]}},d.name+' · selección',d.id,root(d).original);log('Seleccionar columnas',{id,source:d.id,columns});dialog.close();globalRender();});function update(){const n=checks.filter(x=>x.checked).length;notice.textContent=n+' de '+checks.length+' columnas · '+d.rows.length+' registros. Conserva fecha y hora si necesitas series temporales.';save.disabled=!n||n===checks.length;}dialog.append(el('h3','Elegir columnas para el análisis'),el('p','Marca solo las variables que necesitas. Se creará una versión nueva, sin borrar datos del original.'),btn('Todas',()=>{checks.forEach(x=>x.checked=true);update();}),btn('Ninguna',()=>{checks.forEach(x=>x.checked=false);update();}),list,notice,btn('Cancelar',()=>dialog.close()),save);update();dialog.onclose=()=>dialog.remove();host.append(dialog);dialog.showModal();}
 function integrate(host,d){const dialog=el('dialog'),choices=el('div');const options=datasets.filter(x=>x.id!==d.id&&x.cols.length===d.cols.length&&x.cols.every((c,i)=>c===d.cols[i]));const checks=options.map(x=>{const input=el('input');input.type='checkbox';const label=el('label');label.append(input,document.createTextNode(x.name+' · '+x.rows.length+' filas'));choices.append(label);return [x,input];});const notice=el('p');dialog.append(el('h3','Anexar registros'),el('p','Combina filas de tablas con idénticos encabezados y orden. Se agrega una columna de procedencia. No alinea fechas ni elimina duplicados.'),choices,notice,btn('Cancelar',()=>dialog.close()),btn('Revisar y crear conjunto',()=>{const chosen=[d,...checks.filter(x=>x[1].checked).map(x=>x[0])];if(chosen.length<2){notice.textContent='Selecciona al menos otra tabla compatible.';return;}let col='Origen_PUYU';while(d.cols.includes(col))col+='_';const count=chosen.reduce((a,x)=>a+x.rows.length,0);if(!confirm('Crear conjunto independiente de '+count+' registros? Verifica unidades y significado de las columnas.'))return;const id=add({cols:[...d.cols,col],rows:chosen.flatMap(x=>x.rows.map(r=>[...r,x.name])),transformation:{method:'Anexar',sources:chosen.map(x=>x.id)}},'Conjunto integrado');log('Anexar tablas',{id,sources:chosen.map(x=>x.id)});dialog.close();globalRender();}));if(!options.length)notice.textContent='No existen otras tablas con encabezados idénticos.';dialog.onclose=()=>dialog.remove();host.append(dialog);dialog.showModal();}
 function indicators(d){
   const imputed=new Set(d.transformation?.method.startsWith('Imputar por ')?d.transformation.changes.map(x=>x.r+'/'+x.c):[]);
   return d.cols.map((_,c)=>{
     const counts={Formato:0,Faltante:0,Inválido:0,Imputado:0,Traza:0};
     for(const row of inspect(d,c,[])){
       const quality=imputed.has(row.r+'/'+c)?'Imputado':row.kind==='Traza'?'Traza':row.kind==='Válido'?'Formato':row.kind==='Inválido'?'Inválido':'Faltante';
       counts[quality]++;
     }
     return counts;
   });
 }
 function globalRender(){window.PUYURender();}return {render,commit,inspect,evaluateKnown};
})();

if(typeof module!=='undefined')module.exports=Transformation;
