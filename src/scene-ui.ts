import * as THREE from 'three';
import {paintPondIcon,pondUI,type PondIcon} from './pond-controls';

/** Click-only world-space panel. DOM and XR route to the same actions. */
export class ScenePanel {
  readonly group = new THREE.Group();
  private rows: { mesh: THREE.Mesh<THREE.PlaneGeometry>; canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; text: string; aspect?:number; plaque?:boolean; icon?:PondIcon; buttonShape?:Path2D; enabled?:boolean; action?: () => void }[] = [];
  private backdrop?:THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
  private currentChoice?:number;
  private badges?:HTMLImageElement;
  private hovered=new Set<number>();
  private pendingHover=new Set<number>();
  useBadges(image:HTMLImageElement){this.badges=image;}
  pointAt(index:number){this.pendingHover.add(index);}
  finishHover(){
    const previous=this.hovered;
    this.hovered=this.pendingHover;
    this.pendingHover=previous;
    for(const i of previous)if(!this.hovered.has(i))this.set(i,this.rows[i].text,true);
    for(const i of this.hovered)if(!previous.has(i))this.set(i,this.rows[i].text,true);
    previous.clear();
  }
  constructor(parent: THREE.Group, private theme: 'classic' | 'pearl' | 'lagoon' = 'classic') { parent.add(this.group); this.group.position.set(0, 0.13, -0.98); }
  add(text: string, action?: () => void, layout?: { x: number; y: number; width?: number; height?: number; plaque?: boolean; icon?: PondIcon }) {
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 96;
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(layout?.width ?? 1.3, layout?.height ?? 0.16), new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, toneMapped:this.theme!=='lagoon' }));
    mesh.position.set(layout?.x ?? 0, layout?.y ?? this.rows.length * -0.19, 0);
    this.group.add(mesh); this.rows.push({ mesh, canvas, texture, text: '', action, plaque:layout?.plaque, icon:layout?.icon });
    this.set(this.rows.length - 1, text); return this.rows.length - 1;
  }
  set(index: number, text: string, repaint=false) {
    const row = this.rows[index]; if (row.text === text && !repaint) return;
    row.text = text;
    const c = row.canvas.getContext('2d')!;
    c.clearRect(0, 0, 768, 96);
    if(row.aspect){
      const width=96*row.aspect;
      c.save();c.scale(768/width,1);
      const hot=this.hovered.has(index)&&row.enabled!==false;
      const badge=this.badges && index<4;
      const inset=badge?82:row.icon?52:0;
      const current=index===this.currentChoice;
      if(row.action||row.plaque){
        const shape=new Path2D();
        shape.roundRect(2,3,width-4,90,12);
        if(row.action)row.buttonShape=shape;
        const fill=c.createLinearGradient(0,0,width,96);
        fill.addColorStop(0,hot||current?pondUI.selected:pondUI.control);
        fill.addColorStop(1,hot||current?pondUI.selectedShade:pondUI.controlShade);
        c.fillStyle=fill;c.fill(shape);
        c.strokeStyle=hot?pondUI.warmInk:current?pondUI.coral:pondUI.border;
        c.lineWidth=hot?4.5:current?3:2;c.stroke(shape);
        if(badge)c.drawImage(this.badges!,index*160,0,160,160,9,11,74,74);
        if(row.icon)paintPondIcon(c,row.icon,28,48,40,hot||current?pondUI.warmInk:pondUI.secondary);
      }
      c.fillStyle=hot||current?pondUI.warmInk:pondUI.ink;c.textAlign='center';c.textBaseline='middle';
      let lines:string[]=[];
      for(let size=row.action?42:38;size>=8;size-=2){
        c.font=`600 ${size}px system-ui`;lines=[''];
        for(const ch of text){const i=lines.length-1;if(lines[i]&&c.measureText(lines[i]+ch).width>width-inset-16)lines.push(ch);else lines[i]+=ch;}
        if(lines.length*size<=86 && (lines.length===1 || !row.action || text.length>10))break;
      }
      const spacing=Math.min(43,86/lines.length);
      lines.forEach((line,i)=>c.fillText(line,(width+inset)/2,48+(i-(lines.length-1)/2)*spacing));
      c.restore();row.texture.needsUpdate=true;return;
    }
    if(this.theme!=='classic') {
      const quiet=this.theme==='lagoon',gradient=c.createLinearGradient(0,0,0,96);gradient.addColorStop(0,row.action?(quiet?'#316b70':'#3b8788'):(quiet?'#e0e5d8':'#fff5dd'));gradient.addColorStop(1,row.action?'#1c5869':(quiet?'#ccd6ca':'#e7cc9d'));
      c.fillStyle=gradient;c.strokeStyle=quiet?'#7e9c97':'#d9b576';c.lineWidth=2;c.beginPath();c.roundRect(3,3,762,90,28);c.fill();c.stroke();
    } else {
      c.fillStyle = row.action ? '#24616c' : '#102b40'; c.fillRect(0, 0, 768, 96);
      c.strokeStyle = '#f4d59b'; c.lineWidth = 3; c.strokeRect(2, 2, 764, 92);
    }
    c.fillStyle = this.theme!=='classic'&&!row.action?'#184554':'#fff0ce'; c.font = `${this.theme!=='classic'?'600 ':''}32px system-ui`;
    const fontSize = Math.min(32, 32 * 720 / Math.max(1, c.measureText(text).width));
    c.font = `${this.theme!=='classic'?'600 ':''}${fontSize}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 384, 48);
    row.texture.needsUpdate = true;
  }
  markCurrentChoice(index:number){
    if(this.currentChoice===index)return;
    const previous=this.currentChoice;this.currentChoice=index;
    if(previous!==undefined)this.set(previous,this.rows[previous].text,true);
    this.set(index,this.rows[index].text,true);
  }
  // Section labels share one texture behind the selectable meshes.
  layoutMenuSurface(width:number,top:number,bottom:number,sections:{label:string;y:number}[],footerY:number,corner=24){
    if(!this.backdrop){
      const canvas=document.createElement('canvas');
      canvas.width=768;canvas.height=1024;
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
      this.backdrop=new THREE.Mesh(new THREE.PlaneGeometry(width,top-bottom),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
      this.backdrop.position.set(0,(top+bottom)/2,-.0004);
      this.backdrop.renderOrder=-1;this.group.add(this.backdrop);
    }
    const texture=this.backdrop.material.map!,canvas=texture.image as HTMLCanvasElement;
    const c=canvas.getContext('2d')!,h=canvas.height;
    const w=h*width*this.group.scale.x/((top-bottom)*this.group.scale.y);
    c.setTransform(canvas.width/w,0,0,1,0,0);
    c.clearRect(0,0,w,h);
    const inset=w*.06,py=(y:number)=>(top-y)*h/(top-bottom);
    const fill=c.createLinearGradient(0,0,w,h);
    fill.addColorStop(0,pondUI.panel);fill.addColorStop(1,pondUI.panelShade);
    c.fillStyle=fill;c.strokeStyle=pondUI.border;c.lineWidth=1.8;
    c.beginPath();c.roundRect(2,2,w-4,h-4,corner);c.fill();c.stroke();
    c.font='500 31px system-ui';c.textBaseline='middle';
    c.strokeStyle='#4f685f';
    for(const {label,y} of sections){
      c.fillStyle=pondUI.secondary;c.fillText(label,inset,py(y));
      c.beginPath();
      c.moveTo(inset+c.measureText(label).width+14,py(y));c.lineTo(w-inset,py(y));c.stroke();
    }
    c.beginPath();c.moveTo(inset,py(footerY));c.lineTo(w-inset,py(footerY));c.stroke();
    texture.needsUpdate=true;
  }
  setEnabled(index:number,enabled:boolean){
    const row=this.rows[index];
    if(row.enabled===enabled)return;
    row.enabled=enabled;
    (row.mesh.material as THREE.MeshBasicMaterial).opacity=enabled?1:.45;
  }
  show(index:number,visible:boolean){this.rows[index].mesh.visible=visible;}
  // Coordinates span the half-width and half-height of the initial viewing plane.
  positionRow(index:number,x:number,y:number,w:number,h:number){
    const mesh=this.rows[index].mesh as THREE.Mesh<THREE.PlaneGeometry>;
    const row=this.rows[index],aspect=w*this.group.scale.x/(h*this.group.scale.y);
    if(row.aspect!==aspect){row.aspect=aspect;const text=row.text;row.text='';this.set(index,text);}
    mesh.position.set(x,y,0);
    mesh.scale.set(w/mesh.geometry.parameters.width,h/mesh.geometry.parameters.height,1);
  }
  layoutColumn(top:number,step:number,width:number,height:number){
    this.rows.forEach((_,i)=>this.positionRow(i,0,top-i*step,width,height));
  }
  private panelPlane=new THREE.Plane();
  private planePoint=new THREE.Vector3();
  cursorDistanceNearRows(ray:THREE.Ray){
    if(!this.group.visible)return Infinity;
    this.group.updateWorldMatrix(true,false);
    this.panelPlane.normal.set(0,0,1);this.panelPlane.constant=0;
    this.panelPlane.applyMatrix4(this.group.matrixWorld);
    const distance=ray.distanceToPlane(this.panelPlane);
    if(distance===null)return Infinity;
    const point=this.group.worldToLocal(ray.at(distance,this.planePoint));
    // Keep the cursor on the panel through its gaps and just outside its buttons.
    for(const {mesh,aspect} of this.rows){
      if(!aspect||!mesh.visible)continue;
      const {width,height}=mesh.geometry.parameters;
      const h=height*mesh.scale.y;
      if(Math.abs(point.x-mesh.position.x)<=width*mesh.scale.x*.5+h &&
         Math.abs(point.y-mesh.position.y)<=h*1.5)return distance;
    }
    return Infinity;
  }
  rowCenter(index:number){return this.rows[index].mesh.getWorldPosition(new THREE.Vector3());}
  hit(ray: THREE.Ray, maxDistance = Infinity) {
    if (!this.group.visible) return false;
    const caster = new THREE.Raycaster(); caster.ray.copy(ray);
    this.group.updateWorldMatrix(true, true);
    caster.far=maxDistance;
    for(const hit of caster.intersectObjects(this.rows.filter(r=>r.mesh.visible).map(r=>r.mesh))){
      const row=this.rows.find(r=>r.mesh===hit.object)!;
      if(row.buttonShape && hit.uv){
        const x=hit.uv.x*96*row.aspect!, y=(1-hit.uv.y)*96;
        if(!row.canvas.getContext('2d')!.isPointInPath(row.buttonShape,x,y))continue;
      }
      return {index:this.rows.indexOf(row),intersection:hit,action:row.enabled===false?undefined:row.action};
    }
    if(this.backdrop){
      const surface=caster.intersectObject(this.backdrop)[0];
      if(surface)return {index:-1,intersection:surface,action:undefined};
    }
    return false;
  }
}
