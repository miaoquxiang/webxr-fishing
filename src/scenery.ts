import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRefinedShore } from './refined-shore';
import { ceramic, surfaceGrain } from './art-materials';

/** Original toy-ocean diorama. Decorative shores stay outside the fish lanes. */
export function makeScenery(pond: THREE.Group, richShore = false) {
  const spread=richShore?.18:0;
  const openingWidth=richShore?1.225:1.12;
  const floorWidth=richShore?1.245:1.15;
  const waterWidth=richShore?1.225:1.13;
  const ornamentLift=richShore?.045:0;
  if(richShore)makeRefinedShore(pond);
  const shell = richShore?ceramic('#efe1c9'):new THREE.MeshStandardMaterial({ color: '#f9dfbb', roughness: .3 });
  const trim = new THREE.MeshStandardMaterial({ color: richShore?'#be8f43':'#d9ac61', metalness: richShore?.75:.55, roughness: richShore?.30:.27 });
  const teal = new THREE.MeshStandardMaterial({ color: '#2b9c9c', roughness: .35 });
  const rock = new THREE.MeshStandardMaterial({ color: '#729fa6', roughness: .85 });
  const sand = new THREE.MeshStandardMaterial({ color: richShore?'#ffffff':'#dfca92', roughness: .95, vertexColors: true });
  if(richShore){sand.roughnessMap=surfaceGrain();sand.bumpMap=surfaceGrain();sand.bumpScale=.001;}
  const pink = new THREE.MeshStandardMaterial({ color: '#ed8d9d', roughness: .46 });
  const purple = new THREE.MeshStandardMaterial({ color: '#a093d6', roughness: .45 });
  const green = new THREE.MeshStandardMaterial({ color: '#7bab64', roughness: .6 });
  const leafLight = new THREE.MeshStandardMaterial({ color: '#bad987', roughness: .53 });
  const pearl = new THREE.MeshStandardMaterial({ color: '#ffeacb', roughness: .24 });
  const staticGroup = new THREE.Group(); staticGroup.name = 'original_diorama'; pond.add(staticGroup);
  function add(g: THREE.BufferGeometry, m: THREE.Material, p: number[], s = [1,1,1]) {
    const mesh = new THREE.Mesh(g,m);mesh.position.fromArray(p);mesh.scale.fromArray(s);staticGroup.add(mesh);return mesh;
  }
  function tube(points: THREE.Vector3[], radius: number, material: THREE.Material, closed = false) {
    return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,closed),closed?160:16,radius,8,closed),material,[0,0,0]);
  }
  // Superellipse keeps the rectangular interaction area inside a softer silhouette.
  function outline(w: number, d: number) {
    return Array.from({length:128},(_,i)=>{
      const a=i/128*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      const exponent=richShore?.43:.36;
      return new THREE.Vector2(w*Math.sign(c)*Math.pow(Math.abs(c),exponent),d*Math.sign(s)*Math.pow(Math.abs(s),exponent));
    });
  }
  function slab(w: number,d: number,y: number,depth: number,material: THREE.Material,open=false) {
    const shape=new THREE.Shape(outline(w,d));
    if(open) shape.holes.push(new THREE.Path(outline(openingWidth,.80).reverse()));
    const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:open?.012:.035,bevelThickness:open?.012:.025,bevelSegments:4,steps:1});
    g.rotateX(-Math.PI/2);return add(g,material,[0,y,0]);
  }
  function surface(w:number,d:number) {
    const points=[0,0,0],uv=[.5,.5],indices:number[]=[],n=128,rings=24;
    const boundary=outline(w,d);
    for(let r=1;r<=rings;r++) for(const p of boundary) {
      const x=p.x*r/rings,z=p.y*r/rings;points.push(x,0,z);uv.push(x/(2*w)+.5,z/(2*d)+.5);
    }
    for(let i=0;i<n;i++) indices.push(0,1+(i+1)%n,1+i);
    for(let r=1;r<rings;r++) for(let i=0;i<n;i++) {
      const a=1+(r-1)*n+i,b=1+(r-1)*n+(i+1)%n,c=1+r*n+i,e=1+r*n+(i+1)%n;
      indices.push(a,b,c,b,e,c);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
  }
  // Closed layers stay below the lowest floor point, including their upper bevel.
  slab(1.20+spread,.88,richShore?-.29:-.37,richShore?.10:.19,shell);
  slab(1.21+spread,.89,richShore?-.205:-.21,richShore?.015:.025,trim);
  slab(1.19+spread,.87,richShore?-.18:-.175,richShore?.15:.145,shell,true);
  tube(outline(1.17+spread,.85).map(p=>new THREE.Vector3(p.x,-.015,p.y)),.045,shell,true);
  tube(outline(1.192+spread,.872).map(p=>new THREE.Vector3(p.x,-.11,p.y)),.009,trim,true);
  tube(outline(1.18+spread,.86).map(p=>new THREE.Vector3(p.x,richShore?-.25:-.31,p.y)),.009,trim,true);
  const floor=surface(floorWidth,.82);
  const fp=floor.attributes.position, colors=[];
  for(let i=0;i<fp.count;i++) {
    const x=fp.getX(i),z=fp.getZ(i),shore=Math.pow(Math.max(Math.abs(x)/floorWidth,Math.abs(z)/.82),6);
    fp.setY(i,-.125+.025*Math.sin(x*6+z*3)*Math.cos(z*8)+shore*.025);
    let c:THREE.Color;
    if(richShore) {
      const distance=Math.max(Math.abs(x)/floorWidth,Math.abs(z)/.82);
      const coast=THREE.MathUtils.smoothstep(distance,.56,.98);
      c=new THREE.Color('#086575').lerp(new THREE.Color('#1b9294'),THREE.MathUtils.smoothstep(distance,.05,.72)*.55);
      c.lerp(new THREE.Color('#d6c395'),coast*coast*.96);
      c.multiplyScalar(.97+.03*Math.sin(x*17+z*13)**2);
    } else c=new THREE.Color('#238f9b').lerp(new THREE.Color('#ead29b'),Math.min(1,shore*.85+.10+.10*Math.sin(x*5+z*4)));
    colors.push(c.r,c.g,c.b);
  }
  floor.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));floor.computeVertexNormals();add(floor,sand,[0,0,0]);
  const causticFloor=floor.clone();causticFloor.deleteAttribute('color');
  const cp=causticFloor.attributes.position;for(let i=0;i<cp.count;i++)cp.setY(i,cp.getY(i)+.002);
  const clusters=richShore?[]:[[-1.0,-.61,.95],[.99,-.64,.85],[-1.03,.54,.68],[1.03,.57,.58]];
  for(let k=0;k<clusters.length;k++) {
    const [x,z,size]=clusters[k];
    const islet=add(new THREE.SphereGeometry(1,32,16),sand,[x,-.08,z],[.17*size,.075,.15*size]);
    islet.geometry.setAttribute('color',new THREE.Float32BufferAttribute(Array(islet.geometry.attributes.position.count*3).fill(1),3));
    for(let i=0;i<5;i++) {
      const a=i*2.4+k;
      const stone=add(new THREE.DodecahedronGeometry(1,1),rock,[x+Math.cos(a)*.10*size,-.06+i%2*.025,z+Math.sin(a)*.08*size],[.08*size,.055*size,.065*size]);
      stone.rotation.set(i*.12,i*1.7,.1);
    }
    const stalkMaterial=k%2?purple:pink;
    for(let i=0;i<5;i++) {
      const bx=x+(i-2)*.025,bz=z-.025, height=(.12+.04*Math.sin(i*2+k))*size;
      const points=[new THREE.Vector3(bx,-.04,bz),new THREE.Vector3(bx+.015,.02,bz),new THREE.Vector3(bx+(i-2)*.018,height,bz+.015)];
      tube(points,.012*size,stalkMaterial);
      tube([points[1],new THREE.Vector3(bx-.035,.07,bz),new THREE.Vector3(bx-.05,height*.75,bz+.01)],.009*size,stalkMaterial);
      add(new THREE.SphereGeometry(.013*size,10,8),stalkMaterial,points[2].toArray());
    }
    for(let i=0;i<5;i++) {
      const leaf=add(new THREE.SphereGeometry(1,12,10),i%2?green:leafLight,[x-.08+(i-2)*.022,.035,z+.05],[.022,.10+(.02*i),.012]);
      leaf.rotation.set(.15*i,0,(i-2)*.27);
    }
  }
  if(richShore)for(const x of [-.98,.98]) {
    const g=new THREE.SphereGeometry(1,24,14),color=new THREE.Color('#e7ce9b'),colors=[];
    for(let i=0;i<g.attributes.position.count;i++)colors.push(color.r,color.g,color.b);
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));add(g,sand,[x,-.09,.77],[.17,.06,.10]);
  }
  for(let i=0;i<90;i++) {
    const a=i*2.39996, x=Math.cos(a)*(1.04+.04*Math.sin(i*7)), z=Math.sin(a)*(.70+.04*Math.cos(i*3));
    const s=.006+(i%5)*.003;
    add(new THREE.SphereGeometry(1,8,6),i%4?pearl:rock,[x,-.085,z],[s*1.3,s*.5,s]);
  }
  for(const x of [-.80,.80]) {
    tube([new THREE.Vector3(x-.13,-.25+ornamentLift,.88),new THREE.Vector3(x-.06,-.20+ornamentLift,.9),new THREE.Vector3(x+.025,-.23+ornamentLift,.9),new THREE.Vector3(x+.08,-.19+ornamentLift,.9)],.018,teal);
    tube([new THREE.Vector3(x-.11,-.28+ornamentLift,.88),new THREE.Vector3(x-.03,-.24+ornamentLift,.9),new THREE.Vector3(x+.09,-.27+ornamentLift,.89)],.012,trim);
  }
  for(let i=0;i<7;i++) {
    const a=(i-3)*.19;
    const rib=add(new THREE.SphereGeometry(1,16,10),richShore?trim:pearl,[Math.sin(a)*.12,-.235+ornamentLift+Math.cos(a)*.04,.902],[.018,.065,.015]);rib.rotation.z=-a;
  }
  // Merge by material so real decorative geometry does not mean hundreds of draw calls.
  const batches=new Map<THREE.Material,THREE.BufferGeometry[]>();
  for(const object of [...staticGroup.children]) {
    const m=object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>;m.updateMatrix();
    const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);
    const list=batches.get(m.material)??[];list.push(g);batches.set(m.material,list);staticGroup.remove(m);m.geometry.dispose();
  }
  for(const [material,geometries] of batches) {
    const g=mergeGeometries(geometries);if(!g) throw new Error(`scenery batch failed: ${material.uuid}`);
    const mesh=new THREE.Mesh(g,material);mesh.castShadow=true;mesh.receiveShadow=true;staticGroup.add(mesh);
    geometries.forEach(geometry=>geometry.dispose());
  }
  const water=new THREE.Mesh(surface(waterWidth,.80),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:{value:0}},
    vertexShader:'varying vec2 waterUV; varying vec3 waterWorld; void main(){waterUV=uv;waterWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:richShore?`varying vec2 waterUV; varying vec3 waterWorld; uniform float time;
      void main(){
      vec2 p=waterUV*vec2(16.,12.);float t=time*.16;
      float dx=.055*cos(p.x*.8+p.y*.6+t)-.025*cos(p.y*1.2-p.x*.3-t);
      float dz=.040*cos(p.x*.8+p.y*.6+t)+.060*cos(p.y*1.2-p.x*.3-t);
      vec3 n=normalize(vec3(-dx,1.,-dz));
      vec3 viewDir=normalize(cameraPosition-waterWorld);
      float fresnel=pow(1.-abs(dot(n,viewDir)),4.);
      vec3 halfDir=normalize(normalize(vec3(-2.5,4.,2.))+viewDir);
      float specular=pow(max(0.,dot(n,halfDir)),160.);
      float coast=smoothstep(.30,.50,max(abs(waterUV.x-.5),abs(waterUV.y-.5)));
      float wave=sin(p.x*.8+p.y*.6+t)+sin(p.y*1.2-p.x*.3-t);
      float ripple=pow(max(0.,1.-abs(wave)*.8),32.)*coast;
      vec3 tint=mix(vec3(.012,.18,.22),vec3(.19,.48,.43),coast);
      gl_FragColor=vec4(tint+vec3(.55,.68,.59)*(specular+ripple*.16),.025+fresnel*.10+specular*.055+ripple*.025);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`:`varying vec2 waterUV; uniform float time;
      void main(){vec2 p=waterUV*vec2(16.,12.);float t=time*.16;
      float w=sin(p.x*.8+p.y*.6+t)+sin(p.y*1.2-p.x*.3-t);
      float shimmer=pow(max(0.,1.-abs(w)*.65),14.);
      float edge=smoothstep(.25,.50,max(abs(waterUV.x-.5),abs(waterUV.y-.5)));
      gl_FragColor=vec4(mix(vec3(.03,.55,.63),vec3(.75,.98,.93),shimmer*.32),.045+edge*.055+shimmer*.04);}`,
  }));water.position.y=.1;pond.add(water);
  const caustic=new THREE.Mesh(causticFloor,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time:{value:0}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:richShore?`varying vec2 v;uniform float time;
      void main(){vec2 p=v*vec2(26.,19.);float t=time*.24;
      float f=sin(p.x+sin(p.y*.8+t))+cos(p.y+sin(p.x*.75-t));
      float c=pow(max(0.,1.-abs(f)*.9),36.);
      float shore=smoothstep(.20,.48,max(abs(v.x-.5),abs(v.y-.5)));
      gl_FragColor=vec4(.28,.65,.52,c*(.045+.030*shore));
      }`:`varying vec2 v;uniform float time;
      void main(){vec2 p=v*vec2(30.,22.);float t=time*.24;
      float f=sin(p.x+sin(p.y*.8+t))+cos(p.y+sin(p.x*.75-t));
      float c=pow(max(0.,1.-abs(f)*.8),28.);
      gl_FragColor=vec4(.36,.68,.55,c*.10);}`,
  }));pond.add(caustic);
  return {update:(time:number)=>{water.material.uniforms.time.value=time;caustic.material.uniforms.time.value=time;}};
}
