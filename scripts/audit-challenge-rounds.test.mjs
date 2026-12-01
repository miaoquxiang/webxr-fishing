import {it,expect} from 'vitest';
import {auditChallengeRounds} from './audit-challenge-rounds.mjs';
function recorded(cycles=1){
  const modes=Array.from({length:cycles},()=>['quantity','multi','giants','free']).flat(),rounds=[],events=[],samples=[];let frame=100,shots=0,captures=0,clock=0;
  const state=(mode,frame,shots,captures,time)=>({counters:{frames:frame,errors:0},metrics:{invalid:0,visibility:'visible',resources:{geometries:10,textures:20}},audio:{failures:0},game:{mode,shots,captures,time,screen:'play',paused:false,completed:false,remaining:90-time,nets:[],score:50,value:mode==='quantity'?20:3,stars:1,save:{state:'saved',data:{best:{[mode]:{value:mode==='quantity'?20:3,stars:1,score:50}}}}}});
  for(const [i,mode] of modes.entries()){
    const duration=mode==='free'?(i===modes.length-1?20:60):90,base=state(mode,frame,0,0,0),mid=state(mode,frame+100,25,5,duration/2),end=state(mode,frame+duration*100,50,10,duration);
    if(mode!=='free'){end.game.completed=true;end.game.remaining=0;}
    base.activity={roundId:i,mode,shots,captures};mid.activity={roundId:i,mode,shots:shots+25,captures:captures+5};shots+=50;captures+=10;end.activity={roundId:i,mode,shots,captures};
    const settled=structuredClone(end);settled.counters.frames+=10;
    rounds.push({id:i,mode,baseline:base,final:end,startedMonotonicMs:clock,endedMonotonicMs:clock+duration*1000,persistedSave:{version:1,best:end.game.save.data.best},settled,settledFeedback:{nets:[]}});samples.push(mid);
    events.push({surfaceMode:'desktop',event:{type:'round.started',frame,state:{mode}}});if(mode!=='free')events.push({surfaceMode:'desktop',event:{type:'round.completed',frame:end.counters.frames,state:{mode,value:end.game.value,stars:1,score:50}}});
    frame=end.counters.frames+2;clock+=duration*1000+500;
  }
  return {phase:{mode:'desktop',baseline:rounds[0].baseline,final:rounds.at(-1).final,rounds,samples,elapsedSeconds:clock/1000+1},events};
}
it('reconstructs totals from endpoint snapshots across explicit mode resets',()=>{
  const {phase,events}=recorded(),audit=auditChallengeRounds(phase,events);expect(audit.checks.filter(c=>!c.pass)).toEqual([]);expect(audit.shots).toBe(200);expect(audit.captures).toBe(40);
});
it('rejects counter regression inside a round even with a coherent forged running total',()=>{
  const {phase,events}=recorded(),bad=structuredClone(phase.samples[1]);bad.game.shots=2;bad.counters.frames++;bad.activity.shots=52;phase.samples.splice(2,0,bad);
  expect(auditChallengeRounds(phase,events).checks.some(c=>c.id.endsWith('within-round')&&!c.pass)).toBe(true);
});
it('rejects missing completion, unsaved result, inflated totals and accelerated game time',()=>{
  const {phase,events}=recorded();events.splice(1,1);phase.rounds[1].persistedSave.best.multi.score=1;phase.final.activity.captures++;phase.rounds[2].endedMonotonicMs=phase.rounds[2].startedMonotonicMs+100;
  const failed=auditChallengeRounds(phase,events).checks.filter(c=>!c.pass).map(c=>c.id);
  for(const suffix of ['round-0.completion-event','round-1.persisted-result','round-2.real-time','activity-5'])expect(failed).toContain(`desktop.${suffix}`);
});
it('audits repeated complete cycles and rejects missing visual settling or a short free interval',()=>{
  const {phase,events}=recorded(2),options={minimumCycles:2,requireSettling:true};expect(auditChallengeRounds(phase,events,options).checks.filter(c=>!c.pass)).toEqual([]);
  phase.rounds[4].settledFeedback.nets.push({});phase.rounds[3].final.game.time=59;
  const failed=auditChallengeRounds(phase,events,options).checks.filter(c=>!c.pass).map(c=>c.id);expect(failed).toContain('desktop.round-4.visual-settled');expect(failed).toContain('desktop.round-3.free-interval');
});
