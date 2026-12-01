import * as T from 'three';
import { BAY } from './bay-config';
export const referenceVerticalFov=2*Math.atan(Math.tan(BAY.diagonalFov*Math.PI/360)/Math.sqrt(1+BAY.referenceAspect**2))*180/Math.PI;
/** Fit corners, including their depth. No XR projection is modified. */
export function fitBayDistance(bounds:T.Box3,rotation:T.Quaternion,scale:number,tanX:number,tanY:number,eyePadding=0,margin:number=BAY.margin,centerDown?:number,topMargin=margin) {
  let distance=0;
  for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]) {
    const p=new T.Vector3(x,y,z).multiplyScalar(scale).applyQuaternion(rotation);
    const tx=tanX*(1-2*margin),ty=tanY*(1-2*margin),top=tanY*(1-2*topMargin);
    const down=centerDown??Math.min(Math.tan(BAY.centerDown),ty*.25);
    distance=Math.max(distance,p.z+eyePadding+(Math.abs(p.x)+eyePadding)/tx,(p.y+eyePadding+top*(p.z+eyePadding))/(top+down),(-p.y+eyePadding+ty*(p.z+eyePadding))/(ty-down));
  }
  return distance;
}
