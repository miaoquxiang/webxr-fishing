import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

/** Only for the frozen capture pose. Animated swimmers/specimens retain their own bounds. */
export function staticCaptureTemplate(source:T.Object3D){
  const template=clone(source),skins:T.SkinnedMesh[]=[];template.updateMatrixWorld(true);
  template.traverse(node=>{if(node instanceof T.SkinnedMesh){if(node.bindMode!=='attached')throw new Error(`capture bounds: expected attached skin, actual ${node.bindMode}, node=${node.name}`);skins.push(node);}});
  for(const skeleton of new Set(skins.map(s=>s.skeleton)))skeleton.update();
  for(const skin of skins){skin.computeBoundingSphere();const sphere=skin.boundingSphere!;if(!Number.isFinite(sphere.radius+sphere.center.x+sphere.center.y+sphere.center.z)||sphere.radius<0)throw new Error(`capture bounds: expected finite sphere, node=${skin.name}, radius=${sphere.radius}, center=${sphere.center.toArray()}`);}
  return template;
}
