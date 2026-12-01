import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Shared studio lighting for the actual game and the asset review viewer. */
export function setupArtLighting(renderer: THREE.WebGLRenderer, scene: THREE.Scene, refined=false,bay=false,baked?:THREE.Texture) {
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
  // Review tools retain their explicit runtime-generation path; the game supplies the baked texture.
  let environment:THREE.WebGLRenderTarget|THREE.Texture;
  if(baked){environment=baked;scene.environment=baked;}
  else{const generator=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();environment=generator.fromScene(room,.04);scene.environment=environment.texture;room.dispose();generator.dispose();}
  scene.environmentIntensity=refined?.28:.4;
  const fill=new THREE.HemisphereLight('#c1efff','#334e61',refined?.85:1.45);scene.add(fill);
  const key=new THREE.DirectionalLight('#ffedcf',refined?2.8:2.3);key.position.set(-2.5,4,2);key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-1.8,right:1.8,top:1.8,bottom:-1.8,near:.1,far:10});
  key.shadow.bias=refined?-.00015:-.00025;key.shadow.normalBias=refined?.003:.008;scene.add(key);
  if(refined){key.shadow.radius=3;key.shadow.intensity=.78;}
  const rim=new THREE.DirectionalLight('#8fdde9',refined?.70:1.5);rim.position.set(2,2,-3);scene.add(rim);
  if(bay){scene.environmentIntensity=.32;fill.intensity=.70;key.intensity=2.25;rim.intensity=.48;key.shadow.intensity=.57;}
  scene.userData.artLook={version:bay?5:refined?4:3,environment:scene.environmentIntensity,fill:fill.intensity,key:key.intensity,rim:rim.intensity,exposure:renderer.toneMappingExposure,shadow:{type:renderer.shadowMap.type,radius:key.shadow.radius,intensity:key.shadow.intensity,bias:key.shadow.bias,normalBias:key.shadow.normalBias,mapSize:key.shadow.mapSize.toArray()}};
  return environment;
}
