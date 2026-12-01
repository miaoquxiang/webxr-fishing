import { WIDE_BAY, wideContains } from './wide-bay';
import * as T from 'three';
import {RULES,type Point} from './game';

export function recoilPose(age:number){const kick=age<0||age>=.22?0:age<.04?Math.sin(age/.04*Math.PI/2):(1-(age-.04)/.18)**2;return {kick,travel:kick*.035,pitch:kick*.035,glow:.65+kick*1.8};}
export function flightPose(origin:{x:number;y:number;z:number},target:Point,age:number,duration=RULES.flight){const t=T.MathUtils.clamp(age/duration,0,1),open=t*t*(3-2*t);return {x:T.MathUtils.lerp(origin.x,target.x,t),y:T.MathUtils.lerp(origin.y,.1,t)+Math.sin(t*Math.PI)*.25,z:T.MathUtils.lerp(origin.z,target.z,t),scale:.10+.90*open,rotation:t*.8};}
export function aimState(valid:boolean|null,cooldown:number,paused:boolean){return paused?'paused':valid===null?'idle':!valid?'outside':cooldown>0?'cooldown':'ready';}

/** Exact rule-radius aim ring; the outside marker always uses the actual ray/plane intersection. */
export class AimReticle {
  readonly group=new T.Group();
  private target=new T.Group();
  private ink=new T.MeshBasicMaterial({color:'#1a4f58',transparent:true,opacity:.65,depthWrite:false,side:T.DoubleSide});
  private color=new T.MeshBasicMaterial({color:'#ffe3a0',transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide});
  private progressMaterial=new T.MeshBasicMaterial({color:'#9ee4dc',transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide});
  private arc:T.Mesh;
  private cross=new T.Group();
  private boundary:T.LineLoop;
  private point:Point|null=null;private valid:boolean|null=null;private drawn=false;private state='idle';private progress=1;
  constructor(parent:T.Group){
    this.group.name='aim_reticle';parent.add(this.group);this.group.add(this.target);this.group.visible=false;
    const ring=(a:number,b:number,m:T.Material)=>{const mesh=new T.Mesh(new T.RingGeometry(a,b,64),m);mesh.rotation.x=-Math.PI/2;this.target.add(mesh);return mesh;};
    ring(RULES.radius-.013,RULES.radius+.003,this.ink);ring(RULES.radius-.010,RULES.radius,this.color);
    this.arc=ring(RULES.radius-.031,RULES.radius-.022,this.progressMaterial);
    this.target.add(this.cross);
    for(let i=0;i<4;i++){const a=i*Math.PI/2,tick=new T.Mesh(new T.BoxGeometry(.028,.002,.007),this.color);tick.position.set(Math.cos(a)*RULES.radius,0,Math.sin(a)*RULES.radius);tick.rotation.y=-a;this.target.add(tick);}
    for(let i=0;i<2;i++){const line=new T.Mesh(new T.BoxGeometry(.026,.002,.003),this.color);line.rotation.y=i*Math.PI/2;this.cross.add(line);}
    const points=[[-WIDE_BAY.capture.x,-WIDE_BAY.capture.z],[WIDE_BAY.capture.x,-WIDE_BAY.capture.z],[WIDE_BAY.capture.x,WIDE_BAY.capture.z],[-WIDE_BAY.capture.x,WIDE_BAY.capture.z]].map(([x,z])=>new T.Vector3(x,.113,z));
    this.boundary=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:'#e5a09a',transparent:true,opacity:.42,depthWrite:false}));this.group.add(this.boundary);

  }
  clear(){this.point=null;this.valid=null;this.drawn=false;this.group.visible=false;}
  setTarget(point:Point,valid:boolean){this.point={...point};this.valid=valid;this.drawn=wideContains(point,true);this.target.position.set(point.x,.116,point.z);}
  update(cooldown:number,paused:boolean,enabled:boolean){
    this.state=aimState(this.valid,cooldown,paused);this.progress=1-T.MathUtils.clamp(cooldown/RULES.cooldown,0,1);this.group.visible=enabled&&this.point!==null;this.target.visible=this.drawn;this.boundary.visible=this.state==='outside';
    this.color.color.set(this.state==='outside'?'#e8a49d':this.state==='ready'?'#ffe3a0':this.state==='paused'?'#8da8ac':'#73a8b5');this.color.opacity=this.state==='cooldown'?.52:.95;this.cross.rotation.y=this.state==='outside'?Math.PI/4:0;
    this.arc.visible=this.state==='cooldown';this.arc.geometry.setDrawRange(0,Math.floor(this.progress*64)*6);
  }
  snapshot(){return {state:this.state,target:this.point,valid:this.valid,visible:this.group.visible,drawn:this.target.visible,progress:this.progress,radius:RULES.radius,boundary:this.boundary.visible};}
}
