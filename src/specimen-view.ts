import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {SPECIES,type SpeciesId} from './game';
import {ceramic} from './art-materials';
import {SwimMotion,hasSwimStudy} from './swim-motion';

/** Cached original fish, displayed by select-only controls. Resources remain owned by the game. */
export class SpecimenView {
  readonly group=new T.Group();
  private models=new Map<SpeciesId,{pivot:T.Group;sizer:T.Group;mixer:T.AnimationMixer;floor:number;motion:SwimMotion|null;time:number}>();
  private id:SpeciesId='clownfish';private angle=0;
  constructor(parent:T.Group,private onMissing:(state:unknown)=>void=state=>console.error('collection.motion.rig.missing',state)){
    this.group.name='collection_specimen';parent.add(this.group);this.group.visible=false;
    const base=new T.Mesh(new T.CylinderGeometry(.53,.56,.035,64),ceramic('#e6d6b3'));base.position.set(0,.12,.05);base.receiveShadow=true;this.group.add(base);
    const trim=new T.Mesh(new T.TorusGeometry(.535,.006,8,64),new T.MeshStandardMaterial({color:'#c6a35a',metalness:.6,roughness:.3}));trim.rotation.x=Math.PI/2;trim.position.set(0,.135,.05);this.group.add(trim);
  }
  register(id:SpeciesId,template:T.Object3D,clip:T.AnimationClip){
    const pivot=new T.Group(),sizer=new T.Group(),model=clone(template),size=SPECIES.find(s=>s.id===id)!.size,body=new T.Group();body.add(model);sizer.add(body);sizer.scale.setScalar(.95/size);sizer.updateMatrixWorld(true);
    const floor=new T.Box3().setFromObject(sizer).min.y,mixer=new T.AnimationMixer(model);mixer.clipAction(clip).play();pivot.add(sizer);this.group.add(pivot);pivot.visible=false;
    const motion=hasSwimStudy(id)?new SwimMotion(id,model,body,mixer,SPECIES.findIndex(s=>s.id===id)*.71,this.onMissing):null;
    this.models.set(id,{pivot,sizer,mixer,floor,motion,time:0});
  }
  select(id:SpeciesId){if(!this.models.has(id)){this.models.forEach(m=>m.pivot.visible=false);return false;}this.id=id;this.angle=0;this.models.forEach((m,key)=>m.pivot.visible=key===id);return true;}
  turn(){this.angle=(this.angle+1)%8;}
  update(dt:number){if(!this.group.visible)return;const entry=this.models.get(this.id);if(!entry)return;entry.time+=dt;if(entry.motion)entry.motion.update(entry.time);else entry.mixer.update(dt);entry.pivot.position.set(0,.21-entry.floor,.05);entry.pivot.rotation.y=-Math.PI/2+this.angle*Math.PI/4+entry.time*.22;}
  snapshot(){const entry=this.models.get(this.id);return {visible:this.group.visible,id:this.id,angle:this.angle,loaded:this.models.size,motion:entry?.motion?.snapshot(),displayed:[...this.models].filter(([,m])=>m.pivot.visible).map(([id])=>id),position:entry?.pivot.position.toArray(),scale:entry?.sizer.scale.toArray()};}
}
