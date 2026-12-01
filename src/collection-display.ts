import {SPECIES,type SpeciesId,type Point} from './game.ts';
export function nextSpecimen(id:SpeciesId,step:number):SpeciesId {
  return SPECIES[(SPECIES.findIndex(s=>s.id===id)+step+SPECIES.length)%SPECIES.length].id;
}
/** Independent bounded territories keep all eight silhouettes apart, without edge reversals. */
export function collectionPosition(id:SpeciesId,at:number):Point {
  const i=SPECIES.findIndex(s=>s.id===id),speeds=[.26,.22,.24,.20,.13,.29,.16,.11],t=at*speeds[i]+i*2.399963;
  const centers=[[-.75,-.10],[-.25,.10],[.25,-.12],[.75,.12],[-1.25,.76],[1.25,.76],[-1.25,-.76],[1.25,-.76]];
  return {x:centers[i][0]+Math.cos(t)*(i<4?.065:.055),z:centers[i][1]+Math.sin(t)*(i<4?.045:.035)};
}
