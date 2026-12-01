import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaceGrain } from './art-materials';

/** One authored shoreline study. High parts remain outside the existing fish envelope. */
export function makeRefinedShore(parent:T.Group) {
  const group=new T.Group();group.name='refined_shore_study';parent.add(group);
  const grain=surfaceGrain();
  const stone=new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.98,roughnessMap:grain,bumpMap:grain,bumpScale:.0025});
  const sand=new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:1,roughnessMap:grain,bumpMap:grain,bumpScale:.001});
  const coral=new T.MeshStandardMaterial({color:'#e78183',roughness:.73});
  const lilac=new T.MeshStandardMaterial({color:'#a280b0',roughness:.78});
  const green=new T.MeshStandardMaterial({color:'#548c68',roughness:.83,side:T.DoubleSide});
  const tip=new T.MeshStandardMaterial({color:'#f6c8ad',roughness:.81});
  function add(geometry:T.BufferGeometry,material:T.Material,position=[0,0,0],scale=[1,1,1]) {
    const m=new T.Mesh(geometry,material);m.position.fromArray(position);m.scale.fromArray(scale);group.add(m);return m;
  }
  const bed=new T.SphereGeometry(1,64,24),bp=bed.attributes.position,bc=[];
  for(let i=0;i<bp.count;i++) {
    const x=bp.getX(i),y=bp.getY(i),z=bp.getZ(i);
    bp.setY(i,y*(.83+.12*Math.sin(z*5+x*3)));
    const c=new T.Color('#d8bd87').lerp(new T.Color('#9ba689'),T.MathUtils.smoothstep(z,-.2,.8)*.3).multiplyScalar(.92+.08*Math.sin(x*13+z*17)**2);
    bc.push(c.r,c.g,c.b);
  }
  bed.setAttribute('color',new T.Float32BufferAttribute(bc,3));bed.computeVertexNormals();
  add(bed,sand,[-1.245,-.012,-.47],[.172,.108,.335]);
  function rock(x:number,y:number,z:number,sx:number,sy:number,sz:number,phase:number) {
    const g=new T.SphereGeometry(1,18,12),p=g.attributes.position,colors=[];
    for(let i=0;i<p.count;i++) {
      const px=p.getX(i),py=p.getY(i),pz=p.getZ(i);
      const a=Math.atan2(pz,px),shape=1+.11*Math.sin(a*3+phase)+.06*Math.cos(a*5-phase+py*4);
      p.setXYZ(i,px*shape,Math.sign(py)*Math.pow(Math.abs(py),.62)*.88+.045*Math.sin(a*3+phase)*(1-py*py),pz*shape);
      const c=new T.Color('#203c48').lerp(new T.Color('#597c77'),T.MathUtils.smoothstep(py,-.8,.9));
      c.multiplyScalar(.96+.045*Math.sin(py*24+a*2+phase));colors.push(c.r,c.g,c.b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    const m=add(g,stone,[x,y,z],[sx,sy,sz]);m.rotation.y=phase;
  }
  rock(-1.29,.016,-.62,.104,.092,.136,.4);
  rock(-1.245,.034,-.47,.107,.108,.126,1.8);
  rock(-1.305,.055,-.28,.070,.056,.091,3.2);
  rock(-1.19,-.032,-.73,.072,.047,.073,2.4);
  for(let i=0;i<13;i++) {
    const a=i*2.39996;
    rock(-1.245+Math.cos(a)*(.11+(i%3)*.018),.043+.014*Math.sin(a),-.48+Math.sin(a)*.27,.015+(i%3)*.005,.012,.021,i);
  }
  function branch(points:T.Vector3[],radius:number,material:T.Material) {
    const path=new T.CatmullRomCurve3(points),frames=path.computeFrenetFrames(18,false),positions=[],indices=[];
    for(let i=0;i<=18;i++) {
      const p=path.getPointAt(i/18),r=radius*(1-.64*i/18);
      for(let j=0;j<=8;j++) {
        const a=j/8*Math.PI*2,q=p.clone().addScaledVector(frames.normals[i],Math.cos(a)*r).addScaledVector(frames.binormals[i],Math.sin(a)*r);positions.push(q.x,q.y,q.z);
      }
    }
    for(let i=0;i<18;i++)for(let j=0;j<8;j++){const a=i*9+j,b=a+9;indices.push(a,a+1,b,a+1,b+1,b);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();add(g,material);
    const end=points.at(-1)!;const lip=new T.Mesh(new T.TorusGeometry(radius*.36,radius*.12,5,9),tip);lip.position.copy(end);lip.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),path.getTangent(1));group.add(lip);
  }
  for(let i=0;i<5;i++) {
    const x=-1.27+(i%2)*.029,z=-.41+i*.035,h=.13+.055*Math.sin(i*1.7)**2;
    const start=new T.Vector3(x,.014,z),fork=new T.Vector3(x-.015,h*.45,z+.012),end=new T.Vector3(x+(i-2)*.018,h,z+.025);
    branch([start,fork,end],.0085,coral);
    branch([fork,new T.Vector3(x+.025,h*.66,z+.007),new T.Vector3(x+.037,h*.85,z-.018)],.0055,coral);
  }
  for(let i=0;i<7;i++) {
    const x=-1.29+(i%3)*.024,z=-.68+Math.floor(i/3)*.03;
    branch([new T.Vector3(x,.016,z),new T.Vector3(x+.009,.065,z+.012),new T.Vector3(x+(i-3)*.013,.08+.014*(i%3),z+.024)],.010,lilac);
  }
  // Narrow bent blades emerge from rock crevices; no ellipsoid leaves.
  for(let i=0;i<9;i++) {
    const positions=[],indices=[],a=i*2.39996,h=.075+(i%4)*.014,x=-1.30+Math.cos(a)*.035,z=-.55+Math.sin(a)*.07;
    for(let j=0;j<=16;j++) {
      const t=j/16,w=Math.pow(Math.sin(Math.PI*t),.65)*.012,cx=x+Math.cos(a)*t*t*.048,cz=z+Math.sin(a)*t*t*.048;
      positions.push(cx-Math.sin(a)*w,.055+h*Math.sin(t*Math.PI/2),cz+Math.cos(a)*w,cx+Math.sin(a)*w,.055+h*Math.sin(t*Math.PI/2),cz-Math.cos(a)*w);
      if(j<16){const b=j*2;indices.push(b,b+1,b+2,b+1,b+3,b+2);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();add(g,green);
  }
  const batches=new Map<T.Material,T.BufferGeometry[]>();
  for(const child of [...group.children]) {
    const m=child as T.Mesh<T.BufferGeometry,T.Material>;m.updateMatrix();const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);
    const list=batches.get(m.material)??[];list.push(g);batches.set(m.material,list);group.remove(m);m.geometry.dispose();
  }
  for(const [material,parts] of batches) {
    const g=mergeGeometries(parts);if(!g)throw new Error('Refined shoreline: incompatible material batch');
    const mesh=new T.Mesh(g,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);parts.forEach(p=>p.dispose());
  }
  group.userData={source:'src/refined-shore.ts',author:'RayNeo Fishing project',scope:'left shoreline study; no gameplay changes'};
  return group;
}
