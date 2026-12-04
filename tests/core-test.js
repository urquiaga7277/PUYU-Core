const assert=require('node:assert/strict'),fs=require('fs'),C=require('../core');let d=C.parse(fs.readFileSync(__dirname+'/Sihuas-202409.csv','utf8'));assert.equal(d.cols.length,7);assert.equal(d.rows.length,30);assert.deepEqual(C.parse(C.csv(d)),d);assert.equal(C.stats([[''],['2'],['4']],0).mean,3);assert.equal(C.stats([[''],['2']],0).missing,1);assert.throws(()=>C.parse('a,b\n1'));console.log('6 controles correctos');

const P = require('../periods');
assert.equal(P.valid('2024-02-29','2026-11-30'),true);
assert.equal(P.valid('2023-02-29','2026-11-30'),false);
assert.equal(P.valid('2100-02-29','2100-12-31'),false);
assert.equal(P.valid('2026-12-01','2026-11-30'),false);
assert.equal(P.valid('2025-04-31','2026-11-30'),false);
assert.deepEqual(C.parse('"a;b",B\r\n"x\r\ny",2').rows,[['x\r\ny','2']]);
assert.deepEqual(C.parse('a\tb\n1\t2',{headers:false}).cols,['Columna 1','Columna 2']);
assert.deepEqual(C.parse('X\r""').rows,[['']]);
assert.throws(()=>C.parse('X\n"x" extraño'));
const stats=C.stats([['1'],['2'],['3'],[' ']],0);
assert.deepEqual(stats,{missing:1,unique:3,mean:2,median:2,min:1,max:3,sampleDeviation:1});
assert.equal(C.stats([['-2'],['2']],0).median,0);
assert.equal(C.stats([['3']],0).sampleDeviation,null);
assert.equal(C.stats([['ND'],['3']],0).mean,null);
const formulas={cols:['x'],rows:[['=1+1'],['-2'],['@texto']]};
assert.deepEqual(C.parse(C.csv(formulas)),formulas);
assert.deepEqual(C.parse(C.csv(formulas,{spreadsheetSafe:true})).rows,[["'=1+1"],['-2'],["'@texto"]]);
console.log('15 controles adicionales correctos');
assert.deepEqual(C.histogram([['0'],['1'],['2'],['3'],['4'],['']],0,2),[
  {from:0,to:2,count:2},{from:2,to:4,count:3}
]);
assert.deepEqual(C.histogram([['2'],['2']],0,10),[{from:2,to:2,count:2}]);
assert.throws(()=>C.histogram([['N/D']],0,5));
console.log('3 controles de histograma correctos');
