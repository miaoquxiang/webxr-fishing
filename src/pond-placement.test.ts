import {expect,it} from 'vitest';
import {GARDEN_SLOTS} from './garden';
import {emptySave} from './save';
import {resolvePondDrop,type PondItem} from './pond-placement';

const rock:PondItem={kind:'decor',id:'rock',index:-1};
const fish:PondItem={kind:'fish',id:'clownfish',index:-1};

it('keeps the previous empty decoration slot through small movements at its midpoint',()=>{
  const save=emptySave();
  const midpoint={x:-.425,z:-.50};
  expect(resolvePondDrop(rock,{...midpoint,x:-.44},save).target?.index).toBe(0);
  expect(resolvePondDrop(rock,{...midpoint,x:-.41},save,0).target?.index).toBe(0);
  expect(resolvePondDrop(rock,{...midpoint,x:-.29},save,0).target?.index).toBe(1);
});

it('guides to a distant vacancy without placing there, and preserves a full layout',()=>{
  const save=emptySave();save.garden.fill({decoration:'coral',rotation:2});save.garden[5]=null;
  expect(resolvePondDrop(rock,GARDEN_SLOTS[0],save)).toEqual({hint:GARDEN_SLOTS[5]});
  expect(resolvePondDrop(rock,GARDEN_SLOTS[5],save).target?.index).toBe(5);
  save.garden[5]={decoration:'rock',rotation:0};
  expect(resolvePondDrop(rock,GARDEN_SLOTS[0],save)).toEqual({});
  expect(resolvePondDrop({...rock,index:0},GARDEN_SLOTS[0],save).target?.index).toBe(0);
});

it('moves fish just inside the shore and finds nearby space beside fish and scenery',()=>{
  const save=emptySave();
  const near=resolvePondDrop(fish,{x:1.79,z:1.62},save).target!;
  expect(near.point.x).toBeLessThan(1.65);expect(near.point.z).toBeLessThan(1.50);
  expect(resolvePondDrop(fish,{x:2.5,z:2},save)).toEqual({});
  const origin=GARDEN_SLOTS[1];save.garden[1]={decoration:'reef',rotation:0};
  const first=resolvePondDrop(fish,origin,save).target!;
  expect(Math.hypot(first.point.x-origin.x,first.point.z-origin.z)).toBeGreaterThan(.33);
  save.display[first.index]={species:'clownfish',...first.point};
  const next=resolvePondDrop(fish,first.point,save).target!;
  expect(next.index).toBe(1);expect(Math.hypot(next.point.x-first.point.x,next.point.z-first.point.z)).toBeGreaterThan(.31);
  expect(resolvePondDrop({...fish,index:0},first.point,save).target).toEqual(first);
});

it('keeps the fish capacity and skips occupied fish positions when snapping a decoration',()=>{
  const save=emptySave();save.display.fill({species:'shark',...GARDEN_SLOTS[0]});
  expect(resolvePondDrop(fish,{x:.5,z:.8},save)).toEqual({});
  expect(resolvePondDrop(rock,GARDEN_SLOTS[0],save).target?.index).toBe(1);
});
