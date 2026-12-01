import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {RULES,type GameEvent,type Point} from './game';

export function hitPose(at:number,hitAt:number|undefined) {
  if(hitAt===undefined||at<hitAt||at-hitAt>=.32)return {roll:0,lift:0,wide:1,tall:1};
  const q=(at-hitAt)/.32,w=Math.sin(Math.PI*q);
  return {roll:Math.sin(q*Math.PI*2)*w*.14,lift:w*.008,wide:1+w*.07,tall:1-w*.06};
}
export function capturePose(age:number) {
  const q=T.MathUtils.clamp((age-.08)/.64,0,1),g=q*q*(3-2*q);
  return {gather:g,scale:1-g*.96,lift:Math.sin(q*Math.PI)*.105,netScale:1-g*.65};
}
type Hit=Extract<GameEvent,{type:'fish.damaged'}>;
type Capture=Extract<GameEvent,{type:'fish.captured'}>;
const CAPTURE_LIFETIME=.72;
interface CapturePool {label:string;capacity:number;free:T.Group[];all:T.Group[];active:Set<T.Group>;misses:number;maxActive:number;textures:number}
interface Effect {node:T.Group;born:number;kind:'hit'|'capture';fishId:number;origin:Point;target:Point;ring:T.Mesh;drops:T.Mesh[];ghost?:T.Group;pool?:CapturePool}
/** Owns splash resources; captured fish share immutable species geometry/materials. */
export class CatchFeedback {
  readonly group=new T.Group();
  private effects:Effect[]=[];
  private pools=new Map<T.Object3D,CapturePool>();
  private ring=new T.TorusGeometry(1,.018,6,48);
  private drop=new T.SphereGeometry(1,10,8);
  private hitMaterial=new T.MeshBasicMaterial({color:'#aee4e2',transparent:true,depthWrite:false});
  private captureMaterial=new T.MeshBasicMaterial({color:'#f6d18a',transparent:true,depthWrite:false});
  readonly templates:T.Object3D[];
  constructor(parent:T.Group,private onPoolIssue:(state:unknown)=>void=state=>console.error('capture.pool.invalid',state)){this.group.name='catch_feedback';parent.add(this.group);this.templates=[new T.Mesh(this.ring,this.hitMaterial),new T.Mesh(this.drop,this.captureMaterial)];}
  private ghost(template:T.Object3D){const ghost=new T.Group();ghost.add(clone(template));return ghost;}
  private skeletons(ghost:T.Object3D){const skeletons=new Set<T.Skeleton>();ghost.traverse(node=>{if(node instanceof T.SkinnedMesh)skeletons.add(node.skeleton);});return skeletons;}
  /** Capacity covers existing effects plus every in-flight net that can resolve after a long callback. */
  prepare(template:T.Object3D,slots:number,prewarm:(texture:T.Texture)=>void,label:string,maxFlight=RULES.flight){
    const capacity=slots*(Math.ceil(CAPTURE_LIFETIME/RULES.cooldown)+Math.ceil(maxFlight/RULES.cooldown));
    if(!Number.isSafeInteger(capacity)||capacity<1||this.pools.has(template))throw new Error(`capture pool: expected positive fresh capacity, label=${label}, slots=${slots}, capacity=${capacity}`);
    const pool:CapturePool={label,capacity,free:[],all:[],active:new Set(),misses:0,maxActive:0,textures:0};
    try{for(let i=0;i<capacity;i++){const ghost=this.ghost(template);pool.all.push(ghost);ghost.updateMatrixWorld(true);for(const skeleton of this.skeletons(ghost)){skeleton.update();if(!skeleton.boneTexture)skeleton.computeBoneTexture();skeleton.boneTexture!.name=`capture/${label}/${i}`;prewarm(skeleton.boneTexture!);pool.textures++;}pool.free.push(ghost);}}
    catch(error){for(const ghost of pool.all)for(const skeleton of this.skeletons(ghost))skeleton.dispose();throw error;}
    this.pools.set(template,pool);
  }
  private splash(kind:'hit'|'capture',fishId:number,at:number,origin:Point,target:Point){
    const node=new T.Group(),material=(kind==='hit'?this.hitMaterial:this.captureMaterial).clone(),ring=new T.Mesh(this.ring,material);ring.rotation.x=-Math.PI/2;node.add(ring);
    const drops=Array.from({length:kind==='hit'?5:8},()=>{const drop=new T.Mesh(this.drop,material);node.add(drop);return drop;});this.group.add(node);
    const effect:Effect={node,born:at,kind,fishId,origin:{...origin},target:{...target},ring,drops};this.effects.push(effect);return effect;
  }
  hit(event:Hit){this.splash('hit',event.fishId,event.at,event.position,event.position);}
  capture(event:Capture,template:T.Object3D){
    const effect=this.splash('capture',event.fishId,event.at,event.position,event.target),pool=this.pools.get(template);let ghost=pool?.free.pop();
    if(!ghost){if(pool){pool.misses++;this.onPoolIssue({kind:'exhausted',label:pool.label,capacity:pool.capacity,active:pool.active.size,fishId:event.fishId,at:event.at,activeFishIds:[...pool.active].map(node=>node.userData.captureFishId)});}ghost=this.ghost(template);if(pool)pool.all.push(ghost);}
    if(pool){pool.active.add(ghost);pool.maxActive=Math.max(pool.maxActive,pool.active.size);effect.pool=pool;}
    ghost.position.set(0,0,0);ghost.scale.setScalar(1);ghost.rotation.set(0,event.heading,0);ghost.userData.captureSerial=(ghost.userData.captureSerial??0)+1;ghost.userData.captureFishId=event.fishId;ghost.userData.captureAt=event.at;effect.node.add(ghost);effect.ghost=ghost;
  }
  private release(effect:Effect){this.group.remove(effect.node);(effect.ring.material as T.Material).dispose();if(effect.ghost){if(effect.pool){effect.ghost.removeFromParent();if(effect.pool.active.delete(effect.ghost))effect.pool.free.push(effect.ghost);else this.onPoolIssue({kind:'duplicate-release',label:effect.pool.label,fishId:effect.fishId,at:effect.born});}else for(const skeleton of this.skeletons(effect.ghost))skeleton.dispose();}}
  clear(){for(const effect of this.effects)this.release(effect);this.effects=[];}
  update(at:number,visible:boolean){
    this.group.visible=visible;
    for(let i=this.effects.length-1;i>=0;i--){const e=this.effects[i],age=at-e.born,duration=e.kind==='hit'?.36:CAPTURE_LIFETIME,q=T.MathUtils.clamp(age/duration,0,1);
      if(age>=duration){this.release(e);this.effects.splice(i,1);continue;}
      const pose=capturePose(age),g=e.kind==='capture'?pose.gather:0;
      e.node.position.set(T.MathUtils.lerp(e.origin.x,e.target.x,g),.025,T.MathUtils.lerp(e.origin.z,e.target.z,g));
      e.ring.position.y=.077;e.ring.scale.setScalar((e.kind==='hit'?.045:.075)*(1+q));(e.ring.material as T.Material).opacity=(1-q)*.8;
      e.drops.forEach((drop,j)=>{const a=j/e.drops.length*Math.PI*2,r=(e.kind==='hit'?.035:.055)*(1+q);drop.position.set(Math.cos(a)*r,.07+Math.sin(Math.PI*q)*.05,Math.sin(a)*r);drop.scale.set(.006*(1-q),.010*(1-q),.006*(1-q));});
      if(e.ghost){e.ghost.position.y=pose.lift;e.ghost.scale.setScalar(pose.scale);}
    }
  }
  snapshot(){return this.effects.map(e=>({kind:e.kind,fishId:e.fishId,born:e.born,position:e.node.position.toArray(),ghostScale:e.ghost?.scale.x,ghostLift:e.ghost?.position.y}));}
  poolSnapshot(){return [...this.pools.values()].map(p=>({label:p.label,capacity:p.capacity,created:p.all.length,free:p.free.length,active:p.active.size,misses:p.misses,maxActive:p.maxActive,textures:p.textures}));}
}
