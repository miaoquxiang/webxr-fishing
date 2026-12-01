import type { Fish, SpeciesId, Point } from './game.ts';

export interface BayMotion {
  kind:'resident'|'passage'; route:number; direction:number;
  start:number; speed:number; offset:number; lateral:number; end:number;
  entryStart?:number;
  wide?:boolean;
  schoolPhase?:number; memberPhase?:number;
}
export interface BayEvent {type:'bay.school.entered'|'bay.fish.departed'|'bay.resident.replaced';at:number;seed:number;fishId?:number;fishIds?:number[];school?:number;route?:number;species?:SpeciesId}
const small:SpeciesId[]=['clownfish','blue-tang','yellow-tang','cardinal'];
// All routes meet the same two physical water passages. Lookup length gives constant speed.
function curve(route:number,t:number):Point {
  const a={x:-1.88,z:-.08},b={x:-.65,z:route%2?.65:-.62},c={x:.65,z:route<2?-.62:.65},d={x:1.88,z:.08},u=1-t;
  return {x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,z:u*u*u*a.z+3*u*u*t*b.z+3*u*t*t*c.z+t*t*t*d.z};
}
const routes=Array.from({length:4},(_,route)=>{let length=0;const points=Array.from({length:161},(_,i)=>curve(route,i/160));return points.map((p,i)=>{if(i)length+=Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z);return {...p,d:length};});});
function widenRoute(point: Point): Point {
  // Keep the passage mouths fixed and spread fish through both new shallows.
  const t = Math.min(1, Math.max(0, (1.60 - Math.abs(point.x)) / 1.0));
  return { x: point.x, z: point.z * (1 + 1.18 * t*t*(3-2*t)) };
}

const wideRoutes = routes.map(route => {
  let length = 0;
  const points = route.map(widenRoute);
  return points.map((p, i) => {
    if (i) length += Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z);
    return {...p,d:length};
  });
});
export function bayPosition(fish:Fish,at:number):Point {
  const m=fish.motion!;
  if(m.kind==='resident') {
    const x=fish.species==='puffer'?.62:1.10,z=fish.species==='puffer'?.33:.57;
    const center=fish.species==='puffer'?(fish.lane===0?-.25:.25):0;
    const toPool=(p:Point)=>m.wide?widenRoute(p):p;
    if(m.entryStart!==undefined&&at<m.start){const q=(at-m.entryStart)/8,u=1-q;
      return toPool({x:u*u*u*(-1.88)+3*u*u*q*(-1.58)+3*u*q*q*(-x)+q*q*q*(-x),z:u*u*u*(-.08)+3*u*u*q*(-.08)+3*u*q*q*(center+z*m.speed*8/3)+q*q*q*center});
    }
    const t=(at-m.start)*m.speed+fish.phase;
    return toPool({x:Math.cos(t)*x,z:Math.sin(t)*z+center});
  }
  const age=at-m.start,schoolPhase=m.schoolPhase??0,memberPhase=m.memberPhase??0;
  // Slow bounded formation changes are functions of simulation time, not per-frame randomness.
  const breathing=m.schoolPhase===undefined?0:Math.sin(age*.27+schoolPhase);
  const slip=m.memberPhase===undefined?0:.022*Math.sin(age*.5+memberPhase);
  const lateral=m.lateral*(1+.20*breathing)+(m.memberPhase===undefined?0:.015*Math.sin(age*.55+memberPhase));
  const path=(m.wide?wideRoutes:routes)[m.route],length=path.at(-1)!.d,d=age*m.speed-m.offset*(1+.08*breathing)+slip;
  const distance=m.direction>0?d:length-d;
  let i=1;while(i<path.length-1&&path[i].d<distance)i++;
  const q=(distance-path[i-1].d)/(path[i].d-path[i-1].d);
  // Offset the school in the original passage, then expand it as a group.
  // This keeps members moving forward as the channel opens into the wide water.
  const route=routes[m.route],a=route[i-1],b=route[i],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz);
  const along=a.d+(b.d-a.d)*q;
  const approach=Math.max(0,Math.min(1,Math.min(along,route.at(-1)!.d-along)/1.2)),spread=approach*approach*(3-2*approach);
  const point={x:a.x+dx*q-dz/n*lateral*spread,z:a.z+dz*q+dx/n*lateral*spread};
  return m.wide?widenRoute(point):point;
}
export class BayPopulation {
  private state:number;private cursor=0;
  private schools:{indices:number[];next:number;route:number}[]=[];
  private swordNext:number;
  readonly fish:Fish[];readonly seed:number;
  private spawn:(f:Fish,at:number)=>void;private emit:(e:BayEvent)=>void;
  private readonly wide:boolean;
  constructor(fish:Fish[],seed:number,spawn:(f:Fish,at:number)=>void,emit:(e:BayEvent)=>void, wide=false) {
    this.wide=wide;this.fish=fish;this.seed=seed;this.spawn=spawn;this.emit=emit;
    this.state=seed>>>0;fish.forEach(f=>{f.active=false;f.motion=undefined;});
    for(const species of ['puffer','shark','manta'] as SpeciesId[]) {
      fish.filter(f=>f.species===species).slice(0,species==='puffer'?2:1).forEach((f,i)=>{
        f.active=true;f.phase=species==='manta'?Math.PI:species==='puffer'?i*Math.PI+.7:0;f.lane=i;
        f.motion={wide:this.wide||undefined,kind:'resident',route:0,direction:1,start:0,speed:species==='puffer'?.14:.10,offset:0,lateral:0,end:Infinity};
      });
    }
    this.schools=[{indices:[],next:0,route:0},{indices:[],next:0,route:2}];
    this.enter(0,0,14);this.enter(1,0,24);this.swordNext=18+this.random()*8;
  }
  private random(){this.state=(Math.imul(this.state,1664525)+1013904223)>>>0;return this.state/4294967296;}
  private enter(school:number,at:number,initialAge=0) {
    const group=this.schools[school];let species:SpeciesId;
    do{species=small[this.cursor++%small.length];}while(this.fish.some(f=>f.species===species&&f.active&&f.capturedAt===null));
    const count=4+(this.random()<.5?0:1),route=Math.floor(this.random()*4),direction=school===0?1:-1,speed=.115+this.random()*.025;
    group.indices=[];group.route=route;
    this.fish.forEach((f,i)=>{if(f.species!==species||group.indices.length>=count)return;
      const member=group.indices.length,offset=member*.28,lateral=(member%2?1:-1)*.12;
      f.motion={wide:this.wide||undefined,kind:'passage',route,direction,start:at-initialAge,speed,offset,lateral,end:at-initialAge+((this.wide?wideRoutes:routes)[route].at(-1)!.d+offset+.20)/speed};
      f.motion.schoolPhase=(this.seed*.0001+route*1.7+school*.8)%(2*Math.PI);f.motion.memberPhase=member*1.3+f.motion.schoolPhase;
      this.spawn(f,at);group.indices.push(i);
    });
    group.next=Infinity;this.emit({type:'bay.school.entered',at,seed:this.seed,school,route,species,fishIds:group.indices.map(i=>this.fish[i].id)});
  }
  nextBoundary() {
    return Math.min(this.swordNext,...this.schools.map(g=>g.next),...this.fish.map(f=>f.active&&f.motion?.kind==='passage'?f.motion.end:Infinity),...this.fish.map(f=>f.motion?.kind==='resident'&&f.capturedAt!==null?f.capturedAt+4:Infinity));
  }
  step(at:number) {
    for(const f of this.fish) {
      if(f.active&&f.motion?.kind==='passage'&&f.motion.end<=at){f.active=false;this.emit({type:'bay.fish.departed',at,seed:this.seed,fishId:f.id,route:f.motion.route,species:f.species});}
      if(f.motion?.kind==='resident'&&f.capturedAt!==null&&f.capturedAt+4<=at){this.spawn(f,at);f.motion.entryStart=at;f.motion.start=at+8;f.phase=Math.PI;this.emit({type:'bay.resident.replaced',at,seed:this.seed,fishId:f.id,species:f.species});}
    }
    for(let i=0;i<this.schools.length;i++) {
      const group=this.schools[i];
      if(group.next===Infinity&&group.indices.every(j=>!this.fish[j].active||this.fish[j].capturedAt!==null))group.next=at+2+this.random()*2;
      if(group.next<=at)this.enter(i,at);
    }
    if(this.swordNext<=at){const f=this.fish.find(f=>f.species==='swordfish')!,route=Math.floor(this.random()*4),speed=.26;
      f.motion={wide:this.wide||undefined,kind:'passage',route,direction:this.random()<.5?1:-1,start:at,speed,offset:0,lateral:0,end:at+((this.wide?wideRoutes:routes)[route].at(-1)!.d+.20)/speed};this.spawn(f,at);
      this.swordNext=at+18+this.random()*8;this.emit({type:'bay.school.entered',at,seed:this.seed,school:2,route,species:f.species});
    }
  }
}
