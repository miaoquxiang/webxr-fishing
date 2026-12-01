import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { WIDE_BAY, bankSeat, wideContains, wideFlight } from './wide-bay';
import { FishingGame, RULES, fishPosition } from './game';
import { makeOctopusLoader } from './octopus-loader';
import { makeCannon } from './cannon';

describe('wide bay fishing', () => {
  it('keeps the visible water, legal aim and distance-based flight distinct', () => {
    expect(wideContains({x:0,z:WIDE_BAY.water.z},true)).toBe(true);
    expect(wideContains({x:0,z:WIDE_BAY.water.z})).toBe(false);
    expect(wideFlight({x:0,z:1})).toBe(.60);
    expect(wideFlight({x:0,z:0})).toBeGreaterThan(.60);
    expect(wideFlight({x:0,z:-1.33})).toBe(1.30);
  });

  it('gives opposite seats the same range and sends fish through both new shallows',()=>{
    const game=new FishingGame({bay:true});game.reset('free');
    const depths:number[]=[];
    for(let t=0;t<90;t+=.5)for(const fish of game.fish.filter(f=>f.motion?.kind==='resident')){
      const p=fishPosition(fish,t);depths.push(p.z);
      expect(wideFlight(p)).toBeCloseTo(wideFlight({x:-p.x,z:-p.z},bankSeat(true)));
    }
    expect(Math.min(...depths)).toBeLessThan(-.88);
    expect(Math.max(...depths)).toBeGreaterThan(.88);
  });

  it.each(['quantity','multi','giants'] as const)('retains %s challenge outcomes including the last net', mode=>{
    const play=(bay:boolean)=>{
      const game=new FishingGame({bay,seed:79});game.reset(mode);
      for(const time of [0,1,20,45,89.95]){
        game.advance(time-game.time);
        const fish=game.fish.find(f=>f.active&&f.capturedAt===null&&f.hp===1)!;
        expect(game.cast(fishPosition(fish,time+RULES.flight),'test').accepted).toBe(true);
        expect(game.nets[0].arrivesAt).toBeCloseTo(time+.60);
      }
      game.advance(.06);
      expect(game.completed).toBe(false);
      expect(game.cast({x:0,z:0},'test').accepted).toBe(false);
      game.advance(.60);
      expect(game.completed).toBe(true);
      expect(game.captures).toBeGreaterThan(0);
      return {score:game.score,captures:game.captures,value:game.challengeValue,stars:game.stars,collection:game.collection};
    };
    expect(play(true)).toEqual(play(false));
  });

  it('settles a later near net first using its own timestamp', () => {
    const game=new FishingGame({bay:true});
    game.reset('free');
    game.drainEvents();
    game.cast({x:0,z:-1.33},'test');
    const far=game.nets[0];
    game.advance(RULES.cooldown);
    game.cast({x:0,z:1},'test');
    const near=game.nets[0];
    expect(near.id).toBeGreaterThan(far.id);
    game.advance(near.arrivesAt-game.time);
    expect(game.nets.map(n=>n.id)).toEqual([far.id]);
    game.advance(.4);
    expect(game.drainEvents().filter(e=>e.type==='net.resolved').map(e=>[e.net.id,e.at]))
      .toEqual([[near.id,near.arrivesAt],[far.id,far.arrivesAt]]);
    game.reset('quantity');
    expect(game.wideActive).toBe(true);
    expect(game.flightTime({x:1,z:0})).toBe(RULES.flight);
  });

  it.each([-1,1])('hits a swimming target in the added shallows on side %i',side=>{
    const game=new FishingGame({bay:true});game.reset('free');game.drainEvents();
    for(let i=0;i<600;i++){
      const fish=game.fish.find(f=>f.active&&f.motion?.kind==='resident'&&side*fishPosition(f,game.time).z>1);
      if(fish){
        let point=fishPosition(fish,game.time);
        for(let j=0;j<5;j++)point=fishPosition(fish,game.time+game.flightTime(point));
        expect(point.z*side).toBeGreaterThan(.88);
        expect(game.cast(point,'test').accepted).toBe(true);
        game.advance(game.flightTime(point));
        expect(game.drainEvents().some(e=>e.type==='fish.damaged'&&e.fishId===fish.id)).toBe(true);
        return;
      }
      game.advance(.1);
    }
    throw Error('No fish reached the new shallows');
  });

  it('keeps a resident group in reach of the middle at the start and over time', () => {
    const game=new FishingGame({bay:true});
    game.reset('free');
    expect(game.fish.filter(f=>f.active&&f.hp===1&&Math.abs(fishPosition(f,0).x)<1.55)).not.toHaveLength(0);
    const puffer=game.fish.find(f=>f.active&&f.species==='puffer'&&f.lane===0)!;
    for(let t=0;t<90;t+=.25) {
      const p=fishPosition(puffer,t);
      expect(wideContains(p)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThan(1.53);
    }
  });

  it('completes loading within the fixed cooldown and can fire during the flourish', () => {
    const group=new T.Group(), loader=makeOctopusLoader(group,makeCannon(group,true,true));
    loader.fire(0,3);
    loader.update(.30);
    expect(loader.snapshot().ball).not.toBeNull();
    loader.update(RULES.cooldown);
    expect(loader.snapshot()).toMatchObject({stage:'celebrating',ball:null,netId:3});
    loader.update(.84);
    const previous=loader.snapshot();
    loader.fire(.84,4);
    loader.update(.84);
    expect(loader.snapshot()).toMatchObject({stage:'loading',height:previous.height,lean:previous.lean,netId:4});
    loader.reset();
    expect(loader.snapshot()).toMatchObject({stage:'ready',ball:null,netId:0});
  });

  it.each([false,true])('hands the bundle to the fixed port while aiming, mirrored=%s',mirrored=>{
    const pond=new T.Group(),launcher=makeCannon(pond,true,true);
    const seat=bankSeat(mirrored),sign=mirrored?-1:1;
    launcher.root.position.z=seat.z;
    launcher.root.rotation.y=seat.yaw;
    let clicks=0;
    const loader=makeOctopusLoader(pond,launcher,()=>{clicks++;});
    loader.group.position.set(-.46*sign,.005,seat.z+.03*sign);
    loader.group.rotation.y=seat.yaw;
    expect(loader.tease(0)).toBe(true);
    expect(loader.tease(.2)).toBe(false);
    loader.fire(.25,1);
    expect(loader.tease(.30)).toBe(false);
    const port=launcher.port.getWorldPosition(new T.Vector3());
    const origin=launcher.launchWorld();
    launcher.turret.rotation.y=.85;
    expect(launcher.launchWorld().distanceTo(origin)).toBeGreaterThan(.15);
    expect(launcher.port.getWorldPosition(new T.Vector3()).distanceTo(port)).toBeLessThan(1e-8);
    loader.update(.25+.51);
    const bundle=loader.group.localToWorld(new T.Vector3().fromArray(loader.snapshot().ball!));
    expect(bundle.distanceTo(port)).toBeLessThan(1e-6);
    loader.update(.92);
    loader.update(1.01);
    expect(clicks).toBe(1);
    expect(loader.tease(1.10)).toBe(true);
    expect(loader.snapshot().stage).toBe('peek');
    loader.fire(1.20,2);
    loader.reset();
    loader.update(4);
    expect(clicks).toBe(1);
    expect(loader.snapshot().teases).toBe(0);
  });
});
