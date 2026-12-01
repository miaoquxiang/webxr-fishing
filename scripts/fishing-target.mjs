import {fishPosition,RULES,SPECIES} from '../src/game.ts';

import {wideContains,wideFlight} from '../src/wide-bay.ts';

export function predictBayTarget(fish,launchAt){
  let point=fishPosition(fish,launchAt+RULES.flight);
  for(let i=0;i<5;i++)point=fishPosition(fish,launchAt+wideFlight(point));
  return point;
}

/** Test driver selection only. A quiet bay is normal; invalid trajectory data is not. */
export function fishingTarget(state,bay,xr=false){
  const candidates=[];
  for(const fish of state.fish){
    if(fish.active===false||fish.capturedAt!==null)continue;
    const launchAt=state.time+(xr?.08:0);
    const point=bay&&state.mode==='free'?predictBayTarget(fish,launchAt):fishPosition(fish,launchAt+RULES.flight);
    if(!Number.isFinite(point.x)||!Number.isFinite(point.z))throw new Error(`target trajectory invalid: fish=${fish.id}, species=${fish.species}, at=${state.time}, expected=finite, actual=(${String(point.x)},${String(point.z)})`);
    if(bay?wideContains(point):Math.abs(point.x)<1.05&&Math.abs(point.z)<.7)candidates.push({fish,target:point});
  }
  if(state.mode==='giants'){
    const large=candidates.filter(c=>SPECIES.find(s=>s.id===c.fish.species).hp>1);
    if(large.length)return large.find(c=>c.fish.hp===1)??large[0];
  }
  if(state.mode==='multi'&&candidates.length){
    const score=center=>candidates.reduce((sum,c)=>sum+(Math.hypot(c.target.x-center.target.x,c.target.z-center.target.z)<=RULES.radius-.01?(c.fish.hp===1?100:1):0),0);
    return candidates.reduce((best,c)=>score(c)>score(best)?c:best);
  }
  return candidates.find(c=>c.fish.hp===1)??candidates[0]??null;
}
// Current bay residents return after 4 seconds plus an 8-second entry. Keep net lead and one-second observation margin.
export const quietLimitSeconds=bay=>(bay?4+8:RULES.respawn)+RULES.flight+1;
