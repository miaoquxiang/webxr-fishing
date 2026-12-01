import {describe,it,expect,vi} from 'vitest';
import * as T from 'three';
import {SwimMotion,swimStudyPose,turningRate,hasSwimStudy} from './swim-motion';

function rig(){const model=new T.Group(),body=new T.Group();body.add(model);for(const name of ['body_sway','tail','tail_tip','fin_left','fin_right','wingtip_left','wingtip_right']){const bone=new T.Bone();bone.name=name;model.add(bone);}const mixer=new T.AnimationMixer(model),clip=new T.AnimationClip('swim',2,[new T.QuaternionKeyframeTrack('tail.quaternion',[0,1,2],[0,0,0,1,0,Math.sin(.12),0,Math.cos(.12),0,0,0,1]),new T.QuaternionKeyframeTrack('body_sway.quaternion',[0,1,2],[0,0,0,1,0,Math.sin(.06),0,Math.cos(.06),0,0,0,1])]);mixer.clipAction(clip).play();return {model,body,mixer};}
describe('selective swim study',()=>{
  it('measures continuous turns across the heading seam without a full-turn spike',()=>{
    const circle=(t:number)=>({x:Math.sin(t),z:Math.cos(t)});for(let t=-8;t<8;t+=.1)expect(turningRate(circle,t)).toBeCloseTo(1,8);
    expect(turningRate(t=>({x:t,z:0}),5)).toBeCloseTo(0,8);
  });
  it('keeps cadence positive, differentiates species and analytically integrates its changing rate',()=>{
    for(const id of ['clownfish','shark'] as const)for(let at=0;at<600;at+=.37){const p=swimStudyPose(id,at,1.3,2,-2),q=swimStudyPose(id,at+.00001,1.3);expect(p.cadence).toBeGreaterThan(.7);expect(p.cadence).toBeLessThan(1.31);expect((q.clock-p.clock)/.00001).toBeCloseTo(p.cadence,4);expect(Math.abs(p.bank)).toBeLessThanOrEqual(.12);expect(Math.abs(p.lead)).toBeLessThanOrEqual(.06);}
    expect(swimStudyPose('clownfish',5,.1)).not.toEqual(swimStudyPose('clownfish',5,.8));expect(swimStudyPose('clownfish',5,.1).clock).not.toBe(swimStudyPose('shark',5,.1).clock);
  });
  it('does not accumulate additive poses and gives the same final bones regardless of frame partition',()=>{
    const a=rig(),b=rig(),missing=vi.fn(),x=new SwimMotion('shark',a.model,a.body,a.mixer,.8,missing),y=new SwimMotion('shark',b.model,b.body,b.mixer,.8,missing);
    x.update(4,.2,.1);const expected=x.snapshot();for(let i=0;i<100;i++)x.update(4,.2,.1);expect(x.snapshot()).toEqual(expected);
    for(let i=0;i<=360;i++)y.update(i/90,.2,.1);expect(y.snapshot()).toEqual(expected);expect(missing).not.toHaveBeenCalled();
    x.reset();expect(a.body.rotation.toArray()).toEqual([0,0,0,'XYZ']);const restored=a.model.getObjectByName('tail')!.quaternion.clone();a.mixer.setTime(expected.pose!.clock);expect(a.model.getObjectByName('tail')!.quaternion.toArray()).toEqual(restored.toArray());
  });
  it('reports an incomplete targeted rig with expected and actual names without terminating',()=>{
    const state=rig(),missing=vi.fn();state.model.remove(state.model.getObjectByName('tail_tip')!);const motion=new SwimMotion('shark',state.model,state.body,state.mixer,0,missing);expect(missing).toHaveBeenCalledOnce();expect(missing.mock.calls[0][0].missing).toEqual(['tail_tip']);expect(missing.mock.calls[0][0].actual).toContain('tail');expect(()=>motion.update(1)).not.toThrow();
  });
  it('gives puffer short fins a faster independent stroke than manta wings while keeping tails quiet',()=>{
    const crossings:number[]=[];
    for(const id of ['puffer','manta'] as const){const r=rig(),motion=new SwimMotion(id,r.model,r.body,r.mixer,0,()=>{});let previous=0,count=0,maxTail=0;
      for(let at=0;at<8;at+=.025){motion.update(at);const z=r.model.getObjectByName('fin_left')!.quaternion.z;if(z*previous<0)count++;previous=z;maxTail=Math.max(maxTail,Math.abs(r.model.getObjectByName('tail')!.rotation.y));}
      crossings.push(count);expect(maxTail).toBeLessThan(.24);expect(motion.snapshot().pose!.cadence).toBeGreaterThan(.49);
    }
    expect(crossings[0]).toBeGreaterThan(30);expect(crossings[1]).toBeGreaterThan(2);expect(crossings[1]).toBeLessThan(10);
  });
  it('keeps manta wings mirrored in straight glide with a delayed wingtip and bounded steering',()=>{
    const r=rig(),motion=new SwimMotion('manta',r.model,r.body,r.mixer,0,()=>{});motion.update(0);
    expect(r.model.getObjectByName('fin_left')!.rotation.z).toBeCloseTo(0,10);expect(Math.abs(r.model.getObjectByName('wingtip_left')!.rotation.z)).toBeGreaterThan(.1);
    for(let t=0;t<20;t+=.1){motion.update(t);expect(r.model.getObjectByName('fin_left')!.rotation.z+r.model.getObjectByName('fin_right')!.rotation.z).toBeCloseTo(0,10);}
    motion.update(3,10,10);expect(Math.abs(motion.snapshot().pose!.bank)).toBeLessThanOrEqual(.075);expect(Math.abs(r.model.getObjectByName('wingtip_left')!.rotation.z)).toBeLessThan(.23);
  });
  it('freezes and restores both new gaits without drift, including rapid fin strokes',()=>{
    for(const id of ['puffer','manta'] as const){const a=rig(),b=rig(),x=new SwimMotion(id,a.model,a.body,a.mixer,.4,()=>{}),y=new SwimMotion(id,b.model,b.body,b.mixer,.4,()=>{});x.update(3,.15,.1);const snapshot=x.snapshot();for(let i=0;i<90;i++)x.update(3,.15,.1);for(let i=0;i<=270;i++)y.update(i/90,.15,.1);expect(x.snapshot()).toEqual(snapshot);expect(y.snapshot()).toEqual(snapshot);x.reset();expect(a.body.rotation.toArray()).toEqual([0,0,0,'XYZ']);}
  });
  it('covers the complete catalog with positive analytically integrated cadence for the remaining four species',()=>{
    const ids=['blue-tang','yellow-tang','cardinal','swordfish'] as const;
    for(const id of ids){expect(hasSwimStudy(id)).toBe(true);for(let at=0;at<600;at+=.47){const p=swimStudyPose(id,at,.3),q=swimStudyPose(id,at+.00001,.3);expect(p.cadence).toBeGreaterThan(.8);expect(p.cadence).toBeLessThan(1.37);expect((q.clock-p.clock)/.00001).toBeCloseTo(p.cadence,4);}}
    expect(new Set(ids.map(id=>swimStudyPose(id,4,.3).clock)).size).toBe(4);
  });
  it('keeps tang bodies and the swordfish bill steadier than their propulsive tails',()=>{
    for(const id of ['blue-tang','yellow-tang','swordfish'] as const){const r=rig(),motion=new SwimMotion(id,r.model,r.body,r.mixer,0,()=>{});let maxBody=0,maxTail=0;
      for(let t=0;t<12;t+=.05){motion.update(t);maxBody=Math.max(maxBody,Math.abs(r.model.getObjectByName('body_sway')!.rotation.y));maxTail=Math.max(maxTail,Math.abs(r.model.getObjectByName('tail')!.rotation.y));}
      expect(maxBody).toBeLessThan(maxTail*.25);expect(maxTail).toBeGreaterThan(.15);motion.update(3,10,10);if(id==='swordfish'){expect(Math.abs(motion.snapshot().pose!.lead)).toBeLessThanOrEqual(.008);expect(Math.abs(motion.snapshot().pose!.pitch)).toBeLessThanOrEqual(.003);}
    }
  });
  it('gives cardinal a strong short-burst envelope distinct from the steadier tangs',()=>{
    const ranges=['cardinal','blue-tang','yellow-tang'].map(id=>{const gains=Array.from({length:300},(_,i)=>swimStudyPose(id as 'cardinal'|'blue-tang'|'yellow-tang',i*.05,0).gain);return Math.max(...gains)/Math.min(...gains);});expect(ranges[0]).toBeGreaterThan(3);expect(ranges[1]).toBeLessThan(1.3);expect(ranges[2]).toBeLessThan(1.3);
  });
  it('keeps all remaining gaits deterministic under paused repeats and different frame partitions',()=>{
    for(const id of ['blue-tang','yellow-tang','cardinal','swordfish'] as const){const a=rig(),b=rig(),x=new SwimMotion(id,a.model,a.body,a.mixer,.3,()=>{}),y=new SwimMotion(id,b.model,b.body,b.mixer,.3,()=>{});x.update(4,.2,.1);const expected=x.snapshot();for(let i=0;i<120;i++)x.update(4,.2,.1);for(let i=0;i<=360;i++)y.update(i/90,.2,.1);expect(x.snapshot()).toEqual(expected);expect(y.snapshot()).toEqual(expected);}
  });
});
