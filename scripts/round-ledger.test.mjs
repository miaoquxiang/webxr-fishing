import {it,expect} from 'vitest';
import {RoundLedger} from './round-ledger.mjs';
const snap=(mode,frame,shots,captures,time=0,completed=false)=>({counters:{frames:frame},game:{mode,shots,captures,time,completed}});
it('retains real round endpoints and cumulative counters across a declared reset',()=>{
  const ledger=new RoundLedger();ledger.begin(snap('quantity',100,0,0));expect(ledger.observe(snap('quantity',200,10,4,10))).toMatchObject({shots:10,captures:4,roundId:0});ledger.finish(snap('quantity',10000,90,40,90,true));
  expect(ledger.begin(snap('multi',10002,0,0))).toMatchObject({shots:90,captures:40,roundId:1});expect(ledger.observe(snap('multi',10100,2,3,1))).toMatchObject({shots:92,captures:43});expect(ledger.rounds[0].final.game.shots).toBe(90);
});
it('exposes unannounced counter or mode resets and refuses unfinished challenge boundaries',()=>{
  const ledger=new RoundLedger();ledger.begin(snap('giants',10,3,1,4));
  expect(()=>ledger.observe(snap('giants',11,0,0,0))).toThrow('shots regressed');expect(()=>ledger.observe(snap('free',11,3,1,4))).toThrow('mode changed');expect(()=>ledger.finish(snap('giants',12,4,1,5))).toThrow('actually finish');expect(()=>ledger.begin(snap('free',13,0,0))).toThrow('close the current');
});
