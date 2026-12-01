import * as T from 'three';

/** Conservative for rotation-only rigs with fixed translations and unit internal scales.
 * Each weighted vertex is bounded by bone-chain length plus its bone-local offset.
 * This covers arbitrary joint rotations, including procedural swim additions.
 */
export function prepareRotationBounds(root:T.Object3D,clip:T.AnimationClip){
  const skins:T.SkinnedMesh[]=[];root.traverse(node=>{if(node instanceof T.SkinnedMesh)skins.push(node);});
  if(!skins.length)return [];
  const animated=new Set<T.Object3D>();
  for(const track of clip.tracks){
    const binding=T.PropertyBinding.parseTrackName(track.name),node=T.PropertyBinding.findNode(root,binding.nodeName);
    if(!(node instanceof T.Object3D)||binding.propertyName!=='quaternion'||binding.objectName)throw new Error(`rotation bounds: expected direct quaternion track, actual=${track.name}`);
    animated.add(node);
  }
  root.updateMatrixWorld(true);
  const path=(node:T.Object3D)=>{const nodes:T.Object3D[]=[];for(let current:T.Object3D|null=node;current!==root;current=current.parent){if(!current)throw new Error(`rotation bounds: node outside model, node=${node.name}`);if(current.scale.distanceToSquared(new T.Vector3(1,1,1))>1e-12)throw new Error(`rotation bounds: expected unit internal scale, node=${current.name}, actual=${current.scale.toArray()}`);nodes.push(current);}return nodes;};
  const results=[];
  for(const skin of skins){
    if(skin.bindMode!=='attached')throw new Error(`rotation bounds: expected attached skin, node=${skin.name}, actual=${skin.bindMode}`);
    if(skin.geometry.morphAttributes.position?.length)throw new Error(`rotation bounds: morph deformation unsupported, node=${skin.name}`);
    if(path(skin).some(node=>animated.has(node)))throw new Error(`rotation bounds: animated mesh ancestry unsupported, node=${skin.name}`);
    const distances=skin.skeleton.bones.map(bone=>path(bone).reduce((sum,node)=>sum+node.position.length(),0));
    const position=skin.geometry.getAttribute('position'),indices=skin.geometry.getAttribute('skinIndex'),weights=skin.geometry.getAttribute('skinWeight');
    const transforms=skin.skeleton.boneInverses.map(inverse=>inverse.clone().multiply(skin.bindMatrix)),point=new T.Vector3();let radius=0;
    for(let i=0;i<position.count;i++){
      let bound=0,sum=0;
      for(let j=0;j<4;j++){
        const weight=weights.getComponent(i,j),bone=indices.getComponent(i,j);
        if(!Number.isFinite(weight)||weight<0||!Number.isInteger(bone)||!transforms[bone])throw new Error(`rotation bounds: invalid influence, node=${skin.name}, vertex=${i}, bone=${bone}, weight=${weight}`);
        if(weight){point.fromBufferAttribute(position,i).applyMatrix4(transforms[bone]);bound+=weight*(distances[bone]+point.length());sum+=weight;}
      }
      if(!Number.isFinite(bound)||Math.abs(sum-1)>1e-6)throw new Error(`rotation bounds: expected finite normalized weights, node=${skin.name}, vertex=${i}, sum=${sum}, bound=${bound}`);
      radius=Math.max(radius,bound);
    }
    const modelToMesh=skin.matrixWorld.clone().invert().multiply(root.matrixWorld);
    // Small numerical margin covers Float32 skin weights and matrix arithmetic at sandbox scale.
    skin.boundingSphere=new T.Sphere(new T.Vector3(),radius*1.0001+1e-5).applyMatrix4(modelToMesh);
    if(!Number.isFinite(skin.boundingSphere.radius+skin.boundingSphere.center.lengthSq())||skin.boundingSphere.radius<=0)throw new Error(`rotation bounds: expected finite positive sphere, node=${skin.name}, radius=${skin.boundingSphere.radius}, center=${skin.boundingSphere.center.toArray()}`);
    results.push({name:skin.name,vertices:position.count,radius:skin.boundingSphere.radius,center:skin.boundingSphere.center.toArray()});
  }
  return results;
}
