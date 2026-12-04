'use strict';

function previewFile(file, origin=null) {
  const card=el('article'), info=el('p'), raw=el('pre'), sample=el('div');
  const encoding=$('encoding').cloneNode(true);
  encoding.removeAttribute('id');
  encoding.value=$('encoding').value;
  const delimiter=el('input');
  delimiter.value=$('delimiter').value;
  delimiter.placeholder='Automático, tab o un carácter';
  const start=el('input');
  start.type='number'; start.min='1'; start.value='1';
  const end=el('input');end.type='number';end.min='1';end.placeholder='Fin del archivo';
  const header=el('input');header.type='checkbox';header.checked=$('headers').checked;
  const accept=el('input');accept.type='checkbox';
  const confirm=btn('Confirmar importación',save);
  const headersReview=el('div');
  let edits={}, appliedHeaders=[], justification='', verified=false, openedAt=null;
  const portal='https://www.senamhi.gob.pe/?p=estaciones';
  const resetReview=()=>{justification='';verified=false;openedAt=null;};
  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  function suggestedHeader(first,width,i){
    if(width!==8 || first.length!==7 || i!==7)return '';
    const h=first.map(normalize);
    if(h.slice(0,3).join('|')!=='ano|mes|dia')return '';
    if(!['06','10','14','18'].every((hour,j)=>new RegExp('^nivel del rio \\(m\\) '+hour+'$').test(h[j+3])))return '';
    return 'Nivel promedio diario (m)';
  }
  let parsed=null, generation=0, officialMeta=null;
  function field(title,input){const label=el('label',title);label.append(input);return label;}
  card.append(el('h3',file.name+' · '+file.size+' bytes'),field('Codificación',encoding),
    field('Separador',delimiter),field('Primera fila lógica de la tabla',start),
    field('Última fila lógica incluida',end),field('Primera fila con encabezados',header),field('Aceptar columnas generadas y completar filas cortas con celdas vacías',accept),
    info,headersReview,sample,raw,confirm);
  $('previews').append(card);
  let bytes;
  async function read(){
    const run=++generation;
    parsed=null;officialMeta=null;confirm.disabled=true;headersReview.replaceChildren();
    try {
      if(file.size>20*1024*1024)throw Error('El archivo supera 20 MiB');
      bytes??=await file.arrayBuffer();
      if(run!==generation)return;
      const text=new TextDecoder(encoding.value,{fatal:true}).decode(bytes);
      raw.textContent=text.slice(0,900)+'\n…\n'+text.slice(-350);
      // The official public export has a metadata line and footnotes, not extra observations.
      if(SenamhiCSV.recognized(text)){
        let d,mismatch=null;
        try{d=SenamhiCSV.parse(text,origin||{});}catch(err){
          if(origin&&/^(Código de estación inesperado|Periodo inesperado)/.test(err.message||'')){
            d=SenamhiCSV.parse(text,{});
            mismatch=err.message;
          }else throw err;
        }
        const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        if(run!==generation)return;
        officialMeta={source:'SENAMHI',station:d.station,code:d.code,month:d.month,sha256:sha,acquisitionMethod:'senamhi-official-manual',sourceHeaders:d.headers,sourceNotes:d.notes,expected:origin?{code:origin.code||null,month:origin.month||null}:null,mismatch:mismatch||null};
        [delimiter,start,end,header,accept].forEach(x=>x.disabled=true);
        info.textContent='CSV oficial SENAMHI · '+d.station+' · '+d.code+' · '+d.month+' · '+d.rows.length+' registros · '+d.headers.length+' campos de origen. Fecha separada en Año, Mes y Día; los valores se conservan.';
        if(mismatch){
          const warning=el('p','Aviso de consistencia: '+mismatch+'. Se priorizará la metadata escrita dentro del propio archivo.');
          warning.style.cssText='margin:8px 0;padding:10px 12px;border:1px solid #e5c490;border-radius:10px;background:#fff4de;color:#7b4a06;font-weight:600;';
          headersReview.append(warning);
          const check=el('input');check.type='checkbox';const link=el('a','Comprobar estación y periodo en SENAMHI');link.href=portal;link.target='_blank';link.rel='noopener noreferrer';headersReview.append(link,field('Confirmo que verifiqué la identidad del CSV y acepto importarlo según su metadata interna, no como la estación solicitada.',check));check.onchange=()=>{verified=check.checked;confirm.disabled=!verified;};
        }
        if(d.notes.length)headersReview.append(el('p',d.notes.join(' | ')));
        sample.replaceChildren(table(d.cols,d.rows.slice(0,10)));
        appliedHeaders=[];parsed={cols:d.cols,rows:d.rows,separator:','};confirm.disabled=!!mismatch;return;
      }
      [delimiter,start,end,header,accept].forEach(x=>x.disabled=false);
      const sep=delimiter.value==='tab'?'\t':delimiter.value;
      if(sep.length>1)throw Error('El separador debe ser un carácter');
      const result=Papa.parse(text,{delimiter:sep,skipEmptyLines:false});
      if(end.value && (!Number.isInteger(Number(end.value)) || Number(end.value)<Number(start.value) || Number(end.value)>result.data.length))throw Error('Última fila fuera del intervalo');
      const rows=result.data.slice(Number(start.value)-1,end.value?Number(end.value):undefined);
      if(!Number.isInteger(Number(start.value))||Number(start.value)<1||!rows.length)throw Error('Primera fila fuera del archivo');
      if(!end.value && /[\r\n]$/.test(text)&&rows.at(-1)?.length===1&&rows.at(-1)[0]==='')rows.pop();
      const width=rows.reduce((n,r)=>Math.max(n,r.length),0);
      if(!width)throw Error('La tabla está vacía');
      const first=header.checked?rows.shift():[];
      const seen=new Set();let renamed=0;
      const cols=Array.from({length:width},(_,i)=>{
        let name=first[i]||'Columna '+(i+1),base=name,k=2;
        while(seen.has(name))name=base+' ('+k+++')';
        if(header.checked&&name!==first[i])renamed++;
        seen.add(name);return name;
      });
      const short=rows.filter(r=>r.length!==width).length;
      const missing=cols.map((_,i)=>i).filter(i=>header.checked&&!String(first[i]||'').trim());
      const fields=cols.map((name,i)=>{
        const input=el('input');input.value=edits[i]??name;input.setAttribute('aria-label','Nombre de columna '+(i+1));
        const label=field((i+1)+'. '+(missing.includes(i)?'Sin encabezado original':name),input);
        const suggestion=missing.includes(i)?suggestedHeader(first,width,i):'';
        if(suggestion){label.append(el('p','Posible encabezado: '+suggestion+'. Verifica con la tabla oficial de SENAMHI antes de aceptar.'));label.append(btn('Usar nombre sugerido',()=>{input.value=suggestion;verified=false;verification.checked=false;update();}));}
        input.oninput=()=>{verified=false;verification.checked=false;update();};return {input,label};
      });
      const verification=el('input');verification.type='checkbox';verification.checked=verified;
      const reason=el('textarea');reason.rows=3;reason.value=justification;reason.placeholder='Explica qué verificaste y por qué aceptas o modificas la estructura.';
      const sourceReview=el('section');sourceReview.style.cssText='padding:16px;border:1px solid #b9ac99;border-radius:12px;margin:12px 0;background:#faf6eb;color:#302044';
      const link=el('a','Verificar en el portal oficial de SENAMHI ↗');link.href=portal;link.target='_blank';link.rel='noopener noreferrer';link.onclick=()=>{openedAt=new Date().toISOString();};
      const needsReview=!!origin && !!(short||renamed||origin.error);
      sourceReview.append(el('h3','Revisión de datos de origen'),el('p',origin?`${origin.station||'Estación'} · ${origin.code||'Código desconocido'} · ${origin.month||'Periodo desconocido'}`:'Archivo local'),el('p',`${first.length} encabezados originales · ${width} columnas · ${short} filas de ancho distinto`));
      if(origin){sourceReview.append(el('p','Incidencia: '+(origin.error||'Estructura por revisar')),el('p','El CSV original se conserva. Comprueba la tabla oficial antes de confirmar la interpretación de los datos.'),link,el('p',`Busca ${origin.station||'la estación'} (${origin.code||'código'}) y selecciona ${origin.month||'el periodo correspondiente'}.`));}
      sourceReview.append(field('Justificación de la revisión',reason),field('He comprobado la información en la fuente oficial',verification));
      reason.oninput=()=>{justification=reason.value;update();};verification.onchange=()=>{verified=verification.checked;update();};
      function update(){
        const names=fields.map(f=>f.input.value.trim());
        edits=Object.fromEntries(names.map((n,i)=>[i,n]));
        sample.replaceChildren(table(names,rows.slice(0,10)));
        const valid=names.every(Boolean)&&new Set(names).size===names.length;
        const ready=valid&&(!(short||renamed)||accept.checked)&&!result.errors.some(e=>e.code!=='UndetectableDelimiter')&&rows.length>0&&(!needsReview||(verified&&justification.trim().length>0));
        confirm.disabled=!ready;
        parsed=ready?{cols:names,rows:rows.map(r=>r.concat(Array(width-r.length).fill(''))),separator:result.meta.delimiter}:null;
        appliedHeaders=names.map((n,i)=>({columna:i+1,original:first[i]??null,nombre:n})).filter(h=>h.original!==h.nombre);
        validation.textContent=valid?'':'Los encabezados deben ser únicos y no estar vacíos.';
      }
      const validation=el('p');
      const review=el('details');review.open=missing.length>0;review.append(el('summary','Revisar / editar encabezados ('+width+')'));
      if(missing.length)review.append(el('p','El archivo contiene columnas sin nombre. Puedes nombrarlas sin modificar las mediciones ni el CSV original.'));
      fields.forEach(f=>review.append(f.label));review.append(validation);headersReview.append(...(needsReview?[sourceReview]:[]),review);
      update();
      info.textContent=encoding.value+' · separador '+JSON.stringify(result.meta.delimiter)+' · '+width+' columnas · '+rows.length+' registros · '+short+' filas de ancho distinto · '+renamed+' encabezados generados o diferenciados.';
      const error=result.errors.find(e=>e.code!=='UndetectableDelimiter');
      if(error)throw Error(error.message+' · fila lógica '+(1+(error.row??0)));
      if(!rows.length)throw Error('Faltan registros después del encabezado');

    }catch(error){info.textContent=error.message;sample.replaceChildren();headersReview.replaceChildren();confirm.disabled=true;}
  }
  function save(){
    if(!parsed||confirm.disabled)return;
    const reviewRecord=origin?{estacion:origin.station,codigo:origin.code,periodo:origin.month,archivo:file.name,incidencia:origin.error,sha256:origin.sha256,fuente:portal,portalAbiertoEn:openedAt,verificacionDeclarada:verified,justificacion:justification.trim(),fecha:new Date().toISOString(),encabezados:appliedHeaders}:null;
    const provenance=officialMeta?{...officialMeta,...(origin?{acquisitionMethod:'senamhi-official',review:reviewRecord}:{} )}:origin?{...origin,source:'SENAMHI',review:reviewRecord}:null;
    const id=add({cols:parsed.cols,rows:parsed.rows,...(provenance?{provenance}:{})},file.name,null,file);
    if(reviewRecord)log('Revisión de fuente SENAMHI',{id,...reviewRecord});
    if(officialMeta)log('Importación CSV oficial SENAMHI',{id,...officialMeta});
    log('Importación confirmada',{id,archivo:file.name,encoding:encoding.value,separator:parsed.separator,start:start.value,end:end.value,header:header.checked,regularizar:accept.checked,encabezados:appliedHeaders});
    card.replaceChildren(el('p',file.name+' · '+parsed.rows.length+' registros importados'));
    $('continueImport').hidden=false;
  }
  for(const control of [encoding,delimiter,start,end,header])control.oninput=()=>{edits={};resetReview();read();};
  accept.oninput=read;
  read();
}
$('files').onchange=()=>{
  for(const file of $('files').files)previewFile(file);
  $('files').value='';
};

