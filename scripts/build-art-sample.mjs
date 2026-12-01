/** Editable original model source. Run: node scripts/build-art-sample.mjs.
 * Units are arbitrary; runtime normalizes bounds. All fish face local +Z.
 * No downloaded geometry, textures or third-party art is used here.
 */
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(data => { this.result = data; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(data => { this.result = `data:${blob.type};base64,${Buffer.from(data).toString('base64')}`; this.onloadend?.(); }); }
};
const mat = (color, roughness = .34, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
const cream = mat('#fff1cd'), ink = mat('#081f36', .18), white = mat('#ffffff', .16);
const gold = mat('#ffc950', .28, .22), rose = mat('#f38177'), navy = mat('#143f88');
const names = [];
function mesh(parent, name, geometry, material, position = [0,0,0], scale = [1,1,1]) {
  const m = new T.Mesh(geometry, material); m.name = name;
  m.position.fromArray(position); m.scale.fromArray(scale); parent.add(m); return m;
}
function ball(parent, name, material, p, s) { return mesh(parent, name, new T.SphereGeometry(1, name.startsWith('spine') ? 10 : 24, name.startsWith('spine') ? 8 : 16), material, p, s); }
function line(parent, name, points, radius, material) {
  return mesh(parent, name, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), 24, radius, 7, false), material);
}
function fin(parent, name, material, outline, p, rotation = [0,0,0]) {
  const shape = new T.Shape();
  const last=outline.at(-1);shape.moveTo((last[0]+outline[0][0])/2,(last[1]+outline[0][1])/2);
  outline.forEach(([x,y],i)=>{const next=outline[(i+1)%outline.length];shape.quadraticCurveTo(x,y,(x+next[0])/2,(y+next[1])/2);});shape.closePath();
  const g = new T.ExtrudeGeometry(shape, { depth: .035, bevelEnabled: true, bevelThickness: .025, bevelSize: .025, bevelSegments: 3, steps: 1, curveSegments: 12 });
  g.translate(0,0,-.0175);
  const joint=new T.Group();joint.name=name;joint.position.fromArray(p);joint.rotation.fromArray(rotation);parent.add(joint);
  mesh(joint,`${name}_surface`,g,material);return joint;
}
function face(parent, width, z, y = .15, eyeSize = .13, mouthZ = z+.17, mouthWidth = .10) {
  for (const side of [-1,1]) {
    ball(parent, `eye_socket_${side}`, cream, [side*width,y,z], [eyeSize*1.18,eyeSize*1.14,eyeSize*.65]);
    ball(parent, `eye_${side}`, ink, [side*width,y+.005,z+eyeSize*.45], [eyeSize,eyeSize,eyeSize*.65]);
    ball(parent, `eye_glint_${side}`, white, [side*width-eyeSize*.25,y+eyeSize*.32,z+eyeSize], [eyeSize*.27,eyeSize*.27,eyeSize*.14]);
    ball(parent, `cheek_${side}`, rose, [side*width*1.12,y-eyeSize*1.1,z-.01], [eyeSize*.65,eyeSize*.27,eyeSize*.15]);
  }
  line(parent, 'smile', [[-mouthWidth,y-.14,mouthZ-.02],[0,y-.18,mouthZ],[mouthWidth,y-.14,mouthZ-.02]], .015, ink);
}
function swim(root, wings = false) {
  const tracks = [];
  for (const name of ['tail','fin_left','fin_right']) {
    const node = root.getObjectByName(name); if (!node) continue;
    const sign = name === 'fin_left' ? -1 : 1;
    const axis = wings && name !== 'tail' ? 'z' : 'y';
    const amount = wings ? .22 : .3;
    const rest = node.rotation[axis];
    const values=[];
    for(const angle of [rest,rest+amount*sign,rest,rest-amount*sign,rest]) {
      const rotation=node.rotation.clone();rotation[axis]=angle;values.push(...new T.Quaternion().setFromEuler(rotation).toArray());
    }
    tracks.push(new T.QuaternionKeyframeTrack(`${name}.quaternion`, [0,.3,.6,.9,1.2], values));
  }
  return new T.AnimationClip('Swimming_Normal',1.2,tracks);
}
function clownfish() {
  const root = new T.Group(); root.name = 'clownfish_art_v2';
  const orange = mat('#ff9528');
  const g = new T.SphereGeometry(1,40,64);g.rotateX(Math.PI/2); const colors = [];
  const p = g.attributes.position; const c = new T.Color();
  for(let i=0;i<p.count;i++) {
    const z = p.getZ(i); const band = Math.min(Math.abs(z-.47),Math.abs(z+.18),Math.abs(z+.71));
    c.set(band < .095 ? '#fff2d3' : band < .135 ? '#243b45' : '#ff942c');
    c.multiplyScalar(.88+.12*(p.getY(i)+1)/2); colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors,3));
  const bodyMat = mat('#ffffff'); bodyMat.vertexColors = true;
  mesh(root,'striped_body',g,bodyMat,[0,0,0],[.39,.46,.78]);
  ball(root,'muzzle',orange,[0,-.025,.69],[.25,.22,.16]);
  face(root,.22,.69,.18,.125);
  fin(root,'dorsal',orange,[[-.54,0],[-.37,.22],[.16,.26],[.43,0]],[0,.39,-.05],[0,Math.PI/2,0]);
  for(const side of [-1,1]) {
    const f = fin(root,side<0?'fin_left':'fin_right',orange,[[0,0],[side*.34,-.12],[side*.30,.12],[0,.18]],[side*.30,-.12,.05]);
    f.rotation.y = side*.3;
  }
  const tail = new T.Group(); tail.name = 'tail'; tail.position.z=-.69; root.add(tail);
  fin(tail,'tail_fan',orange,[[0,0],[-.29,.29],[-.35,-.29],[0,-.06]],[0,0,-.06],[0,-Math.PI/2,0]);
  return {root,clip:swim(root)};
}
function puffer() {
  const root = new T.Group(); root.name = 'puffer_art_v2';
  const blue = mat('#3d9ee9'), pale = mat('#ffedbd');
  const g = new T.SphereGeometry(1,48,32), p=g.attributes.position, colors=[];
  for(let i=0;i<p.count;i++) { const blend=T.MathUtils.smoothstep(p.getY(i),-.25,.3); const c=new T.Color('#fff0c5').lerp(new T.Color('#439fe8'),blend); colors.push(c.r,c.g,c.b); }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3)); const bodyMat=mat('#ffffff'); bodyMat.vertexColors=true;
  mesh(root,'round_body',g,bodyMat,[0,0,0],[.66,.64,.67]);
  face(root,.27,.56,.16,.155,.675);
  for(let ring=0;ring<4;ring++) for(let i=0;i<10;i++) {
    const theta=.40+ring*.57, phi=i/10*Math.PI*2+ring*.29;
    const n=new T.Vector3(Math.sin(theta)*Math.cos(phi),Math.cos(theta),Math.sin(theta)*Math.sin(phi));
    // Keep face clear. Spines are small rounded ivory nubs, not sharp cones.
    if(n.z>.55 && n.y>-.5 && Math.abs(n.x)<.65) continue;
    ball(root,`spine_${ring}_${i}`,ring>1?pale:cream,n.clone().multiplyScalar(.65).toArray(),[.045,.07,.045]).quaternion.setFromUnitVectors(new T.Vector3(0,1,0),n);
  }
  for(const side of [-1,1]) fin(root,side<0?'fin_left':'fin_right',gold,[[0,0],[side*.32,-.13],[side*.36,.17],[0,.10]],[side*.57,-.12,.02]);
  const tail=new T.Group(); tail.name='tail'; tail.position.z=-.62; root.add(tail);
  fin(tail,'tail_fan',gold,[[0,0],[-.30,.20],[-.34,-.20],[0,-.05]],[0,0,0],[0,-Math.PI/2,0]);
  ball(root,'brow_left',blue,[-.28,.37,.51],[.15,.045,.07]);
  ball(root,'brow_right',blue,[.28,.37,.51],[.15,.045,.07]);
  return {root,clip:swim(root)};
}
function manta() {
  const root=new T.Group(); root.name='manta_art_v2';
  ball(root,'body',navy,[0,0,.06],[.35,.16,.60]);
  ball(root,'ivory_belly',cream,[0,-.055,.11],[.32,.12,.56]);
  for(const side of [-1,1]) {
    const wing=new T.Group(); wing.name=side<0?'fin_left':'fin_right'; wing.position.x=side*.22; root.add(wing);
    // Curved thick wing surface, with a tapered swept tip. Both sides are actual geometry.
    const positions=[],indices=[],cols=24,rows=12;
    for(let layer=0;layer<2;layer++) for(let u=0;u<=cols;u++) for(let v=0;v<=rows;v++) {
      const s=u/cols,t=v/rows;
      const chord=(1-s)*.94+.025;
      positions.push(side*s*.90, Math.sin(s*Math.PI)*.10+(layer?1:-1)*.018*Math.sin(t*Math.PI)*(1-s), .40-s*.53-t*chord);
    }
    const count=(cols+1)*(rows+1);
    for(let layer=0;layer<2;layer++) for(let u=0;u<cols;u++) for(let v=0;v<rows;v++) {
      const a=layer*count+u*(rows+1)+v,b=a+rows+1;
      if((side>0)!==!!layer) indices.push(a,b,a+1,b,b+1,a+1); else indices.push(a,a+1,b,b,a+1,b+1);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
    mesh(wing,'wing',g,navy);
    line(wing,'gold_leading_edge',Array.from({length:20},(_,i)=>{const s=i/19;return [side*s*.90,Math.sin(s*Math.PI)*.10+.02,.40-s*.53];}),.013,gold);
    line(wing,'gold_swoop',[[side*.10,.04,.05],[side*.28,.10,-.04],[side*.47,.12,-.18],[side*.66,.09,-.24]],.014,gold);
    for(let i=0;i<4;i++) ball(wing,`gold_spot_${i}`,gold,[side*(.15+i*.12),.115,-.28-i*.015],[.025,.012,.035]);
  }
  const tail=new T.Group();tail.name='tail';tail.position.z=-.45;root.add(tail);
  line(tail,'long_tail',[[0,0,0],[0,-.01,-.35],[.08,.02,-.66],[.18,.06,-.85]],.018,navy);
  for(const side of [-1,1]) line(root,`cephalic_fin_${side}`,[[side*.20,0,.42],[side*.24,.02,.66],[side*.15,.02,.71]],.045,navy);
  face(root,.19,.49,.13,.085);
  return {root,clip:swim(root,true)};
}
// Batch non-animated meshes by material inside each articulated node.
function batch(group) {
  for(const child of [...group.children]) if(child instanceof T.Group) batch(child);
  const batches=new Map();
  for(const m of [...group.children]) if(m instanceof T.Mesh) {
    m.updateMatrix();const g=(m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()).applyMatrix4(m.matrix);
    const key=m.material.uuid; if(!batches.has(key)) batches.set(key,{material:m.material,geometries:[]});
    batches.get(key).geometries.push(g);group.remove(m);
  }
  for(const {material,geometries} of batches.values()) {
    // Vertex color meshes remain separate from uncolored material batches.
    const merged=mergeGeometries(geometries);if(!merged) throw new Error(`Cannot merge ${group.name}`);
    mesh(group,`${group.name}_surface`,mergeVertices(merged),material);
  }
}
export {mat,mesh,ball,line,fin,face,swim,batch,cream,ink,white,gold,rose,navy};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
await mkdir('public/models/art-v2',{recursive:true});
for(const [id,build] of Object.entries({clownfish,puffer,manta})) {
  const {root,clip}=build(); batch(root);
  root.userData={author:'RayNeo Fishing project',source:'scripts/build-art-sample.mjs',artVersion:2,forward:'+Z'};
  const data=await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip]});
  const bytes=Buffer.from(data);const path=`public/models/art-v2/${id}.glb`;await writeFile(path,bytes);
  names.push({id,path:path.replace('public',''),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),author:'RayNeo Fishing project',license:'Project original; no external art',animations:[clip.name]});
}
await writeFile('public/models/art-v2/manifest.json',JSON.stringify(names,null,2)+'\n');
console.log(JSON.stringify(names,null,2));
}
