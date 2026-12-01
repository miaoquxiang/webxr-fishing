import { WIDE_BAY } from './wide-bay';
import { BAY } from './bay-config';
import * as T from 'three';
import {fishPosition,type Fish,type Point} from './game';

export function leafBend(at:number,phase:number,height:number){const w=(height/.13)**2;return {x:Math.sin(at*.85+phase)*.008*w,z:Math.sin(at*.61+phase*1.7)*.005*w};}
/** Decorative only: ambient plants keep their roots, wakes follow the simulation clock. */
export class BayLife {
  readonly group=new T.Group();
  private leaves:{mesh:T.Mesh;rest:Float32Array;phase:number;bankZ:number}[]=[];
  private ring=new T.RingGeometry(.94,1,40);
  private wakes:T.Mesh[]=[];
  private touches:{mesh:T.Mesh;at:number;point:Point}[]=[];
  constructor(parent:T.Group){
    this.group.name='bay_life';parent.add(this.group);
    const material=new T.MeshStandardMaterial({color:'#527e69',roughness:.9,side:T.DoubleSide});
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const positions:number[]=[],indices:number[]=[],height=.085+i%3*.016,phase=i*2.399963+side;
      for(let j=0;j<=12;j++){const t=j/12,w=Math.sin(Math.PI*t)*.008;positions.push(-w+t*t*.012,t*height,0,w+t*t*.012,t*height,0);if(j<12){const k=j*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}}
      const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
      const mesh=new T.Mesh(geometry,material);mesh.position.set(side*(1.54+(i%3)*.025),.005,-.94+Math.floor(i/3)*.028);mesh.rotation.y=phase;mesh.receiveShadow=true;this.group.add(mesh);this.leaves.push({mesh,bankZ:mesh.position.z,rest:new Float32Array(geometry.attributes.position.array),phase});
    }
    for(let i=0;i<4;i++)this.wakes.push(this.makeRing('#90d3c8'));
  }
  private makeRing(color:string){const mesh=new T.Mesh(this.ring,new T.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.visible=false;this.group.add(mesh);return mesh;}
  touch(at:number,point:Point){const mesh=this.makeRing('#b7dfd4');this.touches.push({mesh,at,point:{...point}});}
  clear(){for(const t of this.touches){this.group.remove(t.mesh);(t.mesh.material as T.Material).dispose();}this.touches=[];}
  update(ambient:number,at:number,fish:Fish[],visible:boolean,showWakes:boolean,wide=false){
    this.group.visible=visible;
    for(const leaf of this.leaves){leaf.mesh.position.z=leaf.bankZ-(wide?WIDE_BAY.water.z-BAY.water.z:0);
      const p=leaf.mesh.geometry.attributes.position;for(let i=0;i<p.count;i++){const x=leaf.rest[i*3],y=leaf.rest[i*3+1],z=leaf.rest[i*3+2],bend=leafBend(ambient,leaf.phase,y);p.setXYZ(i,x+bend.x,y,z+bend.z);}p.needsUpdate=true;leaf.mesh.geometry.computeVertexNormals();}
    const leaders=fish.filter(f=>f.active&&f.capturedAt===null&&f.motion?.kind==='passage'&&f.motion.offset===0&&f.species!=='swordfish').slice(0,2);
    this.wakes.forEach((mesh,i)=>{const f=leaders[Math.floor(i/2)],age=(at+(i%2)*.8)%1.6,born=at-age,p=f?fishPosition(f,born):null;mesh.visible=!!(showWakes&&f&&born>=f.motion!.start&&p&&Math.abs(p.x)<1.45&&Math.abs(p.z)<(wide?WIDE_BAY:BAY).capture.z);if(p){mesh.position.set(p.x,.104,p.z);mesh.scale.setScalar(.025+age*.035);(mesh.material as T.MeshBasicMaterial).opacity=.10*(1-age/1.6)**2;}});
    for(let i=this.touches.length-1;i>=0;i--){const t=this.touches[i],age=at-t.at;if(age>=1.2){this.group.remove(t.mesh);(t.mesh.material as T.Material).dispose();this.touches.splice(i,1);continue;}t.mesh.visible=showWakes;t.mesh.position.set(t.point.x,.105,t.point.z);t.mesh.scale.setScalar(.06+age*.17);(t.mesh.material as T.MeshBasicMaterial).opacity=.16*(1-age/1.2)**2;}
  }
  snapshot(){return {visible:this.group.visible,leaves:this.leaves.map(l=>({root:l.mesh.position.toArray(),base:Array.from(l.mesh.geometry.attributes.position.array.slice(0,6)),tip:Array.from(l.mesh.geometry.attributes.position.array.slice(-6))})),wakes:this.wakes.filter(w=>w.visible).map(w=>({position:w.position.toArray(),radius:w.scale.x,opacity:(w.material as T.MeshBasicMaterial).opacity})),touches:this.touches.map(t=>({at:t.at,point:t.point,radius:t.mesh.scale.x,visible:t.mesh.visible}))};}
}
