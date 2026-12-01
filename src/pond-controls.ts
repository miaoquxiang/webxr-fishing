import * as T from 'three';

export const pondUI = {
  panel: '#2c4344',
  panelShade: '#192e32',
  control: '#405b58',
  controlShade: '#2c4648',
  selected: '#546156',
  selectedShade: '#3b4e48',
  border: '#6d847b',
  ink: '#dfd6bd',
  secondary: '#aebfb3',
  coral: '#c99b7d',
  warmInk: '#e0be9e',
} as const;

const strokes = {
  fish: 'M20 12c-3-4.8-8.3-5.8-12.1-2L3 7v10l4.9-3C11.7 17.8 17 16.8 20 12Z M16.2 11.5h.1',
  coral: 'M12 20V5m0 8 5-4V6m-5 10-5-4V8m0 4H4V9m13 1h3V8M8 20h8',
  previous: 'M15 6 9 12l6 6',
  next: 'm9 6 6 6-6 6',
  inspect: 'M15.5 10.5a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm-1.5 3.7 5.3 5.3',
  back: 'm9 6-5 5 5 5m-5-5h11a4 4 0 0 1 0 8h-2',
  rotate: 'M5 9a7.5 7.5 0 1 1 .5 7.1M5 4.5V9h4.5',
  compass: 'M12 3v2m0 14v2m9-9h-2M5 12H3m13.9-4.9-2.9 7-6.9 2.8 2.8-6.9 7-2.9Z',
  point: 'M8 13V5a1.5 1.5 0 0 1 3 0v6l3.5 1a3 3 0 0 1 2.2 3.7L15.5 20h-6l-4-5a1.4 1.4 0 0 1 2.1-1.8L9 14.5',
  book: 'M12 6c-2.6-2-5.7-2.6-9-1.5v13c3.3-1.1 6.3-.6 9 1.5 2.7-2.1 5.7-2.6 9-1.5v-13c-3.3-1-6.4-.5-9 1.5v13',
  pond: 'M3 9V7h18v2M3 11c2 0 2.5 1.4 4.5 1.4S10 11 12 11s2.5 1.4 4.5 1.4S19 11 21 11M3 16c2 0 2.5 1.4 4.5 1.4S10 16 12 16s2.5 1.4 4.5 1.4S19 16 21 16',
  sound: 'M3 9h3l5-4v14l-5-4H3Zm11 0a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11',
  exit: 'M12 5H5v14h7m-1-7h10m-4-4 4 4-4 4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2',
  net: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM5 7l12 12M4 13l7 7m2-16 7 7M7 5l12 12M7 19 19 7M4 11l7-7m2 16 7-7',
  fin: 'M3 17c3-1 4.7-1.2 6.3-.6 0-4.5 2.8-7.7 7.5-9.4-.9 3.2-.1 6.2 2 8.1L22 17M4 20c3-1 4.8 1 8 .1s4.4-1.6 8-.1',
} as const;
export type PondIcon = keyof typeof strokes;

const iconPaths=new Map<PondIcon,Path2D>();
export function paintPondIcon(ctx:CanvasRenderingContext2D,icon:PondIcon,x:number,y:number,size:number,ink:string){
  let path=iconPaths.get(icon);
  if(!path){path=new Path2D(strokes[icon]);iconPaths.set(icon,path);}
  ctx.save();
  ctx.translate(x,y);ctx.scale(size/24,size/24);ctx.translate(-12,-12);
  ctx.strokeStyle=ink;ctx.lineWidth=1.75;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.stroke(path);
  ctx.restore();
}

export function paintPondStar(ctx:CanvasRenderingContext2D,x:number,y:number,radius:number,lit:boolean){
  ctx.beginPath();
  for(let i=0;i<10;i++){
    const angle=i*Math.PI/5-Math.PI/2,r=i%2?radius*.45:radius;
    if(i)ctx.lineTo(x+Math.cos(angle)*r,y+Math.sin(angle)*r);
    else ctx.moveTo(x+Math.cos(angle)*r,y+Math.sin(angle)*r);
  }
  ctx.closePath();
  ctx.fillStyle=lit?pondUI.coral:'#2b4345';
  ctx.strokeStyle=lit?pondUI.warmInk:pondUI.border;
  ctx.lineWidth=2;ctx.fill();ctx.stroke();
}

export function roundedOutline(width:number,height:number,r:number){
  const x=width/2,y=height/2;
  const shape=new T.Shape();
  shape.moveTo(-x+r,-y);
  shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r);
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y);
  shape.lineTo(-x+r,y);shape.quadraticCurveTo(-x,y,-x,y-r);
  shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y);
  return shape;
}

const tile=new T.ShapeGeometry(roundedOutline(2,2,.52),8);
const uv=tile.attributes.uv;
for(let i=0;i<uv.count;i++)uv.setXY(i,.5+uv.getX(i)/2,.5+uv.getY(i)/2);
const disc=new T.CircleGeometry(1,48);
const skins=new Map<string,T.MeshBasicMaterial>();

function enamel(icon:PondIcon,round:boolean,accent:boolean){
  const key=`${icon}/${round}/${accent}`;
  const cached=skins.get(key);if(cached)return cached;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  const glaze=ctx.createLinearGradient(0,0,0,128);
  glaze.addColorStop(0,accent?pondUI.selected:pondUI.control);
  glaze.addColorStop(1,accent?pondUI.selectedShade:pondUI.controlShade);
  ctx.fillStyle=glaze;ctx.fillRect(0,0,128,128);
  ctx.beginPath();
  if(round)ctx.arc(64,64,60,0,Math.PI*2);
  else ctx.roundRect(4,4,120,120,30);
  ctx.strokeStyle=accent?pondUI.coral:pondUI.border;
  ctx.lineWidth=accent?4:2.5;ctx.stroke();
  paintPondIcon(ctx,icon,64,64,88,accent?pondUI.warmInk:pondUI.ink);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide});
  skins.set(key,material);
  return material;
}

export class PondButton extends T.Group {
  private readonly face:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  constructor(icon:PondIcon,radius:number,round=false){
    super();
    this.face=new T.Mesh(round?disc:tile,enamel(icon,round,false));
    this.face.scale.setScalar(radius);
    this.add(this.face);
    this.accent=enamel(icon,round,true);
    this.rest=this.face.material;
  }
  private readonly accent:T.MeshBasicMaterial;
  private readonly rest:T.MeshBasicMaterial;
  highlight(active:boolean){this.face.material=active?this.accent:this.rest;}
}

export function pondBadge(parent:T.Object3D,icon:PondIcon,radius:number,tag:string,x:number,y:number,z:number){
  const button=new PondButton(icon,radius);
  button.position.set(x,y,z);button.userData.toy=tag;parent.add(button);
  return button;
}
