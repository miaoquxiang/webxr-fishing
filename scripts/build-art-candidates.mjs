/** Original candidate models; independent of the frozen sample build under validation. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mkdir,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {mat,mesh,ball,line,fin,face,swim,batch,cream,ink,white,gold,rose,navy} from './build-art-sample.mjs';

const sea=mat('#3889cc'),yellow=mat('#ffc73b'),silver=mat('#9ac7d5'),stone=mat('#6f989e',.78);
const moss=mat('#83af7a',.7),leaf=mat('#b8d88c',.6),coralPink=mat('#ed8f9b',.46),lilac=mat('#a48aca',.46);
const paleStone=mat('#a4b6ac',.78),lightStone=mat('#8badb0',.78),sand=mat('#dcc894',.9);
function rounded(parent,name,material,p,size,radius=.035) {return mesh(parent,name,new RoundedBoxGeometry(...size,3,radius),material,p);}
function bead(parent,name,material,p,scale) {return mesh(parent,name,new T.SphereGeometry(1,12,8),material,p,scale);}
function coloredBody(parent,name,scale,palette,position=[0,0,0]) {
  const g=new T.SphereGeometry(1,40,40);g.rotateX(Math.PI/2);const p=g.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){const c=palette(p.getX(i),p.getY(i),p.getZ(i));colors.push(c.r,c.g,c.b);}
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));const material=mat('#ffffff');material.vertexColors=true;
  return mesh(parent,name,g,material,position,scale);
}
function belly(upper,lower) {return (_x,y)=>new T.Color(lower).lerp(new T.Color(upper),T.MathUtils.smoothstep(y,-.38,.25));}
function tail(root,material,z,outline=[ [0,0],[-.30,.29],[-.20,0],[-.34,-.29],[0,-.05] ]) {
  const joint=new T.Group();joint.name='tail';joint.position.z=z;root.add(joint);
  fin(joint,'tail_fan',material,outline,[0,0,0],[0,-Math.PI/2,0]);return joint;
}
function pairedFins(root,material,x,z,y=-.12,length=.32) {
  for(const side of [-1,1]) {
    const joint=fin(root,side<0?'fin_left':'fin_right',material,[[0,0],[side*length,-.13],[side*(length+.02),.12],[0,.16]],[side*x,y,z]);
    joint.rotation.y=side*.25;
  }
}
function fish(id) {const root=new T.Group();root.name=id.replaceAll('-','_')+'_candidate';return root;}
function finishFish(root,period=1.2) {
  const clip=swim(root);for(const track of clip.tracks)track.times=track.times.map(t=>t*period/1.2);clip.duration=period;
  return {root,clip};
}
function blueTang() {
  const root=fish('blue-tang');
  coloredBody(root,'blue_body',[.30,.47,.72],(_x,y,z)=>{
    const ellipse=((z+.13)/.62)**2+((y-.12)/.50)**2;
    return new T.Color('#167cd5').lerp(new T.Color('#153d79'),1-T.MathUtils.smoothstep(ellipse,.75,1.15));
  });
  face(root,.18,.61,.13,.105,.725,.075);
  pairedFins(root,yellow,.26,.02,-.1,.25);
  fin(root,'dorsal',sea,[[-.54,0],[-.25,.20],[.25,.23],[.48,0]],[0,.40,-.02],[0,Math.PI/2,0]);
  tail(root,yellow,-.66);return finishFish(root,1.05);
}
function yellowTang() {
  const root=fish('yellow-tang');
  coloredBody(root,'sun_body',[.27,.55,.68],belly('#f9bd22','#ffeba2'));
  ball(root,'beak',yellow,[0,-.01,.64],[.17,.14,.16]);face(root,.16,.58,.16,.105,.79);
  pairedFins(root,cream,.24,-.02,-.1,.25);
  fin(root,'sail',yellow,[[-.57,0],[-.48,.30],[-.08,.33],[.40,.20],[.50,0]],[0,.40,-.05],[0,Math.PI/2,0]);
  for(const side of [-1,1])line(root,`gill_${side}`,[[side*.23,.17,.27],[side*.26,.02,.30],[side*.23,-.10,.27]],.009,gold);
  tail(root,yellow,-.62);return finishFish(root,1.12);
}
function cardinal() {
  const root=fish('cardinal'),red=mat('#df7867');
  coloredBody(root,'peach_body',[.27,.32,.69],(_x,y,z)=>{
    const band=Math.min(Math.abs(z-.42),Math.abs(z+.04),Math.abs(z+.52));
    return new T.Color(band<.065?'#fff2d6':band<.105?'#5b5060':'#e78771').multiplyScalar(.92+.08*(y+1)/2);
  });
  face(root,.17,.57,.12,.095,.69,.07);pairedFins(root,cream,.23,.0,-.09,.25);
  fin(root,'crown',red,[[-.48,0],[-.33,.39],[-.16,.14],[.03,.33],[.22,.10],[.43,0]],[0,.27,-.10],[0,Math.PI/2,0]);
  tail(root,red,-.62);return finishFish(root,.95);
}
function swordfish() {
  const root=fish('swordfish');
  coloredBody(root,'streamlined_body',[.27,.30,.86],belly('#367fb6','#e5f0dc'),[0,0,-.06]);
  face(root,.17,.65,.12,.095,.795,.075);
  const bill=mesh(root,'rounded_bill',new T.CylinderGeometry(.014,.078,.65,24),sea,[0,-.025,1.06]);bill.rotation.x=Math.PI/2;
  ball(root,'bill_tip',sea,[0,-.025,1.385],[.014,.014,.014]);
  pairedFins(root,sea,.23,-.05,-.12,.39);
  fin(root,'sail',navy,[[-.65,0],[-.40,.40],[-.15,.38],[.48,0]],[0,.23,-.13],[0,Math.PI/2,0]);
  for(const side of [-1,1])line(root,`gold_sail_trim_${side}`,[[side*.045,.40,-.28],[side*.045,.51,-.03],[side*.045,.56,.16],[side*.045,.43,.34]],.010,gold);
  tail(root,sea,-.82,[[0,0],[-.35,.35],[-.19,0],[-.35,-.35],[0,-.04]]);return finishFish(root,1.3);
}
function shark() {
  const root=fish('shark');
  coloredBody(root,'rounded_shark_body',[.38,.34,.89],belly('#659aad','#f3ead3'),[0,0,-.03]);
  ball(root,'muzzle',silver,[0,-.07,.70],[.32,.18,.20]);face(root,.23,.72,.12,.105,.905);
  pairedFins(root,silver,.31,-.06,-.15,.42);
  fin(root,'dorsal',silver,[[-.45,0],[-.20,.43],[.05,.16],[.37,0]],[0,.27,-.16],[0,Math.PI/2,0]);
  for(const side of [-1,1])for(let i=0;i<3;i++)line(root,`gill_${side}_${i}`,[[side*.335,.10,.20-i*.075],[side*.37,-.01,.22-i*.075],[side*.335,-.12,.19-i*.075]],.009,navy);
  ball(root,'tail_peduncle',silver,[0,0,-.79],[.13,.13,.24]);
  tail(root,silver,-.86,[[0,0],[-.32,.43],[-.17,.02],[-.31,-.34],[0,-.04]]);return finishFish(root,1.45);
}

function mound(root,scale=[.72,.13,.48]) {return ball(root,'sand_islet',sand,[0,.05,0],scale);}
function pebbles(root,count=9,span=.55) {
  for(let i=0;i<count;i++) {
    const a=i*2.39996,s=.07+.015*(i%3),p=[Math.cos(a)*span,.08,Math.sin(a)*span*.65];
    const m=mesh(root,`pebble_${i}`,new T.DodecahedronGeometry(1,1),i%3?stone:cream,p,[s,s*.65,s*.8]);m.rotation.y=i;
  }
}
function leaves(root,x,z,height=.55) {
  for(let i=0;i<4;i++) {
    const joint=fin(root,`leaf_${root.children.length}`,i%2?moss:leaf,[[0,0],[-.08,height*.35],[-.04,height*.80],[.02,height],[.07,height*.45],[.03,0]],[x+(i-1.5)*.04,.08,z]);
    joint.rotation.set(.15*(i-1),i*.7,(i-1.5)*.22);
  }
}
function coralTree(root,x,z,height=.65,material=coralPink) {
  const stem=[[x,.08,z],[x+.025,height*.45,z+.015],[x-.015,height,z]];
  line(root,`coral_stem_${root.children.length}`,stem,.035,material);
  for(let i=0;i<4;i++) {
    const side=i%2?-1:1,start=height*(.22+i*.15),h=height*(.56+i*.10),tip=[x+side*(.14+i*.025),h,z+(i-1.5)*.045];
    line(root,`coral_branch_${root.children.length}`,[[x,start,z],[x+side*.11,h*.8,z],tip],.025,material);
    ball(root,'coral_tip',material,tip,[.032,.038,.032]);
    mesh(root,'polyp_rim',new T.TorusGeometry(.019,.006,6,12),cream,[tip[0],tip[1]+.024,tip[2]]).rotation.x=-Math.PI/2;
  }
  ball(root,'coral_top',material,stem[2],[.038,.04,.038]);
}
function rock() {
  const root=new T.Group();root.name='rock_candidate';mound(root,[.62,.10,.43]);
  for(let i=0;i<4;i++) {
    const geometry=i%2?new RoundedBoxGeometry(2,1.8,2,3,.28):new T.DodecahedronGeometry(1,1);
    const m=mesh(root,`boulder_${i}`,geometry,i%2?stone:lightStone,[(i-1.5)*.21,.19+(i%2)*.10,Math.sin(i*2)*.10],[.27,.22+(i%2)*.08,.25]);m.rotation.set(.08*i,i*.8,.1);
  }
  pebbles(root,9,.56);leaves(root,-.36,-.14,.44);return {root};
}
function scallopSurface(interiorTop=false) {
  const positions=[],colors=[],indices=[],rings=24,angles=48,count=(rings+1)*(angles+1);
  for(let layer=0;layer<2;layer++) for(let r=0;r<=rings;r++) for(let a=0;a<=angles;a++) {
    const t=a/angles*2.6-1.3,s=r/rings,flute=Math.cos(t*10)*.025*s;
    positions.push(Math.sin(t)*s,.11*s*s+flute+(layer?.015:-.015),Math.cos(t)*s);
    const interior=interiorTop?layer===1:layer===0;
    const color=new T.Color(interior?'#fff0d7':'#f4baa5');color.multiplyScalar(.95+.05*Math.cos(t*10));colors.push(color.r,color.g,color.b);
  }
  for(let layer=0;layer<2;layer++) for(let r=0;r<rings;r++) for(let a=0;a<angles;a++) {
    const p=layer*count+r*(angles+1)+a,q=p+angles+1;
    if(layer)indices.push(p,q,p+1,q,q+1,p+1);else indices.push(p,p+1,q,q,p+1,q+1);
  }
  // Close the outer scalloped rim and the two radial edges.
  function edge(a,b){indices.push(a,b,a+count,b,b+count,a+count);}
  for(let a=0;a<angles;a++)edge(rings*(angles+1)+a,rings*(angles+1)+a+1);
  for(let r=0;r<rings;r++){edge(r*(angles+1),(r+1)*(angles+1));edge((r+1)*(angles+1)+angles,r*(angles+1)+angles);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function shell() {
  const root=new T.Group();root.name='shell_candidate';const material=mat('#ffffff',.29);material.vertexColors=true;
  mesh(root,'lower_shell',scallopSurface(true),material,[0,.03,-.45],[.65,.65,.65]);
  const lid=mesh(root,'open_lid',scallopSurface(),material,[0,.07,-.45],[.65,.65,.65]);lid.rotation.x=-1.12;
  ball(root,'pearl',white,[0,.24,-.10],[.18,.18,.18]);
  ball(root,'hinge',cream,[0,.055,-.44],[.15,.07,.065]);return {root};
}
function coral() {
  const root=new T.Group();root.name='coral_candidate';mound(root,[.50,.10,.36]);coralTree(root,-.08,0,.72);coralTree(root,.18,-.08,.43,lilac);leaves(root,-.30,.08,.45);pebbles(root,7,.43);return {root};
}
function barrel() {
  const root=new T.Group();root.name='barrel_candidate';
  const profileCurve=new T.CatmullRomCurve3([[.32,0],[.38,.10],[.41,.46],[.36,.8],[.32,.85]].map(([x,y])=>new T.Vector3(x,y,0)));
  const profile=profileCurve.getPoints(24).map(p=>new T.Vector2(p.x,p.y));
  const woods=['#b57c45','#c28f54','#b38350'].map(color=>mat(color,.57));
  for(let i=0;i<14;i++)mesh(root,`wood_stave_${i}`,new T.LatheGeometry(profile,4,i/14*Math.PI*2+.012,Math.PI*2/14-.024),woods[i%3]);
  mesh(root,'dark_wood_liner',new T.LatheGeometry(profile.map(p=>new T.Vector2(p.x-.014,p.y)),56),mat('#805734',.7));
  mesh(root,'lid',new T.CylinderGeometry(.32,.32,.03,32),woods[1],[0,.845,0]);mesh(root,'bottom',new T.CylinderGeometry(.32,.32,.025,32),woods[0],[0,.015,0]);
  for(const [y,radius] of [[.16,.385],[.70,.385]]) {
    mesh(root,'brass_hoop',new T.TorusGeometry(radius,.019,8,48),gold,[0,y,0]).rotation.x=Math.PI/2;
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;bead(root,'rivet',gold,[Math.cos(a)*(radius+.008),y,Math.sin(a)*(radius+.008)],[.011,.011,.011]);}
  }
  for(const z of [-.15,0,.15])line(root,'lid_join',[[-Math.sqrt(.32**2-z*z),.862,z],[0,.862,z],[Math.sqrt(.32**2-z*z),.862,z]],.004,woods[0]);
  for(let i=0;i<3;i++)bead(root,'barnacle',cream,[.12+i*.055,.10,.35],[.045,.035,.025]);return {root};
}
function reef() {
  const root=new T.Group();root.name='reef_candidate';mound(root,[.85,.12,.50]);
  for(let i=0;i<8;i++) {
    const a=i/7*Math.PI;
    const block=rounded(root,`arch_block_${i}`,i%2?stone:paleStone,[Math.cos(a)*.43,.15+Math.sin(a)*.43,0],[.22,.18,.25],.035);block.rotation.z=a+Math.PI/2;
  }
  coralTree(root,-.63,.08,.50,lilac);leaves(root,.55,-.12,.69);pebbles(root,12,.72);return {root};
}
function chest() {
  const root=new T.Group(),wood=mat('#286477',.4);root.name='chest_candidate';
  rounded(root,'body',wood,[0,.21,0],[.80,.40,.51],.045);
  const lid=mesh(root,'arched_lid',new T.CylinderGeometry(.27,.27,.81,32,1,false,0,Math.PI),wood,[0,.42,0]);lid.rotation.z=Math.PI/2;
  for(const x of [-.31,.31]) {
    const band=mesh(root,'lid_band',new T.TorusGeometry(.276,.015,8,32,Math.PI),gold,[x,.42,0]);band.rotation.y=Math.PI/2;
    for(const z of [-.265,.265])rounded(root,'corner_strap',gold,[x,.23,z],[.035,.41,.02],.008);
  }
  for(const y of [.05,.40])rounded(root,'front_edge',gold,[0,y,.266],[.79,.025,.018],.007);
  rounded(root,'lock_plate',gold,[0,.33,.28],[.11,.14,.025],.018);
  ball(root,'keyhole',ink,[0,.355,.295],[.018,.018,.008]);rounded(root,'key_stem',ink,[0,.327,.295],[.013,.035,.009],.003);
  for(const x of [-.35,-.21,.21,.35])bead(root,'rivet',gold,[x,.10,.279],[.010,.010,.008]);
  for(let i=0;i<5;i++){const a=(i-2)*.22;const rib=ball(root,'shell_inlay',cream,[Math.sin(a)*.07,.17+Math.cos(a)*.025,.277],[.011,.038,.009]);rib.rotation.z=-a;}
  return {root};
}

const manifest=[];
for(const [kind,builders] of [['fish',{'blue-tang':blueTang,'yellow-tang':yellowTang,cardinal,swordfish,shark}],['decoration',{rock,shell,coral,barrel,reef,chest}]]) {
  const directory=`public/${kind==='fish'?'models':'decorations'}/art-candidates`;await mkdir(directory,{recursive:true});
  for(const [id,build] of Object.entries(builders)) {
    const {root,clip}=build();batch(root);root.userData={author:'RayNeo Fishing project',source:'scripts/build-art-candidates.mjs',candidate:true,forward:'+Z'};
    const bytes=Buffer.from(await new GLTFExporter().parseAsync(root,{binary:true,animations:clip?[clip]:[]}));
    const parsed=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
    const box=new T.Box3().setFromObject(parsed.scene),extent=box.getSize(new T.Vector3());let triangles=0;
    parsed.scene.traverse(node=>{if(node.isMesh){for(const value of node.geometry.attributes.position.array)if(!Number.isFinite(value))throw new Error(`${id}: nonfinite vertex`);triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;}});
    if(extent.toArray().some(value=>!Number.isFinite(value)||value<.1))throw new Error(`${id}: expected volumetric model, actual ${extent.toArray()}`);
    if(kind==='fish') {
      if(parsed.animations[0]?.tracks.length!==3)throw new Error(`${id}: expected 3 animation channels`);
      const tail=parsed.scene.getObjectByName('tail'),tailBox=new T.Box3().setFromObject(tail),origin=tail.getWorldPosition(new T.Vector3());
      if(tailBox.getCenter(new T.Vector3()).z>=origin.z-.08)throw new Error(`${id}: tail points toward face`);
    }
    await writeFile(`${directory}/${id}.glb`,bytes);
    manifest.push({id,kind,path:`/${directory.slice(7)}/${id}.glb`,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),triangles,bounds:{min:box.min.toArray(),max:box.max.toArray()},animations:parsed.animations.map(clip=>clip.name),author:'RayNeo Fishing project',license:'Project original; no external art',status:'candidate; explicit art=next preview only; not default'});
  }
}
await mkdir('public/art-candidates',{recursive:true});await writeFile('public/art-candidates/manifest.json',JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify(manifest.map(({id,kind,bytes,triangles})=>({id,kind,bytes,triangles})),null,2));
