import {describe,it,expect} from 'vitest';
import {FishingGame,RULES} from '../src/game.ts';
import {fishingTarget,quietLimitSeconds} from './fishing-target.mjs';
describe('real-rule target availability for the browser driver',()=>{
  it('observes legitimate quiet gaps in the seeded bay without assuming a target every frame',()=>{
    for(const xr of [false,true]){const game=new FishingGame({bay:true,seed:20261114});let gaps=0,start=null,max=0;
      while(game.time<300){const target=fishingTarget(game,true,xr);if(target){if(start!==null){gaps++;max=Math.max(max,game.time-start);start=null;}expect(game.cast(target.target,'driver-test').accepted).toBe(true);game.advance(RULES.cooldown);}else{start??=game.time;game.advance(.25);}game.drainEvents();}
      expect(gaps).toBeGreaterThan(0);expect(max).toBeLessThan(quietLimitSeconds(true));
    }
  });
  it('keeps inactive placeholders out of input and exposes invalid active trajectories',()=>{
    const game=new FishingGame({bay:true,seed:20261114}),fish=game.fish.find(f=>f.active&&f.capturedAt===null);fish.motion.speed=NaN;expect(()=>fishingTarget(game,true)).toThrow('expected=finite');fish.active=false;expect(()=>fishingTarget(game,true)).not.toThrow();
  });
  it('plays all challenge rules to a completed result with relevant captures',()=>{
    for(const xr of [false,true])for(const mode of ['quantity','multi','giants']){
      const game=new FishingGame({bay:true});game.reset(mode);
      while(!game.completed){const target=fishingTarget(game,true,xr);if(target&&game.remaining>0)expect(game.cast(target.target,'challenge-driver').accepted).toBe(true);game.advance(xr?.97:.85);game.drainEvents();}
      expect(game.time).toBeGreaterThanOrEqual(90);expect(game.shots).toBeGreaterThan(0);expect(game.captures).toBeGreaterThan(0);expect(game.stars,`${mode}, xr=${xr}, value=${game.challengeValue}`).toBeGreaterThanOrEqual(1);
    }
  });
});
