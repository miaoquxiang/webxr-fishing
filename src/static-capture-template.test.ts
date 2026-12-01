import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {describe,it,expect} from 'vitest';
import {staticCaptureTemplate} from './static-capture-template';
function source(){
  const root=new T.Group(),geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,0,1,0],3));geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(Array(12).fill(0),4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
  const mesh=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial()),bone=new T.Bone();root.add(mesh);mesh.add(bone);mesh.bind(new T.Skeleton([bone]));bone.rotation.z=.35;root.position.set(.15,-.1,.2);root.scale.setScalar(.17);return {root,mesh,bone};
}
describe('frozen capture template bounds',()=>{
  it('prepares an independent skeleton and sphere without changing the animated source',()=>{
    const original=source(),pose=original.bone.quaternion.clone(),prepared=staticCaptureTemplate(original.root),skin=prepared.children[0] as T.SkinnedMesh;
    expect(original.mesh.boundingSphere).toBeNull();expect(original.bone.quaternion.equals(pose)).toBe(true);expect(skin.skeleton).not.toBe(original.mesh.skeleton);expect(skin.geometry).toBe(original.mesh.geometry);expect(skin.material).toBe(original.mesh.material);expect(skin.boundingSphere!.radius).toBeGreaterThan(0);
  });
  it('cloned cached spheres match fresh posed vertices under capture movement, rotation and scaling',()=>{
    const prepared=staticCaptureTemplate(source().root),cached=(prepared.children[0] as T.SkinnedMesh).boundingSphere!;
    for(const angle of [0,.7,2.4])for(const scale of [.04,.3,1]){const ghost=new T.Group(),copy=clone(prepared);ghost.add(copy);ghost.position.set(1.2,-.3,2.1);ghost.rotation.set(.2,angle,-.15);ghost.scale.setScalar(scale);ghost.updateMatrixWorld(true);const skin=copy.children[0] as T.SkinnedMesh;skin.skeleton.update();const fresh=new T.Sphere().makeEmpty();
      for(let i=0;i<skin.geometry.attributes.position.count;i++){const p=skin.getVertexPosition(i,new T.Vector3());expect(skin.boundingSphere!.distanceToPoint(p)).toBeLessThan(1e-6);fresh.expandByPoint(p);}
      expect(fresh.center.distanceTo(cached.center)).toBeLessThan(1e-6);expect(Math.abs(fresh.radius-cached.radius)).toBeLessThan(1e-6);expect(skin.boundingSphere).not.toBe(cached);
    }
  });
  it('rejects unsupported detached binding explicitly without modifying the source',()=>{
    const original=source();original.mesh.bindMode='detached';expect(()=>staticCaptureTemplate(original.root)).toThrow('expected attached skin, actual detached');expect(original.mesh.boundingSphere).toBeNull();
  });
});
