import {SPECIES,type Point,type SpeciesId} from './game';
import {DECORATIONS,GARDEN_SLOTS,type DecorationId} from './garden';
import {WIDE_BAY} from './wide-bay';
import type {SaveData} from './save';

export type PondItem={kind:'fish';id:SpeciesId;index:number}|{kind:'decor';id:DecorationId;index:number};
export type DropTarget={index:number;point:Point};
export type DropPreview={target?:DropTarget;hint?:Point};

const fishRadius=new Map(SPECIES.map(s=>[s.id,s.size*.425+.065]));
const decorRadius=new Map(DECORATIONS.map(d=>[d.id,d.size*.5]));
const offsets:Point[]=[{x:0,z:0}];
// Search outwards in a stable order so small aim changes yield a nearby landing.
for(let ring=1;ring<=10;ring++){
  const radius=ring*.065,steps=ring*6;
  for(let i=0;i<steps;i++){
    const angle=i*2*Math.PI/steps;
    offsets.push({x:radius*Math.cos(angle),z:radius*Math.sin(angle)});
  }
}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);

export function resolvePondDrop(item:PondItem,aim:Point,data:SaveData,previousSlot?:number):DropPreview{
  if(Math.abs(aim.x)>WIDE_BAY.outer.x||Math.abs(aim.z)>WIDE_BAY.outer.z)return {};
  const clearsFish=(p:Point,r:number)=>data.display.every((f,i)=>!f||
    (item.kind==='fish'&&i===item.index)||distance(p,f)>=r+fishRadius.get(f.species)!);
  if(item.kind==='decor'){
    const radius=decorRadius.get(item.id)!;
    const slots=GARDEN_SLOTS.map((point,index)=>({point,index,d:distance(point,aim)})).sort((a,b)=>a.d-b.d);
    const available=slots.filter(s=>(s.index===item.index||!data.garden[s.index])&&clearsFish(s.point,radius));
    const nearest=available[0];
    if(!nearest)return {};
    // Give points at the very edge their natural slot, but never jump across a full pond.
    const limit=Math.max(.88,slots[0].d+.22);
    if(nearest.d>limit)return {hint:nearest.point};
    const previous=available.find(s=>s.index===previousSlot);
    const chosen=previous&&previous.d<=nearest.d+.12&&previous.d<=limit?previous:nearest;
    return {target:{index:chosen.index,point:chosen.point}};
  }
  const index=item.index>=0?item.index:data.display.indexOf(null);
  if(index<0)return {};
  const radius=fishRadius.get(item.id)!;
  const bx=WIDE_BAY.water.x-radius,bz=WIDE_BAY.water.z-radius;
  const origin={x:Math.max(-bx,Math.min(bx,aim.x)),z:Math.max(-bz,Math.min(bz,aim.z))};
  const clear=(p:Point)=>Math.abs(p.x)<=bx&&Math.abs(p.z)<=bz&&clearsFish(p,radius)&&
    data.garden.every((d,i)=>!d||distance(p,GARDEN_SLOTS[i])>=radius+decorRadius.get(d.decoration)!);
  for(const offset of offsets){
    const p={x:origin.x+offset.x,z:origin.z+offset.z};
    if(clear(p))return {target:{point:p,index}};
  }
  let hint:Point|undefined,best=Infinity;
  for(let z=-bz;z<=bz;z+=.14)for(let x=-bx;x<=bx;x+=.14){
    const p={x,z},d=distance(p,aim);
    if(d<best&&clear(p)){hint=p;best=d;}
  }
  return {hint};
}
