/** Original round-three clownfish: continuous silhouette and painted bands, not nested shells.
 * Local +Z is forward. No external assets. Run from the repository root.
 */
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mkdir,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { mat,mesh,ball,line,batch } from './build-art-sample.mjs';

const root=new T.Group();root.name='clownfish_refined';
const orange=new T.Color('#ed6e12'),light=new T.Color('#ffb83d'),ivory=new T.Color('#fff4dc'),dark=new T.Color('#252d36');
const skin=mat('#ffffff',.43);skin.vertexColors=true;
const curve=new T.CatmullRomCurve3([
  new T.Vector3(-.88,.085,.10),new T.Vector3(-.66,.17,.22),new T.Vector3(-.40,.29,.35),
  new T.Vector3(-.05,.35,.42),new T.Vector3(.28,.34,.39),new T.Vector3(.53,.27,.30),
  new T.Vector3(.70,.16,.18),new T.Vector3(.78,0,0),
],false,'centripetal');
const sections=Array.from({length:97},(_,i)=>curve.getPoint(i/96));
const pos=[],colors=[],indices=[],rings=64;
for(let j=0;j<sections.length;j++) {
  const section=sections[j],z=section.x,rx=section.y,ry=section.z;
  for(let i=0;i<=rings;i++) {
    const a=i/rings*Math.PI*2,s=Math.sin(a),c=Math.cos(a);
    pos.push(rx*c,ry*s-.025*(1-z),z);
    // Smooth color transitions are painted onto the same continuous body surface.
    const distance=Math.min(Math.abs(z-.46),Math.abs(z+.13),Math.abs(z+.67));
    const width=z>.2?.077:z<-.4?.044:.093;
    const band=1-T.MathUtils.smoothstep(distance,width-.008,width+.008);
    const edge=1-T.MathUtils.smoothstep(distance,width+.011,width+.027);
    const color=orange.clone().lerp(light,T.MathUtils.smoothstep(s,-.65,.8)*.55);
    color.lerp(dark,edge).lerp(ivory,band);colors.push(color.r,color.g,color.b);
  }
}
for(let j=0;j<sections.length-1;j++)for(let i=0;i<rings;i++) {
  const a=j*(rings+1)+i,b=a+rings+1;indices.push(a,a+1,b,a+1,b+1,b);
}
const body=new T.BufferGeometry();body.setAttribute('position',new T.Float32BufferAttribute(pos,3));body.setAttribute('color',new T.Float32BufferAttribute(colors,3));body.setIndex(indices);body.computeVertexNormals();
mesh(root,'continuous_body',body,skin);
// All longitude vertices meet at the nose: use its analytic outward pole normal.
const bodyNormals=body.attributes.normal;
for(let i=0;i<bodyNormals.count;i++)if(new T.Vector3().fromBufferAttribute(bodyNormals,i).lengthSq()<.000001)bodyNormals.setXYZ(i,0,0,1);

/** Curved, tapering fin membrane, closed around its edge; color suggests fine fin rays. */
function membrane(parent,name,point) {
  const positions=[],cols=[],index=[],nu=18,nv=24,count=(nu+1)*(nv+1);
  for(let layer=0;layer<2;layer++)for(let u=0;u<=nu;u++)for(let v=0;v<=nv;v++) {
    const s=u/nu,t=v/nv,p=point(s,t),thickness=.008*Math.sin(Math.PI*s)*Math.sin(Math.PI*t);
    positions.push(p[0],p[1],p[2]+(layer?1:-1)*thickness);
    const rim=T.MathUtils.smoothstep(s,.88,.98),ray=Math.pow(.5+.5*Math.cos(t*Math.PI*18),12)*.16*s;
    const color=light.clone().lerp(orange,.35+ray).lerp(dark,rim*.90);
    cols.push(color.r,color.g,color.b);
  }
  for(let layer=0;layer<2;layer++)for(let u=0;u<nu;u++)for(let v=0;v<nv;v++) {
    const a=layer*count+u*(nv+1)+v,b=a+nv+1;
    if(layer)index.push(a,b,a+1,b,b+1,a+1);else index.push(a,a+1,b,b,a+1,b+1);
  }
  for(let u=0;u<nu;u++)for(const v of [0,nv]){const a=u*(nv+1)+v,b=a+nv+1;index.push(a,b,a+count,b,b+count,a+count);}
  for(let v=0;v<nv;v++)for(const u of [0,nu]){const a=u*(nv+1)+v;index.push(a,a+count,a+1,a+1,a+count,a+count+1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.setIndex(index);g.computeVertexNormals();
  // Collapsed fan roots have an analytic limiting normal even where a triangle has zero area.
  const normals=g.attributes.normal;
  for(let layer=0;layer<2;layer++)for(let u=0;u<=nu;u++)for(let v=0;v<=nv;v++) {
    const i=layer*count+u*(nv+1)+v;if(new T.Vector3().fromBufferAttribute(normals,i).lengthSq()>.000001)continue;
    const s=T.MathUtils.clamp(u/nu,.002,.998),t=T.MathUtils.clamp(v/nv,.002,.998),e=.001;
    const du=new T.Vector3(...point(s+e,t)).sub(new T.Vector3(...point(s-e,t)));
    const dv=new T.Vector3(...point(s,t+e)).sub(new T.Vector3(...point(s,t-e)));
    const normal=du.cross(dv).normalize().multiplyScalar(layer?-1:1);normals.setXYZ(i,normal.x,normal.y,normal.z);
  }
  const m=skin.clone();m.side=T.DoubleSide;return mesh(parent,name,g,m);
}
// Dorsal blends into the back along a long root rather than sitting on a pedestal.
membrane(root,'dorsal_membrane',(s,t)=>{
  const z=-.62+t*1.14,ry=.40*Math.sqrt(Math.max(0,1-(z/.82)**2));
  return [.006*Math.sin(t*Math.PI*3)*s,ry-.035+(.10+.085*Math.sin(t*Math.PI))*s*Math.sin(t*Math.PI),z];
});
membrane(root,'anal_membrane',(s,t)=>[0,-.26-.14*s*Math.sin(t*Math.PI),-.55+t*.51]);
for(const side of [-1,1]) {
  const joint=new T.Group();joint.name=side<0?'fin_left':'fin_right';joint.position.set(side*.28,-.055,.22);root.add(joint);
  membrane(joint,'pectoral_membrane',(s,t)=>[side*(s*(.20+.035*Math.sin(t*Math.PI))),-.02-s*.08+Math.sin(t*Math.PI)*s*.11,-s*.17+(t-.5)*s*.30]);
}
const tail=new T.Group();tail.name='tail';tail.position.set(0,-.047,-.84);root.add(tail);
membrane(tail,'caudal_membrane',(s,t)=>[.012*Math.sin(t*Math.PI)*s,(t-.5)*(.17+.39*s),-.02-s*(.30+.035*Math.sin(t*Math.PI))]);
// Smaller eyes follow the head surface; no separate spherical muzzle or cheek attachments.
const eyeWhite=mat('#fff2cf',.42),pupil=mat('#152a31',.20),spark=mat('#ffffff',.12);
for(const side of [-1,1]) {
  const eye=new T.Group();eye.position.set(side*.205,.115,.57);eye.rotation.y=side*.63;root.add(eye);
  ball(eye,'eye_rim',eyeWhite,[0,0,0],[.089,.101,.030]);
  ball(eye,'iris',pupil,[0,.003,.022],[.068,.079,.020]);
  ball(eye,'glint',spark,[-.020,.031,.040],[.018,.021,.007]);
}
line(root,'mouth_seam',[[-.055,-.065,.755],[0,-.082,.781],[.055,-.065,.755]],.006,mat('#763e24',.7));
const tracks=[];
for(const name of ['tail','fin_left','fin_right']) {
  const values=[],sign=name==='fin_left'?-1:1,amplitude=name==='tail'?.17:.19;
  for(let i=0;i<=8;i++)values.push(...new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.sin(i/8*Math.PI*2)*amplitude*sign).toArray());
  tracks.push(new T.QuaternionKeyframeTrack(`${name}.quaternion`,Array.from({length:9},(_,i)=>i*.15),values));
}
const clip=new T.AnimationClip('Swimming_Normal',1.2,tracks);batch(root);root.traverse(node=>{if(node.isMesh)node.geometry.normalizeNormals();});root.userData={author:'RayNeo Fishing project',source:'scripts/build-clownfish-refined.mjs',artVersion:3,forward:'+Z'};
const bounds=new T.Box3().setFromObject(root);if(bounds.min.z> -1.1)throw new Error('Expected tail behind body along -Z.');
root.traverse(node=>{if(node.isMesh)for(const value of node.geometry.attributes.position.array)if(!Number.isFinite(value))throw new Error('Nonfinite refined clownfish vertex');});
const bytes=Buffer.from(await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip]}));
await mkdir('public/models/art-v3',{recursive:true});await writeFile('public/models/art-v3/clownfish.glb',bytes);
const manifest={id:'clownfish',path:'/models/art-v3/clownfish.glb',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),author:'RayNeo Fishing project',license:'Project original; no external art',source:'scripts/build-clownfish-refined.mjs',animations:[clip.name],bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}};
await writeFile('public/models/art-v3/manifest.json',JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify(manifest,null,2));
