'use strict';

const DataView = (() => {
  function browser(host, data) {
    const input = el('input');
    input.type = 'search';
    const label = el('label','Buscar en las filas');
    label.append(input);
    const controls = el('div');
    controls.className = 'row-pages';
    const message = el('p');
    message.setAttribute('role','status');
    const panel = el('div');
    const pageSize = 50;
    let page = 0;
    let matches = data.rows;
    const back = btn('Anterior',()=>{page--;show();});
    const next = btn('Siguiente',()=>{page++;show();});

    function show() {
      const start = page*pageSize;
      message.textContent = matches.length ? (start+1)+'–'+Math.min(matches.length,start+pageSize)+' de '+matches.length+' filas' : 'Sin coincidencias';
      panel.replaceChildren(table(data.cols,matches.slice(start,start+pageSize)));
      back.disabled = page === 0;
      next.disabled = start+pageSize >= matches.length;
    }

    input.oninput = () => {
      const query = input.value.trim().toLocaleLowerCase('es');
      matches = query ? data.rows.filter(row => row.some(value=>value.toLocaleLowerCase('es').includes(query))) : data.rows;
      page = 0;
      show();
    };
    controls.append(back,next,message);
    host.append(el('h3','Tabla de datos'),label,controls,panel);
    show();
  }

  function comparison(host,before,after) {
    const context = after.transformation;
    host.append(el('h3','Comparación con versión anterior'),el('p',before.name+' → '+after.name));
    if (context) {
      host.append(el('p',context.method+' · '+context.appliedAt),
        table(['Filas conservadas','Filas eliminadas','Filas modificadas','Celdas imputadas'],
          [[after.rows.length,context.removed.length,0,0]]));
      if (context.removed.length) {
        const detail = el('details');
        detail.append(el('summary','Primeras 50 filas eliminadas'));
        detail.append(table(['Fila de origen',...before.cols],
          context.removed.slice(0,50).map(index=>[index+1,...before.rows[index]])));
        host.append(detail);
      }
    }
    host.append(table(['Variable','Vacíos antes','Vacíos después','Media antes','Media después','Mediana antes','Mediana después'],
      after.cols.map((col,i) => {
        const a = Core.stats(before.rows,i), b = Core.stats(after.rows,i);
        return [col,a.missing,b.missing,a.mean,b.mean,a.median,b.median];
      })));
  }

  return {browser,comparison};
})();

