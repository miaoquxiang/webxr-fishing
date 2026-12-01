import * as T from 'three';
import {expect,it} from 'vitest';
import {prepareSkeletonTextures} from './skeleton-preparation';

it('keeps independent skeleton storage live after upload without altering visibility or pose',()=>{
  const root=new T.Group(),bones=[new T.Bone(),new T.Bone()],textures:T.Texture[]=[];
  const skins=bones.map(bone=>{const skin=new T.SkinnedMesh(new T.BufferGeometry(),new T.MeshBasicMaterial());skin.add(bone);skin.bind(new T.Skeleton([bone]));root.add(skin);return skin;});
  skins[0].visible=false;bones[0].position.x=2;root.updateMatrixWorld(true);
  expect(prepareSkeletonTextures(root,t=>textures.push(t))).toBe(2);
  expect(new Set(textures).size).toBe(2);expect(skins[0].visible).toBe(false);expect(bones[0].position.x).toBe(2);
  const storage=skins[0].skeleton.boneMatrices!;expect((textures[0] as T.DataTexture).image.data).toBe(storage);
  bones[0].position.x=3;root.updateMatrixWorld(true);skins[0].skeleton.update();
  expect((textures[0] as T.DataTexture).image.data).toBe(storage);expect(storage[12]).toBe(3);
  expect(skins[1].skeleton.boneMatrices![12]).toBe(0);
  prepareSkeletonTextures(root,t=>textures.push(t));expect(textures[2]).toBe(textures[0]);
});

it('exposes upload failures to the existing asset-loading error path',()=>{
  const root=new T.Group(),skin=new T.SkinnedMesh(),bone=new T.Bone();skin.add(bone);skin.bind(new T.Skeleton([bone]));root.add(skin);
  expect(()=>prepareSkeletonTextures(root,()=>{throw Error('GPU upload failed');})).toThrow('GPU upload failed');
});
