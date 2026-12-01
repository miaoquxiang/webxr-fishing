/** Original articulated fish. +Z forward; no external geometry or textures. */
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { mat,mesh,ball,line,batch } from './build-art-sample.mjs';

const skin=mat('#ffffff',.4);skin.vertexColors=true;
const eye=mat('#102b37',.18),rim=mat('#dbe3cd',.43),glint=mat('#fff6e1',.12),seam=mat('#24404a',.8);
function bone(name,parent,position=[0,0,0]) {const b=new T.Bone();b.name=name;b.position.fromArray(position);parent.add(b);return b;}
function closedSurface(name,point,color,nu=64,nv=32) {
  const positions=[],colors=[],index=[],count=(nu+1)*(nv+1);
  for(let layer=0;layer<2;layer++)for(let u=0;u<=nu;u++)for(let v=0;v<=nv;v++) {
    const s=u/nu,t=v/nv,p=point(s,t,layer);positions.push(...p);const c=color(s,t,layer);colors.push(c.r,c.g,c.b);
  }
  for(let layer=0;layer<2;layer++)for(let u=0;u<nu;u++)for(let v=0;v<nv;v++) {
    const a=layer*count+u*(nv+1)+v,b=a+nv+1;
    if(layer===0)index.push(a,b,a+1,b,b+1,a+1);else index.push(a,a+1,b,b,a+1,b+1);
  }
  for(let u=0;u<nu;u++)for(const v of [0,nv]){const a=u*(nv+1)+v,b=a+nv+1;index.push(a,a+count,b,b,a+count,b+count);}
  for(let v=0;v<nv;v++)for(const u of [0,nu]){const a=u*(nv+1)+v;index.push(a,a+1,a+count,a+1,a+count+1,a+count);}
  const g=new T.BufferGeometry();g.name=name;g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(index);g.computeVertexNormals();
  // A closed fan has coincident edge vertices. Its limiting surface normal remains defined.
  const normals=g.attributes.normal;
  for(let layer=0;layer<2;layer++)for(let u=0;u<=nu;u++)for(let v=0;v<=nv;v++) {
    const i=layer*count+u*(nv+1)+v;if(new T.Vector3().fromBufferAttribute(normals,i).lengthSq()>.000001)continue;
    const s=T.MathUtils.clamp(u/nu,.002,.998),t=T.MathUtils.clamp(v/nv,.002,.998),e=.001;
    const du=new T.Vector3(...point(s+e,t,layer)).sub(new T.Vector3(...point(s-e,t,layer)));
    const dv=new T.Vector3(...point(s,t+e,layer)).sub(new T.Vector3(...point(s,t-e,layer)));
    const n=du.cross(dv).normalize().multiplyScalar(layer?-1:1);normals.setXYZ(i,n.x,n.y,n.z);
  }
  return g;
}
function weights(geometry,select) {
  const indices=[],values=[],p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const choices=select(p.getX(i),p.getY(i),p.getZ(i));
    indices.push(...choices.map(c=>c[0]),...Array(4-choices.length).fill(0));values.push(...choices.map(c=>c[1]),...Array(4-choices.length).fill(0));
  }
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(values,4));
}
function skinned(root,name,geometry,skeleton) {const m=new T.SkinnedMesh(geometry,skin);m.name=name;root.add(m);m.bind(skeleton);return m;}
function track(b,axis,amplitude,phase=0,period=1.6) {
  const values=[],times=[];
  for(let i=0;i<=16;i++){times.push(i/16*period);values.push(...new T.Quaternion().setFromAxisAngle(new T.Vector3(...axis),Math.sin(i/16*Math.PI*2+phase)*amplitude).toArray());}
  return new T.QuaternionKeyframeTrack(`${b.name}.quaternion`,times,values);
}
function face(details,x,y,z,size) {
  for(const side of [-1,1]) {
    const anchor=new T.Group();anchor.position.set(side*x,y,z);anchor.rotation.y=side*.68;details.add(anchor);
    ball(anchor,'eye_rim',rim,[0,0,0],[size*1.1,size*1.16,size*.31]);
    ball(anchor,'eye',eye,[0,0,size*.22],[size*.83,size,size*.28]);
    ball(anchor,'eye_light',glint,[-size*.25,size*.30,size*.48],[size*.23,size*.25,size*.10]);
  }
}
function shark() {
  const root=new T.Group();root.name='shark_refined';
  const rig=bone('body_root',root),sway=bone('body_sway',rig,[0,0,-.10]),tail=bone('tail',sway,[0,0,-.50]),tip=bone('tail_tip',tail,[0,0,-.36]);
  const left=bone('fin_left',rig,[-.265,-.065,.19]),right=bone('fin_right',rig,[.265,-.065,.19]);
  root.updateMatrixWorld(true);const skeleton=new T.Skeleton([rig,sway,tail,tip,left,right]);
  const shape=new T.CatmullRomCurve3([[-1.07,.035,.050],[-.83,.09,.115],[-.6,.16,.19],[-.3,.25,.25],[0,.31,.285],[.35,.30,.26],[.65,.235,.20],[.85,.13,.12],[.97,0,0]].map(p=>new T.Vector3(...p)),false,'centripetal');
  const sections=Array.from({length:97},(_,i)=>shape.getPoint(i/96));
  function radii(z) {
    for(let i=1;i<sections.length;i++)if(sections[i].x>=z){const a=sections[i-1],b=sections[i],t=(z-a.x)/(b.x-a.x);return [T.MathUtils.lerp(a.y,b.y,t),T.MathUtils.lerp(a.z,b.z,t)];}
    return [0,0];
  }
  const positions=[],colors=[],index=[],n=48;
  for(const s of sections)for(let i=0;i<=n;i++) {
    const a=i/n*Math.PI*2,y=Math.sin(a);positions.push(s.y*Math.cos(a),s.z*y-.025,s.x);
    const c=new T.Color('#e4e5cd').lerp(new T.Color('#477c91'),T.MathUtils.smoothstep(y,-.30,.40));colors.push(c.r,c.g,c.b);
  }
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;index.push(a,a+1,b,a+1,b+1,b);}
  const cap=positions.length/3;positions.push(0,-.025,-1.07);const capColor=new T.Color('#789da8');colors.push(capColor.r,capColor.g,capColor.b);for(let i=0;i<n;i++)index.push(cap,i+1,i);
  const body=new T.BufferGeometry();body.setAttribute('position',new T.Float32BufferAttribute(positions,3));body.setAttribute('color',new T.Float32BufferAttribute(colors,3));body.setIndex(index);body.computeVertexNormals();
  const bn=body.attributes.normal;for(let i=0;i<bn.count;i++)if(new T.Vector3().fromBufferAttribute(bn,i).lengthSq()<.000001)bn.setXYZ(i,0,0,1);
  const spineWeights=(_x,_y,z)=>z>=-.1?[[0,1]]:z>=-.6?[[0,1-T.MathUtils.smoothstep(-z,.10,.60)],[1,T.MathUtils.smoothstep(-z,.10,.60)]]:z>=-.96?[[1,1-T.MathUtils.smoothstep(-z,.60,.96)],[2,T.MathUtils.smoothstep(-z,.60,.96)]]:[[2,.35],[3,.65]];
  weights(body,spineWeights);skinned(root,'streamlined_body',body,skeleton);
  const finColor=(s,t,l)=>new T.Color(l?'#d3ddcb':'#5f95a6').lerp(new T.Color('#244d61'),T.MathUtils.smoothstep(s,.82,1)*.62);
  const dorsal=closedSurface('swept_dorsal',(s,t,l)=>{
    const z=-.48+t*.88,base=radii(z)[1]-.04,crest=Math.sin(Math.PI*t)*(.24+.15*t);
    return [(l?-1:1)*.010*Math.sin(Math.PI*s)*Math.sin(Math.PI*t),base+s*crest,z-s*.07];
  },(s,t)=>finColor(s,t,0),20,28);weights(dorsal,spineWeights);skinned(root,'dorsal_fin',dorsal,skeleton);
  for(const [side,boneIndex] of [[-1,4],[1,5]]) {
    const pectoral=closedSurface('pectoral',(s,t,l)=>[side*(.25+s*.43),-.06-.025*s+(.055+(l?-1:1)*.010)*Math.sin(Math.PI*t)*Math.sin(Math.PI*s),.19-s*.27+(t-.5)*.38*Math.pow(Math.sin(Math.PI*s),.7)],finColor,22,24);
    if(side>0){const index=pectoral.index.array;for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];const normals=pectoral.attributes.normal;for(let i=0;i<normals.count;i++)normals.setXYZ(i,-normals.getX(i),-normals.getY(i),-normals.getZ(i));}
    weights(pectoral,()=>[[boneIndex,1]]);skinned(root,side<0?'left_pectoral':'right_pectoral',pectoral,skeleton);
  }
  const caudal=closedSurface('asymmetric_caudal',(s,t,l)=>[(l?-1:1)*.008*Math.sin(Math.PI*t)*(1-s),-.025+(t-.42)*(.10+.63*s),-1.02-s*(.14+.26*Math.pow(Math.abs(t-.42)/.58,.8))],(s,t)=>finColor(s,t,0),20,28);
  weights(caudal,(_x,_y,z)=>{const w=T.MathUtils.smoothstep(-z,1.02,1.20);return [[2,.35*(1-w)],[3,.65+.35*w]];});skinned(root,'caudal_fin',caudal,skeleton);
  const details=new T.Group();root.add(details);face(details,.195,.075,.65,.047);
  line(details,'ventral_mouth',[[-.12,-.11,.76],[-.065,-.145,.84],[0,-.14,.86],[.065,-.145,.84],[.12,-.11,.76]],.005,seam);
  for(const side of [-1,1])for(let i=0;i<3;i++) {
    const z=.43-i*.09;
    line(details,`gill_${side}_${i}`,Array.from({length:8},(_,j)=>{const a=.10-j/7*.67,zz=z-.025*j/7,[rx,ry]=radii(zz);return [side*(rx+.002)*Math.cos(a),ry*Math.sin(a)-.025,zz];}),.0035,seam);
  }
  batch(details);
  return {root,clip:new T.AnimationClip('Swimming_Normal',1.6,[track(sway,[0,1,0],.035),track(tail,[0,1,0],.14,-.35),track(tip,[0,1,0],.24,-.8),track(left,[0,0,1],.055,.3),track(right,[0,0,1],-.055,.3)]),joints:['body_sway','tail','tail_tip','fin_left','fin_right']};
}
function swordfish() {
  const root=new T.Group();root.name='swordfish_refined';
  const rig=bone('body_root',root),sway=bone('body_sway',rig,[0,0,-.10]),tail=bone('tail',sway,[0,0,-.48]),tip=bone('tail_tip',tail,[0,0,-.32]),left=bone('fin_left',rig,[-.19,-.06,.17]),right=bone('fin_right',rig,[.19,-.06,.17]);
  root.updateMatrixWorld(true);const skeleton=new T.Skeleton([rig,sway,tail,tip,left,right]);
  const profile=new T.CatmullRomCurve3([[-.98,.025,.035],[-.77,.055,.075],[-.50,.135,.15],[-.2,.20,.215],[.12,.235,.24],[.40,.20,.205],[.64,.125,.13],[.78,.055,.054],[.90,.031,.023],[1.20,.017,.014],[1.51,0,0]].map(p=>new T.Vector3(...p)),false,'centripetal');
  const sections=Array.from({length:145},(_,i)=>profile.getPoint(i/144));
  function radii(z){for(let i=1;i<sections.length;i++)if(sections[i].x>=z){const a=sections[i-1],b=sections[i],t=(z-a.x)/(b.x-a.x);return [T.MathUtils.lerp(a.y,b.y,t),T.MathUtils.lerp(a.z,b.z,t)];}return [0,0];}
  const positions=[],colors=[],index=[],rings=56;
  for(const s of sections)for(let i=0;i<=rings;i++){const a=i/rings*Math.PI*2,y=Math.sin(a),c=new T.Color('#d7e5d3').lerp(new T.Color('#377fa7'),T.MathUtils.smoothstep(y,-.25,.55));positions.push(s.y*Math.cos(a),s.z*y-.02,s.x);colors.push(c.r,c.g,c.b);}
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<rings;i++){const a=j*(rings+1)+i,b=a+rings+1;index.push(a,a+1,b,a+1,b+1,b);}
  const cap=positions.length/3;positions.push(0,-.02,-.98);const c=new T.Color('#6e9eae');colors.push(c.r,c.g,c.b);for(let i=0;i<rings;i++)index.push(cap,i+1,i);
  const body=new T.BufferGeometry();body.setAttribute('position',new T.Float32BufferAttribute(positions,3));body.setAttribute('color',new T.Float32BufferAttribute(colors,3));body.setIndex(index);body.computeVertexNormals();
  const normals=body.attributes.normal;for(let i=0;i<normals.count;i++)if(new T.Vector3().fromBufferAttribute(normals,i).lengthSq()<.000001)normals.setXYZ(i,0,0,1);
  const spine=(_x,_y,z)=>{const a=T.MathUtils.smoothstep(-z,.10,.58),b=T.MathUtils.smoothstep(-z,.58,.90);return z>=-.58?[[0,1-a],[1,a]]:[[1,1-b],[2,b]];};
  weights(body,spine);skinned(root,'integrated_bill_head_body',body,skeleton);
  const crest=t=>Math.pow(Math.sin(Math.PI*t),.7)*(.22+.20*Math.sin(Math.PI*t));
  const sail=closedSurface('curved_sail',(s,t,l)=>{const z=-.68+t*1.15;return [(l?-1:1)*.008*Math.sin(Math.PI*s)*Math.sin(Math.PI*t),radii(z)[1]-.025+s*crest(t),z-s*.07*Math.sin(Math.PI*t)];},(s,t)=>new T.Color('#1e5184').lerp(new T.Color('#367faf'),.22*Math.sin(t*18)**2).lerp(new T.Color('#d8b05b'),T.MathUtils.smoothstep(s,.92,1)*.85),24,64);weights(sail,spine);skinned(root,'sail',sail,skeleton);
  const trimPath=new T.CatmullRomCurve3(Array.from({length:65},(_,i)=>{const t=i/64,z=-.68+t*1.15;return new T.Vector3(0,radii(z)[1]-.022+crest(t),z-.07*Math.sin(Math.PI*t));}));
  const trim=new T.TubeGeometry(trimPath,128,.0045,6,false),gold=new T.Color('#dfb557');trim.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:trim.attributes.position.count},()=>[gold.r,gold.g,gold.b]).flat(),3));weights(trim,spine);skinned(root,'sail_edge',trim,skeleton);
  const finColor=(s,t)=>new T.Color('#5393af').lerp(new T.Color('#193f69'),s*.5+.08*Math.sin(t*24)**2);
  for(const [side,b] of [[-1,4],[1,5]]){const g=closedSurface('swept_pectoral',(s,t,l)=>[side*(.19+s*.40),-.06-.035*s+(.025+(l?-1:1)*.007)*Math.sin(Math.PI*s)*Math.sin(Math.PI*t),.17-s*.30+(t-.5)*.29*Math.pow(Math.sin(Math.PI*s),.75)],finColor,24,30);
    if(side>0){const ix=g.index.array;for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];const n=g.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));}
    weights(g,()=>[[b,1]]);skinned(root,side<0?'left_pectoral':'right_pectoral',g,skeleton);
  }
  const caudal=closedSurface('crescent_tail',(s,t,l)=>[(l?-1:1)*.008*Math.sin(Math.PI*t)*(1-s*.75),-.02+(t-.5)*(.075+.64*s),-.94-s*(.17+.23*Math.pow(Math.abs(t-.5)*2,1.2))],finColor,28,40);weights(caudal,(_x,_y,z)=>{const w=T.MathUtils.smoothstep(-z,.94,1.22);return [[2,1-w],[3,w]];});skinned(root,'tail_crescent',caudal,skeleton);
  const details=new T.Group();root.add(details);face(details,.136,.062,.53,.039);
  for(const side of [-1,1]){line(details,`mouth_${side}`,[[side*.046,-.048,.78],[side*.080,-.071,.71],[side*.115,-.078,.62]],.003,seam);line(details,`gill_${side}`,Array.from({length:12},(_,i)=>{const a=.4-i/11*.8,z=.30-.03*Math.sin(i/11*Math.PI),[x,y]=radii(z);return [side*(x+.002)*Math.cos(a),y*Math.sin(a)-.02,z];}),.0035,seam);}batch(details);
  return {root,clip:new T.AnimationClip('Swimming_Normal',1.6,[track(sway,[0,1,0],.035),track(tail,[0,1,0],.18,-.4),track(tip,[0,1,0],.23,-.9),track(left,[0,0,1],-.07,.2),track(right,[0,0,1],.07,.2)]),joints:['body_sway','tail','tail_tip','fin_left','fin_right']};
}
function manta() {
  const root=new T.Group();root.name='manta_refined';
  const rig=bone('body_root',root),left=bone('fin_left',rig,[-.20,0,-.10]),leftTip=bone('wingtip_left',left,[-.62,0,-.12]),right=bone('fin_right',rig,[.20,0,-.10]),rightTip=bone('wingtip_right',right,[.62,0,-.12]),tail=bone('tail',rig,[0,-.015,-.53]),tailTip=bone('tail_tip',tail,[0,0,-.58]);
  root.updateMatrixWorld(true);const skeleton=new T.Skeleton([rig,left,leftTip,right,rightTip,tail,tailTip]);
  const bodyPoint=(u,t,layer)=>{
    const x=(u-.5)*2.6,s=Math.abs(x)/1.3,chord=1.17*Math.pow(Math.max(0,1-Math.pow(s,1.1)),.62),lead=.58-.58*Math.pow(s,1.35),body=Math.exp(-((x/.27)**2)),envelope=Math.pow(Math.sin(Math.PI*t),.7);
    const mid=.012+.06*Math.sin(Math.PI*s)*Math.sin(Math.PI*t),thickness=(layer?-.075:.12)*body*envelope+(layer?-1:1)*.009*(1-s)*envelope;
    return [x,mid+thickness,lead-t*chord];
  };
  const surface=closedSurface('integrated_body_and_wings',bodyPoint,(u,t,layer)=>{
    const s=Math.abs(u-.5)*2,base=new T.Color(layer?'#e5e5cc':'#20558d');
    if(layer)return base.lerp(new T.Color('#acc8bd'),s*.3);
    base.lerp(new T.Color('#143863'),T.MathUtils.smoothstep(s,.2,1)*.45);
    return base;
  },96,48);
  const wingWeights=(x)=>{
    const s=Math.abs(x),inner=x<0?1:3,outer=x<0?2:4;
    if(s<.70){const w=T.MathUtils.smoothstep(s,.18,.70);return [[0,1-w],[inner,w]];}
    const w=T.MathUtils.smoothstep(s,.70,1.26);return [[inner,1-w],[outer,w]];
  };
  weights(surface,wingWeights);skinned(root,'body_and_wings',surface,skeleton);
  // Fine surface inlays follow the same skin instead of aliasing across a coarse vertex-color grid.
  function inlay(name,curve,width) {
    const positions=[],colors=[],indices=[],limitingNormals=[],gold=new T.Color('#d8ac4c'),n=180;
    const center=q=>{const [u,t]=curve(T.MathUtils.clamp(q,0,1));return new T.Vector3(...bodyPoint(u,t,0));};
    for(let i=0;i<=n;i++) {
      const q=i/n,[u,t]=curve(q),e=.0001,p=center(q),du=new T.Vector3(...bodyPoint(u+e,t,0)).sub(new T.Vector3(...bodyPoint(u-e,t,0))),dv=new T.Vector3(...bodyPoint(u,t+e,0)).sub(new T.Vector3(...bodyPoint(u,t-e,0))),normal=du.cross(dv).normalize();
      const tangent=center(q+e).sub(center(q-e)).normalize(),across=normal.clone().cross(tangent).normalize(),w=width*Math.pow(Math.sin(Math.PI*q),.35);
      for(const sign of [-1,1]) {const v=p.clone().addScaledVector(normal,.002).addScaledVector(across,w*sign);positions.push(v.x,v.y,v.z);colors.push(gold.r,gold.g,gold.b);limitingNormals.push(normal.clone());}
      if(i<n){const a=i*2,b=a+2;indices.push(a,b,a+1,b,b+1,a+1);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();const normals=g.attributes.normal;for(let i=0;i<normals.count;i++)if(new T.Vector3().fromBufferAttribute(normals,i).lengthSq()<.000001)normals.setXYZ(i,...limitingNormals[i].toArray());weights(g,wingWeights);skinned(root,name,g,skeleton);
  }
  for(const side of [-1,1]) {
    inlay(`leading_inlay_${side}`,q=>{const s=.20+q*.77;return [.5+side*s*.5,.085];},.011);
    inlay(`spiral_inlay_${side}`,q=>{const a=q*Math.PI*3.0,r=1-q,s=.55+.14*r*Math.cos(a);return [.5+side*s*.5,.44+.19*r*Math.sin(a)];},.0085);
  }
  const tailPath=new T.CatmullRomCurve3([[0,-.015,-.53],[.01,-.025,-.85],[.045,-.015,-1.32],[.09,.015,-1.83]].map(p=>new T.Vector3(...p)));
  const tailGeometry=new T.TubeGeometry(tailPath,40,.012,7,false),tp=tailGeometry.attributes.position,tc=[];
  // Taper the existing radial offsets along the authored curve before skinning.
  for(let j=0;j<=40;j++){const p=tailPath.getPointAt(j/40),factor=1-j/40*.8;for(let i=0;i<=7;i++){const k=j*8+i,v=new T.Vector3().fromBufferAttribute(tp,k).sub(p).multiplyScalar(factor).add(p);tp.setXYZ(k,v.x,v.y,v.z);const c=new T.Color('#234f78');tc.push(c.r,c.g,c.b);}}
  tailGeometry.setAttribute('color',new T.Float32BufferAttribute(tc,3));tailGeometry.computeVertexNormals();weights(tailGeometry,(_x,_y,z)=>{const w=T.MathUtils.smoothstep(-z,.80,1.65);return [[5,1-w],[6,w]];});skinned(root,'flexible_tail',tailGeometry,skeleton);
  const details=new T.Group();root.add(details);face(details,.145,.056,.40,.033);
  for(const side of [-1,1])line(details,`cephalic_lobe_${side}`,[[side*.16,.015,.43],[side*.22,.014,.57],[side*.20,.009,.65],[side*.135,-.008,.61]],.024,mat('#28598b',.42));
  line(details,'underside_mouth',[[-.065,-.016,.51],[0,-.025,.55],[.065,-.016,.51]],.004,seam);batch(details);
  return {root,clip:new T.AnimationClip('Swimming_Normal',1.6,[track(left,[0,0,1],-.14),track(right,[0,0,1],.14),track(leftTip,[0,0,1],-.15,-.65),track(rightTip,[0,0,1],.15,-.65),track(tail,[0,1,0],.055,-.3),track(tailTip,[0,1,0],.085,-.8)]),joints:['fin_left','fin_right','wingtip_left','wingtip_right','tail','tail_tip']};
}
/** Longitudinal sections carry the cheek, belly and peduncle in one surface. */
function reefFish(id) {
  const puffer=id==='puffer',blue=id==='blue-tang',yellow=id==='yellow-tang';
  const root=new T.Group();root.name=id.replaceAll('-','_')+'_refined';
  const width=puffer?.47:yellow?.20:blue?.205:.22,height=puffer?.46:yellow?.48:blue?.40:.29;
  const rig=bone('body_root',root),sway=bone('body_sway',rig,[0,0,-.25]),tail=bone('tail',sway,[0,0,-.38]),tip=bone('tail_tip',tail,[0,0,-.20]);
  const left=bone('fin_left',rig,[-width*.88,-.06,.08]),right=bone('fin_right',rig,[width*.88,-.06,.08]);
  root.updateMatrixWorld(true);const skeleton=new T.Skeleton([rig,sway,tail,tip,left,right]);
  const profile=new T.CatmullRomCurve3((puffer?
    [[-.87,.025,.035],[-.69,.09,.12],[-.45,.31,.34],[-.15,width,height],[.15,.45,.44],[.41,.34,.34],[.60,.20,.22],[.72,.08,.10],[.76,0,0]]:
    [[-.87,.025,.035],[-.67,.055,.07],[-.48,.13,height*.62],[-.15,width,height],[.15,width*.98,height*.96],[.40,width*.76,height*.70],[.61,width*.40,height*.32],[.73,.045,.045],[.77,0,0]]).map(p=>new T.Vector3(...p)),false,'centripetal');
  const sections=Array.from({length:121},(_,i)=>profile.getPoint(i/120));
  function radii(z) {for(let i=1;i<sections.length;i++)if(sections[i].x>=z){const a=sections[i-1],b=sections[i],t=(z-a.x)/(b.x-a.x);return [T.MathUtils.lerp(a.y,b.y,t),T.MathUtils.lerp(a.z,b.z,t)];}return [0,0];}
  function paint(y,z) {
    if(puffer)return new T.Color('#f1e5ba').lerp(new T.Color('#4e9ba9'),T.MathUtils.smoothstep(y,-.10,.13));
    if(yellow)return new T.Color('#ffe5a0').lerp(new T.Color('#efb52b'),T.MathUtils.smoothstep(y,-.35,.35));
    if(blue){const ellipse=((z+.08)/.51)**2+((y-.08)/.28)**2;return new T.Color('#188bd1').lerp(new T.Color('#173d75'),1-T.MathUtils.smoothstep(ellipse,.68,1.12));}
    const band=Math.min(Math.abs(z-.40),Math.abs(z+.03),Math.abs(z+.47));return new T.Color('#e5917d').lerp(new T.Color('#4e505c'),1-T.MathUtils.smoothstep(band,.065,.095)).lerp(new T.Color('#f3e6cb'),1-T.MathUtils.smoothstep(band,.035,.055));
  }
  const positions=[],colors=[],index=[],rings=64;
  for(const s of sections)for(let i=0;i<=rings;i++){const a=i/rings*Math.PI*2,y=s.z*Math.sin(a);positions.push(s.y*Math.cos(a),y,s.x);const c=paint(y,s.x);colors.push(c.r,c.g,c.b);}
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<rings;i++){const a=j*(rings+1)+i,b=a+rings+1;index.push(a,a+1,b,a+1,b+1,b);}
  const cap=positions.length/3;positions.push(0,0,-.87);const c=paint(0,-.87);colors.push(c.r,c.g,c.b);for(let i=0;i<rings;i++)index.push(cap,i+1,i);
  const body=new T.BufferGeometry();body.setAttribute('position',new T.Float32BufferAttribute(positions,3));body.setAttribute('color',new T.Float32BufferAttribute(colors,3));body.setIndex(index);body.computeVertexNormals();
  const normals=body.attributes.normal;for(let i=0;i<normals.count;i++)if(new T.Vector3().fromBufferAttribute(normals,i).lengthSq()<.000001)normals.setXYZ(i,0,0,1);
  const spineWeights=(_x,_y,z)=>{const a=T.MathUtils.smoothstep(-z,.25,.63),b=T.MathUtils.smoothstep(-z,.63,.88);return z>=-.63?[[0,1-a],[1,a]]:[[1,1-b],[2,b]];};
  weights(body,spineWeights);skinned(root,'continuous_cheek_body_peduncle',body,skeleton);
  const finBase=puffer?'#e1bf6a':yellow?'#f7d264':blue?'#ffd156':'#d88879';
  function finPaint(s,t){const edge=T.MathUtils.smoothstep(s,.82,1),rib=Math.pow(.5+.5*Math.cos(t*Math.PI*24),12)*.16*s;return new T.Color(finBase).lerp(new T.Color(puffer?'#b48f44':blue?'#a98327':'#a96d4d'),edge*.35+rib);}
  for(const [side,b] of [[-1,4],[1,5]]) {
    const fin=closedSurface('rounded_pectoral',(s,t,l)=>[side*(width*.88+s*(puffer?.19:.23)),-.06-s*.08+(l?-1:1)*.007*Math.sin(Math.PI*s)*Math.sin(Math.PI*t),.08-s*.13+(t-.5)*(puffer?.22:.31)*Math.pow(Math.sin(Math.PI*s),.7)],finPaint,24,32);
    if(side>0){const ix=fin.index.array;for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];const n=fin.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));}
    weights(fin,()=>[[b,1]]);skinned(root,side<0?'left_short_fin':'right_short_fin',fin,skeleton);
  }
  for(const sign of [1,-1]) {
    const start=puffer?-.70:-.63,span=puffer?.41:1.13;
    const g=closedSurface(sign>0?'dorsal_membrane':'anal_membrane',(s,t,l)=>{
      const z=start+t*span,ry=radii(z)[1],envelope=Math.pow(Math.sin(Math.PI*t),.8);
      const crest=puffer?.12:yellow?.18:blue?.12:.10+.18*Math.exp(-(((t-.36)/.13)**2))+.08*Math.exp(-(((t-.72)/.14)**2));
      return [(l?-1:1)*.007*Math.sin(Math.PI*s)*envelope,sign*(ry*.96+s*crest*envelope*(sign<0?.70:1)),z-s*.055*envelope];
    },(s,t)=>blue?new T.Color('#287db8').lerp(new T.Color('#15365d'),s*.7):finPaint(s,t),20,64);
    if(sign<0){const ix=g.index.array;for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];const n=g.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));}
    weights(g,spineWeights);skinned(root,sign>0?'dorsal':'anal',g,skeleton);
  }
  const caudal=closedSurface('soft_forked_tail',(s,t,l)=>[(l?-1:1)*.009*Math.sin(Math.PI*t)*(1-s*.8),(t-.5)*(.065+(puffer?.36:.63)*s),-.83-s*(puffer?.27+.04*Math.sin(Math.PI*t):.20+.18*Math.pow(Math.abs(t-.5)*2,1.2))],finPaint,28,40);
  weights(caudal,(_x,_y,z)=>{const w=T.MathUtils.smoothstep(-z,.83,1.12);return [[2,1-w],[3,w]];});skinned(root,'caudal',caudal,skeleton);
  const details=new T.Group();root.add(details);
  const ez=puffer?.46:.44,ey=puffer?.17:height*.32,[rx,ry]=radii(ez),ex=rx*Math.sqrt(1-(ey/ry)**2),size=puffer?.062:.047;
  for(const side of [-1,1]) {
    const anchor=new T.Group();anchor.position.set(side*ex,ey,ez);anchor.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(side*.86,.16,.48).normalize());details.add(anchor);
    ball(anchor,'fitted_eye_rim',rim,[0,0,0],[size*1.15,size*1.17,size*.20]);ball(anchor,'fitted_eye',eye,[0,0,size*.12],[size*.85,size,size*.20]);ball(anchor,'eye_glint',glint,[-size*.22,size*.28,size*.30],[size*.20,size*.20,size*.07]);
    if(!puffer)line(details,`gill_${side}`,Array.from({length:14},(_,i)=>{const a=.42-i/13*.85,z=.28-.035*Math.sin(i/13*Math.PI),[x,y]=radii(z);return [side*(x+.002)*Math.cos(a),y*Math.sin(a),z];}),.0035,mat(yellow?'#c49332':blue?'#124d85':'#ab6c63',.7));
  }
  line(details,'small_beak_seam',[[-.032,-.018,.742],[0,-.028,.771],[.032,-.018,.742]],puffer?.005:.0035,seam);
  if(puffer) {
    ball(details,'upper_beak',mat('#e9dcaf',.55),[0,-.003,.758],[.033,.018,.014]);
    // Golden-angle placement varies size and leaves the eyes, cheeks and belly clear.
    for(let i=0;i<92;i++) {
      const z=-.47+(i+.5)/92*.89,[x,y]=radii(z),a=i*2.399963,yunit=Math.sin(a);
      if(yunit<-.15)continue;
      const p=new T.Vector3(x*Math.cos(a),y*yunit,z),normal=new T.Vector3(Math.cos(a)/x,yunit/y,(z+.04)*1.2).normalize();
      const length=.022+.018*(.5+.5*Math.sin(i*4.1)),g=new T.ConeGeometry(.011+.003*(i%3),length,7,1);g.translate(0,length*.46,0);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),normal));g.translate(...p.toArray());
      const col=new T.Color(i%3?'#d2c78d':'#83ac9e');g.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:g.attributes.position.count},()=>[col.r,col.g,col.b]).flat(),3));weights(g,spineWeights);skinned(root,`short_spine_${i}`,g,skeleton);
    }
  }
  batch(details);
  return {root,clip:new T.AnimationClip('Swimming_Normal',1.6,[track(sway,[0,1,0],puffer?.025:.055),track(tail,[0,1,0],puffer?.12:.18,-.4),track(tip,[0,1,0],.19,-.9),track(left,[0,0,1],-.20,.2),track(right,[0,0,1],.20,.2)]),joints:['body_sway','tail','tail_tip','fin_left','fin_right']};
}
await mkdir('public/models/art-v3',{recursive:true});const manifest=[];
for(const [id,build] of [['shark',shark],['manta',manta],...['puffer','blue-tang','yellow-tang','cardinal'].map(id=>[id,()=>reefFish(id)]),['swordfish',swordfish]]) {
  const {root,clip,joints}=build();let triangles=0,skinnedMeshes=0;
  const parts=[];root.traverse(node=>{if(node.isSkinnedMesh)parts.push(node);});
  // One character uses one shared skin. These vertex-painted surfaces intentionally need no UV map.
  for(const part of parts)part.geometry.deleteAttribute('uv');
  const joined=mergeGeometries(parts.map(p=>p.geometry));if(!joined)throw new Error(`${id}: incompatible skin surfaces`);
  const skeleton=parts[0].skeleton;for(const part of parts){root.remove(part);part.geometry.dispose();}
  skinned(root,`${id}_continuous_skin`,joined,skeleton);
  root.traverse(node=>{if(!node.isMesh)return;node.geometry.normalizeNormals();triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;if(node.isSkinnedMesh){skinnedMeshes++;const w=node.geometry.attributes.skinWeight;for(let i=0;i<w.count;i++){const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);if(Math.abs(sum-1)>.00001)throw new Error(`${id}: invalid skin weight ${i}: ${sum}`);}}for(const x of node.geometry.attributes.position.array)if(!Number.isFinite(x))throw new Error(`${id}: nonfinite vertex`);});
  root.userData={author:'RayNeo Fishing project',source:'scripts/build-fish-refined.mjs',forward:'+Z',artVersion:3,animationTracks:clip.tracks.length};root.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(root);const bytes=Buffer.from(await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip]}));const path=`/models/art-v3/${id}.glb`;await writeFile(`public${path}`,bytes);
  manifest.push({id,kind:'fish',path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),triangles,skinnedMeshes,animationTracks:clip.tracks.length,joints,animations:[clip.name],author:'RayNeo Fishing project',source:'scripts/build-fish-refined.mjs',license:'Project original; no external art',bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}});
}
await writeFile('public/models/art-v3/refined-fish.json',JSON.stringify(manifest,null,2)+'\n');
const catalog=JSON.parse(await readFile('public/art-candidates/manifest.json','utf8'));
const updated=catalog.map(item=>manifest.find(refined=>refined.id===item.id)??item);await writeFile('public/art-candidates/manifest.json',JSON.stringify(updated,null,2)+'\n');
console.log(JSON.stringify(manifest,null,2));
