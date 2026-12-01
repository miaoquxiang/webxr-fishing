import type { SpeciesId } from './game';
import type { DecorationId } from './garden';

export function publicAssetUrl(rootPath: string): string {
  return import.meta.env.BASE_URL + rootPath.slice(1);
}

export type ArtProfile = 'sample' | 'candidate';
const SAMPLE_FISH = new Set<SpeciesId>(['clownfish','puffer','manta']);
/** Explicit asset selection; failed loads never switch to another resource set. */
export function fishAsset(id: SpeciesId, profile: ArtProfile) {
  if(profile==='candidate'&&(['shark','manta','puffer','blue-tang','yellow-tang','cardinal','swordfish'] as SpeciesId[]).includes(id))return {url:`/models/art-v3/${id}.glb`,artVersion:3,candidate:true,expectedTracks:id==='manta'?6:5};
  if(id==='clownfish'&&profile==='candidate')return {url:'/models/art-v3/clownfish.glb',artVersion:3,candidate:true};
  if(SAMPLE_FISH.has(id))return {url:`/models/art-v2/${id}.glb`,artVersion:2,candidate:false};
  return profile==='candidate'
    ?{url:`/models/art-candidates/${id}.glb`,artVersion:2,candidate:true}
    :{url:`/models/${id}.glb`,artVersion:1,candidate:false};
}
export function decorationAsset(id: DecorationId, profile: ArtProfile) {
  if(profile==='candidate')return {url:`/decorations/art-candidates/${id}.glb`,sourceNode:null};
  return {url:`/decorations/${id}.glb`,sourceNode:id==='coral'?'A_CoralReef':id==='reef'?'B_CoralReef':null};
}
