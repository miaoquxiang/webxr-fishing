import { it, expect } from 'vitest';
import { DECORATIONS, emptyGarden, placeDecoration, rotateDecoration } from './garden';
import { parseSave, emptySave, SaveStore } from './save';

it('provides six unlockable decorations and includes their exact capture thresholds', () => {
  expect(DECORATIONS).toHaveLength(6);
  for (const item of DECORATIONS) {
    const layout = emptyGarden();
    if (item.required) expect(placeDecoration(layout, 0, item.id, { clownfish: item.required - 1 }).accepted).toBe(false);
    expect(placeDecoration(layout, 0, item.id, { clownfish: item.required }).accepted).toBe(true);
    expect(layout[0]).toEqual({ decoration: item.id, rotation: 0 });
  }
});
it('supports replacement, four discrete rotations and removal without changing collection counts', () => {
  const layout = emptyGarden(); const collection = { shark: 30 };
  expect(placeDecoration(layout, -1, 'rock', collection).accepted).toBe(false);
  expect(placeDecoration(layout, 6, 'rock', collection).accepted).toBe(false);
  expect(rotateDecoration(layout, 0)).toBe(false);
  placeDecoration(layout, 0, 'chest', collection);
  for (let i = 0; i < 4; i++) rotateDecoration(layout, 0);
  expect(layout[0]?.rotation).toBe(0); expect(collection.shark).toBe(30);
  placeDecoration(layout, 0, 'coral', collection); expect(layout[0]?.decoration).toBe('coral');
  placeDecoration(layout, 0, 'remove', collection); expect(layout[0]).toBeNull();
});
it('isolates v2 saves and round-trips valid arrangements while rejecting malformed or locked props', () => {
  expect(()=>parseSave(JSON.stringify({version:1,collection:{},best:{}}))).toThrow();
  const data = emptySave(); data.collection.clownfish = 30;
  placeDecoration(data.garden, 2, 'reef', data.collection); rotateDecoration(data.garden, 2);
  expect(parseSave(JSON.stringify(data))).toEqual(data);
  for (const garden of [[], null, [{ decoration: 'missing', rotation: 0 }, ...emptyGarden().slice(1)], [{ decoration: 'rock', rotation: 4 }, ...emptyGarden().slice(1)], [{ decoration: 'chest', rotation: 0 }, ...emptyGarden().slice(1)]]) {
    expect(() => parseSave(JSON.stringify({ ...emptySave(), garden }))).toThrow();
  }
});
it('merges only user-edited slots after a blocked initial load', () => {
  const existing = emptySave(); existing.garden[1] = { decoration: 'rock', rotation: 2 };
  let blocked = true; let raw = JSON.stringify(existing);
  const store = new SaveStore({ getItem: () => { if (blocked) throw new Error('blocked'); return raw; }, setItem: (_, value) => { raw = value; } }, () => {});
  placeDecoration(store.data.garden, 0, 'rock', {}); store.markGardenEdited(0);
  blocked = false; expect(store.retry()).toBe(true);
  expect(parseSave(raw).garden.slice(0, 2)).toEqual([{ decoration: 'rock', rotation: 0 }, { decoration: 'rock', rotation: 2 }]);
});

it('round trips individual fish and permanent stars and rejects copies beyond inventory',()=>{
  const data=emptySave();
  data.freeCatches=7;data.collection.clownfish=7;
  data.display[0]={species:'clownfish',x:-.4,z:0};
  data.display[1]={species:'clownfish',x:.4,z:0};
  expect(parseSave(JSON.stringify(data))).toEqual(data);
  expect(()=>parseSave(JSON.stringify({...data,collection:{clownfish:1},freeCatches:1}))).toThrow();
  expect(()=>parseSave(JSON.stringify({...data,freeCatches:8}))).toThrow();
  expect(()=>parseSave(JSON.stringify({...data,display:[...data.display,null]}))).toThrow();
});
