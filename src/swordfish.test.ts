import {describe,it,expect} from 'vitest';
import {FishingGame,fishPosition,RULES} from './game';
describe('swordfish opportunity window',()=>{
  it('allows discovery and two legal hits on every generated route and direction',()=>{
    const routes=new Set<string>();
    for(let seed=1;seed<=64;seed++){
      const g=new FishingGame({bay:true,seed});g.advance(26);const f=g.fish.find(f=>f.species==='swordfish'&&f.active)!;expect(f).toBeDefined();const m=f.motion!;routes.add(`${m.route}:${m.direction}`);
      const times:number[]=[];for(let t=m.start;t<m.end;t+=.025)if(g.contains(fishPosition(f,t)))times.push(t);
      expect(times.at(-1)!-times[0]).toBeGreaterThan(10);
      const launch=times[0]+3;const chase=new FishingGame({bay:true,seed});chase.advance(launch);const target=chase.fish.find(f=>f.species==='swordfish'&&f.active)!;
      for(let shot=0;shot<2;shot++){let point=fishPosition(target,chase.time+RULES.flight);for(let i=0;i<5;i++)point=fishPosition(target,chase.time+chase.flightTime(point));expect(chase.cast(point,'test').accepted).toBe(true);chase.advance(Math.max(RULES.cooldown,chase.flightTime(point)));}
      expect(target.hp).toBe(0);expect(chase.collection.swordfish).toBe(1);expect(chase.time).toBeLessThan(times.at(-1)!);
    }
    expect(routes.size).toBe(8);
  });
});
