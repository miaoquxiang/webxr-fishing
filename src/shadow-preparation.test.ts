import * as T from 'three';
import {describe,it,expect,vi} from 'vitest';
import {shadowPreparation,compileShadowPrograms} from './shadow-preparation';
describe('default shadow program preparation',()=>{
  it('preserves live materials and geometry while matching skinning, shadow side and alpha flags',()=>{
    const scene=new T.Scene(),source=new T.MeshStandardMaterial({side:T.FrontSide,alphaTest:.3}),geometry=new T.BoxGeometry(),bone=new T.Bone(),mesh=new T.SkinnedMesh(geometry,source);mesh.add(bone);mesh.bind(new T.Skeleton([bone]));mesh.castShadow=true;scene.add(mesh);
    const prepared=shadowPreparation(scene),copy=prepared.group.children[0] as T.SkinnedMesh,depth=copy.material as T.MeshDepthMaterial;
    expect(copy.isSkinnedMesh).toBe(true);expect(copy.skeleton).toBe(mesh.skeleton);expect(copy.geometry).toBe(geometry);expect(depth.side).toBe(T.BackSide);expect(depth.alphaTest).toBe(.3);expect(mesh.material).toBe(source);expect(source.side).toBe(T.FrontSide);
    const disposeGeometry=vi.spyOn(geometry,'dispose'),disposeSource=vi.spyOn(source,'dispose'),disposeDepth=vi.spyOn(depth,'dispose');prepared.dispose();expect(disposeDepth).toHaveBeenCalledOnce();expect(disposeSource).not.toHaveBeenCalled();expect(disposeGeometry).not.toHaveBeenCalled();expect(prepared.group.children).toHaveLength(0);
  });
  it('reports unsupported custom and point-light cases instead of claiming complete coverage',()=>{
    const scene=new T.Scene(),mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());mesh.castShadow=true;mesh.customDepthMaterial=new T.MeshDepthMaterial();scene.add(mesh);const light=new T.PointLight();light.castShadow=true;scene.add(light);const prepared=shadowPreparation(scene);expect(prepared.unsupported).toHaveLength(2);expect(prepared.casters).toBe(0);expect(mesh.customDepthMaterial).toBeDefined();prepared.dispose();
  });
  it('restores the exact render target binding and disposes preparation target if compilation throws',()=>{
    const previous=new T.WebGLRenderTarget(2,2),bindings:unknown[][]=[],scene=new T.Scene(),camera=new T.PerspectiveCamera(),root=new T.Group(),dispose=vi.spyOn(T.WebGLRenderTarget.prototype,'dispose');
    const renderer={getRenderTarget:()=>previous,getActiveCubeFace:()=>3,getActiveMipmapLevel:()=>2,setRenderTarget:(...args:unknown[])=>bindings.push(args),compile:()=>{throw Error('compile failed');}} as unknown as T.WebGLRenderer;
    expect(()=>compileShadowPrograms(renderer,scene,camera,root)).toThrow('compile failed');expect(bindings[0][0]).not.toBe(previous);expect(bindings[1]).toEqual([previous,3,2]);expect(dispose).toHaveBeenCalledOnce();dispose.mockRestore();previous.dispose();
  });
});
