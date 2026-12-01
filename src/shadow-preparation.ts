import * as T from 'three';

/** Shadow passes use a linear render target, so compile with that same output/tone-mapping state. */
export function compileShadowPrograms(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,root:T.Object3D){
  const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel(),target=new T.WebGLRenderTarget(1,1);
  try{renderer.setRenderTarget(target);renderer.compile(root,camera,scene);}
  finally{renderer.setRenderTarget(previous,face,level);target.dispose();}
}

/** Prepare the default directional PCF depth variants without changing live shadow materials. */
export function shadowPreparation(scene:T.Scene) {
  const group=new T.Group(),materials=new Map<T.Material,T.MeshDepthMaterial>(),unsupported:string[]=[];
  scene.traverse(object=>{
    if(object instanceof T.PointLight&&object.castShadow)unsupported.push(`point-light:${object.uuid}`);
    if(!(object instanceof T.Mesh)||!object.castShadow)return;
    if(object.customDepthMaterial){unsupported.push(`custom-depth:${object.uuid}`);return;}
    const prepare=(material:T.Material)=>{
      let depth=materials.get(material);if(depth)return depth;
      const source=material as T.MeshStandardMaterial;
      depth=new T.MeshDepthMaterial();
      depth.side=source.shadowSide??(source.side===T.FrontSide?T.BackSide:source.side===T.BackSide?T.FrontSide:T.DoubleSide);
      depth.map=source.map??null;depth.alphaMap=source.alphaMap??null;depth.alphaTest=source.alphaToCoverage?.5:source.alphaTest;
      depth.displacementMap=source.displacementMap??null;depth.displacementScale=source.displacementScale??1;depth.displacementBias=source.displacementBias??0;
      depth.clipShadows=source.clipShadows;depth.clippingPlanes=source.clippingPlanes;depth.clipIntersection=source.clipIntersection;
      depth.wireframe=source.wireframe??false;depth.wireframeLinewidth=source.wireframeLinewidth??1;
      materials.set(material,depth);return depth;
    };
    const copy=object.clone(false);copy.material=Array.isArray(object.material)?object.material.map(prepare):prepare(object.material);group.add(copy);
  });
  return {group,unsupported,casters:group.children.length,materials:materials.size,dispose(){for(const material of materials.values())material.dispose();materials.clear();group.clear();}};
}
