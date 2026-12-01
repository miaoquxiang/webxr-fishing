import { wideContains, wideFlight } from './wide-bay.ts';
import { BayPopulation, bayPosition, type BayMotion, type BayEvent } from './bay-population.ts';
/** Pond-local XZ rules, independent of rendering, DOM and XR. Times are seconds. */
export type Point = { x: number; z: number };
export const SPECIES = [
  { id: 'clownfish', name: '小丑鱼', hp: 1, score: 10, size: 0.22 },
  { id: 'blue-tang', name: '蓝吊', hp: 1, score: 10, size: 0.22 },
  { id: 'yellow-tang', name: '黄吊', hp: 1, score: 10, size: 0.22 },
  { id: 'cardinal', name: '天竺鲷', hp: 1, score: 15, size: 0.2 },
  { id: 'puffer', name: '河豚', hp: 2, score: 30, size: 0.28 },
  { id: 'swordfish', name: '剑鱼', hp: 2, score: 35, size: 0.32 },
  { id: 'shark', name: '鲨鱼', hp: 3, score: 60, size: 0.38 },
  { id: 'manta', name: '鳐鱼', hp: 3, score: 60, size: 0.4 },
] as const;
export type SpeciesId = typeof SPECIES[number]['id'];
export const CHALLENGES = [
  { id: 'quantity', name: '丰收海湾', description: '90 秒内累计捕获', targets: [15, 30, 45] },
  { id: 'multi', name: '一网丰收', description: '90 秒内创造单网捕获纪录', targets: [3, 4, 5] },
  { id: 'giants', name: '大鱼猎手', description: '90 秒内捕获耐久超过 1 的大鱼', targets: [3, 6, 9] },
] as const;
export type Mode = 'free' | typeof CHALLENGES[number]['id'];
export const ROUND_SECONDS = 90;
export function starsFor(mode: Mode, value: number) {
  const challenge = CHALLENGES.find(c => c.id === mode);
  return challenge ? challenge.targets.filter(t => value >= t).length : 0;
}
export const RULES = { radius: 0.25, cooldown: 0.65, flight: 0.6, respawn: 4, comboWindow: 3.5 };
export interface Fish {
  id: number; species: SpeciesId; hp: number; phase: number; lane: number;
  bornAt: number; capturedAt: number | null;
  active?: boolean; motion?: BayMotion;
}
export interface Net { id: number; target: Point; launchedAt: number; arrivesAt: number }
export interface FishImpact {position:Point;heading:number}
export type GameEvent =
  | BayEvent
  | { type: 'round.completed'; at: number; mode: Mode; value: number; stars: number; score: number }
  | { type: 'simulation.invalidDelta'; at: number; actual: string; expected: string }
  | { type: 'net.launched'; at: number; net: Net; source: string }
  | { type: 'net.resolved'; at: number; net: Net; damaged: number[]; captured: number[]; combo: number }
  | ({ type: 'fish.damaged'; at: number; fishId: number; netId: number; hp: number;species:SpeciesId } & FishImpact)
  | ({ type: 'fish.captured'; at: number; fishId: number; netId: number; species: SpeciesId; score: number;target:Point } & FishImpact)
  | { type: 'fish.spawned'; at: number; fishId: number; species: SpeciesId };

export function definition(id: SpeciesId) { return SPECIES.find(s => s.id === id)!; }
export function fishPosition(fish: Fish, at: number): Point {
  if(fish.motion)return bayPosition(fish,at);
  const t = (at - fish.bornAt) * (fish.lane === 2 ? -0.21 : 0.24) + fish.phase;
  return { x: Math.sin(t) * 0.82, z: Math.cos(t * 2) * 0.12 + (fish.lane - 1) * 0.38 };
}
export function isInPond(p: Point) { return Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.x) <= 1.05 && Math.abs(p.z) <= 0.7; }
export function inNet(fish: Point, target: Point) { return Math.hypot(fish.x - target.x, fish.z - target.z) <= RULES.radius; }

export class FishingGame {
  time = 0;
  fish: Fish[] = [];
  nets: Net[] = [];
  score = 0;
  captures = 0;
  shots = 0;
  combo = 0;
  bestMulti = 0;
  bigCaptures = 0;
  mode: Mode = 'free';
  completed = false;
  collection: Partial<Record<SpeciesId, number>> = {};
  private nextId = 1;
  private readyAt = 0;
  private lastCapture = -Infinity;
  private events: GameEvent[] = [];
  private population?:BayPopulation;
  get wideActive(){return this.options.bay===true;}
  flightTime(target:Point){return this.wideActive&&this.mode==='free'?wideFlight(target,this.options.seat):RULES.flight;}
  get bayActive(){return !!this.population;}
  contains(p:Point){return this.wideActive?wideContains(p):isInPond(p);}

  readonly options:{bay?:boolean;seed?:number;seat?:{x:number;z:number;yaw:number}};
  constructor(options:{bay?:boolean;seed?:number;seat?:{x:number;z:number;yaw:number}}={}) {
    this.options=options;
    for (let lane = 0; lane < 3; lane++) for (let i = 0; i < 8; i++) {
      const species = SPECIES[(i + lane * 3) % SPECIES.length];
      this.fish.push({ id: this.nextId++, species: species.id, hp: species.hp, lane,
        phase: i / 8 * Math.PI * 2 + lane * 0.3, bornAt: 0, capturedAt: null });
    }
    if(options.bay){
      for(const species of SPECIES.filter(s=>s.hp===1))for(let i=0;i<2;i++)this.fish.push({id:this.nextId++,species:species.id,hp:species.hp,lane:0,phase:0,bornAt:0,capturedAt:null});
      this.enableBay();
    }
  }
  private enableBay(){this.population=new BayPopulation(this.fish,this.options.seed??20261114,(f,at)=>{
    f.id=this.nextId++;f.hp=definition(f.species).hp;f.bornAt=at;f.capturedAt=null;f.active=true;
    this.events.push({type:'fish.spawned',at,fishId:f.id,species:f.species});
  },event=>this.events.push(event),true);}

  get cooldownRemaining() { return Math.max(0, this.readyAt - this.time); }
  get remaining() { return this.mode === 'free' ? Infinity : Math.max(0, ROUND_SECONDS - this.time); }
  get challengeValue() { return this.mode === 'giants' ? this.bigCaptures : this.mode === 'multi' ? this.bestMulti : this.captures; }
  get stars() { return starsFor(this.mode, this.challengeValue); }

  reset(mode: Mode) {
    const fresh = new FishingGame();
    // Preserve render bindings to the population slots; entities receive fresh run IDs.
    this.fish.forEach((fish, i) => Object.assign(fish, fresh.fish[i]??{id:fish.id,hp:definition(fish.species).hp,bornAt:0,capturedAt:null}, {active:i<24,motion:undefined}));
    this.time = 0; this.nets = []; this.score = 0; this.captures = 0; this.shots = 0;
    this.combo = 0; this.bestMulti = 0; this.bigCaptures = 0; this.collection = {};
    this.mode = mode; this.completed = false; this.readyAt = 0; this.lastCapture = -Infinity;
    this.nextId = Math.max(...this.fish.map(f=>f.id))+1; this.events = [];this.population=undefined;
    if(this.options.bay&&mode==='free')this.enableBay();
  }

  cast(target: Point, source: string): { accepted: boolean; reason?: string } {
    if (this.completed || this.remaining === 0) return { accepted: false, reason: 'round-ended' };
    if (!this.contains(target)) return { accepted: false, reason: 'outside-pond' };
    if (this.time < this.readyAt) return { accepted: false, reason: 'cooldown' };
    const net: Net = { id: this.nextId++, target: { ...target }, launchedAt: this.time, arrivesAt: this.time + this.flightTime(target) };
    this.nets.push(net);
    if(this.wideActive&&this.mode==='free')this.nets.sort((a,b)=>a.arrivesAt-b.arrivesAt||a.id-b.id);
    this.readyAt = this.time + RULES.cooldown; this.shots++;
    this.events.push({ type: 'net.launched', at: this.time, net, source });
    return { accepted: true };
  }

  /** Resolve scheduled arrivals/respawns at their actual timestamps, even across long frames. */
  advance(dt: number) {
    if (!Number.isFinite(dt) || dt < 0) {
      this.events.push({ type: 'simulation.invalidDelta', at: this.time, actual: String(dt), expected: 'finite nonnegative seconds' });
      return false;
    }
    if (this.completed) return true;
    // Challenge expiry is a normal game boundary. Already-launched nets finish their flight.
    const end = this.mode === 'free' ? this.time + dt : Math.min(this.time + dt, ROUND_SECONDS + RULES.flight);
    while (true) {
      const net = this.nets[0];
      const respawnAt = this.population?this.population.nextBoundary():Math.min(...this.fish.map(f => f.capturedAt === null ? Infinity : f.capturedAt + RULES.respawn));
      const next = Math.min(net?.arrivesAt ?? Infinity, respawnAt);
      if (next > end || !Number.isFinite(next)) break;
      this.time = next;
      // New spawns at a timestamp exist before a net landing at that same timestamp.
      if(this.population)this.population.step(next);
      else for (const fish of this.fish) if (fish.capturedAt !== null && fish.capturedAt + RULES.respawn <= next) {
        fish.id = this.nextId++; fish.hp = definition(fish.species).hp; fish.bornAt = next; fish.capturedAt = null;
        this.events.push({ type: 'fish.spawned', at: next, fishId: fish.id, species: fish.species });
      }
      if (net && net.arrivesAt <= next) { this.nets.shift(); this.resolve(net);this.population?.step(next); }
    }
    this.time = end;
    if (this.mode !== 'free' && this.time >= ROUND_SECONDS && this.nets.length === 0) {
      this.completed = true;
      this.events.push({ type: 'round.completed', at: this.time, mode: this.mode, value: this.challengeValue, stars: this.stars, score: this.score });
    }
    return true;
  }

  private resolve(net: Net) {
    const caught: Fish[] = []; const damaged: number[] = [];
    const impacts=new Map<number,FishImpact>();
    for (const fish of this.fish) {
      if (fish.active===false||fish.capturedAt !== null)continue;
      const position=fishPosition(fish,net.arrivesAt);if(!inNet(position,net.target))continue;
      const next=fishPosition(fish,net.arrivesAt+.01),impact={position,heading:Math.atan2(next.x-position.x,next.z-position.z)};impacts.set(fish.id,impact);
      fish.hp--; damaged.push(fish.id);
      this.events.push({ type: 'fish.damaged', at: this.time, fishId: fish.id, netId: net.id, hp: fish.hp,species:fish.species,...impact });
      if (fish.hp === 0) { fish.capturedAt = this.time; caught.push(fish); }
    }
    if (caught.length) {
      this.combo = this.time - this.lastCapture <= RULES.comboWindow ? Math.min(3, this.combo + 1) : 1;
      this.lastCapture = this.time;
      for (const fish of caught) {
        const score = definition(fish.species).score * this.combo;
        this.score += score; this.captures++;
        if (definition(fish.species).hp > 1) this.bigCaptures++;
        this.collection[fish.species] = (this.collection[fish.species] ?? 0) + 1;
        this.events.push({ type: 'fish.captured', at: this.time, fishId: fish.id, netId: net.id, species: fish.species, score,target:{...net.target},...impacts.get(fish.id)! });
      }
      this.bestMulti = Math.max(this.bestMulti, caught.length);
    } else this.combo = 0;
    this.events.push({ type: 'net.resolved', at: this.time, net, damaged, captured: caught.map(f => f.id), combo: this.combo });
  }

  drainEvents() { const result = this.events; this.events = []; return result; }
}
