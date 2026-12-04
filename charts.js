'use strict';

const Charts = (() => {
  const number = new Intl.NumberFormat('es-PE',{maximumSignificantDigits:7});
  function svgElement(tag, attributes, text) {
    const element = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function draw(product) {
    const svg = svgElement('svg',{viewBox:'0 0 760 300',width:760,height:300,role:'img','aria-label':product.name});
    svg.append(svgElement('title',{},product.name),
      svgElement('rect',{x:0,y:0,width:760,height:300,fill:'#fffaf1'}),
      svgElement('text',{x:32,y:30,fill:'#302044','font-size':18},product.name));
    const rows = product.rows;
    const max = Math.max(1,...rows.map(row=>row.count));
    const slot = 670 / Math.max(1,rows.length);
    for (const [i,row] of rows.entries()) {
      const x = 55 + i * slot;
      const height = 195 * row.count / max;
      const bar = svgElement('rect',{x,y:245-height,width:Math.max(1,slot-2),height,fill:'#277d78'});
      bar.append(svgElement('title',{},row.label + ' · ' + row.count));
      svg.append(bar);
      if (rows.length <= 12 && row.count > 0) svg.append(svgElement('text',{
        x:x+slot/2,y:239-height,fill:'#302044','text-anchor':'middle','font-size':11
      },row.count));
    }
    svg.append(svgElement('path',{d:'M54 47V245H728',fill:'none',stroke:'#302044'}),
      svgElement('text',{x:55,y:271,fill:'#302044','font-size':12},rows[0]?.label || ''),
      svgElement('text',{x:725,y:271,fill:'#302044','font-size':12,'text-anchor':'end'},rows.length > 1 ? rows.at(-1).label : ''));
    return svg;
  }

  function showResult(host,product) {
    const svg = draw(product);
    host.className = 'chart-output';
    host.replaceChildren(svg,table(['Grupo','Frecuencia'],product.rows.map(row=>[row.label,row.count])),
      btn('Descargar SVG',()=>download('grafico-puyu.svg',new XMLSerializer().serializeToString(svg),'image/svg+xml')));
  }

  function visualization(host,data) {
    const controls = el('div');
    controls.className = 'chart-control';
    const column = el('select');
    data.cols.forEach((label,index)=>column.add(new Option(label,index)));
    const variable = el('label','Variable');
    variable.append(column);
    const bins = el('select');
    for (const size of [5,10,15,20,30]) bins.add(new Option(size,size));
    bins.value = '10';
    const intervals = el('label','Intervalos del histograma');
    intervals.append(bins);
    const result = el('div');
    result.setAttribute('aria-live','polite');

    function create(kind) {
      const index = Number(column.value);
      try {
        let rows;
        if (kind === 'Histograma') {
          rows = Core.histogram(data.rows,index,Number(bins.value)).map(({from,to,count})=>({
            label:number.format(from)+' a '+number.format(to),from,to,count
          }));
        } else {
          const counts = new Map();
          for (const row of data.rows) counts.set(row[index],(counts.get(row[index])||0)+1);
          rows = [...counts].sort((a,b)=>b[1]-a[1]).slice(0,20)
            .map(([value,count])=>({label:value || '(vacío)',count}));
        }
        const product = {name:kind+': '+data.cols[index],kind,dataset:data.id,
          date:new Date().toISOString(),column:index,bins:kind==='Histograma'?Number(bins.value):null,rows};
        showResult(result,product);
        result.append(btn('Guardar en Resultados',event=>{
          products.push(product);
          log('Gráfico guardado',{dataset:data.id,method:kind,column:index,bins:product.bins});
          event.currentTarget.disabled=true;
          event.currentTarget.textContent='Guardado en Resultados';
        }));
      } catch (error) {
        result.replaceChildren(el('p',error.message));
      }
    }
    controls.append(variable,intervals,btn('Frecuencias',()=>create('Frecuencias')),btn('Histograma',()=>create('Histograma')));
    host.append(controls,result);
  }

  function results(host) {
    if (!products.length) host.append(el('p','Todavía no hay gráficos guardados.'));
    for (const product of products) {
      const entry = el('details');
      const output = el('div');
      const source = datasets.find(data=>data.id===product.dataset);
      entry.append(el('summary',product.name),el('p',(source?.name || product.dataset)+' · '+product.date),output);
      entry.ontoggle = () => {
        if (entry.open && !output.childNodes.length) {
        if(product.eda) EDA.showSaved(output,product);
        else showResult(output,product);
      }
      };
      host.append(entry);
    }
  }

  return {visualization,results};
})();
