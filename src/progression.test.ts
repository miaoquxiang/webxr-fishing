import { it, expect } from 'vitest';
import { FishingGame, ROUND_SECONDS, RULES, fishPosition, starsFor } from './game';
import { SaveStore, SAVE_KEY, emptySave, parseSave } from './save';

it('evaluates inclusive three-star boundaries independently for each challenge', () => {
  expect([14, 15, 29, 30, 45].map(v => starsFor('quantity', v))).toEqual([0, 1, 1, 2, 3]);
  expect([2, 3, 4, 5].map(v => starsFor('multi', v))).toEqual([0, 1, 2, 3]);
  expect([2, 3, 6, 9].map(v => starsFor('giants', v))).toEqual([0, 1, 2, 3]);
});
it('ends a challenge once, accepts no new casts, and finishes a net launched before expiry', () => {
  const game = new FishingGame(); game.reset('quantity'); game.advance(ROUND_SECONDS - 0.1);
  const target = fishPosition(game.fish[0], game.time + RULES.flight);
  expect(game.cast(target, 'test').accepted).toBe(true);
  game.advance(0.1); expect(game.completed).toBe(false);
  expect(game.cast(target, 'test').reason).toBe('round-ended');
  game.advance(1); expect(game.completed).toBe(true); expect(game.nets).toHaveLength(0);
  expect(game.captures).toBeGreaterThan(0);
  expect(game.drainEvents().filter(e => e.type === 'round.completed')).toHaveLength(1);
  const time = game.time; game.advance(100); expect(game.time).toBe(time); expect(game.drainEvents()).toEqual([]);
});
it('resets run metrics while retaining renderer bindings, and free mode has no expiry', () => {
  const game = new FishingGame(); const fish = game.fish[0];
  game.advance(100); expect(game.completed).toBe(false);
  game.reset('giants'); expect(game.fish[0]).toBe(fish); expect(game.time).toBe(0); expect(game.score).toBe(0);
});
it('restores valid collections and best scores exactly', () => {
  const data = emptySave(); data.collection.shark = 3; data.best.giants = { value: 6, stars: 2, score: 500 };
  let raw: string | null = null;
  const port = { getItem: () => raw, setItem: (key: string, value: string) => { expect(key).toBe(SAVE_KEY); raw = value; } };
  const store = new SaveStore(port, () => {}); store.data = data; expect(store.save()).toBe(true);
  const restored = new SaveStore(port, () => {}); expect(restored.data).toEqual(data); expect(restored.state).toBe('saved');
});
it('preserves corrupt raw data and blocks writes until the user explicitly resets', () => {
  let raw = '{bad'; const errors: string[] = [];
  const store = new SaveStore({ getItem: () => raw, setItem: (_, value) => { raw = value; } }, (state) => errors.push(state));
  expect(store.state).toBe('corrupt'); expect(store.original).toBe('{bad');
  store.data.collection.shark = 1; expect(store.save()).toBe(false); expect(store.retry()).toBe(false); expect(raw).toBe('{bad');
  expect(errors).toEqual(['corrupt']); expect(store.reset()).toBe(true); expect(parseSave(raw)).toEqual(emptySave());
});
it('shows write failures, avoids automatic retries, and saves pending progress on explicit retry', () => {
  let broken = true; let writes = 0;
  const store = new SaveStore({ getItem: () => null, setItem: () => { writes++; if (broken) throw new Error('quota'); } }, () => {});
  store.data.collection.clownfish = 2;
  expect(store.save()).toBe(false); expect(store.error).toContain('quota');
  store.save(); expect(writes).toBe(1); broken = false;
  expect(store.retry()).toBe(true); expect(store.data.collection.clownfish).toBe(2); expect(writes).toBe(2);
});
it('rejects unsupported versions, invalid species, negative counts, malformed scores and inaccessible storage', () => {
  for (const data of [{ ...emptySave(), version: 3 }, { ...emptySave(), collection: { whale: 1 } }, { ...emptySave(), collection: { shark: -1 } }, { ...emptySave(), best: { giants: { value: 0, stars: 4, score: 0 } } }]) expect(() => parseSave(JSON.stringify(data))).toThrow();
  const errors: string[] = [];
  const store = new SaveStore({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} }, (state) => errors.push(state));
  expect(store.state).toBe('failed'); expect(errors).toEqual(['failed']);
});
it('rereads inaccessible saves on explicit retry and merges pending captures without losing existing collection', () => {
  let blocked = true; let raw = JSON.stringify({ ...emptySave(), collection: { shark: 10 } });
  const store = new SaveStore({ getItem: () => { if (blocked) throw new Error('denied'); return raw; }, setItem: (_, value) => { raw = value; } }, () => {});
  store.data.collection.clownfish = 2; blocked = false;
  expect(store.retry()).toBe(true); expect(parseSave(raw).collection).toEqual({ shark: 10, clownfish: 2 });
});
it('initializes audio preferences and rejects invalid v2 settings', () => {
  expect(parseSave(JSON.stringify(emptySave())).settings).toEqual({ volume: 1, helpSeen: false });
  for (const settings of [null, { volume: -1, helpSeen: false }, { volume: 4, helpSeen: true }, { volume: 1, helpSeen: 'true' }]) expect(() => parseSave(JSON.stringify({ ...emptySave(), settings }))).toThrow();
});
