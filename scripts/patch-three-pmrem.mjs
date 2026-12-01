/** Narrow, version-guarded precision patch for Three 0.184.0's normal-incidence PMREM.
 * Kept outside the game: it changes no warning/error policy or renderer lifecycle.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const originalHemisphere='vec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * V;';
export const stableHemisphere='// Project precision patch: PMREM passes V=(0,0,1), so t1*t1+t2*t2 equals Xi.x.\n\t\t\t\tvec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - Xi.x)) * V;';
export const originalProjectedArea='float s = 0.5 * (1.0 + V.z);\n\t\t\t\tt2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;';
export const stableProjectedArea='// Project precision patch: the guarded PMREM call has V.z=1, hence s=1 and t2 is unchanged.';

export function patchPmrem(source) {
  if((source.match(/importanceSampleGGX_VNDF\(/g)??[]).length!==2 || !source.includes('importanceSampleGGX_VNDF(Xi, vec3(0.0, 0.0, 1.0), roughness)'))
    throw new Error('PMREM sampling call contract changed: expected only tangent V=(0,0,1). Re-audit the precision patch.');
  for(const [original,stable] of [[originalHemisphere,stableHemisphere],[originalProjectedArea,stableProjectedArea]]) {
    if(source.split(stable).length===2&&!source.includes(original))continue;
    if(source.split(original).length!==2)throw new Error('Expected one original PMREM sampling expression. Re-audit the precision patch.');
    source=source.replace(original,stable);
  }
  return source;
}

export async function installPmremPatch() {
  const root=new URL('../',import.meta.url),metadata=JSON.parse(await readFile(new URL('node_modules/three/package.json',root),'utf8'));
  if(metadata.version!=='0.184.0')throw new Error(`PMREM patch expects Three 0.184.0, actual ${metadata.version}.`);
  for(const path of ['src/extras/PMREMGenerator.js','build/three.module.js']) {
    const target=new URL(`node_modules/three/${path}`,root),source=await readFile(target,'utf8'),patched=patchPmrem(source);
    if(source!==patched){await writeFile(target,patched);console.log(`Three 0.184.0 PMREM precision patch applied: ${path}`);}
    else console.log(`Three 0.184.0 PMREM precision patch verified: ${path}`);
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await installPmremPatch();
