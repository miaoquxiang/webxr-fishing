import { describe,it,expect } from 'vitest';
import { FishingGame,fishPosition,RULES } from './game';
import { WIDE_BAY } from './wide-bay';
import { BAY } from './bay-config';
import { fitBayDistance,referenceVerticalFov } from './bay-view';
import * as T from 'three';
import {makeBayScenery} from './bay-scenery';
const live=(g:FishingGame)=>g.fish.filter(f=>f.active&&f.capturedAt===null);
describe('open bay rules',()=>{
  it('keeps the asymmetric shore within the fitted bounds and the fish passages clear',()=>{
    const scene=makeBayScenery(new T.Group()),west=scene.group.getObjectByName('west_overhang')!,east=scene.group.getObjectByName('east_overhang')!;
    const a=new T.Box3().setFromObject(west),b=new T.Box3().setFromObject(east);expect(a.max.y).toBeGreaterThan(b.max.y+.03);
    for(const object of [west,east]){const bounds=new T.Box3().setFromObject(object);expect(bounds.min.y).toBeGreaterThan(.16);expect(Math.max(Math.abs(bounds.min.x),Math.abs(bounds.max.x))).toBeLessThan(2.09);}
    scene.group.traverse(object=>{if(object.name.startsWith('channel_support')){const bounds=new T.Box3().setFromObject(object);expect(Math.min(Math.abs(bounds.min.z),Math.abs(bounds.max.z))).toBeGreaterThan(BAY.channelWidth/2);}});
    const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();scene.group.traverse(n=>{if(n instanceof T.Mesh){geometries.add(n.geometry);for(const m of Array.isArray(n.material)?n.material:[n.material])materials.add(m);}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
  });
  it('fits the full tilted bounds at the reference FOV with platform eye offsets',()=>{
    const bounds=new T.Box3(new T.Vector3(-2.09,-.3,-1.28),new T.Vector3(2.09,.85,1.48)),rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),BAY.tilt),ty=Math.tan(referenceVerticalFov*Math.PI/360),tx=ty*16/9;
    for(const padding of [0,.032]){const d=fitBayDistance(bounds,rotation,BAY.scale,tx,ty,padding),down=Math.tan(BAY.centerDown);
      for(const side of [-1,1])for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
        const p=new T.Vector3(x,y,z).multiplyScalar(BAY.scale).applyQuaternion(rotation);p.x-=side*padding;p.y-=d*down;p.z-=d;
        expect(Math.abs(p.x/(-p.z*tx))).toBeLessThanOrEqual(.8+1e-8);expect(Math.abs(p.y/(-p.z*ty))).toBeLessThanOrEqual(.8+1e-8);
      }
    }
  });
  it('is opt-in and retains the original challenge population and render bindings',()=>{
    expect(new FishingGame().fish).toHaveLength(24);
    const g=new FishingGame({bay:true}),refs=[...g.fish];expect(live(g).length).toBeGreaterThanOrEqual(12);
    g.reset('quantity');expect(g.bayActive).toBe(false);expect(live(g)).toHaveLength(24);
    expect(g.contains({x:1.3,z:0})).toBe(true);g.reset('free');expect(g.bayActive).toBe(true);
    expect(g.fish.every((f,i)=>f===refs[i])).toBe(true);
  });
  it('replays seeds and event boundaries identically across frame rates',()=>{
    const a=new FishingGame({bay:true,seed:79}),b=new FishingGame({bay:true,seed:79});a.drainEvents();b.drainEvents();
    a.advance(240);for(let i=0;i<2400;i++)b.advance(.1);
    expect(a.drainEvents()).toEqual(b.drainEvents());
    a.fish.forEach((f,i)=>{expect(f.id).toBe(b.fish[i].id);expect(fishPosition(f,a.time).x).toBeCloseTo(fishPosition(b.fish[i],b.time).x,8);});
    expect(new FishingGame({bay:true,seed:80}).fish.map(f=>f.motion)).not.toEqual(new FishingGame({bay:true,seed:79}).fish.map(f=>f.motion));
  });
  it('keeps stable populations, species rotation and finite positions over repeated passages',()=>{
    const g=new FishingGame({bay:true,seed:1}),seen=new Set<string>();
    for(let i=0;i<1800;i++){g.advance(.2);const fish=live(g);expect(fish.length).toBeLessThanOrEqual(15);
      for(const f of fish){const p=fishPosition(f,g.time);expect(Number.isFinite(p.x+p.z)).toBe(true);expect(Math.abs(p.z)).toBeLessThan(WIDE_BAY.water.z);if(f.motion?.kind==='passage'&&Math.abs(p.x)>1.6&&Math.abs(p.x)<1.9)expect(Math.abs(p.z)).toBeLessThan(.245);if(Math.abs(p.x)<1.45)seen.add(f.species);}
    }expect(seen.size).toBe(8);
  });
  it('retains resident identity and damage through turns, and replaces captured residents after four seconds',()=>{
    const g=new FishingGame({bay:true}),f=g.fish.find(f=>f.species==='shark'&&f.active)!,id=f.id;
    g.cast(fishPosition(f,RULES.flight),'test');g.advance(g.nets[0].arrivesAt-g.time);expect(f.hp).toBe(2);g.advance(65);expect(f.hp).toBe(2);expect(f.id).toBe(id);
    for(let i=0;i<2;i++){g.cast(fishPosition(f,g.time+RULES.flight),'test');g.advance(Math.max(RULES.cooldown,g.nets[0].arrivesAt-g.time));}
    expect(f.capturedAt).not.toBeNull();g.advance(4);expect(f.id).not.toBe(id);expect(f.hp).toBe(3);
    expect(fishPosition(f,g.time).x).toBeLessThan(-1.8);
    const join=f.motion!.start,a=fishPosition(f,join-.0001),b=fishPosition(f,join+.0001);expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeLessThan(.0001);
  });
  it('ends swordfish pursuits at departure and gives the next entry a fresh identity and full hp',()=>{
    const g=new FishingGame({bay:true,seed:1});g.advance(26);const f=g.fish.find(f=>f.species==='swordfish'&&f.active)!;expect(f).toBeDefined();
    const id=f.id;f.hp=1;const end=f.motion!.end;g.advance(end-g.time);expect(f.active).toBe(false);
    g.advance(26);expect(f.id).not.toBe(id);expect(f.hp).toBe(2);
  });
  it('uses the expanded target boundary and resolves fish at arrival without counting dormant slots',()=>{
    const g=new FishingGame({bay:true});expect(g.contains({x:BAY.capture.x,z:.88})).toBe(true);expect(g.contains({x:1.451,z:0})).toBe(false);
    const f=g.fish.find(f=>f.species==='puffer'&&f.active)!,target=fishPosition(f,RULES.flight);g.cast(target,'test');g.advance(g.nets[0].arrivesAt-g.time-.001);expect(f.hp).toBe(2);g.advance(.001);expect(f.hp).toBe(1);
    expect(g.drainEvents().filter(e=>e.type==='fish.damaged').every(e=>g.fish.find(f=>f.id===e.fishId)?.active)).toBe(true);
  });
  it('turns residents continuously without a zero-speed reversal',()=>{
    const g=new FishingGame({bay:true});for(const f of g.fish.filter(f=>f.motion?.kind==='resident'))for(let t=0;t<70;t+=.5){const a=fishPosition(f,t),b=fishPosition(f,t+.01);expect(Math.hypot(b.x-a.x,b.z-a.z)).toBeGreaterThan(.0001);}
  });
  it('lets schools gently gather and spread without reversing along their passage',()=>{
    const g=new FishingGame({bay:true,seed:79}),school=g.fish.filter(f=>f.active&&f.species==='clownfish');
    const gaps:number[]=[],changes:number[]=[];
    const rigid=school.map(f=>({...f,motion:{...f.motion!,schoolPhase:undefined,memberPhase:undefined}}));
    for(let t=0;t<8;t+=.1){const a=fishPosition(school[0],t),b=fishPosition(school[1],t),c=fishPosition(rigid[0],t),d=fishPosition(rigid[1],t),gap=Math.hypot(a.x-b.x,a.z-b.z);gaps.push(gap);changes.push(Math.abs(gap-Math.hypot(c.x-d.x,c.z-d.z)));
      for(const f of school){const p=fishPosition(f,t),q=fishPosition(f,t+.01);expect((q.x-p.x)*f.motion!.direction).toBeGreaterThan(0);}
    }
    expect(Math.max(...gaps)-Math.min(...gaps)).toBeGreaterThan(.01);
    expect(Math.max(...changes)).toBeGreaterThan(.015);
    expect(Math.min(...gaps)).toBeGreaterThan(.23);
  });
});
