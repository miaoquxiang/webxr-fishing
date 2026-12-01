import {describe,it,expect} from 'vitest';
import {resolveLaunchProfile} from './launch-profile';
describe('public launch profile',()=>{
  it('opens the current bay without exposing developer controls',()=>expect(resolveLaunchProfile(new URLSearchParams())).toEqual({art:'candidate',bay:true,developer:false}));
  it('retains explicit historical samples and candidate classic layouts',()=>{expect(resolveLaunchProfile(new URLSearchParams('art=sample&scene=classic')).bay).toBe(false);expect(resolveLaunchProfile(new URLSearchParams('art=next&scene=classic'))).toEqual({art:'candidate',bay:false,developer:false});expect(resolveLaunchProfile(new URLSearchParams('art=next&scene=bay')).bay).toBe(true);});
  it('exposes developer controls only in explicit diagnostic or emulator sessions or dev builds',()=>{for(const query of ['diagnostics=1','emulator=1'])expect(resolveLaunchProfile(new URLSearchParams(query)).developer).toBe(true);expect(resolveLaunchProfile(new URLSearchParams(),true).developer).toBe(true);});
});
