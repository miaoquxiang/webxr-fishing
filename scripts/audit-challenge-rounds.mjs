/** Independent reconstruction from recorded game snapshots, not the driver's running totals. */
export function auditChallengeRounds(phase,events,{minimumCycles=1,requireSettling=false}={}){
  const checks=[],prefix=phase.mode,check=(id,pass,state)=>checks.push({id:`${prefix}.${id}`,pass:!!pass,state});
  const rounds=phase.rounds,order=['quantity','multi','giants','free'];
  check('round-order',Array.isArray(rounds)&&rounds.length>=minimumCycles*4&&rounds.length%4===0&&rounds.every((r,i)=>r.id===i&&r.mode===order[i%4]),{minimumCycles,actual:rounds?.map(r=>({id:r.id,mode:r.mode}))});
  if(!Array.isArray(rounds)||rounds.length<4||rounds.length%4||rounds.some(r=>!r.baseline||!r.final))return {checks,shots:null,captures:null};
  const source=events.filter(e=>e.surfaceMode===phase.mode).map(e=>e.event),thresholds={quantity:[15,30,45],multi:[3,4,5],giants:[3,6,9]};
  let shots=0,captures=0,previousFrame=phase.baseline.counters.frames,totalWallMs=0;
  for(const round of rounds){
    const id=`round-${round.id}`,base=round.baseline,end=round.final,b=base.game,f=end.game,wallMs=round.endedMonotonicMs-round.startedMonotonicMs;
    check(`${id}.identity`,b.mode===round.mode&&f.mode===round.mode&&base.counters.frames>=previousFrame&&end.counters.frames>=base.counters.frames,{mode:round.mode,baselineFrame:base.counters.frames,finalFrame:end.counters.frames});
    check(`${id}.counters`,['shots','captures','time'].every(k=>Number.isFinite(b[k])&&Number.isFinite(f[k])&&f[k]>=b[k]),{before:{shots:b.shots,captures:b.captures,time:b.time},after:{shots:f.shots,captures:f.captures,time:f.time}});
    check(`${id}.played`,f.shots>b.shots&&f.captures>b.captures,{shots:f.shots-b.shots,captures:f.captures-b.captures});
    check(`${id}.real-time`,Number.isFinite(wallMs)&&wallMs>0&&wallMs>=(f.time-b.time)*1000-250,{wallMs,gameSeconds:f.time-b.time});totalWallMs+=wallMs;
    const starts=source.filter(e=>e.type==='round.started'&&e.frame<=base.counters.frames&&(round.id===0||e.frame>=previousFrame));
    const start=starts.at(-1);check(`${id}.input-boundary`,!!start&&start.state.mode===round.mode&&(round.id===0||starts.length===1),{starts:starts.map(e=>({frame:e.frame,mode:e.state.mode}))});
    if(round.mode!=='free'){
      const completed=source.filter(e=>e.type==='round.completed'&&e.frame>=base.counters.frames&&e.frame<=end.counters.frames);
      const stars=thresholds[round.mode]?.filter(t=>f.value>=t).length;
      check(`${id}.completed`,f.completed===true&&f.remaining===0&&f.time>=90&&f.time<=90.60001&&f.nets.length===0&&f.stars===stars&&f.stars>=1,{completed:f.completed,time:f.time,remaining:f.remaining,nets:f.nets.length,value:f.value,stars:f.stars});
      check(`${id}.completion-event`,completed.length===1&&completed[0].state.mode===round.mode&&['value','stars','score'].every(k=>completed[0].state[k]===f[k]),{events:completed});
      const saved=round.persistedSave?.best?.[round.mode];
      check(`${id}.persisted-result`,f.save.state==='saved'&&round.persistedSave?.version===1&&!!saved&&saved.value>=f.value&&saved.stars>=f.stars&&saved.score>=f.score&&JSON.stringify(round.persistedSave.best)===JSON.stringify(f.save.data.best),{actual:saved,expected:{value:f.value,stars:f.stars,score:f.score}});
      if(requireSettling){const settled=round.settled;check(`${id}.visual-settled`,!!settled&&settled.counters.frames>end.counters.frames&&settled.game.time===f.time&&settled.game.score===f.score&&settled.game.shots===f.shots&&settled.game.captures===f.captures&&settled.counters.errors===0&&settled.metrics.invalid===0&&settled.audio.failures===0&&round.settledFeedback?.nets.length===0,{frame:settled?.counters.frames,feedbackNets:round.settledFeedback?.nets.length,gameTime:settled?.game.time});}
    }
    else if(round!==rounds.at(-1))check(`${id}.free-interval`,f.time-b.time>=60,{gameSeconds:f.time-b.time});
    for(const s of [base,end]){
      check(`${id}.state-${s.counters.frames}`,s.counters.errors===0&&s.metrics.invalid===0&&s.audio.failures===0&&s.metrics.visibility==='visible'&&s.game.screen==='play'&&!s.game.paused,{frame:s.counters.frames,errors:s.counters.errors,screen:s.game.screen,paused:s.game.paused});
      check(`${id}.resources-${s.counters.frames}`,s.metrics.resources.geometries<=phase.baseline.metrics.resources.geometries+8&&s.metrics.resources.textures<=phase.baseline.metrics.resources.textures+2,{resources:s.metrics.resources});
    }
    shots+=f.shots-b.shots;captures+=f.captures-b.captures;previousFrame=end.counters.frames;
  }
  check('round-wall-coverage',totalWallMs<=phase.elapsedSeconds*1000+250,{totalWallMs,phaseSeconds:phase.elapsedSeconds});
  let previousId=0,previousGame=phase.baseline.game,previousActivity={shots:0,captures:0};
  for(const [index,s] of [phase.baseline,...phase.samples,phase.final].entries()){
    const activity=s.activity,round=rounds[activity?.roundId],id=`activity-${index}`;
    if(!round){check(id,false,{reason:'missing/invalid round id',activity});continue;}
    const earlier=rounds.slice(0,round.id),expected={roundId:round.id,mode:round.mode,shots:earlier.reduce((sum,r)=>sum+r.final.game.shots-r.baseline.game.shots,0)+s.game.shots-round.baseline.game.shots,captures:earlier.reduce((sum,r)=>sum+r.final.game.captures-r.baseline.game.captures,0)+s.game.captures-round.baseline.game.captures};
    check(id,JSON.stringify(activity)===JSON.stringify(expected)&&s.game.mode===round.mode&&s.counters.frames>=round.baseline.counters.frames&&s.counters.frames<=round.final.counters.frames&&activity.shots>=previousActivity.shots&&activity.captures>=previousActivity.captures,{actual:activity,expected,frame:s.counters.frames});
    check(`${id}.within-round`,round.id===previousId?['shots','captures','time'].every(k=>s.game[k]>=previousGame[k]):round.id===previousId+1,{previousRound:previousId,actualRound:round.id,previousShots:previousGame.shots,actualShots:s.game.shots});
    previousId=round.id;previousGame=s.game;previousActivity=activity;
  }
  check('round-endpoints',rounds[0].baseline.counters.frames===phase.baseline.counters.frames&&rounds.at(-1).final.counters.frames===phase.final.counters.frames,{first:rounds[0].baseline.counters.frames,last:rounds.at(-1).final.counters.frames});
  return {checks,shots,captures};
}
