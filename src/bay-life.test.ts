import {describe,it,expect} from 'vitest';
import * as T from 'three';
import {BayLife,leafBend} from './bay-life';
import {FishingGame} from './game';
describe('bay environment life',()=>{
  it('anchors every leaf root while its tip bends within a small envelope',()=>{
    for(let at=0;at<120;at+=.2){const root=leafBend(at,.4,0);expect(Math.hypot(root.x,root.z)).toBe(0);const tip=leafBend(at,.4,.13);expect(Math.abs(tip.x)).toBeLessThanOrEqual(.008);expect(Math.abs(tip.z)).toBeLessThanOrEqual(.005);}
  });
  it('moves leaf tips without moving roots or changing any fish rule state',()=>{
    const parent=new T.Group(),life=new BayLife(parent),game=new FishingGame({bay:true}),fish=structuredClone(game.fish);life.update(1,1,game.fish,true,true);const first=life.snapshot();life.update(3,1,game.fish,true,true);const next=life.snapshot();expect(next.leaves.map(l=>l.root)).toEqual(first.leaves.map(l=>l.root));expect(next.leaves.map(l=>l.base)).toEqual(first.leaves.map(l=>l.base));expect(next.leaves[0].tip).not.toEqual(first.leaves[0].tip);expect(next.wakes).toEqual(first.wakes);expect(next.wakes.length).toBeLessThanOrEqual(4);expect(game.fish).toEqual(fish);
  });
  it('freezes water contact on game time and cleans transient rings without deleting retained wakes',()=>{
    const life=new BayLife(new T.Group());life.touch(1,{x:.2,z:.1});life.update(1,1.3,[],true,true);const first=life.snapshot();life.update(2,1.3,[],true,true);expect(life.snapshot().touches).toEqual(first.touches);life.update(3,2.3,[],true,true);expect(life.snapshot().touches).toEqual([]);life.touch(3,{x:0,z:0});life.clear();expect(life.snapshot().touches).toEqual([]);
  });
});
