import * as T from 'three';

// Each arm is one tapered tube. Halfway rings blend adjacent joints so the
// silhouette bends continuously as the two front tips move between props.
export function makeArms(parent:T.Group, material:T.MeshStandardMaterial) {
  const joints=8, rings=2*joints-1, sides=12, bones:T.Bone[]=[];
  const positions:number[]=[], normals:number[]=[], colors:number[]=[], indices:number[]=[];
  const skinIndex:number[]=[], skinWeight:number[]=[];
  const skin=new T.Color('#e57769'), underside=new T.Color('#ffbf98'), tip=new T.Color('#ef9a86');
  for(let arm=0;arm<8;arm++){
    const offset=positions.length/3;
    for(let j=0;j<joints;j++){
      const bone=new T.Bone();bone.position.y=j*.025;parent.add(bone);bones.push(bone);
    }
    for(let j=0;j<rings;j++){
      const t=j/(rings-1),r=.039*Math.pow(1-t,.68)+.003;
      const a=arm*joints+Math.floor(j/2),b=arm*joints+Math.ceil(j/2);
      for(let k=0;k<sides;k++){
        const angle=2*Math.PI*k/sides,x=Math.cos(angle),z=Math.sin(angle);
        positions.push(x*r,j*.0125,z*r);normals.push(x,.14,z);
        const c=skin.clone().lerp(tip,t*.8).lerp(underside,Math.max(0,z)**3*.88);
        colors.push(c.r,c.g,c.b);skinIndex.push(a,b,0,0);skinWeight.push(j%2?.5:1,j%2?.5:0,0,0);
        if(j===rings-1)continue;
        const v=offset+j*sides+k,n=offset+j*sides+(k+1)%sides;
        indices.push(v,v+sides,n,n,v+sides,n+sides);
      }
    }
    for(let k=1;k<sides-1;k++)indices.push(offset+(rings-1)*sides,offset+(rings-1)*sides+k+1,offset+(rings-1)*sides+k);
  }
  const g=new T.BufferGeometry();
  for(const [key,array] of [['position',positions],['normal',normals],['color',colors]] as const)g.setAttribute(key,new T.Float32BufferAttribute(array,3));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(skinIndex,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(skinWeight,4));g.setIndex(indices);
  const mesh=new T.SkinnedMesh(g,material);
  parent.add(mesh); parent.updateWorldMatrix(true,true);
  mesh.bind(new T.Skeleton(bones));
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.16,.03),.54);
  const bounds=mesh.boundingBox=new T.Box3();
  mesh.name='soft_arms';
  const curve=new T.CubicBezierCurve3(), tangent=new T.Vector3(),up=new T.Vector3(0,1,0);
  const first=new T.Vector3(),middle=new T.Vector3(),last=new T.Vector3();
  function pose(i:number,height:number,end:T.Vector3,bend:number){
    const angle=(i+.4)*Math.PI/4,x=Math.cos(angle),z=Math.sin(angle);
    curve.v0.set(x*.092,.116+height*.6,z*.066);
    curve.v1.set(x*.17,.098+height*.65+bend*.6,z*.13);
    curve.v2.set(end.x+.048*z,end.y-.025+bend,end.z-.048*x);
    curve.v3.copy(end);
    // A cubic stays inside its control hull. Include the tube radius so
    // most head and basket picks can skip skinning the arm triangles.
    if(i===0)bounds.makeEmpty();
    for(const point of [curve.v0,curve.v1,curve.v2,curve.v3])bounds.expandByPoint(point);
    if(i===7)bounds.expandByScalar(.052);
    first.subVectors(curve.v1,curve.v0);
    middle.subVectors(curve.v2,curve.v1);
    last.subVectors(curve.v3,curve.v2);
    for(let j=0;j<joints;j++){
      const bone=bones[i*joints+j],t=j/(joints-1);
      curve.getPoint(t,bone.position);
      tangent.copy(first).multiplyScalar((1-t)**2).addScaledVector(middle,2*t*(1-t)).addScaledVector(last,t*t);
      bone.quaternion.setFromUnitVectors(up,tangent.normalize());
    }
  }
  return {pose,mesh};
}
