import * as T from 'three';
import {expect,it} from 'vitest';
import {prepareRotationBounds} from './rotation-bounds';
function fixture(){
  const root=new T.Group(),a=new T.Bone(),b=new T.Bone();a.name='a';b.name='b';a.position.set(.2,0,0);b.position.set(0,0,.8);a.add(b);root.add(a);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([.1,.2,1.2,.2,-.4,-.5],3));geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute([0,1,0,0,1,0,0,0],4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute([.3,.7,0,0,1,0,0,0],4));
  const skin=new T.SkinnedMesh(geometry,new T.MeshBasicMaterial());root.add(skin);root.updateMatrixWorld(true);skin.bind(new T.Skeleton([a,b]));
  const clip=new T.AnimationClip('swim',1,[new T.QuaternionKeyframeTrack('a.quaternion',[0,1],[0,0,0,1,0,0,0,1])]);return {root,a,b,skin,clip};
}
it('contains weighted vertices through arbitrary joint turns and changing outer transforms',()=>{
  const {root,a,b,skin,clip}=fixture();prepareRotationBounds(root,clip);const sphere=skin.boundingSphere!.clone(),point=new T.Vector3();
  for(let i=0;i<100;i++){
    root.position.set(Math.sin(i)*4,Math.cos(i)*2,1);root.scale.setScalar(.1+(i%9)*.2);root.rotation.set(i*.31,i*.53,i*.11);a.rotation.set(i*.7,i*.31,i*.11);b.rotation.set(i*.3,i*.19,i*.41);root.updateMatrixWorld(true);skin.skeleton.update();
    for(let vertex=0;vertex<2;vertex++){skin.getVertexPosition(vertex,point);expect(sphere.distanceToPoint(point)).toBeLessThanOrEqual(1e-6);}
  }
  expect(skin.boundingSphere).toEqual(sphere);
});
it('rejects a rig contract change instead of installing an unproven bound',()=>{
  const f=fixture();f.b.scale.x=2;expect(()=>prepareRotationBounds(f.root,f.clip)).toThrow('unit internal scale');f.b.scale.x=1;
  const clip=new T.AnimationClip('move',1,[new T.VectorKeyframeTrack('a.position',[0,1],[0,0,0,1,0,0])]);expect(()=>prepareRotationBounds(f.root,clip)).toThrow('direct quaternion track');
  f.skin.geometry.getAttribute('skinWeight').setX(0,-.1);expect(()=>prepareRotationBounds(f.root,f.clip)).toThrow('invalid influence');
});
