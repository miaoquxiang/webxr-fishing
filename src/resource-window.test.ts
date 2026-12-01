import {expect,it} from 'vitest';
import {ResourceWindow} from './resource-window';
it('retains a one-frame spike after resources return to baseline',()=>{
  const window=new ResourceWindow();window.record({geometries:200,textures:200},1,1);
  window.begin('xr',{geometries:20,textures:10},100,1000);
  window.record({geometries:29,textures:13},101,1010);
  window.record({geometries:20,textures:10},102,1020);
  const snapshot=window.snapshot()!;expect(snapshot.peak.textures).toEqual({geometries:29,textures:13,frame:101,at:1010});expect(snapshot.frames).toBe(2);expect(snapshot.last.textures).toBe(10);
  expect(window.lifetimeSnapshot()!.textures).toEqual({geometries:200,textures:200,frame:1,at:1});
  snapshot.peak.textures.textures=0;expect(window.snapshot()!.peak.textures.textures).toBe(13);
  expect(()=>window.begin('reset',{geometries:0,textures:0},103,1030)).toThrow('already started');
});
