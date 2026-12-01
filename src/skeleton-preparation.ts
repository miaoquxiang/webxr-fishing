import * as T from 'three';

/** Upload each fixed instance's own matrix storage without changing its pose or visibility. */
export function prepareSkeletonTextures(root:T.Object3D,upload:(texture:T.Texture)=>void){
  const skeletons=new Set<T.Skeleton>();
  root.traverse(node=>{if(node instanceof T.SkinnedMesh)skeletons.add(node.skeleton);});
  for(const skeleton of skeletons){
    skeleton.update();
    if(!skeleton.boneTexture)skeleton.computeBoneTexture();
    upload(skeleton.boneTexture!);
  }
  return skeletons.size;
}
