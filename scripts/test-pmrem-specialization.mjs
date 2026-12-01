import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { patchPmrem, originalHemisphere, stableHemisphere, originalProjectedArea, stableProjectedArea } from './patch-three-pmrem.mjs';

// The patch must be narrow, idempotent, and reject another view-vector contract.
const installed=await readFile('node_modules/three/src/extras/PMREMGenerator.js','utf8');
const original=installed.replace(stableHemisphere,originalHemisphere).replace(stableProjectedArea,originalProjectedArea);
const patched=patchPmrem(original);
assert.equal(patched,installed);assert.equal(patchPmrem(patched),patched);
assert.throws(()=>patchPmrem(original.replace('importanceSampleGGX_VNDF(Xi, vec3(0.0, 0.0, 1.0), roughness)','importanceSampleGGX_VNDF(Xi, V, roughness)')),/contract changed/);
assert.throws(()=>patchPmrem(original.replace(originalHemisphere,'unexpected expression')),/Re-audit/);

function sample(x,y,roughness,stable,round) {
  const alpha=round(roughness*roughness),r=round(Math.sqrt(x)),phi=round(round(2*Math.PI)*y);
  const t1=round(r*round(Math.cos(phi))),t2=round(r*round(Math.sin(phi)));
  const radicand=stable?round(1-x):round(round(1-round(t1*t1))-round(t2*t2));
  const normal=[round(alpha*t1),round(alpha*t2),round(Math.sqrt(Math.max(0,radicand)))];
  const length=round(Math.sqrt(round(round(normal[0]**2+normal[1]**2)+round(normal[2]**2))));
  return normal.map(component=>round(component/length));
}
function radicalInverse(i) {let value=0,weight=.5;while(i){value+=(i&1)*weight;weight*=.5;i>>>=1;}return value;}
let maxDouble=0,maxFloat=0,cases=0;
for(const roughness of [.001,.01,.1,.25,.5,.9,1]) for(let i=0;i<256;i++) {
  const x=i/256,y=radicalInverse(i);
  for(const [round,precision] of [[v=>v,'double'],[Math.fround,'float']]) {
    const a=sample(x,y,roughness,false,round),b=sample(x,y,roughness,true,round);
    assert.ok(a.concat(b).every(Number.isFinite));
    const error=Math.max(...a.map((v,j)=>Math.abs(v-b[j])));
    if(precision==='double')maxDouble=Math.max(maxDouble,error);else maxFloat=Math.max(maxFloat,error);
  }
  cases++;
}
assert.ok(maxDouble<1e-13,`double error ${maxDouble}`);assert.ok(maxFloat<2e-5,`float error ${maxFloat}`);
console.log(JSON.stringify({cases,maxDouble,maxFloat,patchIdempotent:true,changedContractsRejected:true},null,2));
