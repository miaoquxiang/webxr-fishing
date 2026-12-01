import {it,expect} from 'vitest';
import {Matrix4,PerspectiveCamera} from 'three';
import {referenceVerticalFov,diagonalDegrees,xrTargetVisibility} from './xr-reference.mjs';
it('derives a 45-degree per-eye diagonal from the stereo framebuffer dimensions',()=>{
  const camera=new PerspectiveCamera(referenceVerticalFov(1440,1000)*180/Math.PI,.72,.1,100);expect(diagonalDegrees(camera.projectionMatrix.elements)).toBeCloseTo(45,10);expect(()=>referenceVerticalFov(1440,0)).toThrow('positive finite');
});
it('rejects offscreen and behind-camera targets without altering the actual view',()=>{
  const identity=new Matrix4().toArray(),camera=new PerspectiveCamera(45,1,.1,100),views={pond:identity,cameras:[{transform:identity,projection:camera.projectionMatrix.toArray(),viewport:[0,0,1000,1000]}]};
  expect(xrTargetVisibility({x:0,y:0,z:-2},views).visible).toBe(true);expect(xrTargetVisibility({x:100,y:0,z:-2},views).visible).toBe(false);expect(xrTargetVisibility({x:0,y:0,z:2},views).visible).toBe(false);expect(views.pond).toEqual(identity);
});
