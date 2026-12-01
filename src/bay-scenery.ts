import * as T from 'three';
import { ceramic, surfaceGrain } from './art-materials';
import { BAY } from './bay-config';

/** Open passages are actual gaps above a continuous sea bed, not holes in a painted wall. */
export function makeBayScenery(parent:T.Group, layout: {water:{x:number;z:number};outer:{x:number;z:number};cannonZ:number} = BAY) {
  const extra = layout.water.z - BAY.water.z;
  const group=new T.Group();group.name='open_bay';parent.add(group);
  const sandstone=ceramic('#948674'),rail=ceramic('#a0927b');
  const trim=new T.MeshStandardMaterial({color:'#8d7553',metalness:.48,roughness:.55});
  const rock=new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.94,roughnessMap:surfaceGrain(),bumpMap:surfaceGrain(),bumpScale:.0018}),sand=new T.MeshStandardMaterial({vertexColors:true,roughness:.98,roughnessMap:surfaceGrain(),bumpMap:surfaceGrain(),bumpScale:.0008});
  const waterTime={value:0};
  // Light lives on the shadow-receiving bed; it no longer floats across the fish silhouettes.
  sand.onBeforeCompile=shader=>{
    shader.uniforms.bayTime=waterTime;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vBayBed;').replace('#include <begin_vertex>','#include <begin_vertex>\nvBayBed=position.xz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vBayBed;uniform float bayTime;').replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=vBayBed*vec2(8.0,9.5);float t=bayTime*.16;
      float cells=sin(p.x+sin(p.y*.82+t))+cos(p.y+sin(p.x*.73-t));
      float caustic=pow(max(0.,1.-abs(cells)*.85),18.);
      float underwater=1.-smoothstep(.78,1.,max(abs(vBayBed.x)/1.81,abs(vBayBed.y)/${(1.15+extra).toFixed(3)}));
      float causticPatch=.60+.40*pow(sin(vBayBed.x*2.1+vBayBed.y*1.7+bayTime*.07),2.);
      diffuseColor.rgb*=1.+caustic*.18*underwater*causticPatch;`);
  };
  sand.customProgramCacheKey=()=> 'bay-bed-caustics-'+layout.water.z;
  function mesh(g:T.BufferGeometry,m:T.Material,p:number[],s=[1,1,1]){const node=new T.Mesh(g,m);node.position.fromArray(p);node.scale.fromArray(s);node.castShadow=true;node.receiveShadow=true;group.add(node);return node;}
  function outline(x:number,z:number){return Array.from({length:160},(_,i)=>{const a=i/160*Math.PI*2;return new T.Vector2(x*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.4,z*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.4);});}
  function slab(x:number,z:number,y:number,h:number,m:T.Material){const shape=new T.Shape(outline(x,z));const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelSize:.025,bevelThickness:.018,bevelSegments:3,steps:1});g.rotateX(-Math.PI/2);return mesh(g,m,[0,y,0]);}
  const base=slab(layout.outer.x,layout.outer.z,-.30,.13,sandstone);
  slab(layout.outer.x+.008,layout.outer.z+.008,-.175,.012,trim);
  slab(layout.outer.x-.015,layout.outer.z-.015,-.16,.018,sandstone);
  const positions=[0,-.09,0],colors:number[]=[],uv=[.5,.5],indices:number[]=[],boundary=outline(layout.water.x+.16,layout.water.z+.10),n=boundary.length,rings=36;
  const center=new T.Color('#075562'),shoalColor=new T.Color('#369c99'),coastColor=new T.Color('#afa488');
  colors.push(center.r,center.g,center.b);
  for(let r=1;r<=rings;r++)for(const p of boundary){const x=p.x*r/rings,z=p.y*r/rings,coast=T.MathUtils.smoothstep(r/rings,.72,1),channel=Math.exp(-((z/.28)**4))*T.MathUtils.smoothstep(Math.abs(x),1.3,1.8),y=-.09+coast*.075*(1-channel)+.008*Math.sin(x*5+z*4);
    positions.push(x,y,z);uv.push(x/3.62+.5,z/(2.3+2*extra)+.5);const shoal=T.MathUtils.smoothstep(r/rings,.18,.78),c=center.clone().lerp(shoalColor,shoal*.76);c.lerp(coastColor,coast*(1-channel*.75));c.multiplyScalar(.97+.03*Math.sin(x*9+z*7)**2);colors.push(c.r,c.g,c.b);}
  for(let i=0;i<n;i++)indices.push(0,1+(i+1)%n,1+i);
  for(let r=1;r<rings;r++)for(let i=0;i<n;i++){const a=1+(r-1)*n+i,b=1+(r-1)*n+(i+1)%n,c=a+n,d=b+n;indices.push(a,b,c,b,d,c);}
  const floor=new T.BufferGeometry();floor.setAttribute('position',new T.Float32BufferAttribute(positions,3));floor.setAttribute('color',new T.Float32BufferAttribute(colors,3));floor.setAttribute('uv',new T.Float32BufferAttribute(uv,2));floor.setIndex(indices);floor.computeVertexNormals();mesh(floor,sand,[0,0,0]);
  const waterGeometry=floor.clone();const wp=waterGeometry.attributes.position;for(let i=0;i<wp.count;i++)wp.setY(i,.1);waterGeometry.computeVertexNormals();
  const waterMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:waterTime},vertexShader:`varying vec2 v;varying vec3 eye;varying vec3 up;void main(){v=uv;vec4 mv=modelViewMatrix*vec4(position,1.);eye=-mv.xyz;up=normalize(normalMatrix*normal);gl_Position=projectionMatrix*mv;}`,fragmentShader:`varying vec2 v;varying vec3 eye;varying vec3 up;uniform float time;void main(){
    float t=time*.12;vec2 p=v*vec2(22.,15.);
    vec3 n=normalize(up+vec3(sin(p.x+t)*.018,cos(p.y-t)*.012,0.));
    float fresnel=pow(1.-clamp(dot(n,normalize(eye)),0.,1.),3.);
    float glint=pow(max(0.,sin(p.x*.37+p.y*.23+sin(p.y*.35-t)*.35)),28.);
    gl_FragColor=vec4(mix(vec3(.14,.48,.52),vec3(.66,.83,.79),fresnel),.025+fresnel*.11+glint*.018);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>}`});
  const water=mesh(waterGeometry,waterMaterial,[0,0,0]);water.castShadow=false;
  // Separate low front/back rails leave both lateral water channels genuinely open.
  for(const sign of [-1,1]){const curve=new T.CatmullRomCurve3(Array.from({length:41},(_,i)=>{const x=-1.55+i/40*3.10;return new T.Vector3(x,-.005,sign*(layout.cannonZ+.025*Math.cos(x*2)));}));mesh(new T.TubeGeometry(curve,64,.027,8,false),rail,[0,0,0]);}
  // Broad low shelves retain the concealed passages; their silhouette joins the corner shore.
  function stone(name:string,p:number[],size:number[],phase:number,cap=false,slope=0){
    const g=new T.SphereGeometry(1,40,24),v=g.attributes.position,colors:number[]=[];
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),y=v.getY(i),z=v.getZ(i),a=Math.atan2(z,x),edge=1+.055*Math.sin(a*5+phase)+.025*Math.cos(a*9-phase);
      v.setXYZ(i,x*size[0]*edge,(cap?(y<0?y*.025:y*size[1]*(.90+.10*Math.sin(a*3+phase))):y*size[1])+z*slope,z*size[2]*edge);
      const c=new T.Color('#365e66').lerp(new T.Color('#81998c'),T.MathUtils.smoothstep(y,-.6,.85));c.lerp(new T.Color('#c0bda0'),T.MathUtils.smoothstep(y,.35,1)*.18);c.multiplyScalar(.94+.06*Math.sin(x*13+z*9+phase)**2);colors.push(c.r,c.g,c.b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();const node=mesh(g,rock,p);node.name=name;return node;
  }
  const west=stone('west_overhang',[-1.78,.205,-.015],[.29,.105,.49],.6,true);
  const east=new T.Group();east.name='east_overhang';group.add(east);
  east.add(stone('east_back_shelf',[1.79,.190,-.15],[.285,.065,.33],2.8,true),stone('east_front_shelf',[1.73,.195,.23],[.245,.048,.25],4.1,true));
  west.userData={passage:true,ceilingMin:.180};east.userData={passage:true,ceilingMin:.165};
  for(const side of [-1,1]) {
    // Supports are wholly outside the 0.50-wide passage; west shore is taller toward the rear.
    const supports=side<0?[[1.76,.04,-.49,.16,.15,.21],[1.70,.035,.55,.17,.14,.25]]:[[1.77,.04,-.48,.15,.13,.20],[1.70,.035,.57,.16,.13,.28]];
    for(const [i,[x,y,z,sx,sy,sz]] of supports.entries())stone(`channel_support_${side}_${i}`,[side*x,y,z],[sx,sy,sz],side*2+i,false,z<0?.08:-.10);
    const pieces=side<0?[
      [-1.65,.018,-.68,.19,.065,.25],[-1.47,-.005,-.91,.22,.035,.15],[-1.73,-.015,.69,.14,.040,.20],
    ]:[
      [1.68,-.005,-.69,.16,.045,.21],[1.47,-.012,-.92,.20,.028,.12],[1.69,-.018,.70,.17,.030,.23],
    ];
    for(const [x,y,z,sx,sy,sz] of pieces)stone(`shore_step_${side}_${z}`,[x,y,z+Math.sign(z)*extra],[sx,sy,sz],x*3+z);
    for(let i=0;i<7;i++){const x=side*(1.45+i*.045),z=-.83-extra+(i%3)*.045;stone(`shore_pebble_${side}_${i}`,[x,-.01,z],[.025+(i%2)*.012,.018,.032],i);}
  }
  return {group,base,update:(time:number)=>{waterTime.value=time;}};
}
