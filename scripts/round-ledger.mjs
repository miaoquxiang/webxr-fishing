import assert from 'node:assert/strict';

/** Observe actual game counters; only an explicit closed/opened round permits a reset. */
export class RoundLedger {
  rounds=[];
  current=null;
  last=null;
  completed={shots:0,captures:0};
  begin(snapshot){
    assert.equal(this.current,null,'close the current round before opening another');
    assert.ok(['quantity','multi','giants','free'].includes(snapshot.game.mode));
    const previous=this.rounds.at(-1);
    if(previous)assert.ok(snapshot.counters.frames>=previous.final.counters.frames,'frame counter reset between rounds');
    const round={id:this.rounds.length,mode:snapshot.game.mode,startedAt:new Date().toISOString(),startedMonotonicMs:performance.now(),baseline:snapshot};
    this.rounds.push(round);this.current=round;this.last=snapshot;
    return this.observe(snapshot);
  }
  observe(snapshot){
    assert.ok(this.current,'an observed round must be open');
    assert.equal(snapshot.game.mode,this.current.mode,'mode changed without an explicit round boundary');
    for(const key of ['shots','captures','time'])assert.ok(Number.isFinite(snapshot.game[key])&&snapshot.game[key]>=this.last.game[key],`round ${this.current.id}: ${key} regressed, previous=${this.last.game[key]}, actual=${snapshot.game[key]}, frame=${snapshot.counters.frames}`);
    assert.ok(snapshot.counters.frames>=this.last.counters.frames,'frame counter regressed');this.last=snapshot;
    return {roundId:this.current.id,mode:this.current.mode,shots:this.completed.shots+snapshot.game.shots-this.current.baseline.game.shots,captures:this.completed.captures+snapshot.game.captures-this.current.baseline.game.captures};
  }
  finish(snapshot){
    const activity=this.observe(snapshot);
    if(this.current.mode!=='free')assert.equal(snapshot.game.completed,true,'challenge must actually finish before switching');
    this.current.final=snapshot;this.current.endedAt=new Date().toISOString();this.current.endedMonotonicMs=performance.now();this.completed={shots:activity.shots,captures:activity.captures};this.current=null;this.last=null;
    return activity;
  }
}
