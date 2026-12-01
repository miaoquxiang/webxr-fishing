import {SwimMotion} from './swim-motion';
import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {SPECIES,type SpeciesId} from './game';
import {DECORATIONS,GARDEN_SLOTS,rotateDecoration,totalCaptured,type DecorationId} from './garden';
import type {GardenView} from './garden-view';
import type {SaveStore} from './save';
import {WIDE_BAY} from './wide-bay';
import {resolvePondDrop,type DropTarget,type PondItem} from './pond-placement';
import {PondButton,pondBadge,roundedOutline} from './pond-controls';

const trayBody=new T.MeshStandardMaterial({color:0x3b5556,roughness:.68});
const traySurface=new T.MeshStandardMaterial({color:0x576d64,roughness:.62});
const cradleRim=new T.MeshStandardMaterial({color:0x728377,roughness:.55});
const cradleSurface=new T.MeshStandardMaterial({color:0x385756,roughness:.61});
const selectedRim=new T.MeshStandardMaterial({color:0xa37a60,roughness:.55});
const shadow=new T.MeshStandardMaterial({color:0x3c5564,roughness:.73});
const toolDivider=new T.MeshBasicMaterial({color:0x415b55});
const slotSpacing=.455;
const stockHeight=.14;
type Held=PondItem&{owner:string};
type Model={root:T.Group;mixer?:T.AnimationMixer;motion?:SwimMotion;lift:number};
type Plaque=T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
const ovalGeometry=new T.SphereGeometry(1,24,16);
function oval(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,material:T.Material){
  const mesh=new T.Mesh(ovalGeometry,material);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
}
function trayLayer(parent:T.Group,width:number,depth:number,y:number,height:number,bevel:number,material:T.Material){
  const geometry=new T.ExtrudeGeometry(roundedOutline(width,depth,.17),{
    depth:height,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:12,
  });
  geometry.rotateX(-Math.PI/2);
  const layer=new T.Mesh(geometry,material);
  layer.position.y=y;layer.userData.toy='rack';parent.add(layer);
}

export class ToyPond {
  readonly root=new T.Group();
  readonly tray=new T.Group();
  readonly ring=new T.Mesh(new T.TorusGeometry(.14,.009,8,40),new T.MeshBasicMaterial({color:0xadfff7}));
  private readonly landing=new T.Mesh(new T.CircleGeometry(.128,32),new T.MeshBasicMaterial({color:0xfbe5a7,transparent:true,opacity:.44,depthWrite:false,side:T.DoubleSide}));
  private readonly caster=new T.Raycaster();
  private readonly rack=new T.Group();
  private readonly stock:Model[]=[];
  private readonly placed=new Map<number,{id:SpeciesId;model:Model}>();
  private readonly pool=new Map<string,Model[]>();
  private readonly counts:Plaque[]=[];
  private readonly handles:PondButton[]=[];
  private readonly point=new T.Vector3();
  private readonly plane=new T.Plane(new T.Vector3(0,1,0),-.065);
  private readonly starsLabel:Plaque;
  private readonly previewMaterials=new Map<T.Material,T.Material>();
  private preview?:DropTarget;
  private settling?:{kind:Held['kind'];index:number;age:number};
  get dropTarget(){return this.preview;}
  private readonly inspectStand:PondButton;
  private activeHandle:{slot:number;owner:string}|null=null;
  private lastNew:SpeciesId|null=null;
  private readonly hint:T.Group;
  private hintTime=0;
  private demonstrated=false;
  private focus='';
  private focusOwner='';
  get focusTag(){return this.focus;}
  get focused(){return !!this.focus;}
  get holding(){return !!this.held;}
  target(tag:string){this.root.updateWorldMatrix(true,true);let result:T.Vector3|undefined;this.root.traverseVisible(n=>{if(n.userData.toy===tag)result=n.getWorldPosition(new T.Vector3());});return result?this.pond.worldToLocal(result):null;}
  private ghost?:Model;
  held:Held|null=null;
  private page=0;
  private tab:'fish'|'decor'='fish';
  private dirty=true;
  private inspected=false;
  constructor(private pond:T.Group,private store:SaveStore,private garden:GardenView,
    private templates:Map<SpeciesId,T.Object3D>,private clips:Map<SpeciesId,T.AnimationClip>,
    opposite:boolean,private inspect:(id:SpeciesId)=>void,private saved:()=>void,private returnToPond:()=>void,private canSee:(p:T.Vector3)=>boolean,private reportMissing:(state:unknown)=>void){
    pond.add(this.root);this.root.visible=false;this.root.add(this.tray,this.ring);this.ring.add(this.landing);
    const sign=opposite?-1:1;
    this.tray.position.set(0,.002,sign*(WIDE_BAY.outer.z+.76));this.tray.rotation.y=opposite?Math.PI:0;
    this.tray.add(this.rack);
    trayLayer(this.tray,3.02,.39,-.051,.065,.014,trayBody);
    trayLayer(this.tray,2.99,.37,.014,.019,.01,traySurface);
    const dividerGeometry=new T.PlaneGeometry(.008,.257).rotateX(-Math.PI/2);
    for(const x of [-1.065,1.065]){
      const divider=new T.Mesh(dividerGeometry,toolDivider);
      divider.position.set(x,.044,0);divider.userData.toy='rack';this.tray.add(divider);
    }
    pondBadge(this.tray,'previous',.078,'prev',-.957,.122,.055);
    pondBadge(this.tray,'next',.078,'next',.957,.122,.055);
    pondBadge(this.tray,'fish',.088,'fish',-1.38,.131,.055);
    pondBadge(this.tray,'coral',.088,'decor',-1.17,.131,.055);
    this.inspectStand=pondBadge(this.tray,'inspect',.088,'inspect',1.17,.131,.055);
    this.inspectStand.visible=false;
    pondBadge(this.tray,'back',.088,'close',1.38,.131,.055);
    for(const button of this.tray.children)if(button instanceof PondButton)button.rotation.x=-.19;
    this.starsLabel=this.caption(-1.275);this.starsLabel.userData.toy='rack';
    this.hint=new PondButton('point',.064,true);this.tray.add(this.hint);
    this.hint.traverse(n=>{if(n instanceof T.Mesh)n.userData.guideOnly=true;});
    this.ring.rotation.x=-Math.PI/2;this.ring.visible=false;
    for(const [i,slot] of GARDEN_SLOTS.entries()){
      const handle=pondBadge(this.root,'rotate',.068,'rotate:'+i,slot.x+sign*.16,.15,slot.z);
      handle.rotation.y=this.tray.rotation.y;this.handles.push(handle);
    }
    for(let i=0;i<4;i++)this.counts.push(this.caption((i-1.5)*slotSpacing));
  }
  private caption(x:number):Plaque{
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=64;
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    const plaque=new T.Mesh(new T.PlaneGeometry(.214,.065),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
    plaque.position.set(x,-.018,.21);this.tray.add(plaque);return plaque;
  }
  private label(plaque:Plaque,text:string){
    const map=plaque.material.map!,c=(map.image as HTMLCanvasElement).getContext('2d')!;
    c.clearRect(0,0,192,64);
    c.textAlign='center';c.textBaseline='middle';c.font='600 53px "Segoe UI", system-ui';c.fillStyle='#d5cdb6';
    if(text){
      c.fillText(text,96,33,179);
    }else{
      c.lineWidth=5;c.strokeStyle='#a6b7af';
      c.beginPath();c.roundRect(80,27,32,25,5);c.stroke();
      c.beginPath();c.moveTo(85,27);c.lineTo(85,21);c.arc(96,21,11,Math.PI,2*Math.PI);c.lineTo(107,27);c.stroke();
    }
    map.needsUpdate=true;
  }
  private model(id:string):Model|undefined{
    const cached=this.pool.get(id)?.pop();if(cached)return cached;
    const template=this.templates.get(id as SpeciesId);
    const object=template?clone(template):this.garden.cloneDecoration(id as DecorationId);
    if(!object)return;
    const root=new T.Group(),body=new T.Group();root.add(body);body.add(object);root.userData.id=id;
    const clip=this.clips.get(id as SpeciesId);
    const mixer=clip?new T.AnimationMixer(object):undefined;if(clip)mixer!.clipAction(clip).play();
    const motion=mixer?new SwimMotion(id as SpeciesId,object,body,mixer,SPECIES.findIndex(s=>s.id===id)*.71,this.reportMissing):undefined;
    return {root,mixer,motion,lift:0};
  }
  private release(model:Model){
    const root=model.root,id=root.userData.id;
    model.lift=0;
    root.traverse(n=>{if(n instanceof T.Mesh&&n.userData.originalMaterial)n.material=n.userData.originalMaterial;});
    root.removeFromParent();root.visible=true;root.position.set(0,0,0);root.rotation.set(0,0,0);root.scale.setScalar(1);delete root.userData.toy;
    if(!this.pool.has(id))this.pool.set(id,[]);this.pool.get(id)!.push(model);
  }
  displaySnapshot(){return [...this.placed].map(([index,{id,model}])=>({...model.motion?.snapshot(),index,species:id,position:model.root.position.toArray(),heading:model.root.rotation.y}));}
  private available(id:SpeciesId){return (this.store.data.collection[id]??0)-this.store.data.display.filter(f=>f?.species===id).length;}
  open(id?:SpeciesId){this.cancel();this.lastNew=id??null;this.tab='fish';this.page=id?Math.floor(SPECIES.findIndex(s=>s.id===id)/4):0;this.dirty=true;}
  cancel(){
    if(this.held?.kind==='decor'&&this.held.index>=0)this.garden.presentDecoration(this.held.index,true);
    if(this.ghost)this.release(this.ghost);
    this.ghost=undefined;this.held=null;this.preview=undefined;this.focus='';this.activeHandle=null;
    this.inspectStand.visible=false;this.ring.visible=false;this.garden.highlight(null);this.garden.setEditing(false);
  }
  clearHover(owner:string){
    if(this.focusOwner===owner)this.focus='';
    if(this.activeHandle?.owner===owner)this.activeHandle=null;
  }
  interrupt(owner:string){if(this.held?.owner===owner)this.cancel();this.clearHover(owner);}
  private rebuild(){
    for(const m of this.stock)this.release(m);this.stock.length=0;
    this.rack.clear();
    for(let i=0;i<4;i++){
      const item=(this.tab==='fish'?SPECIES:DECORATIONS)[this.page*4+i];
      this.counts[i].visible=!!item;if(!item)continue;
      const fish='hp' in item;
      const unlocked=fish?!!this.store.data.collection[item.id]:totalCaptured(this.store.data.collection)>=item.required;
      const tag='stock:'+item.id,x=(i-1.5)*slotSpacing;
      const holder=new T.Group();holder.position.x=x;holder.userData.toy=tag;this.rack.add(holder);
      const base=oval(holder,0,.063,0,.185,.027,.162,unlocked?cradleRim:shadow);
      base.userData.restMaterial=base.material;
      oval(holder,0,.077,0,.169,.016,.146,cradleSurface);
      const m=this.model(item.id);
      if(m){
        this.stock.push(m);holder.add(m.root);m.root.position.y=stockHeight;m.root.rotation.y=fish?-Math.PI/2:0;
        m.root.scale.setScalar((fish?.34:.29)/item.size);
        m.root.traverse(n=>{if(n instanceof T.Mesh){n.userData.originalMaterial??=n.material;n.material=unlocked?n.userData.originalMaterial:shadow;}});
      }
      const plaque=this.counts[i];plaque.visible=fish||!unlocked;plaque.userData.stockLabel=tag;
      if(plaque.visible)this.label(plaque,unlocked&&fish?'× '+this.available(item.id):'');
    }
    this.label(this.starsLabel,'★ '+Math.floor(this.store.data.freeCatches/5));
    this.dirty=false;
  }
  update(visible:boolean,inspecting:boolean,time:number,dt:number){
    this.root.visible=visible;if(!visible)return;
    this.inspected=inspecting;
    if(this.dirty)this.rebuild();
    let lift=0;
    if(this.settling){
      this.settling.age+=dt;
      const t=Math.min(1,this.settling.age/.34);
      lift=.070*Math.sin(t*Math.PI)*(1-t);
      if(this.settling.kind==='decor')this.garden.presentDecoration(this.settling.index,true,lift);
      if(t===1)this.settling=undefined;
    }
    this.ring.scale.setScalar(1+.085*Math.sin(time*7));
    for(const holder of this.rack.children){
      const base=holder.children[0] as T.Mesh;
      base.material=holder.userData.toy===this.focus?selectedRim:base.userData.restMaterial;
    }
    const liftResponse=1-Math.exp(-16*dt);
    for(const m of this.stock){
      const id=m.root.userData.id;
      if(m.motion)m.motion.update(time);else m.mixer?.update(dt);
      const active=this.focus==='stock:'+id||id===this.lastNew;
      m.lift=T.MathUtils.lerp(m.lift,active?1:0,liftResponse);
      m.root.position.y=stockHeight+m.lift*(Math.sin(time*7)*.015+.026);
      if(this.tab==='fish')m.root.rotation.y=-Math.PI/2+(active?.45:.06)*Math.sin(time*3);
    }
    const example=this.stock.find(m=>this.tab==='fish'?this.available(m.root.userData.id)>0:
      totalCaptured(this.store.data.collection)>=DECORATIONS.find(d=>d.id===m.root.userData.id)!.required);
    this.hint.visible=!inspecting&&!this.demonstrated&&!this.held&&this.hintTime<4&&!!example;
    if(this.hint.visible&&example){
      this.hintTime+=dt;
      const t=Math.min(1,(this.hintTime%2)/1.5);
      this.hint.position.set(example.root.parent!.position.x+t*.32,.35+Math.sin(t*Math.PI)*.17,-t*.73);
    }
    this.store.data.display.forEach((fish,i)=>{
      let entry=this.placed.get(i);
      if(entry&&entry.id!==fish?.species){this.release(entry.model);this.placed.delete(i);entry=undefined;}
      if(!fish)return;
      if(!entry){const model=this.model(fish.species);if(!model)return;entry={id:fish.species,model};this.placed.set(i,entry);this.root.add(model.root);}
      const a=time*.54+i*2.4,m=entry.model;
      m.root.userData.toy='pet:'+i;m.root.visible=!inspecting&&!(this.held?.kind==='fish'&&this.held.index===i);
      const settling=this.settling?.kind==='fish'&&this.settling.index===i;
      const sway=settling?Math.min(1,this.settling!.age/.34):1;
      m.root.position.set(fish.x+sway*.055*Math.cos(a),.055+(settling?lift:0),fish.z+sway*.045*Math.sin(a));m.root.rotation.y=-a;m.root.scale.setScalar(.85);if(m.root.visible){if(m.motion)m.motion.update(time+i*.19);else m.mixer?.update(dt);}
    });
    for(const control of this.tray.children){
      const tag=control.userData.toy;
      if(control instanceof PondButton&&tag){
        const hover=tag===this.focus;
        control.scale.setScalar(hover?1.07:1);
        control.highlight(hover||tag===this.tab);
      }
    }
    this.handles.forEach((h,i)=>{
      h.visible=!inspecting&&this.activeHandle?.slot===i&&!!this.store.data.garden[i]&&!this.held;
      h.highlight(this.focus==='rotate:'+i);
    });
  }
  private take(item:PondItem,owner:string){
    const {kind,id,index}=item;
    const ghost=this.model(id);if(!ghost)return;
    this.ghost=ghost;this.root.add(ghost.root);
    ghost.root.rotation.y=kind==='fish'?-Math.PI/2:(this.store.data.garden[index]?.rotation??0)*Math.PI/2;
    ghost.root.scale.setScalar(kind==='fish'?.85:1);
    const translucent=(source:T.Material)=>{
      let material=this.previewMaterials.get(source);
      if(!material){material=source.clone();material.transparent=true;material.opacity=.58;material.depthWrite=false;this.previewMaterials.set(source,material);}
      return material;
    };
    ghost.root.traverse(n=>{
      if(n instanceof T.Mesh){
        n.userData.originalMaterial??=n.material;
        const source=n.userData.originalMaterial;
        n.material=Array.isArray(source)?source.map(translucent):translucent(source);
      }
    });
    if(kind==='decor'&&index>=0){
      if(this.settling?.kind==='decor'&&this.settling.index===index)this.settling=undefined;
      this.garden.presentDecoration(index,false);
    }
    this.held={...item,owner};this.activeHandle=null;this.inspectStand.visible=kind==='fish';this.lastNew=null;this.demonstrated=true;this.garden.setEditing(kind==='decor');
  }
  aim(ray:T.Ray,select:boolean,owner:string){
    this.root.updateWorldMatrix(true,true);this.caster.ray.copy(ray);
    const targets:T.Object3D[]=[];
    const collect=(n:T.Object3D)=>{if(n instanceof T.Mesh&&!n.userData.guideOnly)targets.push(n);};
    this.tray.traverseVisible(collect);
    for(const entry of this.placed.values())entry.model.root.traverseVisible(collect);
    for(const h of this.handles)h.traverseVisible(collect);
    if(!this.inspected)this.garden.group.traverseVisible(n=>{if(n instanceof T.Mesh&&n.userData.propSlot!==undefined)targets.push(n);});
    const hit=this.caster.intersectObjects(targets,false)[0];
    let tag='',node=hit?.object;
    while(node&&!tag){tag=node.userData.toy??node.userData.stockLabel??(node.userData.propSlot!==undefined?'prop:'+node.userData.propSlot:'');node=node.parent!;}
    if(tag||this.focusOwner===owner){this.focus=tag;this.focusOwner=owner;}
    const local=ray.clone().applyMatrix4(this.pond.matrixWorld.clone().invert());
    const water=local.intersectPlane(this.plane,this.point);
    if(this.held&&owner!==this.held.owner)return hit;
    if(!this.held&&!this.inspected){
      if(tag.startsWith('prop:')||tag.startsWith('rotate:')){
        this.activeHandle={slot:Number(tag.split(':')[1]),owner};
      }else if(this.activeHandle?.owner===owner){
        // Keep the handle available while the ray crosses the gap from its decoration.
        const slot=GARDEN_SLOTS[this.activeHandle.slot];
        if(tag||!water||Math.hypot(water.x-slot.x,water.z-slot.z)>.33)this.activeHandle=null;
      }
    }
    if(select&&(hit||water)&&!(hit?this.canSee(hit.point):water&&this.canSee(this.pond.localToWorld(water.clone()))))return hit;
    if(!this.held&&select){
      const [action,id]=tag.split(':');const i=Number(id);
      if(action==='close'){this.returnToPond();return hit;}
      if(action==='stock'){
        if(this.tab==='fish'){
          if(this.available(id as SpeciesId)>0)this.take({kind:'fish',id:id as SpeciesId,index:-1},owner);else this.inspect(id as SpeciesId);
        }else if(totalCaptured(this.store.data.collection)>=DECORATIONS.find(d=>d.id===id)!.required)this.take({kind:'decor',id:id as DecorationId,index:-1},owner);
      }else if(action==='pet')this.take({kind:'fish',id:this.store.data.display[i]!.species,index:i},owner);
      else if(action==='prop')this.take({kind:'decor',id:this.store.data.garden[i]!.decoration,index:i},owner);
      else if(action==='rotate'){rotateDecoration(this.store.data.garden,i);this.store.markGardenEdited(i);this.commit();}
      else if(action==='fish'||action==='decor'){this.tab=action;this.page=0;this.dirty=true;}
      else if(action==='prev'||action==='next'){this.page=1-this.page;this.dirty=true;}
      if(this.ghost&&hit)this.ghost.root.position.copy(this.pond.worldToLocal(hit.point.clone())).y+=.1;
      return hit;
    }
    const held=this.held;if(!held)return hit;
    const rack=tag==='rack'||tag.startsWith('stock:');
    const overPond=!tag||tag.startsWith('pet:')||tag.startsWith('prop:')||tag.startsWith('rotate:');
    const drop=water&&overPond?resolvePondDrop(held,water,this.store.data,this.preview?.index):{};
    this.preview=drop.target;
    const ghost=this.ghost!.root;
    if(drop.target){
      const p=drop.target.point;
      ghost.position.set(p.x,held.kind==='decor'?-.08:.055,p.z);
    }else{
      // Keep the lifted model on the ray even when a nearly level ray intersects the water plane far away.
      const depth=ray.origin.distanceTo(this.pond.getWorldPosition(new T.Vector3()));
      const cursor=hit?hit.point.clone():ray.at(depth,new T.Vector3());
      ghost.position.copy(this.pond.worldToLocal(cursor));ghost.position.y+=.12;
    }
    const ripple=drop.target?.point??drop.hint;
    this.ring.visible=!!ripple;
    if(ripple){
      this.ring.position.set(ripple.x,.13,ripple.z);
      this.landing.visible=!!drop.target;
      this.ring.material.color.setHex(drop.target?0x82fff1:0xffbf92);
    }
    this.garden.highlight(held.kind==='decor'&&drop.target?drop.target.index:null);
    if(!select)return hit;
    if(tag==='inspect'&&held.kind==='fish'){this.cancel();this.inspect(held.id as SpeciesId);return hit;}
    if(!rack&&!drop.target)return hit;
    if(rack&&held.index<0){this.cancel();return hit;}
    const index=drop.target?.index??held.index;
    if(held.kind==='fish'){
      this.store.data.display[index]=drop.target?{species:held.id,...drop.target.point}:null;
      this.store.markFishEdited(index);
    }else{
      const layout=this.store.data.garden,rotation=layout[held.index]?.rotation??0;
      if(held.index>=0){layout[held.index]=null;this.store.markGardenEdited(held.index);}
      if(drop.target){layout[index]={decoration:held.id,rotation};this.store.markGardenEdited(index);}
    }
    this.cancel();
    if(drop.target){
      this.settling={kind:held.kind,index,age:0};
      if(held.kind==='decor')this.activeHandle={slot:index,owner};
    }
    this.commit();if(this.inspected)this.returnToPond();return hit;
  }
  private commit(){this.store.save();this.garden.sync(this.store.data.garden);this.saved();this.dirty=true;}
}
