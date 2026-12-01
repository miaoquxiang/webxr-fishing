import { SPECIES, CHALLENGES, type SpeciesId } from './game';
import { emptyGarden, DECORATIONS, GARDEN_SLOTS, totalCaptured, type GardenLayout } from './garden';

export const SAVE_KEY = 'rayneo-fishing-webxr.save.v2';
export interface SaveData {
  version: 2;
  collection: Partial<Record<SpeciesId, number>>;
  freeCatches: number;
  display: ({species:SpeciesId;x:number;z:number}|null)[];
  best: Record<string, { value: number; stars: number; score: number }>;
  garden: GardenLayout;
  settings: { volume: number; helpSeen: boolean };
}
export interface StoragePort { getItem(key: string): string | null; setItem(key: string, value: string): void }
export function emptySave(): SaveData { return { version: 2, freeCatches:0, display:Array(16).fill(null), collection: {}, best: {}, garden: emptyGarden(), settings: { volume: 1, helpSeen: false } }; }
function count(value: unknown) { return Number.isSafeInteger(value) && (value as number) >= 0; }
export function parseSave(raw: string): SaveData {
  const data = JSON.parse(raw);
  if (!data || data.version !== 2 || !data.collection || typeof data.collection !== 'object' || Array.isArray(data.collection) || !data.best || typeof data.best !== 'object' || Array.isArray(data.best)) throw new Error('存档结构或版本不支持');
  for (const [key, value] of Object.entries(data.collection)) {
    if (!SPECIES.some(s => s.id === key) || !count(value)) throw new Error(`鱼类计数无效：${key}=${String(value)}`);
  }
  for (const [key, value] of Object.entries(data.best)) {
    const best = value as SaveData['best'][string];
    if (!CHALLENGES.some(c => c.id === key) || !best || !count(best.value) || !count(best.score) || !count(best.stars) || best.stars > 3) throw new Error(`挑战成绩无效：${key}`);
  }
  if(!count(data.freeCatches)||data.freeCatches>totalCaptured(data.collection))throw new Error('自由捕鱼累计数无效');
  if(!Array.isArray(data.display)||data.display.length!==16)throw new Error('展示鱼容量无效');
  const used=new Map<string,number>();
  for(const fish of data.display){
    if(fish===null)continue;
    if(!fish||!SPECIES.some(s=>s.id===fish.species)||!Number.isFinite(fish.x)||!Number.isFinite(fish.z)||Math.abs(fish.x)>1.65||Math.abs(fish.z)>1.5)throw new Error('展示鱼位置无效');
    const n=(used.get(fish.species)??0)+1;
    if(n>(data.collection[fish.species]??0))throw new Error('展示数量超出收藏');
    used.set(fish.species,n);
  }
  if (!data.settings || !Number.isInteger(data.settings.volume) || data.settings.volume < 0 || data.settings.volume > 3 || typeof data.settings.helpSeen !== 'boolean') throw new Error('音量或引导设置无效');
  if (!Array.isArray(data.garden) || data.garden.length !== GARDEN_SLOTS.length) throw new Error('鱼池布置位数量无效');
  for (const [slot, item] of data.garden.entries()) {
    if (item === null) continue;
    const definition = DECORATIONS.find(d => d.id === item?.decoration);
    if (!definition || totalCaptured(data.collection) < definition.required || !Number.isInteger(item.rotation) || item.rotation < 0 || item.rotation > 3) throw new Error(`鱼池布置无效：slot=${slot}`);
  }
  return data;
}

/** Failures remain visible and block subsequent automatic writes until an explicit user action. */
export class SaveStore {
  data = emptySave();
  state: 'new' | 'saved' | 'failed' | 'corrupt' = 'new';
  error = '';
  original: string | null = null;
  private loadFailed = false;
  private fishEdits=new Set<number>();
  markFishEdited(index:number){this.fishEdits.add(index);}
  private gardenEdits = new Set<number>();
  private settingsEdited = false;
  markGardenEdited(slot: number) { this.gardenEdits.add(slot); }
  markSettingsEdited() { this.settingsEdited = true; }
  constructor(private storage: StoragePort, private onError: (state: string, error: string) => void) {
    try {
      this.original = storage.getItem(SAVE_KEY);
      if (this.original !== null) { this.data = parseSave(this.original); this.state = 'saved'; }
    } catch (e) { this.loadFailed = this.original === null; this.fail(this.loadFailed ? 'failed' : 'corrupt', e); }
  }
  private fail(state: 'failed' | 'corrupt', e: unknown) {
    this.state = state; this.error = String(e); this.onError(state, this.error);
  }
  save() {
    if (this.state === 'failed' || this.state === 'corrupt') return false;
    try { this.storage.setItem(SAVE_KEY, JSON.stringify(this.data)); this.state = 'saved'; this.error = ''; return true; }
    catch (e) { this.fail('failed', e); return false; }
  }
  retry() {
    if (this.state === 'corrupt') return false;
    if (this.loadFailed) {
      try {
        this.original = this.storage.getItem(SAVE_KEY);
        const restored = this.original === null ? emptySave() : parseSave(this.original);
        for (const [id, amount] of Object.entries(this.data.collection)) {
          const species = id as SpeciesId; restored.collection[species] = (restored.collection[species] ?? 0) + (amount ?? 0);
        }
        for (const [id, best] of Object.entries(this.data.best)) {
          const old = restored.best[id]; restored.best[id] = { value: Math.max(old?.value ?? 0, best.value), stars: Math.max(old?.stars ?? 0, best.stars), score: Math.max(old?.score ?? 0, best.score) };
        }
        restored.freeCatches+=this.data.freeCatches;
        for(const i of this.fishEdits)restored.display[i]=this.data.display[i];
        for (const slot of this.gardenEdits) restored.garden[slot] = this.data.garden[slot];
        if (this.settingsEdited) restored.settings = this.data.settings;
        this.data = restored; this.loadFailed = false;
      } catch (e) { this.fail(this.original === null ? 'failed' : 'corrupt', e); return false; }
    }
    this.state = 'new'; return this.save();
  }
  /** Explicit, confirmed replacement only. Validate and persist before changing live progress. */
  restore(raw: string) {
    const replacement = parseSave(raw);
    try { this.storage.setItem(SAVE_KEY, JSON.stringify(replacement)); }
    catch (e) { this.fail('failed', e); return false; }
    this.data = replacement; this.original = JSON.stringify(replacement);
    this.fishEdits.clear(); this.gardenEdits.clear(); this.settingsEdited = false; this.loadFailed = false;
    this.state = 'saved'; this.error = ''; return true;
  }
  /** Only called from an explicit reset control; never used as an automatic error path. */
  reset() { this.data = emptySave(); this.fishEdits.clear(); this.gardenEdits.clear(); this.settingsEdited = false; this.loadFailed = false; this.state = 'new'; return this.save(); }
}
