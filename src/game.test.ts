import { describe, it, expect } from 'vitest';
import { FishingGame, RULES, fishPosition, inNet, isInPond } from './game';

function single(hp = 1) {
  const game = new FishingGame();
  game.fish = [{ id: 100, species: hp === 1 ? 'clownfish' : 'shark', hp, lane: 1, phase: 0, bornAt: 0, capturedAt: null }];
  return game;
}
function castAtArrival(game: FishingGame) {
  return game.cast(fishPosition(game.fish[0], game.time + RULES.flight), 'test');
}
describe('net capture rules', () => {
  it('includes radius boundary but excludes points beyond it and rejects invalid pond coordinates', () => {
    expect(inNet({ x: RULES.radius, z: 0 }, { x: 0, z: 0 })).toBe(true);
    expect(inNet({ x: RULES.radius + 1e-6, z: 0 }, { x: 0, z: 0 })).toBe(false);
    expect(isInPond({ x: NaN, z: 0 })).toBe(false);
    expect(isInPond({ x: 0, z: Infinity })).toBe(false);
  });
  it('waits until arrival, copies the target, and resolves each net once', () => {
    const game = single(); const target = fishPosition(game.fish[0], RULES.flight);
    game.cast(target, 'test'); target.x = 100;
    game.advance(RULES.flight - 0.01); expect(game.captures).toBe(0);
    game.advance(0.01); expect(game.captures).toBe(1);
    game.advance(1); expect(game.captures).toBe(1);
    expect(game.drainEvents().filter(e => e.type === 'net.resolved')).toHaveLength(1);
  });
  it('tests the fish at arrival instead of at launch', () => {
    const game = single(); game.fish[0].phase = 0;
    game.cast({ x: -0.15, z: 0.12 }, 'test');
    expect(inNet(fishPosition(game.fish[0], 0), { x: -0.15, z: 0.12 })).toBe(true);
    game.advance(RULES.flight); expect(game.captures).toBe(0);
  });
  it('retains damage on big fish and captures on its final hit', () => {
    const game = single(3);
    for (let i = 0; i < 3; i++) {
      expect(castAtArrival(game).accepted).toBe(true);
      game.advance(RULES.flight);
      expect(game.fish[0].hp).toBe(2 - i);
      expect(game.captures).toBe(i === 2 ? 1 : 0);
      game.advance(RULES.cooldown);
    }
  });
  it('enforces cooldown and outside-pond shots do not consume it', () => {
    const game = single(); expect(game.cast({ x: 10, z: 0 }, 'test').accepted).toBe(false);
    expect(castAtArrival(game).accepted).toBe(true);
    expect(castAtArrival(game)).toEqual({ accepted: false, reason: 'cooldown' });
    expect(game.shots).toBe(1);
    game.advance(RULES.cooldown); expect(castAtArrival(game).accepted).toBe(true);
  });
  it('captures multiple fish and counts each exactly once', () => {
    const game = single(); game.fish.push({ ...game.fish[0], id: 101 });
    castAtArrival(game); game.advance(RULES.flight);
    expect(game.captures).toBe(2); expect(game.bestMulti).toBe(2);
    expect(game.collection.clownfish).toBe(2); expect(game.score).toBe(20);
  });
  it('spawns a new entity after the intended population interval, with full health', () => {
    const game = single(); castAtArrival(game); game.advance(RULES.flight);
    const oldId = game.fish[0].id;
    game.advance(RULES.respawn);
    expect(game.fish[0].capturedAt).toBeNull(); expect(game.fish[0].id).not.toBe(oldId);
    expect(game.fish[0].hp).toBe(1); expect(game.captures).toBe(1);
  });
  it('gives the same scheduled results with long frames and fine steps', () => {
    const coarse = single(); const fine = single(); castAtArrival(coarse); castAtArrival(fine);
    coarse.advance(10); for (let i = 0; i < 1000; i++) fine.advance(0.01);
    expect(coarse.captures).toBe(fine.captures);
    expect(coarse.fish).toEqual(fine.fish);
    expect(coarse.drainEvents()).toEqual(fine.drainEvents());
  });
  it('reports invalid simulation time instead of silently replacing it', () => {
    const game = single();
    expect(game.advance(-1)).toBe(false); expect(game.advance(NaN)).toBe(false);
    expect(game.time).toBe(0);
    expect(game.drainEvents().map(e => e.type === 'simulation.invalidDelta' ? e.actual : '')).toEqual(['-1', 'NaN']);
  });
});
