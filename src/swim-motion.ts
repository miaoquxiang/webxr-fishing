import * as T from 'three';
import type {Point,SpeciesId} from './game';

export const hasSwimStudy=(id:SpeciesId)=>['clownfish','blue-tang','yellow-tang','cardinal','puffer','swordfish','shark','manta'].includes(id);
/** Wrapped finite-angle curvature, independent of frame rate and the +/-pi heading seam. */
export function turningRate(position:(at:number)=>Point,at:number){
  const a=position(at-.18),b=position(at),c=position(at+.18);
  const delta=Math.atan2(c.x-b.x,c.z-b.z)-Math.atan2(b.x-a.x,b.z-a.z);
  return Math.atan2(Math.sin(delta),Math.cos(delta))/.18;
}
export function swimStudyPose(id:SpeciesId,at:number,phase:number,turn=0,trailingTurn=turn){
  if(id==='blue-tang'||id==='yellow-tang'||id==='cardinal'||id==='swordfish'){
    const blue=id==='blue-tang',yellow=id==='yellow-tang',dart=id==='cardinal';
    const omega=blue?.48:yellow?.42:dart?1.1:.32,base=blue?1:yellow?.88:dart?1.1:1.02,variation=blue?.08:yellow?.07:dart?.26:.04;
    const wave=.5+.5*Math.sin(at*omega+phase),bend=Math.tanh(turn*2.5),trail=Math.tanh(trailingTurn*2.5);
    return {clock:at*base+variation/omega*(Math.sin(at*omega+phase)-Math.sin(phase))+phase,cadence:base+variation*Math.cos(at*omega+phase),gain:blue?.80+wave*.20:yellow?.76+wave*.18:dart?.30+Math.pow(wave,3)*.74:.90+wave*.10,bank:-bend*(blue?.085:yellow?.075:dart?.10:.04),lead:bend*(blue?.025:yellow?.022:dart?.035:.008),tailBend:-trail*(blue?.09:yellow?.08:dart?.10:.04),pitch:Math.sin(at*.43+phase)*(dart?.008:blue?.007:yellow?.006:.003)};
  }
  if(id==='puffer'||id==='manta'){
    const hover=id==='puffer',omega=hover?.36:.25,base=hover?.58:.62,variation=hover?.06:.12;
    const effort=.5+.5*Math.sin(at*omega+phase),bend=Math.tanh(turn*2.5),trail=Math.tanh(trailingTurn*2.5);
    return {clock:at*base+variation/omega*(Math.sin(at*omega+phase)-Math.sin(phase))+phase,cadence:base+variation*Math.cos(at*omega+phase),gain:(hover?.50:.78)+effort*(hover?.12:.20),bank:-bend*(hover?.045:.075),lead:bend*(hover?.018:.022),tailBend:-trail*(hover?.045:.05),pitch:Math.sin(at*(hover?.37:.23)+phase)*(hover?.011:.006)};
  }
  const quick=id==='clownfish',omega=quick?.73:.43,base=quick?1.12:.82,variation=quick?.18:.10;
  // Analytic integral: cadence changes continuously without dt integration or per-frame randomness.
  const clock=at*base+variation/omega*(Math.sin(at*omega+phase)-Math.sin(phase))+phase;
  const effort=.5+.5*Math.sin(at*omega+phase),bend=Math.tanh(turn*2.5),trail=Math.tanh(trailingTurn*2.5);
  return {clock,cadence:base+variation*Math.cos(at*omega+phase),gain:(quick?.66:.76)+effort*(quick?.38:.22),bank:-bend*(quick?.12:.10),lead:bend*(quick?.060:.035),tailBend:-trail*(quick?.10:.075),pitch:Math.sin(at*(quick?.61:.29)+phase)*(quick?.014:.009)};
}

/** Reversible additive pose on original joints; caller retains the authoritative fish centre. */
export class SwimMotion {
  private joints:{node:T.Object3D;base:T.Quaternion}[]=[];
  private applied=false;
  private pose:ReturnType<typeof swimStudyPose>|null=null;
  constructor(private id:SpeciesId,model:T.Object3D,private body:T.Group,private mixer:T.AnimationMixer,private phase:number,onMissing:(state:unknown)=>void){
    const required=id==='manta'?['fin_left','fin_right','wingtip_left','wingtip_right','tail','tail_tip']:id==='clownfish'?['tail','fin_left','fin_right']:['body_sway','tail','tail_tip','fin_left','fin_right'];
    const missing=required.filter(name=>!model.getObjectByName(name));
    if(missing.length){const actual:string[]=[];model.traverse(n=>{if(n.name)actual.push(n.name);});onMissing({species:id,expected:required,missing,actual});}
    for(const name of required){const node=model.getObjectByName(name);if(node)this.joints.push({node,base:node.quaternion.clone()});}
  }
  reset(){if(this.applied)for(const {node,base} of this.joints)node.quaternion.copy(base);this.applied=false;this.body.rotation.set(0,0,0);}
  update(at:number,turn=0,trailingTurn=turn){
    this.reset();const pose=swimStudyPose(this.id,at,this.phase,turn,trailingTurn);this.mixer.setTime(pose.clock);
    for(const joint of this.joints){
      joint.base.copy(joint.node.quaternion);const name=joint.node.name;
      joint.node.quaternion.slerpQuaternions(new T.Quaternion(),joint.base,pose.gain);
      if(this.id==='blue-tang'||this.id==='yellow-tang'||this.id==='cardinal'||this.id==='swordfish'){
        // Keep the head/body stable; the original tail chain carries most of the propulsion.
        const scale=name==='body_sway'?(this.id==='swordfish'?.16:this.id==='cardinal'?.22:.30):name.startsWith('fin_')?(this.id==='swordfish'||this.id==='cardinal'?.55:.45):1;
        joint.node.quaternion.slerpQuaternions(new T.Quaternion(),joint.base,pose.gain*scale);
      }
      if(this.id==='puffer'){
        // Authored short fins rotate around local Z; propulsion is independent of the quiet body/tail.
        if(name==='fin_left'||name==='fin_right'){
          const right=name==='fin_right',stroke=at*Math.PI*4.4+this.phase+(right?.22:0),amplitude=.17+.025*Math.sin(at*.31+this.phase);
          joint.node.quaternion.setFromAxisAngle(new T.Vector3(0,0,1),Math.sin(stroke)*amplitude*(right?1:-1));
        }else joint.node.quaternion.slerpQuaternions(new T.Quaternion(),joint.base,pose.gain*.55);
      }
      if(this.id==='manta'&&(name.startsWith('fin_')||name.startsWith('wingtip_'))){
        // Inner wing leads its tip; both sides share a continuous stroke and steer gently into turns.
        const right=name.endsWith('right'),tip=name.startsWith('wingtip_'),stroke=pose.clock*Math.PI*2/1.6-(tip?.85:0),steer=1+(right?1:-1)*Math.tanh(turn*2.5)*.12;
        joint.node.quaternion.setFromAxisAngle(new T.Vector3(0,0,1),Math.sin(stroke)*(tip?.20:.16)*pose.gain*(right?1:-1)*steer);
      }
      const bend=name==='tail'?pose.tailBend:name==='tail_tip'?pose.tailBend*.6:name==='body_sway'?-pose.lead*.5:0;
      if(bend)joint.node.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),bend));
    }
    this.body.rotation.set(pose.pitch,pose.lead,pose.bank);this.applied=true;this.pose=pose;
  }
  snapshot(){return {species:this.id,phase:this.phase,pose:this.pose,body:this.body.rotation.toArray(),joints:this.joints.map(({node})=>({name:node.name,quaternion:node.quaternion.toArray()}))};}
}
