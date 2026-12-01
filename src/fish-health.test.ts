import {describe,it,expect} from 'vitest';
import {fishHealthOpacity as opacity} from './fish-health';
describe('bay health presentation',()=>{
  it('reveals a target without exposing every full-health fish',()=>{
    expect(opacity(true,3,3,0,undefined,false,true)).toBe(0);
    expect(opacity(true,3,3,0,undefined,true,true)).toBe(1);
    expect(opacity(true,1,1,0,undefined,true,true)).toBe(0);
  });
  it('holds damage feedback, fades it and reveals remaining hp on refocus',()=>{
    expect(opacity(true,2,3,4.5,2,false,true)).toBe(1);
    expect(opacity(true,2,3,4.75,2,false,true)).toBe(.5);
    expect(opacity(true,2,3,5,2,false,true)).toBe(0);
    expect(opacity(true,2,3,8,2,true,true)).toBe(1);
    expect(opacity(true,0,3,2,2,true,true)).toBe(0);
  });
  it('preserves legacy health visibility and hides collection hints',()=>{
    expect(opacity(false,3,3,20,undefined,false,true)).toBe(1);
    expect(opacity(true,2,3,2,2,true,false)).toBe(0);
  });
});
