'use strict';

const Periods = (() => {
  const months = Array.from({length:12}, (_, i) => new Intl.DateTimeFormat('es-PE', {
    month:'long', timeZone:'UTC'
  }).format(new Date(Date.UTC(2000,i,1))));
  const ranges = new Map();
  const editors = new Map();
  const dayCount = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
  const date = (y,m,d) => [y,m,d].map(n => String(n).padStart(2,'0')).join('-');
  const today = () => new Intl.DateTimeFormat('en-CA', {
    year:'numeric', month:'2-digit', day:'2-digit', timeZone:'America/Lima'
  }).format(new Date());

  function valid(value, limit = today()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value > limit) return false;
    const [y,m,d] = value.split('-').map(Number);
    return y >= 100 && m >= 1 && m <= 12 && d >= 1 && d <= dayCount(y,m);
  }

  function setup() {
    $('individual').onchange = render;
  }

  function render() {
    const host = $('calendar');
    const form = el('div'), timeline = el('div');
    form.className = 'calendar-editors';
    timeline.className = 'calendar-coverage';
    host.replaceChildren(form,timeline);
    const stations = [...selected.values()];
    const individual = $('individual').checked;
    const limit = today();
    const [year, month] = limit.split('-').map(Number);
    const targets = individual ? stations.map(s => [s.cod,s.nom + ' · ' + s.cod]) : [['common','Periodo común']];
    for (const [key,label] of targets) {
      if (!editors.has(key)) editors.set(key, {year, month, endpoint:'from', open:targets.length === 1});
      const state = editors.get(key);
      const range = ranges.get(key) || {};
      const row = el('details');
      row.className = 'calendarRow';
      row.open = state.open;
      row.ontoggle = () => {state.open = row.open};
      row.append(el('summary', label + ' · ' + (range.from || 'Desde') + ' → ' + (range.to || 'Hasta')));
      const panel = el('div');
      panel.className = 'period-editor';
      row.append(panel);
      form.append(row);

      function choose(from, to) {
        if (!valid(from, limit) || (to && !valid(to,limit))) return;
        ranges.set(key, {from, to});
        render();
        const focus = document.getElementById('period-' + key + '-' + state.endpoint);
        focus?.focus({preventScroll:true});
      }

      const switches = el('div');
      for (const [endpoint,title] of [['from','Desde'], ['to','Hasta']]) {
        const button = btn(title + (range[endpoint] ? ' ' + range[endpoint] : ''), () => {
          state.endpoint = endpoint;
          if (range[endpoint]) [state.year,state.month] = range[endpoint].split('-').map(Number);
          delete state.yearPage;
          render();
          document.getElementById(button.id)?.focus({preventScroll:true});
        });
        button.id = 'period-' + key + '-' + endpoint;
        button.setAttribute('aria-pressed', String(state.endpoint === endpoint));
        button.disabled = endpoint === 'to' && !range.from;
        switches.append(button);
      }
      panel.append(switches);

      const selectors = el('div');
      selectors.className = 'period-selectors';
      function group(name, choices, selectedValue, change) {
        const category = el('div');
        category.className = 'period-choice';
        category.setAttribute('role','group');
        category.setAttribute('aria-label',name);
        category.append(el('strong',name));
        for (const [value,title] of choices) {
          const button = btn(title,()=>{
            change(value);
            render();
            document.getElementById(button.id)?.focus({preventScroll:true});
          });
          button.id = 'period-' + key + '-' + name + '-' + value;
          button.setAttribute('aria-pressed',String(value===selectedValue));
          category.append(button);
        }
        return category;
      }
      const page = state.yearPage ?? Math.floor((year-state.year)/8);
      const first = year-page*8;
      const yearGroup = group('Año',Array.from({length:Math.min(8,first-99)},(_,i)=>[first-i,first-i]),state.year,value=>{
        state.year=value;
        if(value===year) state.month=Math.min(state.month,month);
      });
      for (const [delta,title] of [[1,'Años anteriores'],[-1,'Años siguientes']]) {
        const button=btn(title,()=>{
          state.yearPage=page+delta;
          render();
          document.getElementById(button.id)?.focus({preventScroll:true});
        });
        button.id='period-'+key+'-year-page-'+delta;
        button.disabled=delta<0?page===0:first<=107;
        yearGroup.append(button);
      }
      selectors.append(yearGroup,group('Mes',months.slice(0,state.year===year?month:12)
        .map((name,i)=>[i+1,name]),state.month,value=>{state.month=value}));
      panel.append(selectors);
      const days = el('div');
      days.className = 'period-days';
      const weekday = (new Date(Date.UTC(state.year,state.month-1,1)).getUTCDay() + 6) % 7;
      for (const name of ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom']) days.append(el('span',name));
      for (let i=0;i<weekday;i++) days.append(el('span'));
      for (let d=1;d<=dayCount(state.year,state.month);d++) {
        const keyDate = date(state.year,state.month,d);
        const button = btn(String(d), () => {
          if (state.endpoint === 'from') {
            state.endpoint = 'to';
            choose(keyDate, range.to >= keyDate ? range.to : null);
          } else {
            choose(range.from,keyDate);
          }
        });
        button.disabled = keyDate > limit || (state.endpoint === 'to' && keyDate < range.from);
        button.setAttribute('aria-label',keyDate);
        button.setAttribute('aria-pressed', String(keyDate === range.from || keyDate === range.to));
        if (range.from <= keyDate && keyDate <= range.to) button.classList.add('in-range');
        days.append(button);
      }
      panel.append(days);
      for (const [title,first,last] of [
        ['Mes completo',date(state.year,state.month,1),date(state.year,state.month,dayCount(state.year,state.month))],
        ['Año completo',date(state.year,1,1),date(state.year,12,31)]
      ]) {
        const button = btn(title, () => {
          state.endpoint = 'from';
          choose(first,last);
        });
        button.disabled = last > limit;
        panel.append(button);
      }
    }
    coverage(timeline, stations, individual);
  }

  function coverage(host, stations, individual) {
    host.append(el('h3','Periodos por estación'));
    const jobs = typeof Acquisition === 'undefined' ? [] : Acquisition.jobs();
    host.append(el('p','El punto dorado indica el primer mes anunciado. La barra turquesa representa el intervalo elegido. La franja rayada indica disponibilidad desconocida. Los resultados de la consulta se muestran por mes.'));
    const items = stations.map(s => {
      const announced = /^\d{4}-\d{2}$/.test(s.data_since) ? s.data_since + '-01' : null;
      return {s, announced: valid(announced) ? announced : null, range:ranges.get(individual ? s.cod : 'common') || {}};
    });
    const stamps = items.flatMap(({announced,range}) => [announced,range.from,range.to]).filter(Boolean).map(Date.parse);
    const low = Math.min(...stamps), high = Math.max(...stamps);
    const position = value => high === low ? 50 : 100 * (Date.parse(value)-low)/(high-low);
    for (const {s,announced,range} of items) {
      const line = el('div');
      line.className = 'coverage-row';
      const track = el('div');
      track.className = 'coverage-track';
      track.setAttribute('aria-hidden','true');
      if (announced) {
        const dot = el('span');
        dot.className = 'coverage-announced';
        dot.style.left = position(announced) + '%';
        track.append(dot);
      }
      if (range.from && range.to) {
        const bar = el('span');
        bar.className = 'coverage-selected';
        bar.style.left = position(range.from) + '%';
        bar.style.width = Math.max(0,position(range.to)-position(range.from)) + '%';
        track.prepend(bar);
      }
      for (const job of jobs.filter(j=>j.code===s.cod)) {
        const files=job.files.map(f=>f.observedDays+' días observados ('+f.first+' → '+f.last+')');
        const label={ok:'Disponibilidad verificada',no_data:'Mes sin registros anunciados por la fuente',access:'Error de acceso',invalid:'CSV no procesable',running:'En consulta',pending:'Pendiente',cancelled:'Cancelado'}[job.state];
        const state=el('p',job.month+' · '+label+(files.length?' · '+files.join(', '):''));
        state.className='coverage-status state-'+job.state;
        line.append(state);
      }
      line.append(el('strong',s.nom + ' · ' + s.cod), track,
        el('p','Anuncio: ' + (announced ? announced.slice(0,7) : 'desconocido') +
        ' · Selección: ' + (range.to ? range.from + ' → ' + range.to : 'intervalo incompleto')));
      host.append(line);
    }
  }

  function requests() {
    const entries = [...selected.values()].map(station => ({
      code:station.cod, name:station.nom,
      ...ranges.get($('individual').checked ? station.cod : 'common')
    }));
    if (!entries.length || !entries.every(({from,to})=>valid(from)&&valid(to)&&from<=to)) return [];
    return entries;
  }
  return {setup,render,valid,dayCount,requests};
})();
if (typeof module !== 'undefined') module.exports = Periods;


