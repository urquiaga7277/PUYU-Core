'use strict';
const EDAMath = (() => {
  const numeric = ['Continua','Discreta'];
  const temporal = ['Fecha','Hora','Fecha y hora'];
  const types = [...numeric,'Nominal','Ordinal','Booleana',...temporal,'Texto','Identificador'];
  const codes = ['S/D','SD','NA','N/A','NULL','NAN'];
  function instant(value, offset=0) {
    const t=String(value).trim();
    const local=t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})?)?$/);
    const day=t.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if(!local&&!day)return null;
    const [,y,m,d,h='00',min='00',sec='00',zone]=local||[null,day[3],day[2],day[1],...day.slice(4)];
    const iso=y+'-'+m+'-'+d+'T'+h+':'+min+':'+sec;
    const civil=Date.parse(iso+'Z');
    if(!Number.isFinite(civil)||new Date(civil).toISOString().slice(0,19)!==iso)return null;
    const result=zone?Date.parse(iso+zone):civil-offset*60000;
    return Number.isFinite(result)?result:null;
  }
  function sourceMeta(name, rows, i, provenance) {
    const source=provenance?.source==='SENAMHI';
    const precipitation=/precipit|lluvia/i.test(name);
    const measurement=/temperatura|temp\.|humedad|precipit|lluvia|viento|presi[oó]n|radiaci[oó]n|caudal|nivel/i.test(name);
    const type=source&&measurement?'Continua':detect(rows,i);
    return {original:name,name,detected:type,type,unit:name.match(/\(([^)]+)\)(?:\s*\d{1,2}(?::\d{2})?)?\s*$/)?.[1]||'',description:'',codes:source?['S/D']:[],decimal:'.',offset:0,trace:source&&precipitation,circular:/dir(?:ecci[oó]n)?\.?\s*(?:del?\s+)?viento/i.test(name)};
  }
  function cell(raw, meta) {
    if(raw===null||raw===undefined)return ['Nulo',null];
    const text=String(raw).trim();
    if(!text)return ['Vacío',null];
    if(meta.codes.some(c=>String(c).toUpperCase()===text.toUpperCase() || (String(c).trim()!=='' && text.trim()!=='' && Number.isFinite(Number(c)) && Number(c)===Number(text))))return ['Código',null,'Código de ausencia: '+text];
    if(meta.trace&&text.toUpperCase()==='T')return ['Traza',null,'Traza de precipitación: magnitud no cuantificada'];
    let value=raw;
    if(numeric.includes(meta.type)) {
      const normalized=meta.decimal===','?text.replace(',','.'):text;
      value=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)?Number(normalized):NaN;
      if(!Number.isFinite(value)||(meta.type==='Discreta'&&!Number.isInteger(value)))return ['Inválido',null,'Incompatible con el tipo '+meta.type];
    }
    if(meta.type==='Booleana'){
      if(!/^(true|false|sí|si|no|verdadero|falso)$/i.test(text))return ['Inválido',null,'Incompatible con el tipo '+meta.type];
      value=/^(true|sí|si|verdadero)$/i.test(text);
    }
    if(meta.type==='Hora'){
      if(!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(text))return ['Inválido',null,'Incompatible con el tipo '+meta.type];
      value=text;
    }
    if(meta.type==='Fecha'||meta.type==='Fecha y hora'){
      value=instant(text,meta.offset);
      if(value===null)return ['Inválido',null,'Incompatible con el tipo '+meta.type];
    }
    return ['Válido',value];
  }
  function detect(rows,i){
    const values=rows.map(r=>r[i]).filter(x=>x!=null&&String(x).trim()&&!codes.includes(String(x).trim().toUpperCase()));
    if(!values.length)return 'Texto';
    if(values.every(x=>instant(x)!==null))return values.some(x=>/[ T]\d\d:/.test(x))?'Fecha y hora':'Fecha';
    for(const type of ['Hora','Booleana','Discreta','Continua']){
      if(values.every(x=>cell(x,{type,codes:[]})[0]==='Válido'))return type;
    }
    return new Set(values).size<=Math.max(10,Math.sqrt(values.length))?'Nominal':'Texto';
  }
  function freq(values){
    const counts=new Map();
    for(const v of values)counts.set(v,(counts.get(v)||0)+1);
    return [...counts].sort((a,b)=>b[1]-a[1]);
  }
  function quantile(sorted,p){
    if(!sorted.length)return null;
    const index=(sorted.length-1)*p, i=Math.floor(index);
    return sorted[i]+(sorted[Math.ceil(index)]-sorted[i])*(index-i);
  }
  function describe(values){
    const x=[...values].sort((a,b)=>a-b), n=x.length;
    if(!n)return null;
    const sum=x.reduce((a,b)=>a+b,0), mean=sum/n;
    const moment=k=>x.reduce((a,v)=>a+(v-mean)**k,0)/n;
    const population=moment(2), sample=n>1?population*n/(n-1):null;
    const q1=quantile(x,.25),median=quantile(x,.5),q3=quantile(x,.75);
    const counts=freq(x), modes=counts.filter(v=>v[1]===counts[0][1]).map(v=>v[0]);
    return {n,sum,mean,median,modes,min:x[0],max:x.at(-1),range:x.at(-1)-x[0],population,sample,
      sd:sample===null?null:Math.sqrt(sample),populationSD:Math.sqrt(population),q1,q3,iqr:q3-q1,
      cv:mean>0&&sample!==null?Math.sqrt(sample)/mean:null,
      skew:population?moment(3)/population**1.5:null,kurtosis:population?moment(4)/population**2-3:null,x};
  }
  function ranks(values){
    const order=values.map((v,i)=>[v,i]).sort((a,b)=>a[0]-b[0]), result=[];
    for(let i=0;i<order.length;){
      let j=i+1;
      while(j<order.length&&order[j][0]===order[i][0])j++;
      for(let k=i;k<j;k++)result[order[k][1]]=(i+1+j)/2;
      i=j;
    }
    return result;
  }
  function correlation(pairs,method){
    if(pairs.length<2)return null;
    let x=pairs.map(p=>p[0]),y=pairs.map(p=>p[1]);
    if(method==='Kendall tau-b'){
      let score=0, a=0,b=0;
      for(let i=0;i<x.length;i++)for(let j=0;j<i;j++){
        const u=Math.sign(x[i]-x[j]),v=Math.sign(y[i]-y[j]);
        score+=u*v;a+=Math.abs(u);b+=Math.abs(v);
      }
      return a&&b?score/Math.sqrt(a*b):null;
    }
    if(method==='Spearman'){x=ranks(x);y=ranks(y);}
    const mx=x.reduce((a,b)=>a+b)/x.length,my=y.reduce((a,b)=>a+b)/y.length;
    let xy=0,xx=0,yy=0;
    for(let i=0;i<x.length;i++){const a=x[i]-mx,b=y[i]-my;xy+=a*b;xx+=a*a;yy+=b*b;}
    return xx&&yy?xy/Math.sqrt(xx*yy):null;
  }
  function outliers(values,method,k){
    const s=describe(values);
    if(!s)return null;
    const mad=quantile(values.map(v=>Math.abs(v-s.median)).sort((a,b)=>a-b),.5);
    if(method==='IQR')return [s.q1-k*s.iqr,s.q3+k*s.iqr];
    const scale=method==='Z-score'?s.sd:mad/.6744897501960817;
    const center=method==='Z-score'?s.mean:s.median;
    return scale?[center-k*scale,center+k*scale]:null;
  }
  function duplicates(rows,indices){
    const groups=new Map();
    rows.forEach((r,i)=>{
      const key=JSON.stringify(indices.map(j=>r[j]));
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(i);
    });
    return [...groups.values()].filter(g=>g.length>1);
  }
  return {sourceMeta,types,numeric,temporal,codes,instant,cell,detect,freq,quantile,describe,correlation,outliers,duplicates};
})();
if(typeof module!=='undefined')module.exports=EDAMath;

