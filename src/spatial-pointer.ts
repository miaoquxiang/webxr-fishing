import * as T from 'three';

/** One visual per tracked source. All geometry lives in reference-space metres. */
export class SpatialPointer {
  readonly group = new T.Group();
  private beam = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]), new T.LineBasicMaterial({color:0x99eee9,transparent:true,opacity:.45,depthWrite:false}));
  private dot = new T.Mesh(new T.SphereGeometry(1,12,8),new T.MeshBasicMaterial({color:0xb5fffa}));
  private arrow = new T.Mesh(new T.CircleGeometry(1,3),new T.MeshBasicMaterial({color:0xffdc91,side:T.DoubleSide,depthTest:false,depthWrite:false}));
  private outline = new T.LineLoop(new T.BufferGeometry().setFromPoints([new T.Vector3(-.5,-.5,0),new T.Vector3(.5,-.5,0),new T.Vector3(.5,.5,0),new T.Vector3(-.5,.5,0)]),new T.LineBasicMaterial({color:0xffdc91,depthTest:false}));
  private end = new T.Vector3();
  private local = new T.Vector3();
  constructor(scene:T.Scene){
    scene.add(this.group);this.group.add(this.beam,this.dot,this.arrow,this.outline);
    this.beam.frustumCulled=false;this.outline.matrixAutoUpdate=false;
    this.arrow.renderOrder=this.outline.renderOrder=20;
  }
  draw(ray:T.Ray,distance:number,hit:T.Intersection|undefined,button:boolean,views:readonly XRView[],viewer:XRRigidTransform,onWater=false){
    this.beam.visible=this.dot.visible=!onWater;
    if(hit)this.end.copy(hit.point);else ray.at(distance,this.end);
    const positions=this.beam.geometry.getAttribute('position') as T.BufferAttribute;
    positions.setXYZ(0,ray.origin.x,ray.origin.y,ray.origin.z);positions.setXYZ(1,this.end.x,this.end.y,this.end.z);positions.needsUpdate=true;
    this.dot.position.copy(this.end);this.dot.scale.setScalar(Math.max(.002,distance*.0024));
    this.dot.material.color.setHex(button?0xffdc91:0xb5fffa);
    this.outline.visible=!!hit&&button;
    if(hit&&button){
      const mesh=hit.object as T.Mesh<T.PlaneGeometry>;
      this.outline.matrix.copy(mesh.matrixWorld).scale(new T.Vector3(mesh.geometry.parameters.width,mesh.geometry.parameters.height,1));
      this.outline.matrixWorldNeedsUpdate=true;
    }
    const matrix=new T.Matrix4();
    this.arrow.visible=views.length>0&&!views.some(v=>{
      this.local.copy(this.end).applyMatrix4(matrix.fromArray(v.transform.inverse.matrix));
      if(this.local.z>=0)return false;
      this.local.applyMatrix4(matrix.fromArray(v.projectionMatrix));
      return Math.abs(this.local.x)<=1&&Math.abs(this.local.y)<=1;
    });
    if(!this.arrow.visible)return;
    this.local.copy(this.end).applyMatrix4(matrix.fromArray(viewer.inverse.matrix));
    const tx=Math.min(...views.map(v=>(1-Math.abs(v.projectionMatrix[8]))/v.projectionMatrix[0]));
    const ty=Math.min(...views.map(v=>(1-Math.abs(v.projectionMatrix[9]))/v.projectionMatrix[5]));
    const x=Math.atan2(this.local.x,-this.local.z)/tx,y=Math.atan2(this.local.y,Math.hypot(this.local.z,this.local.x))/ty;
    const edge=Math.max(Math.abs(x),Math.abs(y),.0001);
    this.arrow.position.set(2*tx*.85*x/edge,2*ty*.85*y/edge,-2).applyMatrix4(matrix.fromArray(viewer.matrix));
    this.arrow.quaternion.setFromRotationMatrix(matrix);this.arrow.rotateZ(Math.atan2(y*ty,x*tx));this.arrow.scale.setScalar(.025);
  }
  state(){return {visible:this.group.visible,beam:this.beam.visible,dot:this.dot.visible,edge:this.arrow.visible,button:this.outline.visible,end:this.end.toArray()};}
  dispose(){this.group.removeFromParent();for(const part of [this.beam,this.dot,this.arrow,this.outline]){part.geometry.dispose();part.material.dispose();}}
}
