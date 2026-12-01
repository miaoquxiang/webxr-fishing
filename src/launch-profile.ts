import type {ArtProfile} from './art-assets';
/** Public defaults are the finished bay; historical looks require explicit URLs. */
export function resolveLaunchProfile(params:URLSearchParams,dev=false):{art:ArtProfile;bay:boolean;developer:boolean}{
  const art=params.get('art')==='sample'?'sample':'candidate';
  return {art,bay:art==='candidate'&&params.get('scene')!=='classic',developer:dev||params.get('diagnostics')==='1'||params.get('emulator')==='1'};
}
