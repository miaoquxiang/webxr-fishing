/** Presentation only: damage, capture and replacement remain game rules. */
export function fishHealthOpacity(bay:boolean,hp:number,maxHp:number,at:number,lastHit:number|undefined,focused:boolean,show:boolean) {
  if(!show||hp<=0||maxHp<=1)return 0;
  if(!bay||focused)return 1;
  if(lastHit===undefined)return 0;
  const age=at-lastHit;
  return age<=2.5?1:age>=3?0:(3-age)/.5;
}
