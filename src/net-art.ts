import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function weave(radius:number) {
  const parts:THREE.BufferGeometry[]=[],height=radius*.75;
  for(let i=0;i<14;i++) {
    const phi=i/14*Math.PI*2;
    const points=Array.from({length:10},(_,j)=>{const a=j/9*Math.PI/2;return new THREE.Vector3(radius*Math.sin(a)*Math.cos(phi),height*Math.cos(a),radius*Math.sin(a)*Math.sin(phi));});
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),14,.0018,4,false));
  }
  for(const fraction of [.15,.32,.49,.66,.82,.94]) {
    const y=height*fraction,r=radius*Math.sqrt(1-fraction*fraction);
    const ring=new THREE.TorusGeometry(r,.0018,4,40);ring.rotateX(Math.PI/2);ring.translate(0,y,0);parts.push(ring);
  }
  const rim=new THREE.TorusGeometry(radius,.003,6,56);rim.rotateX(Math.PI/2);parts.push(rim);
  for(let i=0;i<14;i++) {
    const phi=i*2.39996,r=radius*(.68+.30*(i%3)/2),y=.025+(i%5)*.025;
    const bead=new THREE.SphereGeometry(.004+(i%2)*.002,8,6);bead.translate(Math.cos(phi)*r,y,Math.sin(phi)*r);parts.push(bead);
  }
  const geometry=mergeGeometries(parts);if(!geometry)throw new Error('Expected compatible woven-net geometry.');parts.forEach(part=>part.dispose());return geometry;
}
/** Build the template during startup, outside the active render loop. Each effect owns its clone. */
export function makeNetArt(radius:number) {
  const geometry=weave(radius);
  const material=new THREE.MeshStandardMaterial({color:'#ffd278',emissive:'#ffd278',emissiveIntensity:.35,roughness:.32,metalness:.25,transparent:true,depthWrite:false});
  // The retained template owns the prepared program; every visible effect still owns its clone.
  return {template:new THREE.Mesh(geometry,material),makeMesh:(color:string)=>{
    const instance=material.clone();instance.color.set(color);instance.emissive.set(color);
    return new THREE.Mesh(geometry.clone(),instance);
  }};
}
