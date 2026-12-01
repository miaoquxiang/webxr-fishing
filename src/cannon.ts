import * as THREE from 'three';
import { ceramic } from './art-materials';
import {recoilPose} from './cast-presentation';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Original pearl ceramic / brass net launcher. Local aim remains -Z. */
export function makeCannon(parent: THREE.Group,refined=false, withLoader=false) {
  const root=new THREE.Group();root.position.set(0,.02,.82);parent.add(root);
  const pearl=refined?ceramic('#f3dfc1'):new THREE.MeshStandardMaterial({color:'#ffe5bf',roughness:.28});
  const navy=new THREE.MeshStandardMaterial({color:'#204c62',metalness:.3,roughness:.32});
  const gold=new THREE.MeshStandardMaterial({color:refined?'#c99745':'#edbd65',metalness:refined?.8:.65,roughness:refined?.29:.24});
  const glow=new THREE.MeshStandardMaterial({color:'#ffdb8a',emissive:'#ffb833',emissiveIntensity:.65,roughness:.3});
  function add(g:THREE.BufferGeometry,m:THREE.Material,p:number[],s=[1,1,1],parent:THREE.Group=root) {
    const mesh=new THREE.Mesh(g,m);mesh.position.fromArray(p);mesh.scale.fromArray(s);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  add(new THREE.CylinderGeometry(.17,.19,.045,48),gold,[0,-.02,0]);
  add(new THREE.CylinderGeometry(.14,.17,.065,48),navy,[0,.027,0]);
  add(new THREE.TorusGeometry(.145,.012,8,48),gold,[0,.065,0]).rotation.x=Math.PI/2;
  const turret=new THREE.Group();
  root.add(turret);
  add(new THREE.SphereGeometry(1,32,20),pearl,[0,.12,0],[.15,.14,.13],turret);
  for(const side of [-1,1]) {
    add(new THREE.CylinderGeometry(.058,.058,.032,24),gold,[side*.143,.13,0],[1,1,1],turret).rotation.z=Math.PI/2;
    add(new THREE.SphereGeometry(.037,20,12),glow,[side*.163,.13,0],[.25,1,1],turret);
  }
  const barrel=new THREE.Group();barrel.position.set(0,.16,-.045);turret.add(barrel);
  add(new THREE.SphereGeometry(1,32,20),pearl,[0,0,-.05],[.09,.09,.14],barrel);
  add(new THREE.CylinderGeometry(.053,.073,.21,32),pearl,[0,0,-.16],[1,1,1],barrel).rotation.x=Math.PI/2;
  for(const z of [-.09,-.245]) add(new THREE.TorusGeometry(z===-.245?.059:.078,.009,10,32),gold,[0,0,z],[1,1,1],barrel);
  add(new THREE.CylinderGeometry(.056,.056,.018,32),navy,[0,0,-.25],[1,1,1],barrel).rotation.x=Math.PI/2;
  const muzzle=add(new THREE.TorusGeometry(.037,.006,8,24),glow,[0,0,-.262],[1,1,1],barrel);
  for(let i=-2;i<=2;i++) {
    const a=i*.011;
    add(new THREE.CylinderGeometry(.0016,.0016,Math.sqrt(.037**2-a**2)*2,6),gold,[a,0,-.264],[1,1,1],barrel);
    add(new THREE.CylinderGeometry(.0016,.0016,Math.sqrt(.037**2-a**2)*2,6),gold,[0,a,-.265],[1,1,1],barrel).rotation.z=Math.PI/2;
  }
  const station=new THREE.Group(), tray=new THREE.Object3D(), port=new THREE.Object3D(), lid=new THREE.Group();
  root.add(station);
  if(withLoader){
    // A stationary loading bench on the player's side, below the swept barrel.
    const teal=new THREE.MeshStandardMaterial({color:'#388885',roughness:.42});
    const shell=(profile:number[][])=>new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),40);
    add(new THREE.CylinderGeometry(1,.99,.019,64),gold,[-.228,-.023,.064],[.434,1,.185],station);
    add(new THREE.CylinderGeometry(.99,1,.018,64),navy,[-.228,-.008,.064],[.434,1,.185],station);
    add(shell([[.005,0],[.085,0],[.101,.018],[.087,.056],[.08,.062],[.06,.040],[.005,.032]]),navy,[-.352,-.025,.16],[1,1,.87],station);
    add(new THREE.TorusGeometry(.085,.008,8,40),gold,[-.352,.033,.16],[1,.87,1],station).rotation.x=Math.PI/2;
    tray.position.set(-.352,.072,.16);
    add(new THREE.SphereGeometry(1,28,16),pearl,[-.153,.035,.096],[.136,.07,.079],station);
    add(shell([[.066,0],[.079,.014],[.078,.033],[.070,.038],[.062,.030],[.06,0]]),gold,[-.211,.055,.112],[1,1,.86],station);
    port.position.set(-.211,.093,.112);
    add(new THREE.CylinderGeometry(.064,.064,.008,32),navy,[-.211,.067,.112],[1,1,.85],station);
    lid.position.set(-.211,.094,.061);
    add(new THREE.SphereGeometry(1,28,14),teal,[0,.003,.052],[.072,.02,.056],lid);
    add(new THREE.SphereGeometry(1,16,10),gold,[0,.021,.07],[.024,.012,.015],lid);
    station.add(tray,port,lid);
  }
  const crest=new THREE.Group();
  turret.add(crest);
  if(withLoader){
    // A scallop in relief reads from behind the rotating housing.
    add(new THREE.SphereGeometry(1,32,18),navy,[0,.136,.12],[.080,.071,.020],crest);
    for(let i=-2;i<=2;i++){
      const rib=add(new THREE.SphereGeometry(1,16,10),gold,[i*.018,.142,.139],[.005,.04,.004],crest);
      rib.rotation.z=-i*.31;
    }
    // The brass inlays move as a unit with their owner. Keep a single
    // indexed mesh per assembly for both eye views and the shadow pass.
    for(const owner of [barrel,crest,station]){
      const trim=owner.children.filter((node):node is THREE.Mesh=>node instanceof THREE.Mesh&&node.material===gold);
      const parts=trim.map(mesh=>{mesh.updateMatrix();return mesh.geometry.applyMatrix4(mesh.matrix);});
      const inlay=new THREE.Mesh(mergeGeometries(parts),gold);
      inlay.castShadow=inlay.receiveShadow=true;
      owner.remove(...trim);owner.add(inlay);
      parts.forEach(g=>g.dispose());
    }
  }
  let firedAt=-Infinity;
  return {root,station,crest,tray,port,lid,turret,fire:(time:number)=>{firedAt=time;},reset:()=>{firedAt=-Infinity;turret.rotation.y=0;lid.rotation.x=0;barrel.position.z=-.045;barrel.rotation.x=0;(muzzle.material as THREE.MeshStandardMaterial).emissiveIntensity=.65;},launchWorld:()=>{root.updateWorldMatrix(true,true);return muzzle.getWorldPosition(new THREE.Vector3());},snapshot:()=>({firedAt,barrel:barrel.position.toArray(),pitch:barrel.rotation.x,glow:(muzzle.material as THREE.MeshStandardMaterial).emissiveIntensity}),update:(time:number,responsive=false)=>{
    if(responsive){const pose=recoilPose(time-firedAt);barrel.position.z=-.045+pose.travel;barrel.rotation.x=pose.pitch;(muzzle.material as THREE.MeshStandardMaterial).emissiveIntensity=pose.glow;return;}
    barrel.rotation.x=0;
    const age=time-firedAt;const kick=age>=0&&age<.24?Math.sin(age/.24*Math.PI):0;
    barrel.position.z=-.045+kick*.025;(muzzle.material as THREE.MeshStandardMaterial).emissiveIntensity=.65+kick*1.8;
  }};
}
