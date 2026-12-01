import {FishingGuide} from './fishing-guide';
import {ToyPond} from './toy-pond';
import {PondButton,type PondIcon} from './pond-controls';
import { ShoreScore } from './shore-score';
import {ChallengeResult,CHALLENGE_RESULT_BOTTOM,CHALLENGE_RESULT_WIDTH} from './challenge-result';
import { WIDE_BAY, bankSeat, wideContains } from './wide-bay';
import { makeOctopusLoader } from './octopus-loader';
import {SpatialPointer} from './spatial-pointer';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { FishingGame, SPECIES, CHALLENGES, RULES, fishPosition, type Fish, type Net, type Mode, type SpeciesId } from './game';
import { ScenePanel } from './scene-ui';
import { SaveStore } from './save';
import { DECORATIONS, GARDEN_SLOTS, placeDecoration, rotateDecoration, totalCaptured, type DecorationId } from './garden';
import { GardenView } from './garden-view';
import { GameSound } from './sound';
import { makeScenery } from './scenery';
import { makeCannon } from './cannon';
import { setupArtLighting } from './art-lighting';
import { finishAssetMaterials } from './art-materials';
import { publicAssetUrl, fishAsset, type ArtProfile } from './art-assets';
import { makeNetArt } from './net-art';
import { FrameMetrics } from './metrics';
import { preparePrograms, type ProgramPreparation } from './program-preparation';
import {prepareSkeletonTextures} from './skeleton-preparation';
import {ResourceWindow} from './resource-window';
import {prepareRotationBounds} from './rotation-bounds';
import { BAY } from './bay-config';
import { makeBayScenery } from './bay-scenery';
import { fitBayDistance, referenceVerticalFov } from './bay-view';
import { fishHealthOpacity } from './fish-health';
import { CatchFeedback, hitPose, capturePose } from './catch-feedback';
import { collectionPosition,nextSpecimen } from './collection-display';
import { SpecimenView } from './specimen-view';
import { SwimMotion,hasSwimStudy,turningRate } from './swim-motion';
import {AimReticle,flightPose} from './cast-presentation';
import {BayLife} from './bay-life';
import {resolveLaunchProfile} from './launch-profile';
import {mountSaveBackup} from './save-backup';
import {loadEnvironment} from './environment';
import {shadowPreparation} from './shadow-preparation';
import {staticCaptureTemplate} from './static-capture-template';
import './style.css';

const status = document.querySelector<HTMLElement>('#status')!;
const diagnostic = document.querySelector<HTMLElement>('#diagnostics')!;
const xrButton = document.querySelector<HTMLButtonElement>('#xr')!;
const launchParams=new URLSearchParams(location.search);
const launch=resolveLaunchProfile(launchParams,import.meta.env.DEV);
const artProfile:ArtProfile=launch.art;
const bayRequested=launch.bay;
const seedText=new URLSearchParams(location.search).get('seed');
const baySeed=seedText!==null&&/^\d{1,10}$/.test(seedText)&&Number(seedText)<=4294967295?Number(seedText):20261114;
document.documentElement.dataset.artProfile=artProfile;
document.documentElement.dataset.scene=bayRequested?'bay':'classic';
const emulatorLink=document.querySelector<HTMLAnchorElement>('nav a[href="?emulator=1"]');
if(emulatorLink){
  const emulatorParams=new URLSearchParams(launchParams);
  emulatorParams.set('emulator','1');
  emulatorLink.hidden=!launch.developer;
  emulatorLink.search=emulatorParams.toString();
}
document.querySelector<HTMLDetailsElement>('aside details')!.hidden=!launch.developer;

const counters = { frames: 0, xrFrames: 0, views: 0, inputs: 0, selections: 0, errors: 0, loaded: 0, decorationsLoaded: 0, artProfile };
const loading=document.createElement('progress');loading.id='loading-progress';loading.max=SPECIES.length+DECORATIONS.length;loading.value=0;loading.setAttribute('aria-label','三维资源加载进度');status.after(loading);
function loadingProgress(){loading.value=counters.loaded+counters.decorationsLoaded;if(counters.errors===0)status.textContent=`正在加载鱼群与场景 · ${loading.value}/${loading.max} 项资源已就绪` ;}
const startup={started:performance.now(),programs:{state:'idle',started:0,elapsedMs:0,submissionMs:0,reflectionMs:0,parallel:false,programs:0,polls:0} as ProgramPreparation,firstFrame:null as null|{cpuMs:number;at:number;programs:number}};
Object.assign(window,{fishingStartup:startup});
function report(type: string, state: unknown, error = false) {
  const entry = { type, time: new Date().toISOString(), frame: counters.frames, state };
  if (error) { counters.errors++; console.error(entry);status.textContent=type==='save.failed'?'进度未能正常保存或读取。请进入「存档备份」保留当前进度，并检查浏览器存储权限。':type==='xr.start.failed'?'XR 启动失败。请检查眼镜、运行服务和浏览器权限；普通网页仍可单独游玩。':type.includes('asset')?'部分三维资源未能加载，场景尚未完整就绪。请检查网络与浏览器诊断。':`运行出现问题（${type}），请保留现场并查看浏览器诊断。`; }
  else console.info(JSON.stringify(entry));
}
window.addEventListener('error', e => report('window.error', { message: e.message }, true));
window.addEventListener('unhandledrejection', e => report('promise.rejected', String(e.reason), true));

async function start() {
  if(bayRequested&&seedText!==null&&String(baySeed)!==seedText)report('bay.seed.invalid',{actual:seedText,expected:'unsigned 32-bit integer',selected:baySeed},true);
  report('art.profile.selected',{profile:artProfile,explicitCandidate:artProfile==='candidate'});
  const emulated = new URLSearchParams(location.search).get('emulator') === '1';
  if (emulated) {
    const { XRDevice, metaQuest3 } = await import('iwer');
    const device = new XRDevice(metaQuest3);
    if(bayRequested)device.fovy=referenceVerticalFov*Math.PI/180;
    device.installRuntime({ forceInstall: true });
    // Explicit opt-in developer device; never installed following a native XR failure.
    Object.assign(window, { emulatorDevice: device });
    report('xr.emulator.enabled', { device: 'Meta Quest 3', physicalDevice: false, referenceDiagonal:bayRequested?45:undefined });
  }
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.prepend(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', e => report('webgl.contextlost', { event: e.type }, true));
  const scene = new THREE.Scene();
  const desktopBackground=new THREE.Color('#102b40'), xrBackground=new THREE.Color(0);
  scene.background=desktopBackground;
  renderer.xr.addEventListener('sessionstart',()=>{scene.background=xrBackground;});
  renderer.xr.addEventListener('sessionend',()=>{scene.background=desktopBackground;});
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.01, 100);

  function desktopCamera() {
    if(bayRequested){camera.fov=referenceVerticalFov;camera.position.set(0,0,0);camera.quaternion.identity();camera.updateProjectionMatrix();camera.updateMatrixWorld(true);return;}
    camera.fov=42;camera.updateProjectionMatrix();
    const fit = Math.max(1, (artProfile==='candidate'?1.52:1.4) / (Math.tan(THREE.MathUtils.degToRad(42 / 2)) * camera.aspect * Math.hypot(2.5, 3.3)));
    camera.position.set(0, 2.5 * fit, 3.3 * fit); camera.lookAt(0, artProfile==='candidate'?-.10:0, 0);
    camera.updateMatrixWorld(true);
  }
  desktopCamera();
  status.textContent='正在准备海湾光照…';
  const environment=await loadEnvironment();report('environment.loaded',{elapsedMs:environment.elapsedMs,decodedBytes:environment.decodedBytes,sha256:environment.sha256});
  setupArtLighting(renderer,scene,artProfile==='candidate',bayRequested,environment.texture);
  const bayKey=scene.children.find(n=>n instanceof THREE.DirectionalLight&&n.castShadow) as THREE.DirectionalLight;
  scene.add(bayKey.target);
  const pond = new THREE.Group(); scene.add(pond);
  const oppositeBank=bayRequested&&launch.developer&&launchParams.get('bank')==='opposite';
  const seat=bankSeat(oppositeBank);
  const game = new FishingGame({bay:bayRequested,seed:baySeed,seat});
  const store = new SaveStore({ getItem: key => window.localStorage.getItem(key), setItem: (key, value) => window.localStorage.setItem(key, value) }, (state, error) => report('save.failed', { state, error }, true));
  const sound = new GameSound(store.data.settings.volume, error => report('audio.failed', String(error), true));
  if(counters.errors===0)status.textContent='正在准备场景与声音…';
  sound.prepare();report('audio.prepared',{...sound.stats});
  let paused = false;
  type Screen = 'play' | 'menu' | 'catalog' | 'garden' | 'decor' | 'help' | 'backup';
  let screen:Screen='play';
  let selectedDecoration: DecorationId | 'remove' | null = null;
  let selectedSlot: number | null = null;
  let gardenTime = 0;
  const gardenView = new GardenView(pond,artProfile,bayRequested);
  loadingProgress();
  counters.decorationsLoaded = await gardenView.load((id, error) => report('decoration.asset.failed', { id, error: String(error) }, true),()=>{counters.decorationsLoaded++;loadingProgress();});
  gardenView.sync(store.data.garden);
  const hud = document.createElement('p'); document.querySelector('aside')!.prepend(hud);
  document.querySelector('aside b')!.textContent = '自由捕鱼';
  const makePanel=()=>new ScenePanel(pond,bayRequested?'lagoon':artProfile==='candidate'?'pearl':'classic');
  const worldHudVisible=()=>artProfile==='sample'||renderer.xr.isPresenting;
  const panel = makePanel();
  const navigationPanel=bayRequested?makePanel():panel;
  navigationPanel.group.position.set(0,.65,-.95);
  const scoreRow = panel.add('0 分');
  const countRow = panel.add('捕获 0 条');
  const resultRow = panel.add('');
  const pauseRow = navigationPanel.add('暂停', togglePause, {x:0,y:-.38});
  const pauseButton=document.createElement('button');pauseButton.textContent='暂停';pauseButton.onclick=()=>{sound.unlock();togglePause();};
  const resultText=document.createElement('p');resultText.className='capture-result';resultText.textContent='';resultText.setAttribute('aria-live','polite');
  if(artProfile==='candidate'){
    if(bayRequested){pauseButton.className='round-control';document.querySelector('aside b')!.after(pauseButton);}
    else document.querySelector('nav')!.append(pauseButton);
    document.querySelector('aside')!.append(resultText);
  }
  function togglePause(){if(screen==='menu'&&bayRequested){screen='play';refreshScreen();}if(screen!=='play')return;paused=!paused;const text=paused?'继续捕鱼':'暂停';navigationPanel.set(pauseRow,text);pauseButton.textContent=text;}
  function setResult(text:string){panel.set(resultRow,text);resultText.textContent=text;}
  const exitRow=navigationPanel.add(bayRequested?'退出 XR':'⇥ 退出 XR', () => { const session = renderer.xr.getSession(); if (session) void session.end().catch(e => report('xr.end.failed', String(e), true)); },{x:0,y:-.57,icon:bayRequested?'exit':undefined});
  // The classic scene shares these rows with its navigation.
  panel.group.position.set(0, 0.65, -0.95);
  const launcher = makeCannon(pond,artProfile==='candidate',bayRequested), cannon=launcher.root;
  const classicShore=new THREE.Group();pond.add(classicShore);
  const scenery = bayRequested?null:makeScenery(classicShore,artProfile==='candidate');
  const wideScenery=bayRequested?makeBayScenery(pond,WIDE_BAY):null;
  // Measure the bevelled base once at its fishing tilt, including the selected bank.
  let wideBaseBottom=0;
  if(wideScenery){
    const base=wideScenery.base;
    const vertices=base.geometry.getAttribute('position');
    const tilt=oppositeBank?-WIDE_BAY.tilt:WIDE_BAY.tilt;
    wideBaseBottom=Infinity;
    for(let i=0;i<vertices.count;i++){
      const y=(vertices.getY(i)+base.position.y)*Math.cos(tilt)-vertices.getZ(i)*Math.sin(tilt);
      wideBaseBottom=Math.min(wideBaseBottom,y);
    }
  }
  const octopus=bayRequested?makeOctopusLoader(pond,launcher,()=>sound.cue('loaded')):null;
  if(octopus)prepareSkeletonTextures(octopus.actor,texture=>renderer.initTexture(texture));
  const bayLife=bayRequested?new BayLife(pond):null;
  if(artProfile==='candidate') {
    // High shore geometry stays outside the fish centre envelope plus its maximum radius.
    const shores=[
      ['coral',[1.255,-.025,.28],[.72,.90,.75],Math.PI],
      ['rock',[.91,-.02,-.84],[.75,1,.40],Math.PI],
      ['shell',[-.98,-.03,.79],[1,1,.70],0],
      ['shell',[.98,-.03,.79],[.95,.95,.70],0],
    ] as const;
    if(!bayRequested)for(const [id,position,scale,rotation] of shores) {
      const model=gardenView.cloneDecoration(id);
      if(!model){report('scenery.asset.missing',{id,profile:artProfile,expected:'loaded decoration template'},true);continue;}
      const anchor=new THREE.Group();anchor.position.fromArray(position);anchor.scale.fromArray(scale);anchor.rotation.y=rotation;anchor.add(model);classicShore.add(anchor);
    }
    if(wideScenery)for(const [id,x,z] of [['coral',-1.25,-.91],['coral',1.28,-.89],['shell',-.85,1.03]] as const){const prop=gardenView.cloneDecoration(id);if(prop){prop.position.set(x,-.025,z+Math.sign(z)*(WIDE_BAY.water.z-BAY.water.z));prop.scale.multiplyScalar(.45);wideScenery.group.add(prop);}else report('bay.decoration.missing',{id,seed:baySeed},true);}
  }
  const netArt=artProfile==='candidate'?makeNetArt(RULES.radius):null;
  const marker = new THREE.Mesh(new THREE.RingGeometry(RULES.radius - 0.008, RULES.radius, 64), new THREE.MeshBasicMaterial({ color: '#ffd278', side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.12; marker.visible = false; pond.add(marker);
  const reticle=bayRequested?new AimReticle(pond):null;
  const loader = new GLTFLoader();
  const feedback=bayRequested?new CatchFeedback(pond,state=>report('capture.pool.invalid',state,true)):null;
  const swimmers: { root: THREE.Group; visual:THREE.Group;mixer: THREE.AnimationMixer;motion:SwimMotion|null; fish: Fish; health: THREE.Mesh[] }[] = [];
  const captureTemplates=new Map<SpeciesId,THREE.Object3D>();
  const captureFeedbackTemplates=new Map<SpeciesId,THREE.Object3D>();
  const specimenClips=new Map<SpeciesId,THREE.AnimationClip>();
  const invalidBayPositions=new Set<number>();
  const lastFishHits=new Map<number,number>();
  const healthGeometry=new THREE.SphereGeometry(0.012,8,6);
  await Promise.all(SPECIES.map(async (species) => {
    const name = species.id;
    try {
      const asset=fishAsset(name,artProfile);
      const gltf = await loader.loadAsync(publicAssetUrl(asset.url));
      if(artProfile==='candidate')finishAssetMaterials(gltf.scene,'fish',name,bayRequested);
      const swimming = gltf.animations.find(a => /Swimming_Normal|\|Swim$/.test(a.name));
      if (!swimming) throw new Error(`${name}: expected swimming clip, actual ${gltf.animations.map(a => a.name)}`);
      if(artProfile==='candidate'){const started=performance.now(),bounds=prepareRotationBounds(gltf.scene,swimming);report('fish.rotation-bounds.prepared',{species:name,elapsedMs:performance.now()-started,bounds});}
      if(bayRequested)specimenClips.set(name,swimming);
      for (const fish of game.fish.filter(f => f.species === name)) {
      const model = clone(gltf.scene);
      model.traverse(object=>{if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true;}});
      const mixer = new THREE.AnimationMixer(model); mixer.clipAction(swimming).play(); mixer.update(0);
      model.updateMatrixWorld(true);
      model.traverse(object => { if (object instanceof THREE.SkinnedMesh) object.skeleton.update(); });
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const scale = species.size / Math.max(size.x, size.y, size.z);
      model.scale.multiplyScalar(scale);
      const center = bounds.getCenter(new THREE.Vector3()).multiplyScalar(scale);
      model.position.sub(center);
      if(bayRequested&&!captureTemplates.has(name)){const template=clone(model);captureTemplates.set(name,template);const started=performance.now(),frozen=staticCaptureTemplate(template);feedback!.prepare(frozen,game.fish.filter(f=>f.species===name).length,texture=>renderer.initTexture(texture),name,WIDE_BAY.maxFlight);captureFeedbackTemplates.set(name,frozen);report('capture.template.prepared',{species:name,elapsedMs:performance.now()-started,pool:feedback!.poolSnapshot().find(p=>p.label===name)});}
      if(bayRequested)mixer.setTime(fish.id*.137);
      const root = new THREE.Group(),visual=new THREE.Group(),body=new THREE.Group();body.add(model);visual.add(body);root.add(visual);pond.add(root);
      const motion=bayRequested&&hasSwimStudy(name)?new SwimMotion(name,model,body,mixer,fish.id*.137,state=>report('fish.motion.rig.missing',{fishId:fish.id,...state as object},true)):null;
      const skeletonTextures=prepareSkeletonTextures(model,texture=>renderer.initTexture(texture));
      report('fish.skeleton.prepared',{species:name,fishId:fish.id,textures:skeletonTextures});
      const health: THREE.Mesh[] = [];
      if (species.hp > 1) for (let i = 0; i < species.hp; i++) {
        const pip = new THREE.Mesh(healthGeometry, new THREE.MeshBasicMaterial({ color: '#ffd278',transparent:bayRequested,depthWrite:!bayRequested }));
        pip.position.set((i - (species.hp - 1) / 2) * 0.035, 0.15, 0); root.add(pip); health.push(pip);
      }
      swimmers.push({ root,visual,mixer,motion, fish, health });
      }
      counters.loaded++; loadingProgress();report('asset.loaded', { name, url:asset.url, artVersion:asset.artVersion, candidate:asset.candidate, animation: swimming.name, tracks:swimming.tracks.length });
    } catch (e) { report('asset.failed', { name, error: String(e) }, true); }
  }));
  if (counters.loaded === SPECIES.length && counters.errors === 0) status.textContent = '鱼群已加载 · 正在准备渲染…';
  const netVisuals = new Map<number, { mesh: THREE.Mesh; net: Net;origin?:THREE.Vector3 }>();
  const bursts: { mesh: THREE.Mesh; bornAt: number;captured:boolean;hitOnly:boolean }[] = [];
  let completedBurstTime=0;
  const specimen=bayRequested?new SpecimenView(pond,state=>report('collection.motion.rig.missing',state,true)):null;
  if(specimen)for(const [id,template] of captureTemplates){const clip=specimenClips.get(id);if(clip)specimen.register(id,template,clip);else report('collection.clip.missing',{id,expected:'loaded swim clip'},true);}
  let catalogId:SpeciesId='clownfish',gardenSelected:SpeciesId|null=null,newCollection:SpeciesId|null=null,catalogReturn:Screen='menu';
  const selectedFishRing=new THREE.Mesh(new THREE.TorusGeometry(1,.012,6,64),new THREE.MeshBasicMaterial({color:'#f5d38d',transparent:true,opacity:.85,depthWrite:false}));selectedFishRing.rotation.x=-Math.PI/2;selectedFishRing.visible=false;pond.add(selectedFishRing);
  const captureNotes=new Set<number>();
  const saveStatus = document.createElement('p'); saveStatus.setAttribute('role', 'status'); document.querySelector('aside')!.append(saveStatus);
  function refreshSaveStatus() {
    saveStatus.textContent = store.state === 'failed' || store.state === 'corrupt' ? `存档失败，当前进度未保存：${store.error}。打开菜单处理。` : `本地收藏 ${Object.values(store.data.collection).reduce((a, b) => a + (b ?? 0), 0)} 条 · ${store.state === 'new' ? '尚无存档' : '已保存'}`;
    saveStatus.dataset.state = store.state;
  }
  refreshSaveStatus();
  const overlay = document.createElement('section'); overlay.id = 'game-overlay'; overlay.hidden = true; document.querySelector('#app')!.append(overlay);
  const menuPanel = makePanel(); menuPanel.group.position.set(0, 0.85, 0.35); menuPanel.group.visible = false;
  const shore=new THREE.Group();
  pond.add(shore);
  const shoreScore=bayRequested?new ShoreScore():null;
  const challengeResult=bayRequested?new ChallengeResult(shore,document.querySelector('#app')!,{
    retry:()=>startMode(game.mode),
    garden:()=>{
      if(newCollection&&store.data.collection[newCollection])openNewCollection();
      else openGarden();
    },
  }):null;
  if(shoreScore){
    shore.add(shoreScore.mesh);
    shoreScore.mesh.position.set(-.96,.27,0);
    document.querySelector('#app')!.append(shoreScore.canvas);
    const badges=new Image();
    badges.src=publicAssetUrl('/ui/nav-badges.png');
    try { await badges.decode();menuPanel.useBadges(badges); }
    catch(error){report('menu.badges.failed',{url:badges.src,error:String(error)},true);}
  }
  const pageRoutes=document.createElement('span');
  pageRoutes.className='page-routes';
  document.querySelector('nav')!.append(pageRoutes);
  function addRoute(label:string,action:()=>void){
    const button=document.createElement('button');
    button.textContent=label;button.onclick=action;pageRoutes.append(button);
  }
  const catalogPanel = makePanel(); catalogPanel.group.position.set(0, 0.95, 0.4); catalogPanel.group.visible = false;
  const specimenInfo=makePanel();specimenInfo.group.position.set(0,.76,-.95);specimenInfo.group.visible=false;
  const specimenTitle=specimenInfo.add('三维图鉴',undefined,{x:0,y:0,width:1.8,height:.14}),specimenCount=specimenInfo.add('尚未捕获',undefined,{x:0,y:-.16,width:1.8,height:.13});
  const specimenControls=makePanel();specimenControls.group.position.set(0,.20,.90);specimenControls.group.visible=false;
  const toys=bayRequested?new ToyPond(pond,store,gardenView,captureTemplates,specimenClips,oppositeBank,openCatalog,refreshSaveStatus,()=>{
    screen=screen==='catalog'?'garden':'play';refreshScreen();
  },p=>!renderer.xr.isPresenting||visibleXR(p),state=>report('collection.motion.rig.missing',state,true)):null;
  const compass=new THREE.Group(),compassRadius=.064;
  const compassOpen=new PondButton('compass',compassRadius,true);
  const compassClose=new PondButton('previous',compassRadius,true);
  compass.add(compassOpen,compassClose);scene.add(compass);compass.visible=false;
  let compassHovered=false;
  const objectCaster=new THREE.Raycaster();
  function selectSpecimen(id:SpeciesId){catalogId=id;if(specimen&&!specimen.select(id))report('collection.model.missing',{id,expected:'loaded normalized fish',actual:specimen.snapshot()},true);refreshScreen();}
  function stepSpecimen(step:number){selectSpecimen(nextSpecimen(catalogId,step));}
  function turnSpecimen(){specimen?.turn();report('collection.angle',{id:catalogId,angle:specimen?.snapshot().angle});}
  function openCatalog(id:SpeciesId=catalogId){screen='catalog';if(bayRequested)selectSpecimen(id);else refreshScreen();}
  function openGarden(id:SpeciesId|null=null){toys?.open(id??undefined);selectedDecoration=null;gardenSelected=id&&store.data.collection[id]?id:gardenSelected&&store.data.collection[gardenSelected]?gardenSelected:null;screen='garden';updateGardenSelection();refreshScreen();}
  function openNewCollection(){if(!newCollection||!store.data.collection[newCollection])return;const id=newCollection;newCollection=null;openGarden(id);report('collection.new.opened',{id});}
  function updateGardenSelection(){const text=gardenSelected?`${SPECIES.find(s=>s.id===gardenSelected)!.name} · 已收藏 ${store.data.collection[gardenSelected]} 条`:'点选已收藏的鱼，再单击欣赏';setGardenHint(text);}
  function inspectGardenFish(){selectedDecoration=null;openCatalog(gardenSelected??catalogId);}
  const newCollectionButton=document.createElement('button');newCollectionButton.id='new-collection';newCollectionButton.hidden=true;newCollectionButton.onclick=openNewCollection;document.querySelector('aside')!.append(newCollectionButton);
  const specimenBack=specimenControls.add('返回菜单',()=>{screen=catalogReturn;refreshScreen();},{x:-.5,y:-.17,width:.95,height:.14});
  specimenControls.add('返回捕鱼',()=>{screen='play';refreshScreen();},{x:.5,y:-.17,width:.95,height:.14});
  specimenControls.add('上一条',()=>stepSpecimen(-1),{x:-.7,y:0,width:.62,height:.14});specimenControls.add('换角度',turnSpecimen,{x:0,y:0,width:.62,height:.14});specimenControls.add('下一条',()=>stepSpecimen(1),{x:.7,y:0,width:.62,height:.14});
  const helpPanel = makePanel(); helpPanel.group.position.set(0, 1.05, 0.4); helpPanel.group.visible = false;
  const helpLines = [bayRequested?'自由捕鱼按距离预判，挑战固定 0.6 秒触水':'预判：渔网飞行 0.6 秒，瞄准鱼群前方', '捕获：金色圆圈内命中，小鱼一网捕获', '大鱼：金色圆点表示剩余耐久，可多次命中', '收藏：玩法菜单进入个人鱼池，点选布置', '挑战：90 秒，暂停和查看菜单不消耗时间', '模型：项目原创 / Quaternius / Kenney', '珊瑚：MiniPoly · CC0 / CC BY 3.0'];
  if(artProfile==='candidate'){helpLines[5]='模型：项目原创三维造型';helpLines[6]='场景：项目原创海湾与收藏道具';}
  if(bayRequested)helpLines[2]='大鱼：指向时查看耐久，命中后短暂显示剩余圆点';
  helpLines.forEach((text, i) => helpPanel.add(text, undefined, { x: 0, y: -i * 0.125, width: 1.8, height: 0.115 }));
  const volumeLabels = ['关闭', '轻柔', '适中', '响亮'];
  const guide=bayRequested?new FishingGuide():null;
  const guideSign=guide?new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:guide.texture,transparent:true,toneMapped:false})):null;
  if(guideSign){
    guideSign.position.y=.18;helpPanel.group.add(guideSign);
    helpLines.forEach((_,i)=>helpPanel.show(i,false));
  }
  const helpVolume = helpPanel.add('音量', cycleVolume, { x: -0.5, y: -0.9, width: 0.95, icon:bayRequested?'sound':undefined });
  const helpBack=helpPanel.add('返回菜单', closeHelp, { x: 0.5, y: -0.9, width: 0.95, icon:bayRequested?'back':undefined });
  const replayGuide=helpPanel.add('重看',()=>guide?.replay(),{x:0,y:0,icon:'rotate'});
  helpPanel.show(replayGuide,!!guide);
  function cycleVolume() {
    store.data.settings.volume = (store.data.settings.volume + 1) % 4;
    store.markSettingsEdited(); sound.setLevel(store.data.settings.volume); sound.cue('capture'); store.save(); refreshSaveStatus();
    refreshScreen(); report('settings.volume', { level: store.data.settings.volume });
  }
  let helpReturn:Screen='play';
  function openHelp(){if(screen==='help')return;helpReturn=screen;guide?.replay();screen='help';refreshScreen();}
  function closeHelp() { store.data.settings.helpSeen = true; store.markSettingsEdited(); store.save(); refreshSaveStatus(); screen = helpReturn; refreshScreen(); }
  const helpButton = document.createElement('button'); helpButton.textContent = '♪ 玩法帮助 / 音量';helpButton.setAttribute('aria-label','玩法帮助 / 音量');
  if(bayRequested)helpButton.className='compass-utility';
  helpButton.onclick = () => { sound.unlock(); openHelp(); }; document.querySelector('nav')!.append(helpButton);
  const backupButton=document.createElement('button');backupButton.textContent=bayRequested?'⚙ 家长设置':'存档备份';if(bayRequested){backupButton.setAttribute('aria-label','家长设置 · 存档备份');backupButton.className='compass-utility';}backupButton.onclick=()=>{screen='backup';refreshScreen();};document.querySelector('nav')!.append(backupButton);
  const gardenPanel = makePanel(); gardenPanel.group.position.set(0, 0.65, -0.95); gardenPanel.group.visible = false;
  const gardenScore = gardenPanel.add('个人鱼池');
  const gardenHint = gardenPanel.add('点选鱼类欣赏，或选择装饰后点选圆环');
  gardenPanel.add('选择装饰', () => { screen = 'decor'; refreshScreen(); });
  const gardenBack=gardenPanel.add('返回捕鱼', () => { screen = 'play'; refreshScreen(); }, { x: 0, y: 0.38, width: 1.3 });
  gardenPanel.add('旋转 90°', rotateSelected, { x: 0.98, y: -0.38, width: 0.6 });
  gardenPanel.add('玩法菜单', () => { screen = 'menu'; refreshScreen(); }, { x: 0.98, y: 0, width: 0.6 });
  if(bayRequested)gardenPanel.add('欣赏选中鱼',inspectGardenFish,{x:-.98,y:0,width:.65});
  const decorPanel = makePanel(); decorPanel.group.position.set(0, 0.85, 0.35); decorPanel.group.visible = false;
  const decorRows = DECORATIONS.map((item, i) => decorPanel.add(item.name, () => selectDecoration(item.id), { x: i % 2 ? 0.5 : -0.5, y: -Math.floor(i / 2) * 0.19, width: 0.95 }));
  decorPanel.add('移除装饰', () => selectDecoration('remove'), { x: -0.5, y: -0.57, width: 0.95 });
  const decorBack=decorPanel.add('返回鱼池', () => { screen = 'garden'; refreshScreen(); }, { x: 0.5, y: -0.57, width: 0.95 });
  const gardenControls = document.createElement('section'); gardenControls.id = 'garden-controls'; gardenControls.hidden = true;
  for (const [text, action] of [['选择装饰', () => { screen = 'decor'; refreshScreen(); }], ['旋转 90°', rotateSelected], ['返回捕鱼', () => { screen = 'play'; refreshScreen(); }]] as [string, () => void][]) {
    if(bayRequested&&text==='返回捕鱼')continue;
    const b = document.createElement('button'); b.textContent = text; b.onclick = action; gardenControls.append(b);
  }
  if(bayRequested){const b=document.createElement('button');b.textContent='欣赏选中鱼';b.onclick=inspectGardenFish;gardenControls.prepend(b);}
  const gardenSelectionStatus=document.createElement('p');gardenSelectionStatus.id='garden-selection';gardenSelectionStatus.setAttribute('role','status');if(bayRequested)gardenControls.prepend(gardenSelectionStatus);
  const gardenTitle=document.createElement('strong');
  if(bayRequested)gardenControls.prepend(gardenTitle);
  document.querySelector('#app')!.append(gardenControls);
  function setGardenHint(text:string){
    gardenPanel.set(gardenHint,text);
    gardenSelectionStatus.textContent=text;
  }
  function selectDecoration(id: DecorationId | 'remove') {
    const item = DECORATIONS.find(d => d.id === id);
    if (id !== 'remove' && (!item || totalCaptured(store.data.collection) < item.required || !gardenView.available(id))) {
      setGardenHint('装饰尚未解锁或资源未就绪'); return;
    }
    selectedDecoration = id; screen = 'garden';
    setGardenHint(id === 'remove' ? '点选圆环移除该位置装饰' : `已选择${item!.name} · 点选圆环摆放`); refreshScreen();
  }
  function rotateSelected() {
    if (selectedSlot === null || !rotateDecoration(store.data.garden, selectedSlot)) { setGardenHint('请先点选一个已有装饰的圆环'); return; }
    store.markGardenEdited(selectedSlot); gardenView.sync(store.data.garden); store.save(); refreshSaveStatus();
    setGardenHint(`位置 ${selectedSlot + 1} · 已旋转 90°`);
    report('garden.rotated', { slot: selectedSlot, placement: store.data.garden[selectedSlot] });
  }
  const catalogRows = SPECIES.map((s, index) => catalogPanel.add(s.name, undefined, { x: index % 2 ? 0.5 : -0.5, y: -Math.floor(index / 2) * 0.19, width: 0.95 }));
  function catalogText(index: number) {
    const species = SPECIES[index]; const count = store.data.collection[species.id] ?? 0;
    return `${species.name} · ${count ? `已收集 ${count}` : '尚未捕获'}`;
  }
  const routeHistory:Screen[]=['play'];
  function backPage(){
    if(toys?.holding){toys.cancel();return true;}
    if(screen==='play')return false;
    if(screen==='help'){closeHelp();return true;}
    routeHistory.pop();screen=routeHistory.at(-1)??'play';refreshScreen();return true;
  }
  document.addEventListener('contextmenu',event=>{
    if(!bayRequested||renderer.xr.isPresenting||event.button!==2||screen==='play')return;
    const target=event.target;
    if(!(target instanceof Element)||target.closest('input,textarea,a,[contenteditable=true]'))return;
    if(target===renderer.domElement || target.closest('#app')){
      event.preventDefault();backPage();
    }
  });
  function refreshScreen() {
    toys?.cancel();
    if(screen==='play')routeHistory.splice(0,routeHistory.length,'play');
    else if(routeHistory.at(-1)!==screen){
      if(routeHistory.at(-2)===screen)routeHistory.pop();else routeHistory.push(screen);
    }
    if(screen==='catalog')catalogReturn=routeHistory.at(-2)??'play';
    pageRoutes.replaceChildren();
    if(bayRequested&&screen==='garden')addRoute('↩ 返回捕鱼',()=>{screen='play';refreshScreen();});
    document.documentElement.dataset.page=screen;
    overlay.classList.toggle('shore-tools',bayRequested&&['decor','catalog'].includes(screen));
    if(octopus){octopus.setHovered(false);renderer.domElement.style.cursor='';}
    if (sound.level !== store.data.settings.volume) sound.setLevel(store.data.settings.volume);
    marker.visible = false;reticle?.clear();
    document.querySelector('aside b')!.textContent = screen === 'garden' || screen === 'decor' ? '我的收藏鱼池' : game.mode === 'free' ? '自由捕鱼' : CHALLENGES.find(c => c.id === game.mode)!.name;
    updateWorldHud(); catalogPanel.group.visible = screen === 'catalog' && renderer.xr.isPresenting&&!bayRequested;
    const inspecting=bayRequested&&screen==='catalog';if(specimen)specimen.group.visible=inspecting;
    specimenInfo.group.visible=false;specimenControls.group.visible=false;
    const count=store.data.collection[catalogId]??0,name=SPECIES.find(s=>s.id===catalogId)!.name;
    specimenInfo.set(specimenTitle,`${SPECIES.findIndex(s=>s.id===catalogId)+1}/8 · ${name} · ${count?'已收藏':'尚未捕获'}`);specimenInfo.set(specimenCount,count?`累计捕获 ${count} 条`:'可预览 · 捕鱼后加入个人鱼池');specimenControls.set(specimenBack,catalogReturn==='garden'?'返回鱼池':'返回菜单');
    newCollectionButton.textContent=newCollection?`查看新收藏：${SPECIES.find(s=>s.id===newCollection)!.name}`:'查看新收藏';
    pauseButton.hidden=screen!=='play';
    menuButton.textContent=bayRequested?(screen==='menu'?'✥ 收起':'✥ 罗盘'):'玩法 / 图鉴';
    helpPanel.group.visible = screen === 'help' && renderer.xr.isPresenting;
    const level=store.data.settings.volume;
    const volumePrefix=bayRequested?'音量 · ':`${['🔇','🔈','🔉','🔊'][level]} `;
    helpPanel.set(helpVolume, `${volumePrefix}${volumeLabels[level]} · 点击切换`);
    gardenPanel.group.visible = !bayRequested&&screen === 'garden'&&worldHudVisible(); decorPanel.group.visible = screen === 'decor' && renderer.xr.isPresenting;
    gardenControls.hidden = bayRequested||screen !== 'garden';
    gardenView.group.visible = screen === 'garden' || screen === 'decor'; gardenView.sync(store.data.garden);gardenView.setEditing(selectedDecoration!==null);
    cannon.visible = screen !== 'garden' && screen !== 'decor'&&!inspecting;
    overlay.classList.toggle('catalog-mode',inspecting);
    overlay.hidden = screen === 'play' || screen === 'garden'; overlay.replaceChildren();
    const collectionSummary=`个人鱼池 · 已收藏 ${SPECIES.filter(s => store.data.collection[s.id]).length}/8 种 · 共 ${totalCaptured(store.data.collection)} 条`;
    gardenTitle.textContent=collectionSummary;gardenPanel.set(gardenScore,collectionSummary);
    if (screen === 'play' || screen === 'garden') return;
    if(screen==='backup'){
      const title=document.createElement('h2');title.textContent='存档备份与恢复';overlay.append(title);
      mountSaveBackup(overlay,store,()=>{gardenSelected=null;newCollection=null;gardenView.sync(store.data.garden);refreshSaveStatus();updateGardenSelection();if(sound.level!==store.data.settings.volume)sound.setLevel(store.data.settings.volume);},report);
      if(bayRequested&&(store.state==='failed'||store.state==='corrupt')){
        const recover=document.createElement('button');let armed=false;
        recover.textContent=store.state==='corrupt'?'处理损坏存档':'重试保存';
        recover.onclick=()=>{
          if(store.state==='corrupt'&&!armed){armed=true;recover.textContent='确认清空损坏存档';return;}
          if(store.state==='corrupt')store.reset();else if(store.state==='failed')store.retry();
          refreshSaveStatus();refreshScreen();
        };
        overlay.append(recover);
      }
      const back=document.createElement('button');back.textContent='返回捕鱼';back.onclick=()=>{screen='play';refreshScreen();};overlay.append(back);return;
    }
    if(inspecting){overlay.hidden=true;addRoute('↩ 返回鱼池',backPage);return;}
    const title = document.createElement('h2'); title.textContent = screen === 'help' ? '玩法帮助 / 音量' : screen === 'menu' ? '潮汐 · 选择玩法' : screen === 'decor' ? '选择装饰 · 再点选鱼池圆环' : '鱼类图鉴'; overlay.append(title);
    if (screen === 'help') {
      if(guide){
        overlay.append(guide.canvas);const replay=document.createElement('button');replay.textContent='↻ 重看';replay.onclick=()=>guide.replay();overlay.append(replay);
      }
      for (const text of guide?[]:helpLines) { const p = document.createElement('p'); p.textContent = text; overlay.append(p); }
      const volume = document.createElement('button'); volume.setAttribute('aria-label',`音量：${volumeLabels[store.data.settings.volume]} · 点击切换`);volume.textContent = `${['🔇','🔈','🔉','🔊'][store.data.settings.volume]} ${volumeLabels[store.data.settings.volume]} · 点击切换`; volume.onclick = cycleVolume; overlay.append(volume);
      const back = document.createElement('button'); back.textContent = helpReturn==='garden'?'返回鱼池':helpReturn==='menu'?'返回菜单':helpReturn==='play'?'返回捕鱼':'返回上页'; back.onclick = closeHelp; overlay.append(back);
      const credit = document.createElement('a'); credit.href = publicAssetUrl('/THIRD_PARTY_ASSETS.md'); credit.target = '_blank'; credit.rel = 'noopener'; credit.textContent = '完整素材来源与授权'; overlay.append(credit); return;
    }
    if (screen === 'decor') {
      for (const [i, item] of DECORATIONS.entries()) {
        const unlocked = totalCaptured(store.data.collection) >= item.required;
        const label = `${item.name}${unlocked ? ' · 已解锁' : ` · 捕获${item.required}条解锁`}`;
        decorPanel.set(decorRows[i], label);
        decorPanel.setEnabled(decorRows[i],unlocked&&gardenView.available(item.id));
        const b = document.createElement('button'); b.textContent = label; b.disabled = !unlocked || !gardenView.available(item.id); b.onclick = () => selectDecoration(item.id); overlay.append(b);
      }
      for (const [label, action] of [['移除装饰', () => selectDecoration('remove')], ['返回鱼池', () => { screen = 'garden'; refreshScreen(); }]] as [string, () => void][]) {
        if(bayRequested&&label==='返回鱼池'){addRoute(label,action);continue;}
        const b = document.createElement('button'); b.textContent = label; b.onclick = action; overlay.append(b);
      }
      return;
    }
    if (screen === 'catalog') SPECIES.forEach((_, i) => {
      const row = document.createElement('p'); row.textContent = catalogText(i); overlay.append(row); catalogPanel.set(catalogRows[i], row.textContent);
    });
    const actions: [string, () => void][] = screen === 'menu' ? menuActions : [['返回菜单', () => { screen = 'menu'; refreshScreen(); }]];
    for (const [i,[text, action]] of actions.entries()) {
      const b=document.createElement('button');b.textContent=text;b.onclick=action;
      if(bayRequested&&screen==='menu'&&i<4){
        b.className='mode-card';b.style.setProperty('--badge-x',`${i*100/3}%`);
        b.setAttribute('aria-pressed',String((i===0?'free':CHALLENGES[i-1].id)===game.mode));
      }
      if(bayRequested&&screen==='menu'&&[4,7,6].includes(i)){
        const icon=document.createElement('span');icon.className='utility-icon';
        icon.setAttribute('aria-hidden','true');icon.textContent=i===4?'▤':i===7?'◈':'↻';b.prepend(icon);
      }
      overlay.append(b);
    }
    if(bayRequested&&screen==='menu'){
      addMenuTool('♪ 玩法帮助 / 音量',openHelp);
      addMenuTool('⚙ 家长设置',()=>{screen='backup';refreshScreen();});
      if(routeHistory.at(-2)==='play')addMenuTool(paused?'▶ 继续捕鱼':'Ⅱ 暂停',togglePause);
    }
    function addMenuTool(label:string,action:()=>void){
      const b=document.createElement('button');b.textContent=label;b.onclick=action;overlay.append(b);
    }
    const info = document.createElement('p');
    info.textContent = CHALLENGES.map(c => `${c.name}：${c.targets.join('/')}，最佳 ${store.data.best[c.id]?.value ?? 0}（${store.data.best[c.id]?.stars ?? 0} 星）`).join(' ｜ ');
    overlay.append(info);
    const credit = document.createElement('a'); credit.href = publicAssetUrl('/THIRD_PARTY_ASSETS.md'); credit.target = '_blank'; credit.rel = 'noopener'; credit.textContent = '素材署名'; overlay.append(credit);
    if (screen === 'menu') { const note = document.createElement('p'); note.textContent = '选择玩法或重玩将结束当前局；已捕获的收藏保留，在途渔网不再结算。'; overlay.append(note); }
    if (!bayRequested && screen === 'menu' && (store.state === 'failed' || store.state === 'corrupt')) {
      const b = document.createElement('button');
      b.textContent = store.state === 'corrupt' ? '确认清空损坏存档' : '重试保存';
      b.onclick = () => { store.state === 'corrupt' ? store.reset() : store.retry(); refreshSaveStatus(); refreshScreen(); };
      overlay.append(b);
    }
  }
  function startMode(mode: Mode) {
    processEvents();
    for (const { mesh } of netVisuals.values()) { pond.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
    netVisuals.clear();
    for (const burst of bursts) { pond.remove(burst.mesh); burst.mesh.geometry.dispose(); (burst.mesh.material as THREE.Material).dispose(); }
    bursts.length = 0;completedBurstTime=0; game.reset(mode); paused = false; screen = 'play';
    challengeResult?.reset();
    lastFishHits.clear();
    feedback?.clear();bayLife?.clear();captureNotes.clear();launcher.reset();octopus?.reset();
    navigationPanel.set(pauseRow, '暂停');
    pauseButton.textContent='暂停';
    document.querySelector('aside b')!.textContent = mode === 'free' ? '自由捕鱼' : CHALLENGES.find(c => c.id === mode)!.name;
    setResult('');
    refreshScreen(); report('round.started', { mode, duration: mode === 'free' ? 'unlimited' : 90 });
  }
  function chooseMode(mode:Mode){
    if(mode!==game.mode){startMode(mode);return;}
    if(screen!=='play'){screen='play';refreshScreen();}
  }
  const menuActions: [string, () => void][] = [
    ['自由捕鱼', () => chooseMode('free')], ...CHALLENGES.map(c => [c.name, () => chooseMode(c.id)] as [string, () => void]),
    ['鱼类图鉴', () => bayRequested?openGarden():openCatalog()],
    ['继续当前游戏', () => { if(screen!=='play'){screen = 'play'; refreshScreen();} }],
    ['重玩当前模式', () => startMode(game.mode)],
    ['个人鱼池', () => openGarden()],
  ];
  const menuIcons:Partial<Record<number,PondIcon>>={4:'book',5:'back',6:'rotate',7:'pond'};
  menuActions.forEach(([label,action],i)=>menuPanel.add(i===5?(bayRequested?'捕鱼':'◀ 捕鱼'):label,action,{
    x:i%2?.5:-.5,y:-Math.floor(i/2)*.19,width:.95,icon:bayRequested?menuIcons[i]:undefined,
  }));
  let confirmReset = false;
  const recoveryRow = menuPanel.add('存档处理', () => {
    if (store.state === 'corrupt' && !confirmReset) { confirmReset = true; menuPanel.set(recoveryRow, '再次点击：确认清空损坏存档'); }
    else {
      store.state === 'corrupt' ? store.reset() : store.retry(); confirmReset = false;
      menuPanel.set(recoveryRow, '存档处理'); refreshSaveStatus(); refreshScreen();
    }
  }, { x: 0, y: -0.76, width: 1.3 });
  const helpMenuRow=menuPanel.add('帮助 / 音量', openHelp, { x: 0, y: 0.19, width: 1.3, icon:bayRequested?'sound':undefined });
  const newCollectionRow=menuPanel.add('查看新收藏',openNewCollection,{x:-.98,y:-.38,width:.65,icon:'fish'});
  menuPanel.show(newCollectionRow,false);
  catalogPanel.add('返回菜单', () => { screen = 'menu'; refreshScreen(); }, { x: 0, y: -0.76 });
  const sidePanels=[...new Set([navigationPanel,panel,menuPanel,gardenPanel,decorPanel,specimenInfo,specimenControls,helpPanel,catalogPanel])];
  if(challengeResult)sidePanels.push(challengeResult.panel);
  function updateWorldHud(){
    const inXR=bayRequested&&renderer.xr.isPresenting;
    const playing=screen==='play';
    const finished=playing&&game.completed&&!!challengeResult;
    if(octopus){
      const visible=bayRequested&&(playing||screen==='menu'||screen==='help');
      octopus.group.visible=launcher.station.visible=launcher.crest.visible=visible;
    }
    panel.group.visible=!bayRequested&&playing&&worldHudVisible();
    if(shoreScore){shoreScore.mesh.visible=playing&&inXR&&!finished;shoreScore.canvas.hidden=!playing||inXR||finished;}
    challengeResult?.setVisible(finished,inXR);
    newCollectionButton.hidden=!bayRequested||!playing||finished||!newCollection||!store.data.collection[newCollection];
    if(navigationPanel!==panel)navigationPanel.group.visible=inXR&&screen==='menu';
    menuPanel.group.visible=renderer.xr.isPresenting&&screen==='menu';
    compass.visible=inXR;compassOpen.visible=screen!=='menu';compassClose.visible=screen==='menu';
    panel.show(scoreRow,playing);
    panel.show(resultRow,playing&&game.completed);
    menuPanel.show(newCollectionRow,(playing||screen==='menu')&&!!newCollection&&!!store.data.collection[newCollection]);
    if(inXR || screen==='menu'){
      menuPanel.markCurrentChoice(game.mode==='free'?0:1+CHALLENGES.findIndex(c=>c.id===game.mode));
      menuPanel.show(recoveryRow,store.state==='failed'||store.state==='corrupt');
      if(bayRequested){menuPanel.set(recoveryRow,'⚙ 退出 XR 后查看家长设置');menuPanel.setEnabled(recoveryRow,false);}
    }
    navigationPanel.setEnabled(pauseRow,playing||(screen==='menu'&&routeHistory.at(-2)==='play'));
    navigationPanel.set(pauseRow,paused?'▶ 继续':'Ⅱ 暂停');
    pauseButton.disabled=!playing;
  }
  function openMenu() { screen = 'menu'; refreshScreen(); }
  function toggleWorldMenu() {
    if(screen==='menu')backPage();else openMenu();
  }
  const modesRow=panel.add('玩法 / 图鉴', toggleWorldMenu, { x: 0.98, y: -0.38, width: 0.6 });
  const menuButton = document.createElement('button'); menuButton.textContent = bayRequested?'✥ 罗盘':'玩法 / 图鉴';menuButton.setAttribute('aria-label','玩法 / 图鉴');menuButton.className='compass-launch'; menuButton.onclick = bayRequested ? toggleWorldMenu : openMenu; document.querySelector('nav')!.append(menuButton);
  function processEvents() {
    for (const event of game.drainEvents()) {
      report(event.type, event, event.type === 'simulation.invalidDelta');
      if(event.type==='fish.damaged'&&bayRequested)lastFishHits.set(event.fishId,event.at);
      if(event.type==='fish.damaged'&&event.hp>0&&bayRequested){feedback?.hit(event);report('feedback.hit',{...event,processedAt:game.time});}
      if(event.type==='fish.captured'||event.type==='bay.fish.departed'){if(event.fishId!==undefined)lastFishHits.delete(event.fishId);}
      if (event.type === 'fish.captured') {
        if(bayRequested&&!store.data.collection[event.species]){newCollection=event.species;newCollectionButton.hidden=false;newCollectionButton.textContent=`查看新收藏：${SPECIES.find(s=>s.id===newCollection)!.name}`;menuPanel.show(newCollectionRow,true);}
        if(bayRequested){
          captureNotes.add(event.fishId);
          const template=captureFeedbackTemplates.get(event.species);if(template)feedback?.capture(event,template);else report('feedback.template.missing',{species:event.species,fishId:event.fishId,at:event.at,expected:'prepared frozen capture species model',actual:[...captureFeedbackTemplates.keys()]},true);
          report('feedback.capture',{...event,processedAt:game.time});
        }
        if(game.mode==='free')store.data.freeCatches++;
        store.data.collection[event.species] = (store.data.collection[event.species] ?? 0) + 1;
        store.save(); refreshSaveStatus();
      }
      if (event.type === 'round.completed') {

        sound.cue('complete');
        const old = store.data.best[event.mode];
        store.data.best[event.mode] = { value: Math.max(old?.value ?? 0, event.value), stars: Math.max(old?.stars ?? 0, event.stars), score: Math.max(old?.score ?? 0, event.score) };
        store.save(); refreshSaveStatus();
        if(!challengeResult)setResult(`挑战完成 · ${event.stars} 星 · 成绩 ${event.value}`);
      }
      if (event.type === 'net.launched') {
        launcher.fire(event.at);
        if(octopus?.group.visible)octopus.fire(event.at,event.net.id);
        sound.cue('cast');
        const mesh = artProfile==='candidate'?netArt!.makeMesh('#ffd278'):new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd278' }));
        pond.add(mesh); netVisuals.set(event.net.id, { mesh, net: event.net,origin:bayRequested?pond.worldToLocal(launcher.launchWorld()):undefined });
      }
      if (event.type === 'net.resolved') {
        if(bayRequested)bayLife?.touch(event.at,event.net.target);
        if (event.captured.length || event.damaged.length) sound.cue(event.captured.length ? 'capture' : 'hit');
        const visual = netVisuals.get(event.net.id);
        if (visual) { pond.remove(visual.mesh); visual.mesh.geometry.dispose(); (visual.mesh.material as THREE.Material).dispose(); netVisuals.delete(event.net.id); }
        const mesh = artProfile==='candidate'?netArt!.makeMesh(event.captured.length?'#ffd278':'#9ce4df'):new THREE.Mesh(new THREE.SphereGeometry(RULES.radius, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: event.captured.length ? '#ffd278' : '#9ce4df', wireframe: true, transparent: true }));
        mesh.position.set(event.net.target.x, 0.02, event.net.target.z); pond.add(mesh); bursts.push({ mesh, bornAt: event.at,captured:bayRequested&&event.captured.length>0,hitOnly:bayRequested&&event.captured.length===0&&event.damaged.length>0 });
        const complete=event.captured.every(id=>captureNotes.has(id));if(bayRequested&&!complete)report('feedback.score.missing',{netId:event.net.id,at:event.at,expected:event.captured,actual:[...captureNotes.keys()]},true);
        event.captured.forEach(id=>captureNotes.delete(id));
      }
    }
  }
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  let focusHit:THREE.Intersection|undefined, focusButton=false, focusDistance=2, waterFocus=false;
  const benchBounds=new THREE.Box3(), benchCaster=new THREE.Raycaster(), benchMeshes:THREE.Mesh[]=[];
  const armRay=new THREE.Ray(), armInverse=new THREE.Matrix4(), armPoint=new THREE.Vector3();
  const actorMeshes=new Set<THREE.Object3D>();
  octopus?.actor.traverse(node=>{if(node instanceof THREE.Mesh)actorMeshes.add(node);});
  const surfacePlane=new THREE.Plane(new THREE.Vector3(0,1,0),-.1), surfacePoint=new THREE.Vector3();
  let actorFocus=false;
  function benchHit(ray:THREE.Ray,localRay:THREE.Ray){
    if(!octopus?.group.visible||!localRay.intersectsBox(benchBounds))return;
    benchMeshes.length=0;
    for(const root of [octopus.group,cannon]){
      root.updateMatrixWorld(true);
      root.traverseVisible(node=>{if(node instanceof THREE.Mesh&&node!==octopus.arms)benchMeshes.push(node);});
    }
    benchCaster.ray.copy(ray);
    benchCaster.far=Infinity;
    if(localRay.intersectPlane(surfacePlane,surfacePoint)&&poolWater(surfacePoint,game.contains(surfacePoint))){
      benchCaster.far=pond.localToWorld(surfacePoint).distanceTo(ray.origin);
    }
    const solid=benchCaster.intersectObjects(benchMeshes,false)[0];
    if(solid)benchCaster.far=solid.distance;
    // Skin triangles only when the ray can reach the arms before the face,
    // fittings or water. Use the current pose for the final surface point.
    const arms=octopus.arms, bounds=arms.boundingBox!;
    armRay.copy(ray).applyMatrix4(armInverse.copy(arms.matrixWorld).invert());
    if(!bounds.containsPoint(armRay.origin)){
      if(!armRay.intersectBox(bounds,armPoint))return solid;
      if(armPoint.applyMatrix4(arms.matrixWorld).distanceTo(ray.origin)>benchCaster.far)return solid;
    }
    return benchCaster.intersectObject(arms,false)[0]??solid;
  }
  function poolWater(point:THREE.Vector3,valid:boolean){
    return bayRequested?wideContains(point,true):valid;
  }
  function panelHit(p:ScenePanel,ray:THREE.Ray,select:boolean,limit=Infinity){
    const hit=p.hit(ray,limit);
    if(!hit)return false;
    focusHit=hit.intersection;
    focusDistance=hit.intersection.distance;
    focusButton=!!hit.action&&(!renderer.xr.isPresenting||!bayRequested||visibleXR(hit.intersection.point));
    if(!select&&focusButton&&renderer.xr.isPresenting)p.pointAt(hit.index);
    if(select&&focusButton)hit.action?.();
    return true;
  }
  const gardenCaster=new THREE.Raycaster();
  function aim(ray: THREE.Ray, selected: boolean, source: string,owner=source) {
    focusHit=undefined;focusButton=false;waterFocus=false;actorFocus=false;focusDistance=ray.origin.distanceTo(pond.position)||2;reticle?.clear();
    if (selected) sound.unlock();
    if(challengeResult&&panelHit(challengeResult.panel,ray,selected)){marker.visible=false;return;}
    if(compass.visible){
      objectCaster.ray.copy(ray);const h=objectCaster.intersectObject(compassOpen.visible?compassOpen:compassClose,true)[0];
      if(h&&visibleXR(h.point)){toys?.clearHover(owner);focusHit=h;focusDistance=h.distance;actorFocus=true;compassHovered=true;if(selected)toggleWorldMenu();return;}
    }
    const uiLimit = screen === 'garden' ? gardenView.slotDistance(ray) : Infinity;
    if (panelHit(navigationPanel,ray,selected,uiLimit)||panelHit(specimenInfo,ray,selected)||panelHit(specimenControls,ray,selected)||panelHit(menuPanel,ray, selected, uiLimit) || panelHit(catalogPanel,ray, selected, uiLimit) || panelHit(decorPanel,ray, selected, uiLimit) || panelHit(gardenPanel,ray, selected, uiLimit) || panelHit(helpPanel,ray, selected, uiLimit)) { marker.visible = false; return; }
    if(toys&&(screen==='garden'||screen==='catalog')){
      if(screen==='catalog'&&!toys.holding&&specimen?.group.visible){
        objectCaster.ray.copy(ray);const hit=objectCaster.intersectObjects(specimen.group.children.filter(n=>n.visible),true)[0];
        if(hit){focusHit=hit;focusDistance=hit.distance;actorFocus=true;if(selected)turnSpecimen();return;}
      }
      const hit=toys.aim(ray,selected,owner);
      actorFocus=toys.focused||toys.holding;focusHit=hit;focusDistance=hit?.distance??focusDistance;marker.visible=false;return;
    }
    if (screen === 'garden') {
      marker.visible = false;
      if(bayRequested && selectedDecoration===null){
        gardenCaster.ray.copy(ray);
        const swimmersInView=swimmers.filter(s=>s.root.visible);
        const surface=gardenCaster.intersectObjects(swimmersInView.map(s=>s.root),true)[0];
        if(surface && surface.distance<=uiLimit){
          focusHit=surface;focusDistance=surface.distance;
          if(selected){
            const picked=swimmersInView.find(s=>s.root.getObjectById(surface.object.id));
            if(picked){gardenSelected=picked.fish.species;updateGardenSelection();}
          }
          return;
        }
      }
      const localRay = ray.clone().applyMatrix4(pond.matrixWorld.clone().invert());
      if (localRay.intersectPlane(plane, hit)) {
        const slot = gardenView.hitSlot(ray) ?? gardenView.slotAt(hit); gardenView.highlight(slot ?? selectedSlot);
        if(slot!==null)focusDistance=Number.isFinite(uiLimit)?uiLimit:pond.localToWorld(hit.clone()).distanceTo(ray.origin);
        if (selected && slot !== null) {
          selectedSlot = slot;
          if (selectedDecoration !== null) {
            const result = placeDecoration(store.data.garden, slot, selectedDecoration, store.data.collection);
            if (result.accepted) { store.markGardenEdited(slot); gardenView.sync(store.data.garden); store.save(); refreshSaveStatus(); setGardenHint(`位置 ${slot + 1} · ${selectedDecoration === 'remove' ? '已移除' : '已摆放，可旋转'}`); }
            report('garden.placed', { slot, selectedDecoration, source, result });
          } else setGardenHint(`位置 ${slot + 1} · 可选择装饰替换或旋转`);
          return;
        }
      }
      if (!bayRequested && selected) {
        const caster = new THREE.Raycaster(); caster.ray.copy(ray);
        const objects = swimmers.filter(s => s.root.visible);
        const picked = caster.intersectObjects(objects.map(s => s.root), true)[0];
        const fish = picked && objects.find(s => { let node: THREE.Object3D | null = picked.object; while (node) { if (node === s.root) return true; node = node.parent; } return false; });
        if (fish) setGardenHint(`${SPECIES.find(s => s.id === fish.fish.species)!.name} · 已收藏 ${store.data.collection[fish.fish.species] ?? 0} 条`);
      }
      return;
    }
    if ((navigationPanel!==panel&&panelHit(panel,ray, selected)) || screen !== 'play') { marker.visible = false; return; }
    const localRay = ray.clone().applyMatrix4(pond.matrixWorld.clone().invert());
    const intersects=localRay.intersectPlane(plane,hit)!==null;
    const solid=benchHit(ray,localRay);
    if(solid){
      focusHit=solid;focusDistance=solid.distance;marker.visible=false;
      actorFocus=!paused&&!game.completed&&actorMeshes.has(solid.object);
      if(selected&&actorFocus&&octopus?.tease(game.time))sound.cue(octopus.snapshot().stage==='puff'?'puff':'peek');
      return;
    }
    const valid = intersects && game.contains(hit);
    waterFocus=intersects&&poolWater(hit,valid);
    if(waterFocus)focusDistance=pond.localToWorld(hit.clone()).distanceTo(ray.origin);
    if(bayRequested&&intersects)reticle?.setTarget({x:hit.x,z:hit.z},valid);
    marker.visible = valid;
    if (valid) marker.position.set(hit.x, 0.12, hit.z);
    if (valid&&!paused) launcher.turret.rotation.y = Math.atan2(cannon.position.x-hit.x,cannon.position.z-hit.z)-cannon.rotation.y;
    if (selected) { counters.selections++; report('input.select', { source, valid, target: valid ? hit.toArray() : null }); }
    if (selected) Object.assign(window, { lastSelection: { source, valid, target: valid ? hit.toArray() : null } });
    if (selected && valid && !paused) {
      const result = game.cast({ x: hit.x, z: hit.z }, source);
      if (!result.accepted) report('net.rejected', { source, reason: result.reason, at: game.time });
      processEvents();
    }
  }
  function desktopAim(e: PointerEvent, selected: boolean) {
    if (renderer.xr.isPresenting) return;
    pointer.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
    raycaster.setFromCamera(pointer, camera); aim(raycaster.ray, selected, 'desktop');
    updateDesktopHover();
  }
  function updateDesktopHover(){
    octopus?.setHovered(actorFocus);
    renderer.domElement.style.cursor=actorFocus?'pointer':'';
  }
  renderer.domElement.addEventListener('pointerleave',()=>{toys?.clearHover('desktop');actorFocus=false;updateDesktopHover();});
  renderer.domElement.addEventListener('pointermove', e => desktopAim(e, false));
  let drag:{id:number;x:number;y:number}|null=null;
  renderer.domElement.addEventListener('pointerdown', e=>{
    if(e.button!==0||drag)return;
    const held=toys?.holding;desktopAim(e,true);
    if(!held&&toys?.holding){drag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);}
  });
  renderer.domElement.addEventListener('pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(toys?.holding&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)desktopAim(e,true);
    drag=null;
  });
  renderer.domElement.addEventListener('pointercancel',()=>{drag=null;toys?.interrupt('desktop');});
  window.addEventListener('blur',()=>{drag=null;toys?.cancel();});
  const owners=new WeakMap<XRInputSource,string>();
  let ownerSerial=0;
  const backHeld=new WeakMap<XRInputSource,boolean>();
  const pointers=new Map<XRInputSource,SpatialPointer>();
  let activeViews:readonly XRView[]=[];
  const viewInverse=new THREE.Matrix4(), viewProjection=new THREE.Matrix4(), projected=new THREE.Vector3();
  function visibleXR(point:THREE.Vector3){
    return activeViews.some(view=>{
      projected.copy(point).applyMatrix4(viewInverse.fromArray(view.transform.inverse.matrix));
      if(projected.z>=0)return false;
      projected.applyMatrix4(viewProjection.fromArray(view.projectionMatrix));
      return Math.max(Math.abs(projected.x),Math.abs(projected.y),Math.abs(projected.z))<=1;
    });
  }
  function xrAim(frame: XRFrame, source: XRInputSource, selected: boolean, viewer?:XRViewerPose|null) {
    if(!owners.has(source))owners.set(source,'xr-input-'+(++ownerSerial));
    const owner=owners.get(source)!;
    const space = renderer.xr.getReferenceSpace();
    if (!space) { report('xr.referenceSpace.missing', { selected }, true); return; }
    const pose = frame.getPose(source.targetRaySpace, space);
    if (!pose) { toys?.interrupt(owners.get(source)??'');if (selected) report('xr.select.poseMissing', { handedness: source.handedness }, true); marker.visible = false;reticle?.clear(); return; }
    const matrix = new THREE.Matrix4().fromArray(pose.transform.matrix);
    const origin = new THREE.Vector3().setFromMatrixPosition(matrix);
    const direction = new THREE.Vector3(0, 0, -1).transformDirection(matrix);
    const ray=new THREE.Ray(origin,direction);
    aim(ray, selected, `xr:${source.handedness}`,owner);
    if(!selected&&viewer){
      if(bayRequested&&!focusHit&&!waterFocus){
        const menuDistance=Math.min(...sidePanels.map(p=>p.cursorDistanceNearRows(ray)));
        if(Number.isFinite(menuDistance))focusDistance=menuDistance;
      }
      let visual=pointers.get(source);
      if(!visual){visual=new SpatialPointer(scene);pointers.set(source,visual);}
      visual.group.visible=true;
      visual.draw(ray,focusDistance,focusHit,focusButton,activeViews,viewer.transform,waterFocus);
    }
  }
  let session: XRSession | null = null;
  let placedXR=false;
  let platformFloor=false, floorY=0;
  const sceneOrigin=new THREE.Matrix4();
  let fitTangents:{x:number;y:number}|undefined;
  let eyePadding=0;
  const bayBounds=new THREE.Box3(new THREE.Vector3(-2.09,-.30,-1.28),new THREE.Vector3(2.09,.85,1.48));
  const wideBounds=bayBounds.clone();
  wideBounds.min.z-=WIDE_BAY.outer.z-BAY.outer.z;
  wideBounds.max.z+=WIDE_BAY.outer.z-BAY.outer.z;
  let desktopZoom=1,xrZoom=1,xrMinZoom=1/1.12;
  function zoomBy(delta:number){
    if(!bayRequested||!['play','garden','catalog','decor'].includes(screen))return;
    const previous=session?xrZoom:desktopZoom;
    const next=THREE.MathUtils.clamp(previous+delta,session?xrMinZoom:1/1.12,1.3);
    if(next===previous)return;
    if(session)xrZoom=next;else desktopZoom=next;
    placeScene(undefined,undefined,true);
  }
  window.addEventListener('wheel',e=>{
    const target=e.target;
    if(!(target instanceof Element)||!(target===renderer.domElement||target.closest('.shore-tools,#garden-controls')))return;
    if(screen==='decor'&&Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    if(session||!bayRequested||e.ctrlKey||e.metaKey||e.shiftKey||!e.deltaY||!['play','garden','catalog','decor'].includes(screen))return;
    const overText=target===renderer.domElement&&Array.from(document.querySelectorAll('header,aside,nav,#status')).some(el=>{const r=el.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;});
    if(overText)return;
    e.preventDefault();zoomBy(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1)*.0004);
    pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);raycaster.setFromCamera(pointer,camera);aim(raycaster.ray,false,'desktop');updateDesktopHover();
  },{passive:false});
  if(bayRequested){
    const bank=oppositeBank?-1:1;
    shore.position.set(0,.08,-bank*(WIDE_BAY.outer.z+.15));
    for(const p of [gardenPanel,decorPanel,specimenInfo,specimenControls]){
      shore.add(p.group);p.group.position.set(0,0,0);
    }
    gardenPanel.positionRow(gardenScore,0,.54,2.32,.18);
    gardenPanel.positionRow(gardenHint,0,.34,2.25,.15);
    for(const [col,row] of [6,2,4].entries())gardenPanel.positionRow(row,(col-1)*.75,.12,.70,.17);
    gardenPanel.show(5,false);gardenPanel.show(gardenBack,false);
    specimenInfo.positionRow(specimenTitle,0,.54,2.10,.18);
    specimenInfo.positionRow(specimenCount,0,.34,2.05,.15);
    for(const [col,row] of [2,3,4].entries())specimenControls.positionRow(row,(col-1)*.73,.12,.68,.17);
    specimenControls.show(1,false);specimenControls.show(specimenBack,false);
    decorRows.forEach((row,i)=>decorPanel.positionRow(row,((i%3)-1)*.91,.55-Math.floor(i/3)*.22,.86,.20));
    decorPanel.positionRow(decorBack-1,0,.10,.86,.17);decorPanel.show(decorBack,false);
  }
  function placeShore(){
    // Only the bank attachment inherits pond tilt. Text stays vertical in world space.
    shore.quaternion.copy(pond.quaternion).invert();
    toys?.tray.scale.setScalar(!session&&innerWidth<600?1.32:1);
    if(session||!shoreScore)return;
    const pixel=(point:THREE.Vector3)=>{
      point.project(camera);
      return {x:(point.x+1)*innerWidth/2,y:(1-point.y)*innerHeight/2};
    };
    const at=pixel(shore.localToWorld(new THREE.Vector3()));
    const edge=pixel(shore.localToWorld(new THREE.Vector3(1.32,0,0)));
    const css=document.documentElement.style;
    css.setProperty('--shore-x',at.x+'px');css.setProperty('--shore-y',at.y+'px');
    css.setProperty('--shore-width',2*Math.abs(edge.x-at.x)+'px');
    const score=pixel(shoreScore.mesh.getWorldPosition(new THREE.Vector3()));
    const compassAt=pixel(shore.localToWorld(new THREE.Vector3(WIDE_BAY.outer.x+.18,shoreScore.mesh.position.y,0)));
    css.setProperty('--compass-x',compassAt.x+'px');
    css.setProperty('--compass-y',compassAt.y+'px');
    const c=shoreScore.canvas;
    c.style.left=score.x+'px';c.style.top=score.y+'px';
    c.style.width=`clamp(106px,${Math.abs(edge.x-at.x)*1.23/1.32}px,260px)`;
    if(challengeResult){
      const bottom=pixel(shore.localToWorld(new THREE.Vector3(0,CHALLENGE_RESULT_BOTTOM,0)));
      const right=pixel(shore.localToWorld(new THREE.Vector3(CHALLENGE_RESULT_WIDTH/2,CHALLENGE_RESULT_BOTTOM,0)));
      const style=challengeResult.element.style;
      style.left=bottom.x+'px';style.top=bottom.y+'px';
      style.width=`clamp(min(330px,calc(100vw - 24px)),${2*Math.abs(right.x-bottom.x)}px,min(460px,calc(100vw - 24px)))`;
    }
  }
  function placeScene(tanX?:number,tanY?:number,adjusting=false) {
    for(const swimmer of swimmers)for(const pip of swimmer.health){const material=pip.material as THREE.MeshBasicMaterial;if(material.transparent!==bayRequested){material.transparent=bayRequested;material.depthWrite=!bayRequested;material.needsUpdate=true;}}
    cannon.position.z=bayRequested?seat.z:.82;
    const mirrored=oppositeBank;
    cannon.rotation.y=mirrored?seat.yaw:0;
    if(octopus){
      octopus.group.position.set(mirrored?.46:-.46,.005,cannon.position.z+(mirrored?-.03:.03));
      octopus.group.rotation.y=cannon.rotation.y;
      benchBounds.min.set(mirrored?-.36:-.75,-.04,cannon.position.z-.36);
      benchBounds.max.set(mirrored?.75:.36,.55,cannon.position.z+.36);
    }
    if(!bayRequested){
      bayKey.position.set(-2.5,4,2);bayKey.target.position.set(0,0,0);
      Object.assign(bayKey.shadow.camera,{left:-1.8,right:1.8,top:1.8,bottom:-1.8,near:.1,far:10});bayKey.shadow.camera.updateProjectionMatrix();
      pond.scale.setScalar(1);pond.quaternion.identity();pond.position.set(0,session?-.65:0,session?-2.2:0);
      pond.updateMatrixWorld(true);if(!session)desktopCamera();return;
    }
    const scale=session?BAY.scale:1,rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),BAY.tilt),refTan=Math.tan(referenceVerticalFov*Math.PI/360);
    if(session&&tanX!==undefined&&tanY!==undefined)fitTangents={x:tanX,y:tanY};
    const ty=Math.min(tanY??(session?fitTangents?.y:undefined)??refTan,refTan),tx=Math.min(tanX??(session?fitTangents?.x:undefined)??refTan*(session?BAY.referenceAspect:camera.aspect),refTan*BAY.referenceAspect);
    const panelTanX=fitTangents?.x??tx,panelTanY=fitTangents?.y??ty;
    const down=Math.min(Math.tan(BAY.centerDown),ty*(1-2*BAY.margin)*.25);
    const nearFit=fitBayDistance(wideBounds,rotation,scale,panelTanX,panelTanY,eyePadding,.04,down);
    const nominal=session?fitBayDistance(wideBounds,rotation,scale,panelTanX,panelTanY,eyePadding,.04,0)
      :fitBayDistance(wideBounds,rotation,1,tx,ty,0,BAY.margin)*1.12;
    const closest=fitBayDistance(wideBounds,rotation,scale,panelTanX,panelTanY,eyePadding,.01,0);
    xrMinZoom=Math.min(1,closest/nominal);
    if(session)xrZoom=Math.max(xrZoom,xrMinZoom);
    const distance=nominal*(session?xrZoom:desktopZoom);
    if(session&&!placedXR&&!adjusting){
      const angle=Math.atan(panelTanX)+Math.atan(.15*panelTanX)+5*Math.PI/180;
      const anchor=nearFit*1.02;
      const origin=new THREE.Vector3().setFromMatrixPosition(sceneOrigin);
      const up=new THREE.Vector3(0,1,0);
      function anchorPanel(p:ScenePanel,yaw:number,height=0){
        scene.add(p.group);
        p.group.position.set(Math.sin(yaw)*anchor,height*anchor*panelTanY,-Math.cos(yaw)*anchor).add(origin);
        p.group.quaternion.setFromAxisAngle(up,-yaw);
        p.group.scale.set(anchor*panelTanX,anchor*panelTanY,1);
      }
      const menuHeight=-.65;
      anchorPanel(navigationPanel,angle,menuHeight);

      anchorPanel(menuPanel,angle,menuHeight);
      const menuWidth=.70;
      const compassScale=anchor*panelTanY*1.6;
      const compassOffset=menuWidth/2+.045+compassRadius*compassScale*1.06/(anchor*panelTanX);
      compass.position.copy(menuPanel.group.localToWorld(new THREE.Vector3(-compassOffset,-.14,0)));
      compass.quaternion.copy(menuPanel.group.quaternion);compass.userData.size=compassScale;compass.scale.setScalar(compassScale);
      // The footer stays on the primary menu while secondary pages change.
      navigationPanel.positionRow(pauseRow,0,-.74,.19,.12);
      navigationPanel.positionRow(exitRow,.235,-.74,.19,.12);
      menuPanel.positionRow(newCollectionRow,0,.70,.54,.12);
      menuPanel.layoutMenuSurface(menuWidth,.62,-.85,[
        {label:'选择玩法',y:.51},{label:'我的收藏',y:.025},{label:'游戏设置',y:-.28}
      ],-.64);
      const menuPair=(left:number,right:number,y:number)=>{
        menuPanel.positionRow(left,-.16,y,.29,.12);
        menuPanel.positionRow(right,.16,y,.29,.12);
      };
      menuPair(0,1,.36);
      menuPair(2,3,.20);
      menuPair(4,7,-.11); // Catalog and personal pond
      menuPair(helpMenuRow,6,-.41);
      menuPanel.positionRow(recoveryRow,0,-.55,.61,.105);
      menuPanel.positionRow(5,-.235,-.74,.19,.12);
      anchorPanel(helpPanel,angle,menuHeight);
      if(guide&&guideSign){
        const height=.54*panelTanX/panelTanY*guide.canvas.height/guide.canvas.width;
        const shrink=Math.min(1,.53/height);
        guideSign.scale.set(.54*shrink,height*shrink,1);
        helpPanel.layoutMenuSurface(.64,.51,-.55,[],-.33);
      }
      helpPanel.layoutColumn(.40,.12,.43,.115);
      helpPanel.positionRow(helpVolume,0,-.24,.48,.14);helpPanel.positionRow(replayGuide,-.13,-.43,.24,.14);helpPanel.positionRow(helpBack,.14,-.43,.24,.14);helpPanel.set(helpBack,'返回');
    }
    // Distance and menu layout use the original framing above. The floor pond has its own physical tilt.
    if(session)rotation.setFromAxisAngle(new THREE.Vector3(1,0,0),WIDE_BAY.tilt);
    if(oppositeBank)rotation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),seat.yaw));
    pond.scale.setScalar(scale);pond.quaternion.copy(rotation);
    if(session){
      pond.position.setFromMatrixPosition(sceneOrigin);
      pond.position.z-=distance;
      pond.position.y=floorY-wideBaseBottom*scale;
    }else{
      pond.position.set(0,-.32*down*distance,-distance);
      desktopCamera();
    }
    placeShore();
    bayKey.target.position.copy(pond.position);bayKey.position.copy(new THREE.Vector3(-2.5,4,2).multiplyScalar(scale).applyQuaternion(pond.quaternion).add(pond.position));
    Object.assign(bayKey.shadow.camera,{left:-2.5*scale,right:2.5*scale,top:2.5*scale,bottom:-2.5*scale,near:.05*scale,far:12*scale});bayKey.shadow.camera.updateProjectionMatrix();
    pond.updateMatrixWorld(true);if(!adjusting)report('bay.view.placed',{scene:'wide-bay',seed:baySeed,distance,scale,tilt:session?WIDE_BAY.tilt:BAY.tilt,referenceDiagonal:45,tanX:tx,tanY:ty,position:pond.position.toArray()});
  }
  let xrStarted = 0;
  xrButton.onclick = async () => {
    try {
      if (session) { await session.end(); return; }
      session = await navigator.xr!.requestSession('immersive-vr',bayRequested?{optionalFeatures:['local-floor']}:{});
      platformFloor=bayRequested&&!!session.enabledFeatures?.includes('local-floor');
      renderer.xr.setReferenceSpaceType(platformFloor?'local-floor':'local');
      counters.xrFrames = 0; xrStarted = performance.now();
      session.addEventListener('select', e => xrAim(e.frame, e.inputSource, true));
      toys?.cancel();
      session.addEventListener('end', () => { toys?.cancel(); for(const p of pointers.values())p.dispose();pointers.clear();for(const p of sidePanels)p.finishHover();xrZoom=1;session = null;placedXR=false;fitTangents=undefined;activeViews=[];eyePadding=0;placeScene(); xrButton.textContent = '进入 XR'; report('xr.ended', counters); });
      // Place the world in front and below the observer. XR camera stays platform-controlled.
      pond.position.set(0, -0.65, -2.2);
      placedXR=false;
      await renderer.xr.setSession(session); xrButton.textContent = '退出 XR';
      report('xr.started', { emulated });
    } catch (e) { report('xr.start.failed', String(e), true); }
  };
  placeScene();
  const shadows=shadowPreparation(scene);
  report('renderer.shadow-programs.preparing',{casters:shadows.casters,materials:shadows.materials,unsupported:shadows.unsupported,shadowMapType:renderer.shadowMap.type});
  if(shadows.unsupported.length||renderer.shadowMap.type!==THREE.PCFShadowMap)report('renderer.shadow-programs.unsupported',{expected:'default directional PCF depth materials',actual:shadows.unsupported,shadowMapType:renderer.shadowMap.type},true);
  await preparePrograms(renderer,scene,camera,[...(netArt?[netArt.template]:[]),...(feedback?.templates??[])],startup.programs,report,shadows.group);
  loading.hidden=true;
  if(counters.loaded===SPECIES.length&&counters.errors===0)status.textContent='';
  const supported = await navigator.xr?.isSessionSupported('immersive-vr');
  xrButton.disabled = !supported;
  xrButton.textContent = supported ? (emulated ? '进入 XR · 模拟器' : '进入 XR') : '当前环境不支持 XR';
  report('xr.support', { supported: !!supported, emulated });
  let lastTime: number | null = null;
  const metrics = new FrameMetrics();
  const resourceWindow=new ResourceWindow();
  let xrBudget = 1000 / 90;
  const resources = { geometries: 0, textures: 0, programs: 0, drawCalls: 0, triangles: 0 };
  renderer.setAnimationLoop((time, frame) => {
    const cpuStarted = performance.now();
    const dt = lastTime === null ? 0 : (time - lastTime) / 1000; lastTime = time;
    counters.frames++;
    if(screen==='help')guide?.update(dt);
    updateWorldHud();gardenPanel.group.visible=!bayRequested&&screen==='garden'&&worldHudVisible();

    catalogPanel.group.visible = screen === 'catalog' && renderer.xr.isPresenting&&!bayRequested;
    helpPanel.group.visible = screen === 'help' && renderer.xr.isPresenting;
    decorPanel.group.visible = screen === 'decor' && renderer.xr.isPresenting;
    const viewingGarden = screen === 'garden' || screen === 'decor';
    const inspecting=bayRequested&&screen==='catalog';if(specimen){specimen.group.visible=inspecting;specimen.update(dt);}
    specimenInfo.group.visible=false;specimenControls.group.visible=false;
    scenery?.update(time / 1000);wideScenery?.update(time/1000);
    if(!bayRequested)launcher.update(game.time);
    if (viewingGarden||inspecting) gardenTime += dt;
    toys?.update(viewingGarden||inspecting,inspecting,gardenTime,dt);
    const active = !paused && screen === 'play' && !game.completed;
    // Finished rules stay stopped; the last burst still fades while the player watches.
    if(game.completed&&!paused&&screen==='play')completedBurstTime+=dt;
    if (active) game.advance(dt);
    processEvents();
    if(bayRequested)launcher.update(game.time,true);
    if(active&&octopus?.group.visible)octopus.update(game.time);
    for (const swimmer of swimmers) {
      if(toys&&(viewingGarden||inspecting)){swimmer.root.visible=false;continue;}
      const index = SPECIES.findIndex(s => s.id === swimmer.fish.species);
      const t = gardenTime * 0.18 + index * Math.PI / 4;
      const p = viewingGarden ? (bayRequested?collectionPosition(swimmer.fish.species,gardenTime):{ x: Math.sin(t) * 0.58, z: Math.cos(t) * 0.3 }) : fishPosition(swimmer.fish, game.time);
      const next = viewingGarden ? (bayRequested?collectionPosition(swimmer.fish.species,gardenTime+.01):{ x: Math.sin(t + 0.01) * 0.58, z: Math.cos(t + 0.01) * 0.3 }) : fishPosition(swimmer.fish, game.time + 0.01);
      const outsideRoute=Math.abs(p.x)>3||Math.abs(p.z)>(game.wideActive?WIDE_BAY:BAY).water.z;
      if(bayRequested&&swimmer.fish.active&&!viewingGarden&&(!Number.isFinite(p.x+p.z+next.x+next.z)||outsideRoute)&&!invalidBayPositions.has(swimmer.fish.id)){
        invalidBayPositions.add(swimmer.fish.id);report('bay.position.invalid',{seed:baySeed,fishId:swimmer.fish.id,route:swimmer.fish.motion?.route,at:game.time,actual:{p,next},expected:game.wideActive?'finite path within x ±3, z ±1.50 including concealed approaches':'finite bay path within x ±3, z ±1.05 including concealed approach zones'},true);
      }
      swimmer.root.visible = inspecting||(bayRequested&&viewingGarden)?false:viewingGarden ? !!store.data.collection[swimmer.fish.species] && swimmers.find(s => s.fish.species === swimmer.fish.species) === swimmer : swimmer.fish.active!==false&&swimmer.fish.capturedAt === null&&(!bayRequested||Math.abs(p.x)<1.88);
      swimmer.root.scale.setScalar(viewingGarden ? 0.85 : 1);
      swimmer.root.position.set(p.x, 0.025, p.z);
      swimmer.root.rotation.y = Math.atan2(next.x - p.x, next.z - p.z);
      if(swimmer.motion&&bayRequested){const at=viewingGarden?gardenTime:game.time,position=(t:number)=>viewingGarden?collectionPosition(swimmer.fish.species,t):fishPosition(swimmer.fish,t);swimmer.motion.update(at,turningRate(position,at),turningRate(position,at-.22));}
      else{swimmer.motion?.reset();if(active||viewingGarden)swimmer.mixer.update(dt);}
      const pose=hitPose(game.time,bayRequested&&!viewingGarden?lastFishHits.get(swimmer.fish.id):undefined);swimmer.visual.rotation.z=pose.roll;swimmer.visual.position.y=pose.lift;swimmer.visual.scale.set(pose.wide,pose.tall,1);
    }
    const selected=bayRequested&&screen==='garden'&&gardenSelected?swimmers.find(s=>s.root.visible&&s.fish.species===gardenSelected):undefined;
    selectedFishRing.visible=!!selected;if(selected){selectedFishRing.position.set(selected.root.position.x,.125,selected.root.position.z);selectedFishRing.scale.setScalar(SPECIES.find(s=>s.id===gardenSelected)!.size*.60);}
    for (const { mesh, net,origin } of netVisuals.values()) {
      mesh.visible = !viewingGarden&&!inspecting;
      const duration=net.arrivesAt-net.launchedAt;
      const t = (game.time - net.launchedAt) / duration;
      if(artProfile==='candidate')mesh.scale.setScalar(.10+.90*t);
      if(bayRequested&&origin){const pose=flightPose(origin,net.target,game.time-net.launchedAt,duration);mesh.position.set(pose.x,pose.y,pose.z);mesh.scale.setScalar(pose.scale);mesh.rotation.y=pose.rotation;continue;}
      const launchZ=bayRequested?BAY.cannonZ:.82;mesh.position.set(net.target.x * t, 0.1 + Math.sin(t * Math.PI) * 0.35, launchZ + (net.target.z - launchZ) * t);
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i]; const age = game.time - burst.bornAt+completedBurstTime;
      burst.mesh.visible = !viewingGarden&&!inspecting;
      const duration=bayRequested?(burst.captured?.72:burst.hitOnly?.32:.42):(burst.hitOnly?.32:.7);
      if (age > duration) { pond.remove(burst.mesh); burst.mesh.geometry.dispose(); (burst.mesh.material as THREE.Material).dispose(); bursts.splice(i, 1); }
      else {
        if(burst.captured){const pose=capturePose(age);burst.mesh.scale.set(pose.netScale,.65+age*.5,pose.netScale);burst.mesh.position.y=.02+pose.lift;}
        else if(burst.hitOnly){const q=age/duration;burst.mesh.scale.set(1+q*.12,.50*(1-q),1+q*.12);burst.mesh.position.y=.02;}
        else if(artProfile==='candidate'){burst.mesh.scale.set(1,.65+age*.5,1);burst.mesh.position.y=.02+age*.04;}
        else burst.mesh.scale.setScalar(0.8 + age * 0.4);
        if(bayRequested){const touch=THREE.MathUtils.clamp(age/.08,0,1);burst.mesh.position.y+=.08*(1-touch*touch*(3-2*touch));burst.mesh.rotation.y=.8;if(!burst.captured&&!burst.hitOnly){const q=age/duration;burst.mesh.scale.set(1+q*.08,.45*(1-q),1+q*.08);}}
        (burst.mesh.material as THREE.Material).opacity = (1-age/duration)*(bayRequested?(burst.captured?.8:burst.hitOnly?.55:.32):(burst.hitOnly?.65:1));
      }
    }
    feedback?.update(game.time,screen==='play');
    bayLife?.update(time/1000,game.time,game.fish,true,screen==='play',true);
    const summary = `${game.score} 分 · 捕获 ${game.captures} 条`;
    hud.textContent = viewingGarden ? `收藏 ${SPECIES.filter(s => store.data.collection[s.id]).length}/8 种 · 布置 ${store.data.garden.filter(Boolean).length}/6 处` : summary;
    shoreScore?.update(game,time,store.data.freeCatches);
    if(game.completed)challengeResult?.update(game,time);
    if(!bayRequested){panel.set(scoreRow, `${game.score} 分`);panel.set(countRow, `捕获 ${game.captures} 条`);}
    (marker.material as THREE.MeshBasicMaterial).color.set(game.cooldownRemaining ? '#769897' : '#ffd278');
    pond.updateMatrixWorld(true);
    if (frame) {
      counters.xrFrames++; counters.inputs = frame.session.inputSources.length;
      const space = renderer.xr.getReferenceSpace();
      const pose = space ? frame.getViewerPose(space) : null;
      counters.views = pose?.views.length ?? 0;
      if (!pose) report('xr.viewerPose.missing', { xrFrame: counters.xrFrames }, true);
      activeViews=pose?.views.filter((_,i)=>renderer.xr.getCamera().cameras[i]?.viewport.z>0)??[];
      if(pose&&!placedXR&&bayRequested&&activeViews.length){
        // The wide-bay entry follows the runtime's neutral origin, even if the first pose is turned.
        const viewerOrigin=new THREE.Vector3().fromArray(pose.transform.matrix,12);
        sceneOrigin.identity().setPosition(viewerOrigin);
        floorY=platformFloor?0:viewerOrigin.y-1.60;
        report('bay.floor.placed',{source:platformFloor?'local-floor':'virtual-eye-height-1.60m',floorY,eyeY:viewerOrigin.y,xrFrame:counters.xrFrames});
        eyePadding=Math.max(...activeViews.map(view=>new THREE.Vector3(view.transform.position.x,view.transform.position.y,view.transform.position.z).distanceTo(viewerOrigin)));
        const tangents=activeViews.map(view=>{const p=view.projectionMatrix;return {x:Math.min(Math.abs((1-p[8])/p[0]),Math.abs((1+p[8])/p[0])),y:Math.min(Math.abs((1-p[9])/p[5]),Math.abs((1+p[9])/p[5]))};});
        if(!tangents.length||tangents.some(t=>!Number.isFinite(t.x+t.y)||t.x<=0||t.y<=0))report('bay.projection.invalid',{xrFrame:counters.xrFrames,actual:tangents,expected:'nonempty platform views with finite positive frustum tangents'},true);
        fitTangents={x:Math.min(...tangents.map(t=>t.x)),y:Math.min(...tangents.map(t=>t.y))};
        placeScene();
        placedXR=true;
      }
      marker.visible = false;reticle?.clear();
      const sources=Array.from(frame.session.inputSources).sort((a,b)=>Number(a.handedness==='right')-Number(b.handedness==='right'));
      for(const [source,v] of pointers){v.group.visible=false;if(!sources.includes(source)){toys?.interrupt(owners.get(source)??'');v.dispose();pointers.delete(source);}}
      const axis=sources.map(s=>s.gamepad?.mapping==='xr-standard'?s.gamepad.axes[3]??0:0).find(a=>Math.abs(a)>.15);
      if(axis&&pose&&placedXR)zoomBy(axis*dt*.34);
      let overActor=false;compassHovered=false;
      for(const input of sources){
        const pad=input.gamepad;
        if(bayRequested&&input.handedness==='right'&&input.profiles.includes('valve-index')&&pad?.mapping==='xr-standard'){
          const down=!!pad.buttons[4]?.pressed;
          if(down&&backHeld.get(input)===false)backPage();
          backHeld.set(input,down);
        }
        actorFocus=false;xrAim(frame,input,false,pose);overActor||=actorFocus;
      }
      if(compass.visible&&placedXR){
        compass.scale.setScalar(compass.userData.size*(compassHovered?1.06:1));
        (compassOpen.visible?compassOpen:compassClose).highlight(compassHovered);
      }
      for(const p of sidePanels)p.finishHover();
      octopus?.setHovered(overActor);
    }
    (marker.material as THREE.Material).visible=!bayRequested;
    reticle?.update(game.cooldownRemaining,paused,bayRequested&&screen==='play'&&!game.completed);
    for(const swimmer of swimmers){
      const focused=marker.visible&&Math.hypot(swimmer.root.position.x-marker.position.x,swimmer.root.position.z-marker.position.z)<=RULES.radius;
      const opacity=fishHealthOpacity(bayRequested,swimmer.fish.hp,SPECIES.find(s=>s.id===swimmer.fish.species)!.hp,game.time,lastFishHits.get(swimmer.fish.id),focused,(bayRequested?screen==='play':!viewingGarden)&&swimmer.root.visible);
      swimmer.health.forEach((pip,i)=>{pip.visible=i<swimmer.fish.hp&&opacity>0;(pip.material as THREE.MeshBasicMaterial).opacity=opacity;});
    }
    renderer.render(scene, camera);
    if(counters.frames===1)shadows.dispose();
    if (frame?.session.frameRate) xrBudget = 1000 / frame.session.frameRate;
    const cpuMs=performance.now()-cpuStarted,budget=frame?xrBudget:1000/60;
    if(counters.frames===1){startup.firstFrame={cpuMs,at:cpuStarted,programs:renderer.info.programs?.length??0};report('renderer.first-frame',{...startup.firstFrame,preparation:startup.programs});}
    if(dt*1000>budget*1.5||cpuMs>budget)report('frame.over-budget',{callbackTime:time,intervalMs:dt*1000,cpuMs,budget,screen,paused,xrFrame:counters.xrFrames,programs:renderer.info.programs?.length??0});
    if (counters.frames > 1 && !metrics.record(frame ? 'xr' : 'desktop', dt * 1000, cpuMs, budget)) report('metrics.invalid', { dt, cpuStarted, time }, true);
    Object.assign(resources, { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
    resourceWindow.record(resources,counters.frames,time);
  });
  setInterval(() => {
    diagnostic.textContent = JSON.stringify({ ...counters, emulated, presenting: renderer.xr.isPresenting }, null, 2);
    if (session && counters.xrFrames === 0 && performance.now() - xrStarted > 5000) report('xr.noFrames', { elapsedMs: performance.now() - xrStarted, counters }, true);
  }, 1000);
  Object.assign(window, { fishingDiagnostics: counters });
  Object.assign(window, { fishingAudio: sound.stats });
  const gl = renderer.getContext();
  const rendererExtension = gl.getExtension('WEBGL_debug_renderer_info');
  Object.assign(window, { fishingPerformance: () => ({ modes: metrics.snapshot(), startup:structuredClone(startup), invalid: metrics.invalid, resources: { ...resources }, resourceWindow:resourceWindow.snapshot(),resourceLifetime:resourceWindow.lifetimeSnapshot(),xrBudget, visibility: document.visibilityState, gpu: rendererExtension ? gl.getParameter(rendererExtension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), heapBytes: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null }) });
  if (import.meta.env.DEV || new URLSearchParams(location.search).get('diagnostics') === '1') Object.assign(window, { fishingTest: {
    beginResourceWindow:(label:string)=>resourceWindow.begin(label,resources,counters.frames,performance.now()),
    environment:()=>bayLife?.snapshot(),
    casting:()=>({aim:reticle?.snapshot(),launcher:launcher.snapshot(),flight:[...netVisuals.values()].map(v=>({id:v.net.id,origin:v.origin?.toArray(),position:v.mesh.position.toArray(),scale:v.mesh.scale.toArray()}))}),
    swimMotion:()=>toys&&screen==='garden'?toys.displaySnapshot():swimmers.filter(s=>s.root.visible&&s.motion).map(s=>({id:s.fish.id,position:s.root.position.toArray(),...s.motion!.snapshot()})),
    artLook:()=>structuredClone(scene.userData.artLook),
    toyTarget:(tag:string)=>tag==='compass'?pond.worldToLocal(compass.getWorldPosition(new THREE.Vector3())):toys?.target(tag),
    toyState:()=>({held:toys?.held,focus:toys?.focusTag,drop:toys?.dropTarget}),
    scoreMatrix:()=>shoreScore?.mesh.matrixWorld.toArray(),
    challengeResult:(action:'retry'|'garden')=>challengeResult?{
      visibleXR:challengeResult.panel.group.visible,
      label:challengeResult.canvas.getAttribute('aria-label'),
      target:pond.worldToLocal(challengeResult.actionCenter(action)),
    }:null,
    menuMatrix:(side:'navigation'|'drawer'='drawer')=>
      (side==='navigation'?navigationPanel:menuPanel).group.matrixWorld.toArray(),
    pageTarget:(page:'garden'|'decor'|'catalog'|'help',row:number)=>{
      const p={garden:gardenPanel,decor:decorPanel,catalog:specimenControls,help:helpPanel}[page];
      const {x,y,z}=pond.worldToLocal(p.rowCenter(row));return {x,y,z};
    },
    wideFloor:()=>session&&wideScenery?{source:platformFloor?'local-floor':'virtual',floorY,baseY:new THREE.Box3().setFromObject(wideScenery.base,true).min.y}:null,
    wideBay:()=>({active:game.wideActive,loader:octopus?.snapshot(),loaderVisible:octopus?.group.visible??false,background:scene.background===xrBackground?'black':'blue',
      hud:{navigation:navigationPanel.group.visible,score:shoreScore?.mesh.visible??panel.group.visible,menu:menuPanel.group.visible},zoom:xrZoom,min:xrMinZoom}),
    pointing:()=>Array.from(pointers,([source,v])=>({hand:source.handedness,...v.state()})),
    hudTarget:(id:string|number)=>{
      const map:Record<string,number>={pause:pauseRow,exit:exitRow,modes:modesRow,collection:newCollectionRow};
      const world=typeof id==='number'?menuPanel.rowCenter(id):
        (id==='collection'?menuPanel:id==='pause'||id==='exit'?navigationPanel:panel).rowCenter(map[id]);
      const {x,y,z}=pond.worldToLocal(world);return {x,y,z};
    },
    views: () => ({ pond: pond.matrixWorld.toArray(), cameras: renderer.xr.getCamera().cameras.map(view => ({ transform: view.matrixWorld.toArray(), projection: view.projectionMatrix.toArray(), viewport: view.viewport.toArray() })) }),
    bay:()=>({requested:bayRequested,active:bayRequested,seed:baySeed,config:bayRequested?WIDE_BAY:BAY,pond:pond.matrixWorld.toArray(),camera:camera.projectionMatrix.toArray(),corners:(renderer.xr.isPresenting?renderer.xr.getCamera().cameras:[camera]).map(view=>{
      const bounds=bayRequested?wideBounds:bayBounds;const result:number[][]=[];for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])result.push(pond.localToWorld(new THREE.Vector3(x,y,z)).project(view).toArray());return result;
    })}),
    health:()=>swimmers.filter(s=>s.health.length&&s.root.visible).map(s=>({id:s.fish.id,species:s.fish.species,hp:s.fish.hp,visible:s.health.filter(p=>p.visible).length,opacity:(s.health[0].material as THREE.MeshBasicMaterial).opacity,lastHit:lastFishHits.get(s.fish.id)})),
    collectionDisplay:()=>({specimen:specimen?.snapshot(),selected:gardenSelected,pending:newCollection,returnTo:catalogReturn,gardenTime,ring:selectedFishRing.visible,fish:toys&&screen==='garden'?toys.displaySnapshot():swimmers.filter(s=>s.root.visible).map(s=>({species:s.fish.species,position:s.root.position.toArray(),heading:s.root.rotation.y}))}),
    feedback:()=>({effects:feedback?.snapshot()??[],pools:feedback?.poolSnapshot()??[],poses:swimmers.filter(s=>s.root.visible).map(s=>({id:s.fish.id,roll:s.visual.rotation.z,lift:s.visual.position.y,scale:s.visual.scale.toArray(),position:s.root.position.toArray()})),nets:bursts.map(b=>({captured:b.captured,hitOnly:b.hitOnly,scale:b.mesh.scale.toArray(),position:b.mesh.position.toArray()}))}),
    snapshot: () => ({ artProfile, time: game.time, nets:game.nets.map(net=>({...net,target:{...net.target}})), score: game.score, captures: game.captures, shots: game.shots, combo: game.combo, collection: { ...game.collection }, fish: game.fish.map(f => ({ ...f, position: fishPosition(f, game.time) })), paused, screen, mode: game.mode, completed: game.completed, remaining: game.remaining, value: game.challengeValue, stars: game.stars, selectedDecoration, selectedSlot, displayedFish: swimmers.filter(s => s.root.visible).map(s => s.fish.species), save: { state: store.state, data: structuredClone(store.data) } }),
    project: (p: { x: number; z: number; y?: number }) => {
      const v = pond.localToWorld(new THREE.Vector3(p.x, p.y ?? 0, p.z)).project(camera);
      return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
    },
  } });
  addEventListener('resize', () => { if (!renderer.xr.isPresenting) { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();placeScene(); renderer.setSize(innerWidth, innerHeight); } });
}
start().catch(e => report('startup.failed', String(e), true));
