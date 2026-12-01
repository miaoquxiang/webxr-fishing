import {describe,it,expect} from 'vitest';
import * as T from 'three';
import {AimReticle,aimState,flightPose,recoilPose} from './cast-presentation';
import {makeCannon} from './cannon';
import {RULES} from './game';
function dispose(root:T.Object3D){const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();root.traverse(n=>{if(n instanceof T.Mesh||n instanceof T.Line){geometries.add(n.geometry);for(const m of Array.isArray(n.material)?n.material:[n.material])materials.add(m);}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}
describe('casting presentation',()=>{
  it('responds promptly to a shot and returns to rest before the unchanged net arrival',()=>{
    expect(recoilPose(.04).travel).toBeCloseTo(.035);expect(recoilPose(.04).kick).toBeGreaterThan(recoilPose(.15).kick);expect(recoilPose(.22)).toEqual(recoilPose(-1));expect(recoilPose(RULES.flight).travel).toBe(0);
  });
  it('opens the net monotonically from the actual muzzle and lands at the rules target at 0.6 seconds',()=>{
    const origin={x:.12,y:.18,z:.81},target={x:-1.2,z:-.65},start=flightPose(origin,target,0),end=flightPose(origin,target,RULES.flight);expect([start.x,start.y,start.z]).toEqual([origin.x,origin.y,origin.z]);expect(end.x).toBeCloseTo(target.x);expect(end.z).toBeCloseTo(target.z);expect(end.y).toBeCloseTo(.1);expect(end.scale).toBe(1);
    let scale=0;for(let t=0;t<=.6;t+=.005){const p=flightPose(origin,target,t);expect(p.scale).toBeGreaterThanOrEqual(scale);expect(p.y).toBeLessThan(.85);scale=p.scale;}
  });
  it('distinguishes outside, cooldown, ready and paused without granting permission to fire',()=>{
    expect(aimState(false,.3,false)).toBe('outside');expect(aimState(true,.3,false)).toBe('cooldown');expect(aimState(true,0,false)).toBe('ready');expect(aimState(true,0,true)).toBe('paused');expect(aimState(null,0,false)).toBe('idle');
  });
  it('shows the exact rule radius and actual out-of-range point without clamping it',()=>{
    const parent=new T.Group(),reticle=new AimReticle(parent);reticle.setTarget({x:1.55,z:0},false);reticle.update(0,false,true);expect(reticle.snapshot()).toMatchObject({target:{x:1.55,z:0},state:'outside',radius:RULES.radius,boundary:true,drawn:true});reticle.setTarget({x:3,z:0},false);reticle.update(0,false,true);expect(reticle.snapshot()).toMatchObject({target:{x:3,z:0},drawn:false,boundary:true});reticle.setTarget({x:.2,z:.1},true);reticle.update(RULES.cooldown/2,false,true);expect(reticle.snapshot().progress).toBeCloseTo(.5);reticle.update(0,false,true);expect(reticle.snapshot().state).toBe('ready');reticle.clear();reticle.update(0,false,true);expect(reticle.snapshot().visible).toBe(false);dispose(parent);
  });
  it('gets the muzzle from the actual transformed cannon and freezes recoil at the same game time',()=>{
    const parent=new T.Group();parent.position.set(1,-.5,-2);parent.rotation.x=.4;parent.scale.setScalar(.45);const cannon=makeCannon(parent,true);parent.updateMatrixWorld(true);const expected=new T.Vector3(0,.18,.82-.045-.262).applyMatrix4(parent.matrixWorld);expect(cannon.launchWorld().distanceTo(expected)).toBeLessThan(1e-10);cannon.fire(2);cannon.update(2.04,true);const pose=cannon.snapshot();cannon.update(2.04,true);expect(cannon.snapshot()).toEqual(pose);cannon.update(2.3,true);expect(cannon.snapshot().barrel[2]).toBe(-.045);dispose(parent);
  });
  it('clears the previous shot when a new round resets its time origin',()=>{
    const parent=new T.Group(),cannon=makeCannon(parent,true);cannon.fire(1);cannon.update(1.04,true);expect(cannon.snapshot().barrel[2]).toBeGreaterThan(-.045);cannon.reset();cannon.update(1.04,true);expect(cannon.snapshot().barrel[2]).toBe(-.045);expect(cannon.snapshot().pitch).toBe(0);dispose(parent);
  });
});
