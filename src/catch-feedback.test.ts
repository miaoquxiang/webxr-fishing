import {describe,it,expect,vi} from 'vitest';
import * as T from 'three';
import {FishingGame,fishPosition,type GameEvent} from './game';
import {CatchFeedback,hitPose,capturePose} from './catch-feedback';
function events(){const g=new FishingGame();g.fish=[{id:900,species:'shark',hp:1,lane:1,phase:0,bornAt:0,capturedAt:null}];const original={...g.fish[0]},target=fishPosition(original,.6);g.cast(target,'test');g.advance(5);const captured=g.drainEvents().find(e=>e.type==='fish.captured') as Extract<GameEvent,{type:'fish.captured'}>;return {g,original,captured};}
describe('hit and capture feedback',()=>{
  it('holds the spread net through the brief water contact before gathering',()=>{
    expect(capturePose(.04).gather).toBe(0);expect(capturePose(.08).netScale).toBe(1);expect(capturePose(.16).gather).toBeGreaterThan(0);expect(capturePose(.72).scale).toBeCloseTo(.04);
  });
  it('keeps landing-time anchors after the entity has respawned',()=>{
    const {g,original,captured}=events();expect(g.fish[0].id).not.toBe(original.id);expect(captured.position).toEqual(fishPosition(original,.6));expect(captured.target).toEqual(fishPosition(original,.6));expect(Number.isFinite(captured.heading)).toBe(true);
    const saved=structuredClone(captured);g.advance(10);expect(captured).toEqual(saved);
  });
  it('makes hit presentation brief and returns exactly to the original pose',()=>{
    const pose=hitPose(2.08,2);expect(Math.abs(pose.roll)).toBeGreaterThan(.05);expect(pose.wide).toBeGreaterThan(1);expect(pose.tall).toBeLessThan(1);
    expect(hitPose(2.4,2)).toEqual({roll:0,lift:0,wide:1,tall:1});expect(hitPose(2,undefined)).toEqual(hitPose(2.4,2));
  });
  it('gathers fish and closes the net monotonically within a bounded lifetime',()=>{
    const a=capturePose(.1),b=capturePose(.4),c=capturePose(.72);expect(b.gather).toBeGreaterThan(a.gather);expect(b.netScale).toBeLessThan(a.netScale);expect(c.netScale).toBeCloseTo(.35);expect(c.scale).toBeCloseTo(.04);expect(c.lift).toBeCloseTo(0);
  });
  it('freezes on game time and cleans owned splashes without disposing shared fish resources',()=>{
    const {captured}=events(),parent=new T.Group(),feedback=new CatchFeedback(parent),template=new T.Group(),geometry=new T.SphereGeometry(.1),material=new T.MeshBasicMaterial(),disposeGeometry=vi.spyOn(geometry,'dispose'),disposeMaterial=vi.spyOn(material,'dispose');
    const bone=new T.Bone(),fish=new T.SkinnedMesh(geometry,material);template.add(bone,fish);fish.bind(new T.Skeleton([bone]));const originalSkeletonDispose=vi.spyOn(fish.skeleton,'dispose');
    feedback.hit({type:'fish.damaged',at:.6,fishId:1,netId:2,hp:2,species:'shark',position:{x:.2,z:0},heading:0});feedback.capture({...captured,position:{x:.2,z:0},target:{x:0,z:0}},template);
    feedback.update(.72,true);const snapshot=feedback.snapshot();expect(snapshot).toHaveLength(2);expect(snapshot[1].ghostScale).toBeLessThan(1);expect(snapshot[1].position[0]).toBeLessThan(.2);
    let ghostSkeleton:T.Skeleton|undefined;feedback.group.traverse(node=>{if(node instanceof T.SkinnedMesh)ghostSkeleton=node.skeleton;});expect(ghostSkeleton).not.toBe(fish.skeleton);ghostSkeleton!.computeBoneTexture();const ghostDispose=vi.spyOn(ghostSkeleton!,'dispose');
    feedback.update(.72,true);expect(feedback.snapshot()).toEqual(snapshot);feedback.update(1,true);expect(feedback.snapshot()).toHaveLength(1);feedback.clear();expect(feedback.group.children).toHaveLength(0);expect(disposeGeometry).not.toHaveBeenCalled();expect(disposeMaterial).not.toHaveBeenCalled();expect(ghostDispose).toHaveBeenCalledOnce();expect(originalSkeletonDispose).not.toHaveBeenCalled();
    geometry.dispose();material.dispose();for(const node of feedback.templates){const mesh=node as T.Mesh;mesh.geometry.dispose();(mesh.material as T.Material).dispose();}
  });
});
