import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeScenery } from './scenery';
import { makeCannon } from './cannon';
import { setupArtLighting } from './art-lighting';
import { publicAssetUrl, fishAsset } from './art-assets';
import { finishAssetMaterials } from './art-materials';
import './art-review.css';

const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);document.body.prepend(renderer.domElement);
renderer.outputColorSpace=THREE.SRGBColorSpace;
const refined=new URLSearchParams(location.search).get('art')==='next';
const scene=new THREE.Scene();setupArtLighting(renderer,scene,refined);
const camera=new THREE.PerspectiveCamera(36,innerWidth/innerHeight,.01,30);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=.65;controls.maxDistance=8;controls.maxPolarAngle=Math.PI*.48;
const pond=new THREE.Group();scene.add(pond);const scenery=makeScenery(pond,refined),launcher=makeCannon(pond,refined);
const models=new Map<string,THREE.Group>(),mixers:THREE.AnimationMixer[]=[];
const state={loaded:0,errors:0,frames:0,view:'pond',assets:[] as {id:string;tracks:number;triangles:number}[]};
const status=document.querySelector<HTMLElement>('#review-status')!;
function error(type:string,detail:unknown) {state.errors++;status.textContent=`${type}：${String(detail)}`;console.error({type,time:new Date().toISOString(),frame:state.frames,state:detail});}
window.addEventListener('error',e=>error('review.window.error',e.message));window.addEventListener('unhandledrejection',e=>error('review.promise.rejected',e.reason));
renderer.domElement.addEventListener('webglcontextlost',()=>error('review.webgl.contextlost','WebGL context lost'));
const descriptions:Record<string,[string,string]>={
  pond:['一方微缩海湾','暖白陶瓷、黄铜饰边与青蓝浅海。岸线沿边缘生长，中央留给鱼群。'],
  clownfish:['小丑鱼 · 柑橘与奶油','柔软的椭圆身体，三道奶油色条纹，独立摆动的胸鳍与尾鳍。'],
  puffer:['河豚 · 蓝色小星球','蓝色背部过渡到奶油色腹部，圆钝的小刺、金色鱼鳍与微笑表情。'],
  manta:['鳐鱼 · 海底星光','舒展的立体双翼、奶油色腹部与金色翼缘。游动时，两翼缓缓起伏。'],
  cannon:['炮台 · 陶瓷与黄铜','旋转底座、陶瓷炮身、黄铜束环与网格炮口。装饰与结构使用同一套材质语言。'],
  shore:['岸线 · 沙坡与礁石','岩石嵌入沙坡，分枝珊瑚与弯曲海草从缝隙中生长。仅精修左岸一段。'],
};
function setView(view:string) {
  state.view=view;const fishView=['clownfish','puffer','manta'].includes(view);
  document.body.dataset.view=view;
  pond.visible=!fishView;
  launcher.root.rotation.y=view==='cannon'?-2.55:0;
  models.forEach((model,id)=>{model.visible=view!=='shore'&&(!fishView||id===view);model.scale.setScalar(refined&&fishView?2.1:1);model.position.set(fishView?.25:id==='clownfish'?-.55:id==='puffer'?.08:.55,fishView?.12:.035,fishView?0:id==='manta'?-.25:.12);model.rotation.y=fishView?-.35:id==='manta'?.3:.55;});
  if(fishView) {camera.position.set(1.1,.8,1.9);controls.target.set(.1,.08,0);}
  else if(view==='shore') {camera.position.set(-2.0,1.05,.6);controls.target.set(-1.22,.04,-.48);}
  else if(view==='cannon') {camera.position.set(1.0,1.45,2.3);controls.target.set(-.4,.01,.5);}
  else {camera.position.set(2.1,3.3,4.5);controls.target.set(-.25,-.05,0);}
  if(camera.aspect<1)camera.position.sub(controls.target).multiplyScalar(.85/camera.aspect).add(controls.target);
  controls.update();
  document.querySelector('#review-title')!.textContent=descriptions[view][0];document.querySelector('#review-description')!.textContent=descriptions[view][1];
  document.querySelectorAll<HTMLButtonElement>('button[data-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===view)));
}
document.querySelectorAll<HTMLButtonElement>('button[data-view]').forEach(button=>button.onclick=()=>setView(button.dataset.view!));
if(refined) {
  document.querySelector('.review-boundary')!.textContent='本轮精修河豚、蓝吊、黄吊与天竺鲷的结构和游动。请同时检查实际游戏中的轮廓和可读性。';
  document.querySelector('header p')!.textContent='鱼类结构与游动 · 内容精修样板';
  document.querySelector<HTMLAnchorElement>('.review-notes a')!.href=publicAssetUrl('/?art=next');
  descriptions.clownfish=['小丑鱼 · 连续曲面与薄鳍','一体身体与表面条纹，更小的眼睛、细薄弯曲的鳍面和收敛的表情。'];
  descriptions.manta=['鳐鱼 · 舒展的海翼','身体与双翼连续连接，翼根与翼尖错开起伏，细尾随动作柔和摆动。'];
  descriptions.puffer=['河豚 · 海湾小星球','饱满的蓝绿背部与奶油色腹面，短刺疏密错落，短鳍轻摆，尾柄自然收细。'];
  const button=document.createElement('button');button.dataset.view='shore';button.textContent='精修岸线';button.onclick=()=>setView('shore');document.querySelector('button[data-view="cannon"]')!.parentElement!.append(button);
}
async function load() {
  for(const [id,size] of [['clownfish',.42],['puffer',.48],['manta',.73]] as const) {
    const asset=fishAsset(id,refined?'candidate':'sample');
    const gltf=await new GLTFLoader().loadAsync(publicAssetUrl(asset.url)),model=gltf.scene;
    if(refined)finishAssetMaterials(model,'fish',id);
    const expectedTracks='expectedTracks' in asset?asset.expectedTracks:3;
    const clip=gltf.animations.find(clip=>clip.name==='Swimming_Normal');if(!clip||clip.tracks.length!==expectedTracks) throw new Error(`${id}: expected ${expectedTracks} swim channels, actual ${clip?.tracks.length}`);
    const box=new THREE.Box3().setFromObject(model),extent=box.getSize(new THREE.Vector3());const scale=size/Math.max(...extent.toArray());
    const pivot=new THREE.Group();model.scale.setScalar(scale);model.position.sub(box.getCenter(new THREE.Vector3()).multiplyScalar(scale));pivot.add(model);scene.add(pivot);models.set(id,pivot);
    let triangles=0;model.traverse(object=>{if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true;triangles+=(object.geometry.index?.count??object.geometry.attributes.position.count)/3;}});
    const mixer=new THREE.AnimationMixer(model);mixer.clipAction(clip).play();mixers.push(mixer);state.loaded++;state.assets.push({id,tracks:clip.tracks.length,triangles});
  }
  setView('pond');status.textContent='3 / 3 原创模型已加载 · 实时三维渲染';
}
setView('pond');void load().catch(e=>error('review.asset.failed',e));
let last:number|undefined;
renderer.setAnimationLoop(time=>{const dt=last===undefined?0:(time-last)/1000;last=time;state.frames++;mixers.forEach(mixer=>mixer.update(dt));scenery.update(time/1000);controls.update();renderer.render(scene,camera);});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);setView(state.view);});
Object.assign(window,{artReview:{snapshot:()=>structuredClone({...state,look:scene.userData.artLook,camera:{position:camera.position.toArray(),target:controls.target.toArray(),fov:camera.fov,aspect:camera.aspect}}),animations:()=>[...models].map(([id,pivot])=>({id,joints:['tail','fin_left','fin_right'].map(name=>pivot.getObjectByName(name)?.quaternion.toArray())}))}});
