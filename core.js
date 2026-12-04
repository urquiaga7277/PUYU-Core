'use strict';

const Core = {
  parse(text, {separator, headers=true}={}) {
    text = text.replace(/^\uFEFF/,'');
    const sep = separator || Core.detectSeparator(text);
    const rows = [];
    let row = [], value = '', state = 'start';

    function field() {
      row.push(value);
      value = '';
      state = 'start';
    }

    function endRow() {
      field();
      rows.push(row);
      row = [];
    }

    for (let i=0;i<text.length;i++) {
      const c = text[i];
      if (state === 'quoted') {
        if (c !== '"') value += c;
        else if (text[i+1] === '"') {
          value += '"';
          i++;
        } else state = 'closed';
      } else if (c === sep) field();
      else if (c === '\r' || c === '\n') {
        if (c === '\r' && text[i+1] === '\n') i++;
        endRow();
      } else if (c === '"' && state === 'start') state = 'quoted';
      else {
        if (state === 'closed' || c === '"') throw Error('Comillas en una posición no válida');
        value += c;
        state = 'plain';
      }
    }
    if (state === 'quoted') throw Error('Comillas sin cerrar');
    if (state !== 'start' || row.length) endRow();

    const cols = headers ? rows.shift() : rows[0]?.map((_,i) => 'Columna ' + (i+1));
    if (!cols?.length || new Set(cols).size !== cols.length || rows.some(r => r.length !== cols.length)) {
      throw Error('Tabla vacía, filas de distinto ancho o encabezados duplicados');
    }
    return {cols,rows};
  },

  detectSeparator(text) {
    const counts = new Map([[',',0],[';',0],['\t',0]]);
    let quoted = false;
    for (const c of text) {
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === '\n' || c === '\r') break;
      if (counts.has(c)) counts.set(c,counts.get(c)+1);
    }
    return [...counts].sort((a,b)=>b[1]-a[1])[0][0];
  },

  missing(value) {
    return value.trim() === '';
  },

  stats(rows,j) {
    const values = rows.map(row => row[j]).filter(value => !Core.missing(value));
    const result = {missing:rows.length-values.length,unique:new Set(values).size,
      mean:null,median:null,min:null,max:null,sampleDeviation:null};
    const numbers = values.map(Number);
    if (!numbers.length || !numbers.every(Number.isFinite)) return result;
    numbers.sort((a,b) => a-b);
    const middle = Math.floor(numbers.length/2);
    const mean = numbers.reduce((sum,n)=>sum+n,0)/numbers.length;
    const varianceSum = numbers.reduce((sum,n)=>sum+(n-mean)**2,0);
    return {...result,mean,min:numbers[0],max:numbers.at(-1),
      median:numbers.length%2 ? numbers[middle] : (numbers[middle-1]+numbers[middle])/2,
      sampleDeviation:numbers.length>1 ? Math.sqrt(varianceSum/(numbers.length-1)) : null};
  },

  histogram(rows, column, bins) {
    if (!Number.isInteger(bins) || bins < 1 || bins > 100) throw Error('Número de intervalos inválido');
    const present = rows.map(row=>row[column]).filter(value=>!Core.missing(value));
    const numbers = present.map(Number);
    if (!numbers.length || numbers.some(value=>!Number.isFinite(value))) {
      throw Error('El histograma requiere una variable numérica con datos');
    }
    let min = Infinity, max = -Infinity;
    for (const value of numbers) {
      min = Math.min(value,min);
      max = Math.max(value,max);
    }
    if (min === max) return [{from:min,to:max,count:numbers.length}];
    const width = (max-min)/bins;
    if (!Number.isFinite(width) || width === 0) throw Error('Rango numérico fuera de la precisión admitida');
    const intervals = Array.from({length:bins},(_,i)=>({
      from:min+i*width,to:i+1===bins?max:min+(i+1)*width,count:0
    }));
    for (const value of numbers) {
      const index = Math.min(bins-1,Math.floor((value-min)/width));
      intervals[index].count++;
    }
    return intervals;
  },

  csv(data, {spreadsheetSafe=false}={}) {
    function encode(value) {
      let text = String(value);
      if (spreadsheetSafe && /^[\s\uFEFF]*[=+\-@]/.test(text) &&
          !/^\s*[+-]?\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?\s*$/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"','""') + '"';
    }
    return [data.cols,...data.rows].map(row => row.map(encode).join(',')).join('\r\n');
  }
};
if (typeof module !== 'undefined') module.exports = Core;

