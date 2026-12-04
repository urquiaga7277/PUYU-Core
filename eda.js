'use strict';
const EDA = (() => {
  const M=EDAMath;
  const tabs=['Vista general','Tabla de datos','Variables','Descriptivos','Distribuciones','Datos faltantes','Correlaciones','Series temporales','Cobertura temporal','Duplicados','Valores atípicos','Comparar conjuntos'];
  const states=new Map();
  const info={
    'Descriptivos':['Cuantiles por interpolación lineal h=(n−1)p. Varianza muestral con n−1 y poblacional con n. Asimetría por momentos y curtosis de exceso. CV sólo para media positiva; interpretar en escalas de razón.','https://www.itl.nist.gov/div898/handbook/eda/section3/eda35b.htm'],
    'Correlaciones':['Pearson usa covarianza normalizada. Spearman aplica Pearson a rangos medios. Kendall tau-b ajusta empates. Se usan pares válidos completos; asociación no implica causalidad.','https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.kendalltau.html'],
    'Valores atípicos':['IQR: Q1−k·IQR y Q3+k·IQR. Z: media ± k·s. Z modificado: mediana ± k·MAD/0,67449. Una señal es exploratoria. Dispersión cero hace indefinidos los puntajes normalizados.','https://www.itl.nist.gov/div898/handbook/eda/section3/eda35h.htm'],
    'Distribuciones':['Histograma por frecuencias. KDE gaussiana con ancho ajustable. ECDF cuenta valores ≤ x. Q-Q utiliza cuantiles de la normal estándar y posiciones (i−0,5)/n.','https://www.itl.nist.gov/div898/handbook/eda/section3/eda33.htm'],
    'Series temporales':['La media móvil resume ventanas completas. La ACF normaliza productos centrados por la suma de cuadrados. Calcularla sólo en una serie regular, completa y no constante.','https://www.itl.nist.gov/div898/handbook/eda/section3/eda35c.htm']
  };
  const fmt=(x,d=4)=>x==null||typeof x==='number'&&!Number.isFinite(x)?'Indefinido':typeof x==='number'?Number(x.toFixed(d)):String(x);
  function state(data){
    if(!states.has(data.id)){
      const parent=states.get(data.parent);
      const meta=data.cols.map((name,i)=>{
        const inherited=parent?.meta.find(m=>m.original===name);
        const meta=inherited?{...inherited,codes:[...inherited.codes]}:M.sourceMeta(name,data.rows,i,data.provenance);
        if(data.columnTypes?.[name])meta.type=data.columnTypes[name];
        return meta;
      });
      states.set(data.id,{meta,tab:0,column:-1, time:null});
    }
    return states.get(data.id);
  }
  function profiles(data){
    return state(data).meta.map((meta,i)=>{
      const cells=data.rows.map(row=>M.cell(row[i],meta)), values=[];
      const counts={Válido:0,Nulo:0,Vacío:0,Código:0,Inválido:0,Traza:0};
      for(const [kind,value] of cells){counts[kind]++;if(kind==='Válido')values.push(value);}
      return {meta,cells,values,counts,missing:counts.Nulo+counts.Vacío+counts.Código};
    });
  }
  function control(parent,label,node){
    const l=el('label',label);l.append(node);parent.append(l);return node;
  }
  function select(parent,label,items,value,change,multiple=false){
    const input=el('select');input.multiple=multiple;
    for(const [key,text] of items){const option=new Option(text,key);option.selected=multiple?value.includes(key):String(key)===String(value);input.add(option);}
    input.onchange=change;return control(parent,label,input);
  }
  function field(parent,label,value,type='text'){
    const input=el('input');input.type=type;input.value=value??'';return control(parent,label,input);
  }
  function grid(parent){const box=el('div');box.className='eda-controls';parent.append(box);return box;}
  function help(host,name){
    if(!info[name])return;
    const item=el('details'),link=el('a','Referencia metodológica');link.href=info[name][1];link.target='_blank';link.rel='noopener noreferrer';
    item.append(el('summary','ⓘ Fundamento y límites'),el('p',info[name][0]),link);host.append(item);
  }
  function dispose(figure){
    Promise.resolve(figure.edaReady).then(()=>window.Plotly?.purge(figure),()=>window.Plotly?.purge(figure));
  }
  function chart(host,data,method,traces,layout={},parameters={}){
    if(!window.Plotly){host.append(el('p','Biblioteca gráfica no disponible.'));return;}
    const figure=el('div');figure.className='eda-chart';host.append(figure);
    const design={height:350,margin:{l:62,r:25,t:55,b:55},paper_bgcolor:'#fffaf1',plot_bgcolor:'#fffaf1',
      colorway:['#277D78','#BC4937','#8061A1','#B77B16'],font:{color:'#302044'},title:{text:method},...layout};
    design.xaxis={automargin:true,...design.xaxis};
    design.yaxis={automargin:true,...design.yaxis};
    const config={responsive:true,displaylogo:false,editable:false,toImageButtonOptions:{format:'svg',filename:'puyu-eda'}};
    const ready=Plotly.newPlot(figure,traces,design,config);
    figure.edaReady=ready;
    ready.catch(error=>{if(figure.isConnected)figure.replaceChildren(el('p','Error al dibujar: '+error.message));});
    const record={dataset:data.id,method,parameters,missing:state(data).meta.map(m=>[m.original,m.codes]),date:new Date().toISOString()};
    const actions=el('details');actions.append(el('summary','Acciones del gráfico'));host.append(actions);const tools=grid(actions);tools.classList.add('eda-chart-tools');
    tools.append(btn('Registrar análisis',event=>{log('Análisis EDA',record);event.currentTarget.disabled=true;}),
      btn('Exportar SVG',async()=>{await ready;Plotly.downloadImage(figure,{format:'svg',filename:'puyu-eda'});}),
      btn('Guardar gráfico en Resultados',async event=>{
        const button=event.currentTarget;button.disabled=true;
        try{
          await ready;
          products.push({name:method,dataset:data.id,date:record.date,eda:{traces:structuredClone(traces),layout:design}});
          log('Gráfico EDA guardado',record);
        }catch(error){button.disabled=false;host.append(el('p',error.message));}
      }));
  }
  function frequencies(host,p){
    const freq=M.freq(p.values);
    host.append(el('p',p.values.length+' válidas · '+freq.length+' valores únicos'),
      table(['Valor','Frecuencia','Proporción'],freq.slice(0,100).map(([v,n])=>[fmt(v),n,fmt(n/p.values.length)])));
    if(freq.length>100)host.append(el('p','Se muestran las 100 frecuencias principales.'));
  }
  function normal(p){
    let a=-9,b=9;
    for(let i=0;i<35;i++){
      const x=(a+b)/2,z=Math.abs(x)/Math.SQRT2,t=1/(1+.3275911*z);
      const erf=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-z*z);
      if((1+Math.sign(x)*erf)/2<p)a=x;else b=x;
    }
    return (a+b)/2;
  }
  function distribution(host,data,p,kind,bins=20,bandwidth=0){
    if(!p.values.length){host.append(el('p','No hay observaciones válidas.'));return;}
    const x=p.values, label=p.meta.name+(p.meta.unit?' ('+p.meta.unit+')':''), quantitative=M.numeric.includes(p.meta.type);
    if(kind!=='Frecuencias'&&!quantitative){host.append(el('p','Elige una variable cuantitativa para este gráfico.'));return;}
    let trace, axes={xaxis:{title:label},yaxis:{title:'Frecuencia'}};
    if(kind==='Frecuencias'){
      const f=M.freq(x).slice(0,40);trace={type:'bar',x:f.map(v=>String(v[0])),y:f.map(v=>v[1])};
      axes.xaxis.type='category';
      if(M.freq(x).length>40)host.append(el('p','Se representan las 40 categorías más frecuentes.'));
    }else if(kind==='Histograma'){trace={type:'histogram',x,nbinsx:bins};}
    else if(kind==='Caja'||kind==='Violín'){trace={type:kind==='Caja'?'box':'violin',y:x,name:label,boxpoints:'outliers',...(kind==='Violín'&&bandwidth>0?{bandwidth}:{})};axes={yaxis:{title:label}};}
    else{
      const s=M.describe(x), sorted=s.x;
      if(kind==='KDE'){
        const h=bandwidth||1.06*(s.sd||0)*x.length**(-.2);
        if(h<=0){host.append(el('p','Especifica un ancho positivo para una variable constante.'));return;}
        const points=Array.from({length:120},(_,i)=>s.min-3*h+(s.range+6*h)*i/119);
        trace={type:'scatter',mode:'lines',x:points,y:points.map(v=>x.reduce((a,b)=>a+Math.exp(-.5*((v-b)/h)**2),0)/(x.length*h*Math.sqrt(2*Math.PI)))};
        axes.yaxis.title='Densidad';
      }else if(kind==='ECDF'){
        trace={type:'scatter',mode:'lines',line:{shape:'hv'},x:sorted,y:sorted.map((_,i)=>(i+1)/x.length)};
        axes.yaxis.title='Proporción acumulada';
      }else{
        trace={type:'scatter',mode:'markers',x:sorted.map((_,i)=>normal((i+.5)/x.length)),y:sorted};
        axes={xaxis:{title:'Cuantil normal teórico'},yaxis:{title:label}};
      }
    }
    chart(host,data,kind+' · '+p.meta.name+' · n='+x.length,[trace],axes,{variable:p.meta.original,bins,bandwidth});
  }
  function qualityDetails(host,data,ps){
    const detail=el('details');detail.append(el('summary','Consultar valores observados y motivos'));host.append(detail);
    const controls=grid(detail), output=el('div');
    const variable=select(controls,'Variable',ps.map((p,i)=>[i,p.meta.name]),Math.max(0,ps.findIndex(p=>p.missing||p.counts.Inválido||p.counts.Traza)),draw);
    const kind=select(controls,'Estado',[['all','Todos los observados'],['missing','Faltantes'],['Inválido','Inválidos'],['Traza','Trazas']],'all',draw);detail.append(output);
    function draw(){const j=+variable.value,p=ps[j],rows=[];p.cells.forEach(([k,v,reason],i)=>{if(k==='Válido'||(kind.value==='missing'&&!['Código','Vacío','Nulo'].includes(k))||(kind.value!=='all'&&kind.value!=='missing'&&kind.value!==k))return;rows.push([recordId(data,i),data.rows[i][j]??'(nulo)',k,reason|| (k==='Vacío'?'Celda vacía':'Valor nulo')]);});output.replaceChildren(el('p',`${rows.length} observaciones · primeros ${Math.min(100,rows.length)}`),table(['Registro','Valor original','Estado','Motivo'],rows.slice(0,100)));}
    draw();
  }
  const selection=new Set(); let known=new Set(), multiTab=0, multiMethod='Series temporales', multiVariable='';
  function workspace(host,data){
    for(const d of datasets)if(!known.has(d.id)){selection.add(d.id);known.add(d.id);}
    const picker=el('details');picker.className='eda-selection';picker.append(el('summary',`${selection.size} de ${datasets.length} conjuntos seleccionados`));
    const choices=el('div');choices.className='eda-selection-list';picker.append(choices);
    for(const d of datasets){const label=el('label'), input=el('input');input.type='checkbox';input.checked=selection.has(d.id);input.onchange=()=>{if(input.checked)selection.add(d.id);else selection.delete(d.id);renderWorkspace();};label.append(input,document.createTextNode(' '+d.name));choices.append(label);}
    picker.append(btn('Todos',()=>{datasets.forEach(d=>selection.add(d.id));renderWorkspace();}),btn('Solo activo',()=>{selection.clear();selection.add(data.id);renderWorkspace();}));
    host.append(picker);const area=el('div');host.append(area);
    function renderWorkspace(){const open=picker.open;host.querySelectorAll('.js-plotly-plot').forEach(dispose);picker.remove();area.remove();workspace(host,data);host.querySelector('.eda-selection').open=open;}
    const chosen=datasets.filter(d=>selection.has(d.id));if(!chosen.length){area.append(el('p','Selecciona al menos un conjunto.'));return;}
    if(chosen.length===1){render(area,chosen[0]);return;}
    const pp=chosen.map(d=>profiles(d));const names=chosen.map(d=>d.name);
    const key=p=>JSON.stringify([p.meta.original.trim().toLowerCase(),p.meta.unit,p.meta.type]);
    const common=pp[0].filter(p=>pp.every(ps=>ps.filter(q=>key(q)===key(p)).length===1));
    const quantitative=common.filter(p=>M.numeric.includes(p.meta.type)&&!p.meta.circular&&!/^(año|year|mes|month|día|dia|day|hora|hour)$/i.test(p.meta.original.trim()));
    const layout=el('div');layout.className='eda-workspace';const bar=el('div');bar.className='eda-tabs';const pane=el('section');pane.className='eda-content';layout.append(bar,pane);area.append(layout);
    ['Resumen','Datos','Exploración'].forEach((n,i)=>{const b=btn(n,()=>{multiTab=i;renderWorkspace();});b.setAttribute('aria-pressed',String(i===multiTab));bar.append(b);});
    const quality=pp.map(ps=>ps.reduce((a,p)=>{for(const k of Object.keys(p.counts))a[k]=(a[k]||0)+p.counts[k];return a;},{}));
    if(multiTab===0){pane.append(el('h3','Visión conjunta'),el('p','EDA exploratorio: ningún registro se modifica.'),table(['Conjunto','Registros','Variables','Válidos','Faltantes','Inválidos','Trazas'],chosen.map((d,i)=>[names[i],d.rows.length,d.cols.length,quality[i].Válido,quality[i].Código+quality[i].Vacío+quality[i].Nulo,quality[i].Inválido,quality[i].Traza])),el('p',common.length+' columnas compatibles por nombre, unidad y tipo.'));
      chart(pane,chosen[0],'Disponibilidad por conjunto',['Válido','Código','Vacío','Nulo','Inválido','Traza'].map(k=>({type:'bar',name:k,x:names,y:quality.map(q=>q[k]||0)})),{barmode:'stack',yaxis:{title:'Celdas'}},{datasets:chosen.map(d=>d.id)});return;}
    if(multiTab===1){pane.append(el('h3','Registros de todos los conjuntos'));const cols=[...new Set(chosen.flatMap(d=>d.cols))];const rows=chosen.flatMap((d,i)=>d.rows.map((r,j)=>[names[i],recordId(d,j),...cols.map(c=>d.cols.includes(c)?r[d.cols.indexOf(c)]:'No disponible en origen')]));const search=field(pane,'Buscar registros',''),out=el('div');pane.append(out);let page=0;function draw(){const filtered=rows.filter(r=>r.some(v=>String(v??'').toLowerCase().includes(search.value.toLowerCase())));page=Math.max(0,Math.min(page,Math.ceil(filtered.length/50)-1));out.replaceChildren(table(['Conjunto','Registro',...cols],filtered.slice(page*50,page*50+50)),el('p',`${filtered.length} registros · página ${page+1}`),btn('Anterior',()=>{page--;draw();}),btn('Siguiente',()=>{page++;draw();}));}search.oninput=()=>{page=0;draw();};draw();return;}
    pane.append(el('h3','Exploración conjunta'));const controls=grid(pane);const methods=['Series temporales','Distribuciones','Estadística descriptiva','Correlaciones','Datos faltantes','Cobertura temporal','Duplicados','Valores atípicos'];select(controls,'Análisis',methods.map(x=>[x,x]),multiMethod,e=>{multiMethod=e.target.value;renderWorkspace();});
    if(multiMethod==='Datos faltantes'||multiMethod==='Duplicados'){
      pane.append(table(multiMethod==='Duplicados'?['Conjunto','Duplicados adicionales']:['Conjunto','Variable','Faltantes','Inválidos','Trazas'],multiMethod==='Duplicados'?chosen.map((d,i)=>[names[i],M.duplicates(d.rows,d.cols.map((_,j)=>j)).reduce((a,g)=>a+g.length-1,0)]):pp.flatMap((ps,i)=>ps.map(p=>[names[i],p.meta.name,p.missing,p.counts.Inválido,p.counts.Traza]))));
      if(multiMethod==='Datos faltantes'){
        const vars=[...new Map(pp.flat().map(p=>[key(p),p.meta.name])).entries()];
        const traces=pp.map((list,i)=>{const cells=vars.map(([k])=>list.find(p=>key(p)===k));return {type:'bar',name:names[i],x:vars.map(([k,n])=>n),y:cells.map(p=>p&&p.cells.length?100*p.missing/p.cells.length:null),customdata:cells.map(p=>p?[p.missing,p.cells.length,p.counts.Inválido,p.counts.Traza]:null),hovertemplate:'%{x}<br>Faltantes: %{y:.2f}% (%{customdata[0]}/%{customdata[1]})<br>Inválidos: %{customdata[2]}<br>Trazas: %{customdata[3]}<extra>%{fullData.name}</extra>'};});
        chart(pane,chosen[0],'Datos faltantes por variable y conjunto',traces,{barmode:'group',showlegend:true,legend:{orientation:'h',y:-.28},margin:{l:65,r:25,t:55,b:125},yaxis:{title:'Faltantes (%)',range:[0,100]},xaxis:{tickangle:-25}},{datasets:chosen.map(d=>d.id)});
        pane.append(el('p','Porcentaje sobre los registros existentes de cada variable. Las variables ausentes del archivo no se representan como cero. Inválidos y trazas se informan por separado; los intervalos sin filas se evalúan en cobertura temporal.'));
      }return;
    }
    if(multiMethod==='Correlaciones'){
      pane.append(el('p','Pearson entre variables de cada conjunto, usando pares válidos de la misma fila. Selecciona una celda para ver su dispersión.'));
      const cards=el('div');cards.className='puyu-matrix-cards puyu-station-matrices';pane.append(cards);
      chosen.forEach((d,k)=>{
        const card=el('section');card.className='puyu-matrix-card';card.append(el('h4',names[k]));cards.append(card);
        const vars=pp[k].filter(p=>M.numeric.includes(p.meta.type)&&!p.meta.circular&&!/^(año|year|mes|month|día|dia|day|hora|hour)$/i.test(p.meta.original.trim()));
        if(vars.length<2){card.append(el('p','Se necesitan dos variables cuantitativas no circulares.'));return;}
        const matrix=el('div');matrix.className='puyu-correlation';matrix.style.gridTemplateColumns=`minmax(110px,150px) repeat(${vars.length}, 78px)`;matrix.append(el('span',''));vars.forEach(p=>matrix.append(el('span',p.meta.name)));const detail=el('div');
        vars.forEach((a,i)=>{matrix.append(el('span',a.meta.name));vars.forEach((b,j)=>{
          const pairs=a.cells.flatMap((c,r)=>c[0]==='Válido'&&b.cells[r][0]==='Válido'&&Number.isFinite(c[1])&&Number.isFinite(b.cells[r][1])?[[c[1],b.cells[r][1]]]:[]);
          const r=M.correlation(pairs,'Pearson');const cell=btn(r===null?'—':r.toFixed(2),()=>{detail.querySelectorAll('.js-plotly-plot').forEach(dispose);detail.replaceChildren(el('p',`${a.meta.name} × ${b.meta.name} · n=${pairs.length} · r=${r===null?'Indefinido':r.toFixed(2)}`));if(pairs.length)chart(detail,d,'Dispersión',[{type:'scatter',mode:'markers',x:pairs.map(p=>p[0]),y:pairs.map(p=>p[1])}],{xaxis:{title:a.meta.name},yaxis:{title:b.meta.name}},{variableX:a.meta.original,variableY:b.meta.original});});
          cell.className='puyu-corr-cell';cell.title=`${a.meta.name} × ${b.meta.name} · n=${pairs.length}`;const t=r===null?0:Math.abs(r),base=r<0?[188,73,55]:[39,125,120];cell.style.background=r===null?'#ded9d3':`rgb(${base.map(c=>Math.round(250+(c-250)*t)).join(',')})`;cell.style.color=t>.65?'white':'#302044';matrix.append(cell);
        });});card.append(matrix,detail);
      });
      const legend=el('div');legend.className='puyu-matrix-legend';legend.append(el('div'),el('p','−1 Negativa · 0 Sin asociación lineal · +1 Positiva · — Indefinida'));pane.append(legend);return;
    }
    if(!quantitative.length){pane.append(el('p','No hay variables cuantitativas compatibles en todos los conjuntos.'));return;}
    const v=quantitative.find(p=>key(p)===multiVariable)||quantitative[0];select(controls,'Variable compartida',quantitative.map(p=>[key(p),p.meta.name]),key(v),e=>{multiVariable=e.target.value;renderWorkspace();});const ps=pp.map(list=>list.find(p=>key(p)===key(v)));const series=chosen.map((d,i)=>comparisonSeries(d,ps[i]));const params={datasets:chosen.map(d=>d.id),variable:v.meta.original};
    if(multiMethod==='Series temporales'){pane.append(el('p','Fechas según el origen; sin interpolación. Los niveles de río pueden tener referencias distintas.'));chart(pane,chosen[0],v.meta.name,series.map((s,i)=>({type:'scatter',mode:'lines+markers',name:names[i],x:s.map(r=>r[0]),y:s.map(r=>r[1]),connectgaps:false})),{xaxis:{type:'date'},yaxis:{title:v.meta.unit}},params);}
    else if(multiMethod==='Distribuciones'){chart(pane,chosen[0],v.meta.name,ps.map((p,i)=>({type:'box',name:names[i],y:p.values})),{yaxis:{title:v.meta.unit}},params);}
    else if(multiMethod==='Estadística descriptiva'){pane.append(table(['Conjunto','n','Media','Mediana','Mínimo','Máximo','Desv. estándar'],ps.map((p,i)=>{const s=M.describe(p.values);return [names[i],p.values.length,...['mean','median','min','max','sd'].map(k=>fmt(s?.[k]))];})));}
    else if(multiMethod==='Cobertura temporal'){pane.append(table(['Conjunto','Primera fecha','Última fecha','Fechas distintas','Observaciones válidas con fecha'],series.map((s,i)=>[names[i],s[0]?.[0],s.at(-1)?.[0],new Set(s.map(r=>r[0])).size,s.filter(r=>r[1]!==null).length])));}
    else if(multiMethod==='Valores atípicos'){pane.append(el('p','Regla IQR 1,5 por conjunto; señales exploratorias.'),table(['Conjunto','Registro','Valor'],ps.flatMap((p,i)=>{const s=M.describe(p.values);if(!s?.n)return [];return p.cells.flatMap(([k,x],j)=>k==='Válido'&&(x<s.q1-1.5*s.iqr||x>s.q3+1.5*s.iqr)?[[names[i],recordId(chosen[i],j),x]]:[]);})));}

  }
  function render(host,data){
    const state0=state(data), ps=profiles(data), items=ps.map((p,i)=>[i,p.meta.name]);
    const quantitative=items.filter(([i])=>M.numeric.includes(ps[i].meta.type));
    const nums=quantitative.filter(([i])=>! /^(año|year|mes|month|día|dia|day|hora|hour)$/i.test(ps[i].meta.original.trim()));
    const useful=nums.length?nums:quantitative;
    const layout=el('div');layout.className='eda-workspace';
    const tabsBar=el('div');tabsBar.className='eda-tabs';tabsBar.setAttribute('role','group');tabsBar.setAttribute('aria-label','Herramientas EDA');
    const section=state0.tab===0?0:state0.tab<=2?1:2;
    ['Resumen','Datos','Exploración'].forEach((name,i)=>{
      const item=btn(name,()=>{state0.tab=[0,1,state0.lastAnalysis||4][i];render(host,data);});
      item.setAttribute('aria-pressed',String(i===section));tabsBar.append(item);
    });
    if(section===2)state0.lastAnalysis=state0.tab;
    const pane=el('section');pane.className='eda-content';const name=tabs[state0.tab];
    const guide=[
      ['Conoce tus datos','Revisa el tamaño, la calidad y los tipos de información antes de investigar.'],
      ['Examina los registros','Busca, filtra y ordena para inspeccionar los valores originales. Estas acciones no eliminan registros.'],
      ['Comprende tus variables','Revisa el significado, unidad y tipo de cada columna. Configurar la interpretación no modifica el archivo original.'],
      ['Resume tus observaciones','Elige variables de interés. La media describe el centro; la mediana resiste mejor valores extremos; la desviación estándar mide dispersión.'],
      ['Descubre la forma de tus datos','Selecciona una variable y un gráfico. El histograma muestra frecuencias; la caja resume cuartiles; Q-Q permite explorar normalidad, no demostrarla.'],
      ['Identifica información ausente','Un vacío, nulo o código confirmado representa ausencia. Un inválido no cumple el tipo configurado; revisa su contenido antes de decidir.'],
      ['Explora relaciones','Selecciona al menos dos variables de interés. Una asociación no demuestra causalidad.'],
      ['Observa cambios en el tiempo','Selecciona la variable que deseas estudiar y confirma las columnas de fecha. Los huecos no deben interpretarse como ceros.'],
      ['Comprueba la continuidad','Revisa cuántos registros existen y qué intervalos faltan. Confirma la frecuencia esperada antes de interpretar huecos.'],
      ['Busca registros repetidos','Selecciona las columnas que definen una coincidencia. Dos mediciones iguales no son necesariamente errores.'],
      ['Explora valores inusuales','Los métodos señalan candidatos para revisión; no prueban errores ni justifican eliminarlos automáticamente.'],
      ['Evalúa tus cambios','Compara estaciones, archivos o versiones sin modificar los datos. Menos faltantes no garantiza mayor calidad; revisa también la distribución y la trazabilidad.']];
    if(section===2){const toolbar=grid(pane);toolbar.classList.add('eda-analysis-picker');select(toolbar,'Análisis', [3,4,6,7,5,9,10,8,11].map(i=>[i,i===3?'Estadística descriptiva':tabs[i]]),state0.tab,e=>{state0.tab=+e.target.value;render(host,data);});}
    const intro=el('div');intro.className='eda-intro';intro.append(el('h3',guide[state0.tab][0]));
    if(section===0)intro.append(el('p','Antes de transformar, conoce tus datos. El EDA identifica patrones y problemas sin eliminar, corregir ni imputar registros.'));
    if(section===2){const explanation=el('details');explanation.append(el('summary','ⓘ Cómo interpretar este análisis'),el('p',guide[state0.tab][1]));help(explanation,name);intro.append(explanation);}
    pane.append(intro);
    const old=host.querySelector('.eda-workspace');
    if(old){old.querySelectorAll('.js-plotly-plot').forEach(dispose);old.remove();}
    layout.append(tabsBar,pane);host.append(layout);
    const picker=(parent,options=items)=>{
      if(!options.length){parent.append(el('p','No hay variables compatibles.'));return null;}
      const preferred=useful.find(([i])=>new Set(ps[i].values).size>1)?.[0];
      const id=options.some(([i])=>i===state0.column)?state0.column:options.some(([i])=>i===preferred)?preferred:options[0][0];
      return select(parent,'Variable',options,id,event=>{state0.column=Number(event.target.value);render(host,data);});
    };
    const cards=(rows)=>{const box=el('div');box.className='eda-cards';for(const [label,value] of rows){const card=el('article');card.append(el('strong',String(value)),el('span',label));box.append(card);}pane.append(box);};
    const tab=state0.tab;
    if(tab===0){
      const dates=ps.filter(p=>['Fecha','Fecha y hora'].includes(p.meta.type)&&p.values.length);
      const duplicate=M.duplicates(data.rows,items.map(v=>v[0]));
      const total=data.rows.length*ps.length, validCount=ps.reduce((a,p)=>a+p.counts.Válido,0);
      cards([['Registros',data.rows.length],['Variables',ps.length],['Valores válidos',total?fmt(100*validCount/total,1)+'%':'—'],['Duplicados adicionales',duplicate.reduce((a,g)=>a+g.length-1,0)]]);
      const issue=el('div');issue.className='eda-diagnosis';
      const missing=ps.reduce((a,p)=>a+p.missing,0), invalid=ps.reduce((a,p)=>a+p.counts.Inválido,0);
      issue.append(el('h4','¿Qué encontramos?'),el('p',`${missing} celdas faltantes reconocidas y ${invalid} inválidas. ${invalid?'Revisa los valores y códigos de ausencia antes de analizarlos.':'No se detectaron incompatibilidades con los tipos configurados.'} Esto no certifica la calidad científica.`));
      const jump=(i)=>{state0.tab=i;render(host,data);};
      const candidates=ps.flatMap((p,i)=>M.codes.map(code=>[p.meta.name,code,data.rows.filter(r=>String(r[i]??'').trim().toUpperCase()===code).length]).filter(v=>v[2]&&!p.meta.codes.includes(v[1])));
      if(candidates.length)issue.append(el('p','Posibles códigos de ausencia sin confirmar: '+candidates.map(([v,c,n])=>`${v}: ${c} (${n})`).join(' · ')));
      pane.append(issue);
      const detail=el('details');detail.append(el('summary','Origen y trazabilidad'),el('p',data.name+' · '+(data.description||'Sin descripción')),el('p',data.original?.name||'Versión derivada'),el('pre',JSON.stringify(data.provenance??{},null,2)));pane.append(detail);
      chart(pane,data,'Calidad por variable', ['Válido','Vacío','Nulo','Código','Inválido','Traza'].map((key,i)=>({type:'bar',orientation:'h',name:key,y:ps.map(p=>p.meta.name),x:ps.map(p=>p.counts[key]),marker:{color:['#277D78','#E5AB39','#8061A1','#B77B16','#BC4937','#79468C'][i]}})),{barmode:'stack',height:Math.max(320,ps.length*30+100),xaxis:{title:'Celdas'},legend:{orientation:'h'},margin:{l:130,r:25,t:55,b:80}});
      qualityDetails(pane,data,ps);
    }else if(tab===1){
      const controls=grid(pane), search=field(controls,'Buscar en las filas',''); const advanced=el('details');advanced.append(el('summary','Filtros y orden'));pane.append(advanced);const filters=grid(advanced),filter=field(filters,'Contenido de la columna','');
      const column=select(filters,'Columna de filtro y orden',items,0,update);
      const order=select(filters,'Orden',[['none','Original'],['asc','Ascendente'],['desc','Descendente']],'none',update);
      const visible=select(filters,'Columnas visibles',items,items.map(v=>v[0]),update,true);
      const result=el('div'), count=el('p'), nav=grid(pane);let page=0;
      const back=btn('Anterior',()=>{page--;draw();}),next=btn('Siguiente',()=>{page++;draw();});nav.append(back,next,count);pane.append(result,nav);
      function update(){page=0;draw();}
      function draw(){
        const c=+column.value, q=search.value.toLowerCase(), f=filter.value.toLowerCase();
        const rows=data.rows.map((r,i)=>({r,i})).filter(({r})=>r.some(v=>String(v??'').toLowerCase().includes(q))&&String(r[c]??'').toLowerCase().includes(f));
        if(order.value!=='none') rows.sort((a,b)=>{
          const x=ps[c].cells[a.i][1],y=ps[c].cells[b.i][1];
          if(x===null||y===null)return x===y?0:x===null?1:-1;
          return (order.value==='asc'?1:-1)*(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es',{numeric:true}));
        });
        const cols=[...visible.selectedOptions].map(x=>+x.value), from=page*50;
        const subset=rows.slice(from,from+50);
        const output=table(['Registro',...cols.map(i=>ps[i].meta.name)],subset.map(({r,i})=>[recordId(data,i),...cols.map(j=>r[j]??'')]));
        output.querySelectorAll('tr').forEach((tr,k)=>{if(k)cols.forEach((j,i)=>{
          const status=ps[j].cells[subset[k-1].i][0];const td=tr.children[i+1];td.dataset.quality=status;td.title=ps[j].cells[subset[k-1].i][2]||status;
        });});
        result.replaceChildren(output);count.textContent=(rows.length?from+1:0)+'–'+Math.min(rows.length,from+50)+' de '+rows.length+' filtrados / '+data.rows.length+' en total';
        back.disabled=!page;next.disabled=from+50>=rows.length;
      }
      search.oninput=filter.oninput=update;draw();const metadata=el("details");metadata.append(el("summary","Interpretación de variables"),btn("Consultar y configurar",()=>{state0.tab=2;render(host,data);}));pane.append(metadata);
    }else if(tab===2){
      const pick=picker(grid(pane));if(!pick)return;
      const i=+pick.value,p=ps[i],meta=p.meta; pane.append(btn('Volver a registros',()=>{state0.tab=1;render(host,data);}));const details=el('details');details.append(el('summary','Configurar interpretación'));pane.append(details);const controls=grid(details);
      pane.append(el('p',meta.original+' · Tipo detectado: '+meta.detected));
      const label=field(controls,'Nombre descriptivo',meta.name), unit=field(controls,'Unidad',meta.unit), description=field(controls,'Descripción',meta.description);
      const type=select(controls,'Tipo configurado',M.types.map(t=>[t,t]),meta.type);
      const decimal=select(controls,'Separador decimal',[['.','Punto'],[',','Coma']],meta.decimal);
      const offset=field(controls,'Desfase con UTC en minutos',meta.offset,'number');
      const codes=field(controls,'Códigos de ausencia separados por coma',meta.codes.join(', '));
      const candidates=M.codes.filter(c=>data.rows.some(r=>String(r[i]).trim().toUpperCase()===c));
      controls.append(el('p',candidates.length?'Códigos posibles detectados: '+candidates.join(', '):'Sin códigos de ausencia conocidos detectados'));
      if(candidates.length)controls.append(btn('Usar códigos detectados',()=>{codes.value=[...new Set([...meta.codes,...candidates])].join(', ');}));
      controls.append(btn('Guardar interpretación',()=>{
        if(!Number.isInteger(+offset.value)||Math.abs(+offset.value)>840){pane.append(el('p','Desfase inválido.'));return;}
        Object.assign(meta,{name:label.value.trim()||meta.original,unit:unit.value,description:description.value,type:type.value,decimal:decimal.value,
          offset:+offset.value,codes:[...new Set(codes.value.split(',').map(v=>v.trim().toUpperCase()).filter(Boolean))]});
        log('Interpretación EDA',{dataset:data.id,variable:meta.original,configuration:{...meta}});render(host,data);
      }));
      pane.append(el('p','Tipo: '+meta.type+' · Unidad: '+(meta.unit||'Sin confirmar')+' · '+(meta.description||'Sin descripción')));
    }else if(tab===3){
      const controls=grid(pane), list=select(controls,'Variables',items,useful.map(v=>v[0]),draw,true);
      const precision=field(controls,'Decimales',4,'number'), percent=field(controls,'Percentiles separados por coma','5, 95');
      const result=el('div');pane.append(result);precision.oninput=percent.oninput=draw;
      function draw(){
        result.replaceChildren();
        const digits=Math.max(0,Math.min(12,Math.trunc(+precision.value)||0));
        const px=percent.value.split(',').filter(v=>v.trim()).map(Number).filter(v=>v>=0&&v<=100);
        for(const option of list.selectedOptions){
          const p=ps[+option.value];
          result.append(el('h4',p.meta.name),el('p',data.rows.length+' registros · '+p.values.length+' válidos · '+p.missing+' faltantes · '+p.counts.Inválido+' inválidos'));
          if(!M.numeric.includes(p.meta.type)){frequencies(result,p);continue;}
          const s=M.describe(p.values);
          if(!s){result.append(el('p','Sin observaciones cuantitativas válidas.'));continue;}
          const rows=[['Suma',s.sum],['Media',s.mean],['Mediana',s.median],['Moda',s.modes.length===s.n&&s.n>1?'Valores sin repetición':s.modes.slice(0,20).join(', ')],
            ['Mínimo',s.min],['Máximo',s.max],['Rango',s.range],['Varianza muestral',s.sample],['Varianza poblacional',s.population],
            ['Desv. estándar muestral',s.sd],['Desv. estándar poblacional',s.populationSD],['Q1',s.q1],['Q3',s.q3],['IQR',s.iqr],['CV',s.cv],
            ['Asimetría',s.skew],['Curtosis de exceso',s.kurtosis],...px.map(q=>['P'+q,M.quantile(s.x,q/100)])];
          result.append(table(['Estadístico','Resultado'],rows.map(([k,v])=>[k,fmt(v,digits)])));
          if(s.sample===null||s.population===0||s.cv===null)result.append(el('p','Las medidas muestrales requieren dos observaciones. Los momentos estandarizados requieren dispersión y el CV, media positiva.'));
        }
      }
      draw();
    }else if(tab===4){
      const controls=grid(pane), pick=picker(controls,[...useful,...items.filter(([i])=>!useful.some(([j])=>i===j))]);if(!pick)return;
      const p=ps[+pick.value], kinds=M.numeric.includes(p.meta.type)?['Histograma','KDE','Caja','Violín','ECDF','Q-Q normal','Frecuencias']:['Frecuencias'];
      const kind=select(controls,'Gráfico',kinds.map(k=>[k,k]),kinds.includes(state0.distribution)?state0.distribution:kinds[0],draw);
      const advanced=el('details');advanced.append(el('summary','Ajustes del gráfico'));pane.append(advanced);const settings=grid(advanced);const bins=field(settings,'Intervalos',20,'number'),bandwidth=field(settings,'Ancho de banda (0 automático)',0,'number');
      const result=el('div');pane.append(result);bins.onchange=bandwidth.onchange=draw;
      function draw(){bins.parentElement.hidden=kind.value!=='Histograma';bandwidth.parentElement.hidden=kind.value!=='KDE';result.querySelectorAll('.js-plotly-plot').forEach(dispose);result.replaceChildren();state0.distribution=kind.value;distribution(result,data,p,kind.value,Math.max(1,Math.min(200,+bins.value||20)),Math.max(0,+bandwidth.value||0));}
      draw();
    }else if(tab===5){
      if(ps.every(p=>!p.missing&&!p.counts.Inválido&&!p.counts.Traza)){pane.append(el('p','No se identificaron faltantes reconocidos ni valores incompatibles con los tipos configurados. Revisa posibles códigos de ausencia no confirmados.'));return;}
      qualityDetails(pane,data,ps);
      pane.append(table(['Variable','Vacío','Nulo','Código','Inválido','% faltante'],ps.map(p=>[p.meta.name,p.counts.Vacío,p.counts.Nulo,p.counts.Código,p.counts.Inválido,fmt(data.rows.length?100*p.missing/data.rows.length:null)])));
      chart(pane,data,'Celdas que requieren revisión',[{type:'bar',name:'Faltantes reconocidos',x:ps.map(p=>p.meta.name),y:ps.map(p=>p.missing),marker:{color:'#E5AB39'}},{type:'bar',name:'Inválidos',x:ps.map(p=>p.meta.name),y:ps.map(p=>p.counts.Inválido),marker:{color:'#BC4937'}}],{barmode:'group',yaxis:{rangemode:'tozero',title:'Celdas'}});
      const detail=el('details');detail.append(el('summary','Patrones y matriz de ausencia'));pane.append(detail);
      const patterns=data.rows.map((_,r)=>ps.map(p=>p.cells[r][0]).join(' / '));
      detail.append(table(['Patrón en el orden de las columnas','Registros'],M.freq(patterns).slice(0,30)));
      const controls=grid(detail), page=field(controls,'Primera fila de la matriz',1,'number'),result=el('div');detail.append(result);
      const classes=['Válido','Vacío','Nulo','Código','Inválido','Traza'];
      function draw(){
        result.querySelectorAll('.js-plotly-plot').forEach(dispose);result.replaceChildren();
        const from=Math.min(Math.max(0,data.rows.length-1),Math.max(0,Math.trunc(+page.value||1)-1));
        const indices=data.rows.slice(from,from+100).map((_,i)=>from+i);
        result.append(table(['Registro','Faltantes','Inválidos'],indices.map(r=>[recordId(data,r),ps.filter(p=>['Nulo','Vacío','Código'].includes(p.cells[r][0])).length,ps.filter(p=>p.cells[r][0]==='Inválido').length])));
        chart(result,data,'Matriz de ausencia · '+indices.length+' de '+data.rows.length,[{type:'heatmap',x:ps.map(p=>p.meta.name),y:indices.map(i=>recordId(data,i)),
          z:indices.map(i=>ps.map(p=>classes.indexOf(p.cells[i][0]))),zmin:0,zmax:5,colorscale:[[0,'#277D78'],[.2,'#F6EADB'],[.4,'#9d82be'],[.6,'#E5AB39'],[.8,'#BC4937'],[1,'#79468C']],colorbar:{tickvals:[0,1,2,3,4,5],ticktext:classes}}]);
      }
      page.onchange=draw;detail.addEventListener("toggle",()=>{if(detail.open&&!result.childNodes.length)draw();});
      pane.append(table(['Variable','Código de ausencia','Frecuencia'],ps.flatMap((p,j)=>M.freq(data.rows.flatMap((r,i)=>p.cells[i][0]==='Código'?[r[j]]:[])).map(([v,n])=>[p.meta.name,v,n]))));
      const ti=ps.findIndex(p=>['Fecha','Fecha y hora'].includes(p.meta.type));
      if(ti>=0){
        const points=data.rows.flatMap((_,i)=>ps[ti].cells[i][0]==='Válido'?[[ps[ti].cells[i][1],ps.filter(p=>['Vacío','Nulo','Código'].includes(p.cells[i][0])).length]]:[]);
        chart(pane,data,'Faltantes a lo largo del tiempo',[{type:'scatter',mode:'markers',x:points.map(p=>new Date(p[0]).toISOString()),y:points.map(p=>p[1])}]);
      }
    }else if(tab===6){
      const linear=nums.filter(([i])=>!ps[i].meta.circular);
      if(linear.length!==nums.length)pane.append(el('p','Dirección del viento excluida: variable circular.'));
      if(linear.length<2){pane.append(el('p','Se necesitan dos variables cuantitativas no circulares.'));return;}
      const controls=grid(pane), methods=['Pearson','Spearman','Kendall tau-b'];
      const method=select(controls,'Método',methods.map(m=>[m,m]),methods[0],()=>{explain();draw();});
      const explanation=el('p');explanation.className='eda-method';pane.append(explanation);function explain(){explanation.textContent=({'Pearson':'Pearson: relación lineal; sensible a extremos.','Spearman':'Spearman: relación monotónica mediante rangos.','Kendall tau-b':'Kendall: concordancia ordinal, ajustada por empates.'})[method.value];}explain();
      const list=select(controls,'Variables',linear,linear.slice(0,8).map(v=>v[0]),draw,true);
      const x=select(controls,'Dispersión — X',linear,linear[0][0],draw), y=select(controls,'Dispersión — Y',linear,linear.at(-1)[0],draw);
      const result=el('div');pane.append(btn('Calcular correlaciones',draw),result);
      function pairs(i,j){return data.rows.flatMap((_,r)=>ps[i].cells[r][0]==='Válido'&&ps[j].cells[r][0]==='Válido'?[[ps[i].cells[r][1],ps[j].cells[r][1]]]:[]);}
      function draw(){
        result.querySelectorAll('.js-plotly-plot').forEach(dispose);result.replaceChildren();
        const cols=[...list.selectedOptions].map(o=>+o.value),names=cols.map(i=>ps[i].meta.name);
        if(cols.length<2){result.append(el('p','Selecciona al menos dos variables.'));return;}
        if(method.value==='Kendall tau-b'&&(data.rows.length>5000||cols.length>12)){result.append(el('p','Kendall requiere más operaciones. Usa hasta 5.000 registros y 12 variables en esta implementación.'));return;}
        const matrices=cols.map(i=>cols.map(j=>{const xy=pairs(i,j);return {r:M.correlation(xy,method.value),n:xy.length};}));
        const matrix=el('div');matrix.className='puyu-correlation';matrix.style.gridTemplateColumns=`minmax(85px, 125px) repeat(${cols.length}, minmax(66px, 92px))`;
        matrix.append(el('span'));names.forEach(n=>matrix.append(el('span',n)));
        matrices.forEach((row,i)=>{matrix.append(el('span',names[i]));row.forEach((v,j)=>{const cell=btn(v.r===null?'—':v.r.toFixed(2),()=>{x.value=cols[j];y.value=cols[i];draw();});cell.className='puyu-corr-cell';cell.title=`${names[i]} × ${names[j]} · n=${v.n}`;const t=v.r===null?0:Math.abs(v.r), base=v.r<0?[188,73,55]:[39,125,120];cell.style.background=v.r===null?'#ded9d3':`rgb(${base.map((c)=>Math.round(250+(c-250)*t)).join(',')})`;cell.style.color=t>.65?'white':'#302044';matrix.append(cell);});});
        result.append(matrix,el('p','−1 Negativa · 0 Sin asociación · +1 Positiva. Selecciona una celda para ver su dispersión.'));
        const detail=el('details');detail.append(el('summary','Coeficientes y número de pares'),table(['Variable',...names],matrices.map((r,i)=>[names[i],...r.map(v=>fmt(v.r)+' · n='+v.n)])));result.append(detail);
        const xy=pairs(+x.value,+y.value);
        chart(result,data,'Dispersión · n='+xy.length,[{type:'scatter',mode:'markers',x:xy.map(v=>v[0]),y:xy.map(v=>v[1])}],
          {xaxis:{title:ps[+x.value].meta.name},yaxis:{title:ps[+y.value].meta.name}});
      }
      draw();
    }else if(tab===7||tab===8){
      temporal(pane,data,ps,items,nums,state0,tab);
    }else if(tab===9){
      const controls=grid(pane), list=select(controls,'Claves de coincidencia',items,items.map(v=>v[0]),draw,true);
      const result=el('div');pane.append(result);
      function draw(){
        result.replaceChildren();const cols=[...list.selectedOptions].map(o=>+o.value);
        if(!cols.length){result.append(el('p','Selecciona al menos una clave.'));return;}
        const groups=M.duplicates(data.rows,cols), affected=groups.reduce((a,g)=>a+g.length,0);
        result.append(el('p',groups.length+' grupos · '+affected+' registros afectados · '+(affected-groups.length)+' repeticiones adicionales · '+fmt(data.rows.length?100*affected/data.rows.length:null)+' %'));
        if(!groups.length){result.append(el('p','No se encontraron coincidencias con las claves seleccionadas.'));return;}
        result.append(table(['Grupo','Registro',...cols.map(i=>ps[i].meta.name)],groups.flatMap((g,i)=>g.map(r=>[i+1,recordId(data,r),...cols.map(j=>data.rows[r][j])])).slice(0,250)));
        if(affected>250)result.append(el('p','Se muestran los primeros 250 registros afectados.'));
      }
      draw();
    }else if(tab===10){
      const controls=grid(pane),pick=picker(controls,useful);if(!pick)return;
      const methods=['IQR','Z-score','MAD'], method=select(controls,'Método',methods.map(m=>[m,m]),methods[0],()=>{threshold.value=method.value==='IQR'?1.5:method.value==='MAD'?3.5:3;draw();});
      const threshold=field(controls,'Umbral',1.5,'number'),result=el('div');pane.append(result);threshold.onchange=draw;
      function draw(){
        result.querySelectorAll('.js-plotly-plot').forEach(dispose);result.replaceChildren();
        const p=ps[+pick.value], k=+threshold.value;
        if(!threshold.value||k<0||!Number.isFinite(k)){result.append(el('p','Indica un umbral no negativo.'));return;}
        const bounds=M.outliers(p.values,method.value,k);
        if(!bounds){result.append(el('p','Resultado indefinido por falta de datos o dispersión nula.'));return;}
        const marked=p.cells.flatMap(([s,v],i)=>s==='Válido'&&(v<bounds[0]||v>bounds[1])?[[recordId(data,i),v]]:[]);
        result.append(el('p',marked.length+' de '+p.values.length+' válidas · '+fmt(100*marked.length/p.values.length)+' % · límites '+bounds.map(v=>fmt(v)).join(' a ')),
          table(['Registro','Valor'],marked.slice(0,250)));
        chart(result,data,'Diagnóstico '+method.value,[{type:'box',name:p.meta.name,y:p.values},{type:'scatter',mode:'markers',name:'Señalados',x:marked.map(()=>p.meta.name),y:marked.map(v=>v[1])}],{},{variable:p.meta.original,k});
      }
      draw();
    }else compare(pane,data);
  }
  function recordId(data,i){
    if(!data.parent)return i+1;
    if(!data.edaRecordIds){
      const parent=datasets.find(v=>v.id===data.parent);
      if(!parent||!data.transformation?.removed)return 'v:'+ (i+1);
      const excluded=new Set(data.transformation.removed);
      data.edaRecordIds=parent.rows.flatMap((_,j)=>excluded.has(j)?[]:[recordId(parent,j)]);
    }
    return data.edaRecordIds[i]??'v:'+(i+1);
  }
  function temporal(pane,data,ps,items,nums,s,tab){
    const advanced=el('details');advanced.append(el('summary','Configurar fecha, frecuencia y opciones avanzadas'));pane.append(advanced);const c=grid(advanced), optional=[['','Sin columna'],...items];
    const date=select(c,'Fecha o fecha y hora',optional,s.time?.date??items.find(([i])=>['Fecha','Fecha y hora'].includes(ps[i].meta.type))?.[0]??'');
    const named=pattern=>items.find(([i])=>pattern.test(ps[i].meta.original.trim()))?.[0]??'';
    const year=select(c,'Año separado',optional,s.time?.year??named(/^año$/i)),month=select(c,'Mes separado',optional,s.time?.month??named(/^mes$/i)),day=select(c,'Día separado',optional,s.time?.day??named(/^d[ií]a$/i)),hour=select(c,'Hora separada',optional,s.time?.hour??named(/^hora$/i));
    const offset=field(c,'Desfase UTC en minutos',s.time?.offset??0,'number');
    const expected=field(c,'Frecuencia esperada en minutos (0 observada)',s.time?.expected??0,'number');
    const start=field(c,'Inicio (ISO o DD/MM/AAAA)',s.time?.start??''), end=field(c,'Fin (ISO o DD/MM/AAAA)',s.time?.end??'');
    const windowSize=field(c,'Ventana de media móvil',s.time?.window??1,'number');
    const group=select(c,'Grupo o estación',optional,s.time?.group??'');
    const cycle=field(c,'Longitud de ciclo estacional (0 desactivado)',s.time?.cycle??0,'number');
    const trend=select(c,'Tendencia exploratoria',[['off','Oculta'],['linear','Recta de mínimos cuadrados']],s.time?.trend??'off');
    const list=select(grid(pane),'Variables cuantitativas',nums,s.time?.vars??nums.slice(0,1).map(v=>v[0]),null,true);
    const result=el('div');pane.append(btn('Aplicar configuración temporal',draw),result);
    function draw(){
      result.querySelectorAll('.js-plotly-plot').forEach(dispose);result.replaceChildren();
      const tz=+offset.value,lo=start.value?M.instant(start.value,tz):-Infinity,hi=end.value?M.instant(end.value,tz):Infinity;
      if(!Number.isInteger(tz)||Math.abs(tz)>840||lo===null||hi===null||lo>hi){result.append(el('p','Revisa el desfase o el intervalo.'));return;}
      if(date.value===''&&[year,month,day].some(o=>o.value==='')){result.append(el('p','Selecciona una fecha o las tres columnas de año, mes y día.'));return;}
      const vars=[...list.selectedOptions].map(o=>+o.value);
      s.time={date:date.value,year:year.value,month:month.value,day:day.value,hour:hour.value,offset:tz,expected:+expected.value,start:start.value,end:end.value,window:+windowSize.value,vars,group:group.value,cycle:+cycle.value,trend:trend.value};
      let invalid=0;
      const rows=data.rows.flatMap((r,i)=>{
        const base=date.value!==''?r[+date.value]:String(r[+year.value]).padStart(4,'0')+'-'+String(r[+month.value]).padStart(2,'0')+'-'+String(r[+day.value]).padStart(2,'0');
        let clock=hour.value!==''?String(r[+hour.value]??'').trim():'';
        if(/^\d{1,2}$/.test(clock))clock=clock.padStart(2,'0')+':00';
        const t=M.instant(String(base??'')+(hour.value!==''?' '+clock:''),tz);
        if(t===null){invalid++;return [];}
        return t>=lo&&t<=hi?[[t,i]]:[];
      }).sort((a,b)=>a[0]-b[0]);
      if(!rows.length){result.append(el('p','Sin fechas válidas en el intervalo · '+invalid+' fechas inválidas o vacías.'));return;}
      const stamps=[...new Set(rows.map(v=>v[0]))],steps=stamps.slice(1).map((t,i)=>t-stamps[i]);
      const observed=M.freq(steps)[0]?.[0], step=+expected.value>0?+expected.value*60000:observed, iso=t=>new Date(t).toISOString();
      const gaps=step?steps.flatMap((delta,i)=>delta>1.000001*step?[[iso(stamps[i]),iso(stamps[i+1]),Math.max(0,Math.ceil(delta/step)-1)]]:[]):[];
      result.append(el('p',iso(stamps[0])+' → '+iso(stamps.at(-1))+' · '+rows.length+' registros · '+invalid+' fechas inválidas o vacías · frecuencia modal '+fmt(observed/60000)+' min'),
        table(['Observación anterior','Observación siguiente','Intervalos esperados ausentes'],gaps.slice(0,200)));
      if(tab===8){
        const days=M.freq(rows.map(([t])=>iso(t+tz*60000).slice(0,10))).sort((a,b)=>a[0].localeCompare(b[0]));
        chart(result,data,'Calendario diario de cobertura',[{type:'bar',x:days.map(d=>d[0]),y:days.map(d=>d[1])}],{xaxis:{type:'date'},yaxis:{title:'Registros por día'}},s.time);
        const key=group.value===''?()=> 'Todas':i=>String(data.rows[i][+group.value]??'Sin grupo');
        const groups=Map.groupBy(rows,v=>key(v[1]));
        result.append(table(['Grupo','Variable','Registros','Observaciones válidas'],[...groups].flatMap(([g,entries])=>ps.map(p=>[g,p.meta.name,entries.length,entries.filter(([,i])=>p.cells[i][0]==='Válido').length]))));
        return;
      }
      if(!vars.length){result.append(el('p','Selecciona al menos una variable cuantitativa.'));return;}
      const traces=[];
      for(const j of vars){
        const points=[],window=Math.max(1,Math.trunc(+windowSize.value)||1), buffer=[];
        let previous;
        for(const [t,i] of rows){
          if(step&&previous!==undefined&&t-previous>step*1.000001){points.push([iso(previous+step),null,null]);buffer.length=0;}
          const value=ps[j].cells[i][1];buffer.push(value);if(buffer.length>window)buffer.shift();
          points.push([iso(t),value,buffer.length===window&&buffer.every(v=>v!==null)?buffer.reduce((a,b)=>a+b,0)/window:null]);
          previous=t;
        }
        traces.push({type:'scatter',mode:'lines+markers',connectgaps:false,name:ps[j].meta.name,x:points.map(v=>v[0]),y:points.map(v=>v[1])});
        if(window>1)traces.push({type:'scatter',mode:'lines',connectgaps:false,name:ps[j].meta.name+' · media móvil '+window,x:points.map(v=>v[0]),y:points.map(v=>v[2])});
      }
      if(trend.value==='linear'){
        const points=rows.flatMap(([t,i])=>ps[vars[0]].cells[i][0]==='Válido'?[[t,ps[vars[0]].cells[i][1]]]:[]);
        if(points.length>1){
          const origin=points[0][0], scale=86400000, tx=points.map(p=>(p[0]-origin)/scale), yy=points.map(p=>p[1]);
          const mx=tx.reduce((a,b)=>a+b)/tx.length,my=yy.reduce((a,b)=>a+b)/yy.length;
          const den=tx.reduce((a,b)=>a+(b-mx)**2,0);
          if(den){const slope=tx.reduce((a,b,i)=>a+(b-mx)*(yy[i]-my),0)/den;
            const x=points.map(([t])=>iso(t));traces.push({type:'scatter',mode:'markers',name:'Tendencia lineal · '+ps[vars[0]].meta.name,x,y:tx.map(t=>my+slope*(t-mx))});}
        }
      }
      chart(result,data,'Serie temporal',[...traces],{xaxis:{title:'Fecha UTC',rangeslider:{visible:true}}},s.time);
      const clean=rows.map(([,i])=>ps[vars[0]].cells[i][1]);
      if(clean.length>=8&&rows.length===stamps.length&&observed&&steps.every(v=>v===observed)&&clean.every(v=>v!==null)){
        const mean=clean.reduce((a,b)=>a+b)/clean.length, centered=clean.map(v=>v-mean),den=centered.reduce((a,b)=>a+b*b,0);
        const length=+cycle.value;
        if(Number.isInteger(length)&&length>=2&&clean.length>=2*length){
          const byPhase=Map.groupBy(clean.map((v,i)=>[v,i]),v=>v[1]%length);
          chart(result,data,'Perfil estacional exploratorio',[{type:'bar',x:[...byPhase.keys()].map(i=>i+1),y:[...byPhase.values()].map(g=>g.reduce((a,[v])=>a+v,0)/g.length),text:[...byPhase.values()].map(g=>'n='+g.length)}],{xaxis:{title:'Fase del ciclo'}},{length});
        }else if(length)result.append(el('p','El perfil estacional requiere al menos dos ciclos completos.'));
        if(den){
          const lags=Array.from({length:Math.min(48,Math.floor(clean.length/2))},(_,i)=>i+1);
          chart(result,data,'Autocorrelación exploratoria · '+ps[vars[0]].meta.name,[{type:'bar',x:lags,y:lags.map(k=>centered.slice(k).reduce((a,v,i)=>a+v*centered[i],0)/den)}],
            {xaxis:{title:'Rezago (periodos)'},yaxis:{range:[-1,1]}},{variable:ps[vars[0]].meta.original,frequency:observed});
        }
      }else result.append(el('p','La autocorrelación y la exploración por rezagos requieren una serie regular, completa y con al menos ocho datos.'));
    }
    if(s.time||date.value!==''||[year,month,day].every(o=>o.value!==''))draw();else advanced.open=true;
  }
  function comparisonSeries(d,p){
    const cols=d.cols.map(x=>x.trim().toLowerCase());
    const y=cols.indexOf('año'),m=cols.indexOf('mes'),day=cols.findIndex(x=>/^(día|dia)$/.test(x)),h=cols.indexOf('hora');
    const date=state(d).meta.findIndex(x=>['Fecha','Fecha y hora'].includes(x.type));
    if(date<0&&[y,m,day].some(i=>i<0))return [];
    const suffix=p.meta.original.match(/\)\s*(\d{1,2})(?::(\d{2}))?\s*$/);
    return d.rows.flatMap((r,i)=>{
      let base=date>=0?String(r[date]):[String(r[y]).padStart(4,'0'),String(r[m]).padStart(2,'0'),String(r[day]).padStart(2,'0')].join('-');
      let clock=h>=0?String(r[h]).trim():suffix?suffix[1].padStart(2,'0')+':'+(suffix[2]||'00'):'';
      if(/^\d{1,2}$/.test(clock))clock=clock.padStart(2,'0')+':00';
      const t=M.instant(base+(clock?' '+clock:''));
      return t===null?[]:[[new Date(t).toISOString().slice(0,19),p.cells[i][0]==='Válido'?p.cells[i][1]:null]];
    }).sort((a,b)=>a[0].localeCompare(b[0]));
  }
  function compare(host,data){
    const origin=d=>{let p=d;while(p.parent){const next=datasets.find(x=>x.id===p.parent);if(!next)break;p=next;}return p.id;};
    const family=datasets;
    if(family.length<2){host.append(el('p','Agrega otro conjunto para comparar.'));return;}
    const choices=family.map(d=>[d.id,d.name]), controls=grid(host);
    const left=select(controls,'Conjunto A',choices,data.id,draw);
    const right=select(controls,'Conjunto B',choices,family.find(d=>d.id!==data.id).id,draw);
    const result=el('div');host.append(result);
    function draw(){
      result.querySelectorAll('.js-plotly-plot').forEach(dispose);result.replaceChildren();
      const a=family.find(d=>d.id===left.value),b=family.find(d=>d.id===right.value);
      if(a.id===b.id){result.append(el('p','Selecciona dos conjuntos diferentes.'));return;}
      const aa=profiles(a),bb=profiles(b);
      result.append(el('p',`Cambio de registros: ${b.rows.length-a.rows.length}. Una diferencia de cero no demuestra que las celdas sean idénticas.`));
      result.append(table(['Indicador','A','B'],[['Registros',a.rows.length,b.rows.length],['Variables',a.cols.length,b.cols.length],
        ['Repeticiones exactas',M.duplicates(a.rows,a.cols.map((_,i)=>i)).reduce((n,g)=>n+g.length-1,0),M.duplicates(b.rows,b.cols.map((_,i)=>i)).reduce((n,g)=>n+g.length-1,0)]]));
      const common=aa.flatMap(p=>{const q=bb.find(x=>x.meta.original===p.meta.original&&x.meta.unit===p.meta.unit);return q?[[p,q]]:[];});
      result.append(table(['Variable','Válidos A/B','Faltantes A/B','Inválidos A/B','Media A/B'],common.map(([p,q])=>[p.meta.original,
        p.values.length+' / '+q.values.length,p.missing+' / '+q.missing,p.counts.Inválido+' / '+q.counts.Inválido,
        [p,q].map(v=>M.numeric.includes(v.meta.type)?fmt(M.describe(v.values)?.mean):'—').join(' / ')])));
      chart(result,data,'Faltantes A / B',[{type:'bar',name:'A',x:common.map(([p])=>p.meta.original),y:common.map(([p])=>p.missing)},{type:'bar',name:'B',x:common.map(([p])=>p.meta.original),y:common.map(([,q])=>q.missing)}],{barmode:'group'},{a:a.id,b:b.id});
      const comparable=common.filter(pair=>pair.every(p=>M.numeric.includes(p.meta.type)&&p.values.length&&!p.meta.circular&&!/^(año|year|mes|month|día|dia|day|hora|hour)$/i.test(p.meta.original.trim())));
      if(comparable.length){
        const fieldset=grid(result), figures=el('div');result.append(figures);
        const pick=select(fieldset,'Variable comparable',comparable.map(([p],i)=>[i,p.meta.name]),0,plot);
        function plot(){
          figures.querySelectorAll('.js-plotly-plot').forEach(dispose);figures.replaceChildren();
          const [p,q]=comparable[+pick.value], samples=[p.values,q.values];
          const names=[a.name,b.name];
          const series=[a,b].map((d,k)=>comparisonSeries(d,[p,q][k]));
          if(series.every(x=>x.length)){chart(figures,data,'Serie temporal · '+p.meta.name,series.map((rows,k)=>({type:'scatter',mode:'lines+markers',name:names[k],x:rows.map(r=>r[0]),y:rows.map(r=>r[1]),connectgaps:false})),{xaxis:{type:'date',title:'Fecha local de registro'},yaxis:{title:p.meta.unit}},{a:a.id,b:b.id});}
          if(/nivel/i.test(p.meta.original))figures.append(el('p','Los niveles pueden tener referencias verticales distintas; no equivalen necesariamente a profundidades comparables.'));
          figures.append(table(['Estadístico',...names],['mean','median','min','max','sd'].map((key,i)=>[['Media','Mediana','Mínimo','Máximo','Desviación estándar'][i],...samples.map(x=>fmt(M.describe(x)?.[key]))])));
          chart(figures,data,'Histogramas · '+p.meta.name,samples.map((x,i)=>({type:'histogram',name:names[i],x,histnorm:'probability',opacity:.55,bingroup:'comparación'})),{barmode:'overlay'},{a:a.id,b:b.id});
          chart(figures,data,'Cajas · '+p.meta.name,samples.map((y,i)=>({type:'box',name:names[i],y})),{},{a:a.id,b:b.id});
        }
        plot();
      }

      const timeColumns=common.filter(pair=>pair.every(p=>['Fecha','Fecha y hora'].includes(p.meta.type)));
      if(timeColumns.length)result.append(table(['Variable','Primera A','Última A','Fechas únicas A','Primera B','Última B','Fechas únicas B'],
        timeColumns.map(([p,q])=>[p.meta.original,...[p,q].flatMap(v=>{
          if(!v.values.length)return ['—','—',0];
          const stamps=[...new Set(v.values)].sort((x,y)=>x-y);
          return [new Date(stamps[0]).toISOString(),new Date(stamps.at(-1)).toISOString(),stamps.length];
        })])));
      if(comparable.length>1){
        const limit=comparable.slice(0,12);
        const links=[];
        for(let i=0;i<limit.length;i++)for(let j=0;j<i;j++){
          const row=[limit[j][0].meta.original+' × '+limit[i][0].meta.original];
          for(const k of [0,1]){
            const p=limit[j][k],q=limit[i][k],xy=p.cells.flatMap((c,r)=>c[0]==='Válido'&&q.cells[r]?.[0]==='Válido'?[[c[1],q.cells[r][1]]]:[]);
            row.push(fmt(M.correlation(xy,'Pearson'))+' · n='+xy.length);
          }
          links.push(row);
        }
        result.append(table(['Pares de las primeras doce variables compatibles','Pearson A','Pearson B'],links));
      }
      if(b.parent===a.id&&b.transformation){
        const removed=b.transformation.removed||[];
        result.append(el('p',removed.length+' registros eliminados según el historial del procedimiento '+b.transformation.method),
          table(['Registro eliminado',...a.cols],removed.slice(0,100).map(i=>[recordId(a,i),...a.rows[i]])));
      }else if(origin(a)===origin(b))result.append(el('p','El historial disponible carece de una operación directa entre estas versiones para atribuir cambios a celdas o registros.'));
    }
    draw();
  }
  function showSaved(host,product){
    const figure=el('div');figure.className='eda-chart';host.append(figure);
    figure.edaReady=Plotly.newPlot(figure,product.eda.traces,product.eda.layout,{responsive:true,displaylogo:false,toImageButtonOptions:{format:'svg'}});
  }
  return {render:workspace,showSaved,dispose};
})();



