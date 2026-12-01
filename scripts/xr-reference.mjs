import {Matrix4,Vector4} from 'three';
import assert from 'node:assert/strict';
export function referenceVerticalFov(width,height){
  assert.ok(Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0,'XR reference viewport must be positive finite pixels');
  return 2*Math.atan(Math.tan(Math.PI/8)/Math.sqrt(1+(width/2/height)**2));
}
export function diagonalDegrees(projection){return 2*Math.atan(Math.hypot(1/projection[0],1/projection[5]))*180/Math.PI;}
export function xrTargetVisibility(point,views){
  assert.ok(views.cameras.length>0,'XR target requires actual view cameras');
  const world=new Vector4(point.x,point.y??0,point.z,1).applyMatrix4(new Matrix4().fromArray(views.pond));
  const eyes=views.cameras.map(camera=>{
    assert.ok(camera.viewport[2]>0&&camera.viewport[3]>0,'XR target requires actual nonempty viewports');
    const clip=world.clone().applyMatrix4(new Matrix4().fromArray(camera.transform).invert()).applyMatrix4(new Matrix4().fromArray(camera.projection)),ndc=[clip.x/clip.w,clip.y/clip.w,clip.z/clip.w],margin=1-Math.max(Math.abs(ndc[0]),Math.abs(ndc[1]));
    return {ndc,margin,visible:clip.w>0&&ndc.every(Number.isFinite)&&margin>=0&&ndc[2]>=-1&&ndc[2]<=1};
  });
  return {point,eyes,visible:eyes.some(e=>e.visible),margin:Math.max(...eyes.map(e=>e.margin))};
}

// Turn the simulated head toward a real world-space target, leaving target and scene fixed.
export async function turnXRTo(page,point){
  await page.evaluate(({x,y=0,z})=>{
    const views=window.fishingTest.views(), m=views.pond;
    const eyes=views.cameras.filter(c=>c.viewport[2]>0);
    const origin=[12,13,14].map(i=>eyes.reduce((v,c)=>v+c.transform[i],0)/eyes.length);
    const wx=m[0]*x+m[4]*y+m[8]*z+m[12], wy=m[1]*x+m[5]*y+m[9]*z+m[13], wz=m[2]*x+m[6]*y+m[10]*z+m[14];
    const dx=wx-origin[0],dy=wy-origin[1],dz=wz-origin[2];
    const yaw=-Math.atan2(dx,-dz)/2, pitch=Math.atan2(dy,Math.hypot(dx,dz))/2;
    window.emulatorDevice.quaternion.set(Math.sin(pitch)*Math.cos(yaw),Math.cos(pitch)*Math.sin(yaw),-Math.sin(pitch)*Math.sin(yaw),Math.cos(pitch)*Math.cos(yaw));
  },point);
}
