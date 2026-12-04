'use strict';
/* Public SENAMHI CSV export reader. Retains raw bytes via the existing File object. */
const SenamhiCSV=(()=>{
  const metaRE=/^Estación:\s*(.+?)\s*-\s*Código:\s*([A-Z0-9]+)\s*-\s*Periodo:\s*(\d{4}-\d{2})\s*$/i;
  const key=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const aliases={'hora':'Hora','temperatura maxima (°c)':'Temp. Máx (°C)','temperatura minima (°c)':'Temp. Mín (°C)','temp. max (°c)':'Temp. Máx (°C)','temp. min (°c)':'Temp. Mín (°C)','temperatura (°c)':'Temperatura (°C)','humedad (%)':'Humedad (%)','humedad relativa (%)':'Humedad (%)','precipitacion (mm)':'Precipitación (mm)','precipitacion (mm/h)':'Precipitación (mm/h)','direccion del viento (°)':'Dir. Viento (°)','velocidad del viento (m/s)':'Vel. Viento (m/s)','indice uv (iuv)':'Índice UV (IUV)','nivel promedio diario (m)':'Nivel promedio diario (m)'};
  function recognized(text){return /^Estación:/i.test(String(text).replace(/^\uFEFF/,''));}
  function dateParts(value){
    const s=String(value).trim(), iso=s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/), local=s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if(!iso&&!local)throw Error('Fecha no reconocida: '+s.slice(0,80));
    const p=iso?iso.slice(1):[local[3],local[2],local[1]], d=new Date(p.join('-')+'T00:00:00Z');
    if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==p.join('-')||p[0]==='0000')throw Error('Fecha inválida: '+s);
    return p;
  }
  function stationMatches(expected,actual,name,catalog=typeof CATALOG!=='undefined'?CATALOG:[]){
    expected=String(expected).toUpperCase();actual=String(actual).toUpperCase();if(expected===actual)return true;
    const targets=catalog.filter(s=>String(s.cod).toUpperCase()===expected),owners=catalog.filter(s=>['cod','cod_ui','cod_old'].some(k=>String(s[k]||'').toUpperCase()===actual));
    return targets.length===1&&owners.length===1&&targets[0]===owners[0]&&key(name)===key(targets[0].nom);
  }
  function parse(text, expected={}){
    text=String(text).replace(/^\uFEFF/,'');
    const m=text.match(/^([^\r\n]+)\r?\n/), meta=m&&metaRE.exec(m[1]);
    if(!meta)throw Error('Formato oficial no reconocido: faltan estación, código y periodo');
    const [,station,code,month]=meta;
    dateParts(month+'-01');
    if(expected.code&&!stationMatches(expected.code,code,station))throw Error('Código de estación inesperado: '+code);
    if(expected.month&&expected.month!==month)throw Error('Periodo inesperado: '+month);
    const parser=typeof Papa!=='undefined'?Papa:require('./third_party/papaparse/papaparse.min.js');
    const result=parser.parse(text.slice(m[0].length),{delimiter:',',skipEmptyLines:false});
    if(result.errors.length)throw Error(result.errors[0].message);
    const list=result.data, headers=list.shift()||[];
    if(!['fecha','anomesdia','diamesano'].includes(key(headers[0]||'').replace(/[^a-z]/g,'')))throw Error('Encabezado de fecha no reconocido');
    const label=h=>{const k=key(h),hour=k.match(/^nivel del rio\s+(06|10|14|18)\s*h?\s*\(m\)$/),temp=k.match(/^temperatura \(°c\) · (max(?:ima)?\.?|min(?:ima)?\.?)$/);return aliases[k]||(hour?'Nivel del río (m) '+hour[1]:temp?(temp[1].startsWith('max')?'Temp. Máx (°C)':'Temp. Mín (°C)'):h.trim());};
    const cols=['Año','Mes','Día',...headers.slice(1).map(label)];
    if(cols.some(c=>!c)||new Set(cols.map(key)).size!==cols.length)throw Error('Encabezados vacíos o duplicados');
    const rows=[],notes=[];let ended=false;
    for(let i=0;i<list.length;i++){
      const r=list[i];
      if(!r.length||(r.length===1&&!r[0].trim())){if(rows.length)ended=true;continue;}
      if(/^\s*(?:Fuente|Leyenda)\s*:/i.test(r[0])){notes.push(r.join(','));ended=true;continue;}
      if(ended)throw Error('Registro posterior al pie de tabla, fila '+(i+3));
      if(r.length!==headers.length)throw Error('Fila '+(i+3)+': '+r.length+' campos; se esperaban '+headers.length);
      rows.push([...dateParts(r[0]),...r.slice(1)]);
    }
    if(!rows.length||!rows.some(r=>r.slice(0,2).join('-')===month))throw Error('No hay registros del periodo declarado');
    return {cols,rows,station,code,month,headers,notes};
  }
  return {recognized,parse,stationMatches};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=SenamhiCSV;
