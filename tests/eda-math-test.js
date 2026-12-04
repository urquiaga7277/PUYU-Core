'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), {spawnSync}=require('node:child_process'), M=require('../eda-math');
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<=1e-11,actual+' != '+expected);
const data=[0,1,2,2,13], paired=[[1,1],[1,2],[2,2],[3,3]];
const reference=spawnSync('python',['-B','-c',[
'import json,statistics as s',
'x=[0,1,2,2,13]',
'print(json.dumps([sum(x),s.mean(x),s.median(x),s.variance(x),s.pvariance(x),s.stdev(x),s.pstdev(x),s.correlation([1,1,2,3],[1,2,2,3]),*s.quantiles(x,n=4,method="inclusive")]))'
].join('\n')],{encoding:'utf8'});
assert.equal(reference.status,0,reference.stderr);
const d=M.describe(data);
[d.sum,d.mean,d.median,d.sample,d.population,d.sd,d.populationSD,M.correlation(paired,'Pearson'),d.q1,d.median,d.q3].forEach((v,i)=>close(v,JSON.parse(reference.stdout)[i]));
close(M.correlation(paired,'Spearman'),5/6);
close(M.correlation(paired,'Kendall tau-b'),.8);
assert.equal(M.correlation([[1,1],[1,2]],'Pearson'),null);
assert.equal(M.correlation([[1,1]],'Kendall tau-b'),null);
assert.equal(M.describe([1]).sample,null);
assert.equal(M.describe([2,2]).skew,null);
assert.equal(M.describe([]),null);
assert.equal(M.outliers([3,3,3],'MAD',3.5),null);
assert.equal(M.outliers([3,3,3],'Z-score',3),null);
assert.deepEqual(M.outliers([0,1,2,3,100],'IQR',1.5),[-2,6]);
assert.ok(M.outliers([0,1,2,3,100],'MAD',3.5)[1]<100);
assert.ok(M.outliers([0,1,2,3,100],'Z-score',1.5)[1]<100);
assert.deepEqual(M.duplicates([[1,2],[1,3],[1,2]],[0,1]),[[0,2]]);
assert.deepEqual(M.duplicates([[1,2],[1,3],[1,2]],[0]),[[0,1,2]]);
assert.equal(M.instant('29/02/2024 01:02',-300),Date.UTC(2024,1,29,6,2));
assert.equal(M.instant('29/02/2023'),null);
assert.equal(M.instant('2024-11-31'),null);
const meta={type:'Continua',codes:['S/D'],decimal:'.'};
assert.deepEqual(['0','S/D','',null,'error','-9999'].map(v=>M.cell(v,meta).slice(0,2)),
  [['Válido',0],['Código',null],['Vacío',null],['Nulo',null],['Inválido',null],['Válido',-9999]]);
assert.equal(M.detect([['0'],['1'],['S/D']],0),'Discreta');
assert.equal(M.detect([['Bajo'],['Alto']],0),'Nominal');
assert.deepEqual(M.freq(['Bajo','Alto','Bajo']),[['Bajo',2],['Alto',1]]);
if(process.argv[2]){
 const Papa=require('../third_party/papaparse/papaparse.min.js');
 const rows=Papa.parse(fs.readFileSync(process.argv[2],'utf8'),{delimiter:';',skipEmptyLines:true}).data.slice(1);
 const humidity=rows.map(r=>M.cell(r[6],meta));
 assert.ok(humidity.some(([k])=>k==='Válido'));
 assert.ok(rows.some(r=>M.cell(r[4],meta)[0]==='Código'));
 assert.ok(rows.some(r=>M.cell(r[7],meta)[1]===0));
 console.log('Cochamarca real:',rows.length,'filas');
}
for(const n of [1000,10000,100000]){
 const x=Array.from({length:n},(_,i)=>i%131),t=performance.now();
 M.describe(x);M.correlation(x.map((v,i)=>[v,i]),'Pearson');
 console.log(n,'filas · descriptivos + Pearson ·',Math.round(performance.now()-t),'ms');
}
console.log('Validación matemática correcta');


