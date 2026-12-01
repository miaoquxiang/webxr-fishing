import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { setupArtLighting } from './art-lighting';
import { finishAssetMaterials } from './art-materials';
import type { SpeciesId } from './game';
import type { DecorationId } from './garden';
import { publicAssetUrl, fishAsset } from './art-assets';
import './art-candidates.css';

interface Candidate {id:string;kind:'fish'|'decoration';path:string;bytes:number;triangles:number;sha256:string}
const names:Record<string,[string,string]>={
  'blue-tang':['蓝吊 · 蓝与柠檬黄','扁圆身体延伸至细尾柄，深蓝侧纹配柠檬黄分叉尾，柔软短鳍轻摆。'],
  'yellow-tang':['黄吊 · 一束阳光','饱满圆盘轮廓、连续的高背鳍与腹鳍、小巧吻部，尾柄随游动轻摆。'],
  cardinal:['天竺鲷 · 珊瑚色冠冕','修长珊瑚色身体、奶油条纹与深色镶边，双峰背鳍延续到渐细尾柄。'],
  swordfish:['剑鱼 · 海湾巡游者','长吻与头身连续衔接，弯曲背帆带金色翼缘，渐细尾柄连接月牙尾鳍。'],
  shark:['鲨鱼 · 流线掠影','连续头身、贴合鳃裂与渐细尾柄，身体随尾部轻摆，胸鳍保持舒展。'],
  rock:['海礁 · 岸边的层次','几块大小不同的圆润海石，搭配沙地、石粒和柔软叶片。'],
  shell:['贝壳 · 珍珠的家','有厚度的扇形壳片、起伏的放射状壳纹与一颗温润珍珠。'],
  coral:['珊瑚 · 粉与丁香紫','立体分枝、圆润生长尖端和细小珊瑚口，形成错落层次。'],
  barrel:['漂流木桶 · 黄铜与木纹','独立木板拼出鼓形桶身，黄铜桶箍、铆钉和小藤壶补足细节。'],
  reef:['珊瑚花园 · 海底拱门','圆角石块围成小拱门，紫色珊瑚与海草沿两侧生长。'],
  chest:['珍宝箱 · 海湾收藏','弧形箱盖、黄铜束带与锁扣，贝壳镶饰延续沙盘的主题。'],
};
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;document.body.prepend(renderer.domElement);
const scene=new THREE.Scene();setupArtLighting(renderer,scene,true);
const camera=new THREE.PerspectiveCamera(36,innerWidth/innerHeight,.01,30);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=.8;controls.maxDistance=7;controls.maxPolarAngle=Math.PI*.72;
const pedestal=new THREE.Mesh(new THREE.CylinderGeometry(.77,.80,.07,64),new THREE.MeshStandardMaterial({color:'#e7d8b8',roughness:.38}));pedestal.position.y=-.39;pedestal.receiveShadow=true;pedestal.castShadow=true;scene.add(pedestal);
const trim=new THREE.Mesh(new THREE.TorusGeometry(.78,.01,8,64),new THREE.MeshStandardMaterial({color:'#cda862',roughness:.3,metalness:.55}));trim.rotation.x=Math.PI/2;trim.position.y=-.39;scene.add(trim);
const selector=document.querySelector<HTMLSelectElement>('#candidate-select')!,previous=document.querySelector<HTMLButtonElement>('#candidate-prev')!,next=document.querySelector<HTMLButtonElement>('#candidate-next')!,status=document.querySelector<HTMLElement>('#review-status')!;
const assets=new Map<string,{root:THREE.Group;mixer?:THREE.AnimationMixer;item:Candidate}>();
let manifest:Candidate[]=[];
const state={loaded:0,errors:0,frames:0,selected:'',expected:11};
function report(type:string,detail:unknown) {state.errors++;status.textContent=`${type}：${JSON.stringify(detail)}`;console.error({type,time:new Date().toISOString(),frame:state.frames,id:state.selected,state:detail});}
addEventListener('error',event=>report('candidate.window.error',event.message));addEventListener('unhandledrejection',event=>report('candidate.promise.rejected',String(event.reason)));
renderer.domElement.addEventListener('webglcontextlost',()=>report('candidate.webgl.contextlost',{expected:'active WebGL context',actual:'lost'}));
function frameView() {
  controls.target.set(-.25,.02,0);camera.position.set(1.8,1.25,2.8);
  if(camera.aspect<1)camera.position.sub(controls.target).multiplyScalar(.9/camera.aspect).add(controls.target);controls.update();
}
function select(id:string) {
  state.selected=id;selector.value=id;assets.forEach(asset=>asset.root.visible=false);
  const asset=assets.get(id);
  if(!asset){report('candidate.asset.unavailable',{expected:id,loaded:[...assets.keys()]});return;}
  asset.root.visible=true;
  document.querySelector('#candidate-category')!.textContent=asset.item.kind==='fish'?'海洋居民 · 候选':'海湾藏品 · 候选';
  document.querySelector('#review-title')!.textContent=names[id][0];document.querySelector('#review-description')!.textContent=names[id][1];
  document.querySelector('#candidate-stat')!.textContent=`${Math.round(asset.item.bytes/1024)} KB · ${asset.item.triangles.toLocaleString()} 三角面 · 项目原创`;
  if(!state.errors)status.textContent=`${manifest.findIndex(item=>item.id===id)+1} / ${manifest.length} · ${names[id][0]}`;
  frameView();
}
selector.onchange=()=>select(selector.value);
function step(direction:number) {const index=manifest.findIndex(item=>item.id===state.selected);select(manifest[(index+direction+manifest.length)%manifest.length].id);}
previous.onclick=()=>step(-1);next.onclick=()=>step(1);
async function load() {
  const response=await fetch(publicAssetUrl('/art-candidates/manifest.json'));if(!response.ok)throw new Error(`manifest expected HTTP 200, actual ${response.status}`);
  manifest=await response.json();if(manifest.length!==state.expected)throw new Error(`expected ${state.expected} candidates, actual ${manifest.length}`);
  for(const item of manifest) {
    const option=document.createElement('option');option.value=item.id;option.textContent=names[item.id]?.[0]??item.id;selector.append(option);
    try {
      const expectedPath=item.kind==='fish'?fishAsset(item.id as SpeciesId,'candidate').url:`/decorations/art-candidates/${item.id}.glb`;
      if(item.path!==expectedPath)throw new Error(`expected bundled asset ${expectedPath}, actual ${item.path}`);
      const gltf=await new GLTFLoader().loadAsync(publicAssetUrl(item.path));gltf.scene.updateMatrixWorld(true);
      finishAssetMaterials(gltf.scene,item.kind==='fish'?'fish':'decoration',item.id as SpeciesId|DecorationId);
      const box=new THREE.Box3().setFromObject(gltf.scene),extent=box.getSize(new THREE.Vector3()),scale=1.10/Math.max(...extent.toArray());
      if(!Number.isFinite(scale)||scale<=0)throw new Error(`expected nonempty bounds, actual ${extent.toArray()}`);
      gltf.scene.scale.setScalar(scale);gltf.scene.position.sub(box.getCenter(new THREE.Vector3()).multiplyScalar(scale));
      gltf.scene.traverse(node=>{if(node instanceof THREE.Mesh){node.castShadow=true;node.receiveShadow=true;}});
      const root=new THREE.Group();root.add(gltf.scene);root.rotation.y=-.5;root.position.y=item.kind==='fish'?.12:extent.y*scale/2-.35;root.visible=false;scene.add(root);
      let mixer:THREE.AnimationMixer|undefined;
      if(item.kind==='fish') {const clip=gltf.animations.find(clip=>clip.name==='Swimming_Normal'),asset=fishAsset(item.id as SpeciesId,'candidate'),expected='expectedTracks' in asset?asset.expectedTracks:3;if(!clip||clip.tracks.length!==expected)throw new Error(`expected ${expected} swim channels, actual ${clip?.tracks.length}`);mixer=new THREE.AnimationMixer(gltf.scene);mixer.clipAction(clip).play();}
      assets.set(item.id,{root,mixer,item});state.loaded++;
    } catch(error) {report('candidate.asset.failed',{id:item.id,path:item.path,error:String(error)});}
  }
  selector.disabled=false;previous.disabled=false;next.disabled=false;select(manifest[0].id);
}
frameView();void load().catch(error=>report('candidate.startup.failed',String(error)));
let last:number|undefined;
renderer.setAnimationLoop(time=>{const dt=last===undefined?0:(time-last)/1000;last=time;state.frames++;assets.get(state.selected)?.mixer?.update(dt);controls.update();renderer.render(scene,camera);});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);frameView();});
Object.assign(window,{candidateReview:{snapshot:()=>({...state,ids:[...assets.keys()]}),animations:()=>{
  const asset=assets.get(state.selected);return ['tail','fin_left','fin_right'].map(name=>asset?.root.getObjectByName(name)?.quaternion.toArray()??null);
}}});
