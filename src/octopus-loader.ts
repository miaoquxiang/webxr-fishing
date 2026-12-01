import * as T from 'three';
import { WIDE_BAY } from './wide-bay';
import { RULES } from './game';
import { makeArms } from './octopus-arms';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Station={tray:T.Object3D;port:T.Object3D;lid:T.Object3D};
const smooth=T.MathUtils.smoothstep;
const pulse=(t:number,a:number,b:number,c:number)=>smooth(t,a,b)*(1-smooth(t,b,c));

export function makeOctopusLoader(parent:T.Group,station:Station,onLoaded:()=>void=()=>{}){
  const group=new T.Group(),actor=new T.Group(), face=new T.Group();
  group.name='octopus_loader';group.visible=false;parent.add(group);
  group.position.set(-.46,.005,WIDE_BAY.cannonZ+.03);
  group.add(actor);actor.add(face);
  const mat=(color:string,roughness=.48)=>new T.MeshStandardMaterial({color,roughness});
  const coral=mat('#ee8377'),cream=mat('#fff0cc'),ink=mat('#24304a',.27);
  const sea=mat('#337e80'),brass=mat('#dfae58',.35),blush=mat('#ffb39c');
  const sphere=new T.SphereGeometry(1,24,18);
  function oval(owner:T.Object3D,m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number){
    const mesh=new T.Mesh(sphere,m);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);owner.add(mesh);return mesh;
  }
  const bodyGeometry=new T.LatheGeometry([[.006,.061],[.094,.073],[.142,.107],[.161,.155],[.16,.208],[.144,.264],[.116,.307],[.074,.337],[.006,.349]].map(([r,y])=>new T.Vector2(r,y)),40);
  const head=new T.Mesh(bodyGeometry,coral);head.scale.z=.86;head.castShadow=true;face.add(head);
  const eyes:T.Group[]=[], pupils:T.Mesh[]=[], cheeks:T.Mesh[]=[];
  for(const side of [-1,1]){
    const eye=new T.Group();face.add(eye);eye.position.set(side*.054,.195,.115);eyes.push(eye);
    oval(eye,cream,0,0,0,.040,.049,.022);
    const pupil=oval(eye,ink,0,.002,.018,.021,.030,.012);pupils.push(pupil);
    oval(pupil,cream,-.28,.32,.86,.28,.22,.15);
    cheeks.push(oval(face,blush,side*.105,.149,.10,.034,.012,.014));
  }
  const lips=oval(face,blush,0,.146,.138,.029,.022,.016);
  oval(lips,ink,0,.03,.92,.52,.52,.18);
  const hat=new T.Group();face.add(hat);
  oval(hat,cream,0,0,0,.092,.024,.084);
  const crown=oval(hat,sea,-.012,.029,-.004,.110,.045,.090);
  crown.rotation.z=.10;
  oval(hat,brass,-.028,.070,-.006,.017,.012,.015);
  oval(hat,brass,0,.006,.079,.018,.016,.007);
  const tassel=oval(hat,sea,-.096,.006,-.018,.046,.012,.018);tassel.rotation.z=.48;
  const armMat=mat('#ffffff');armMat.vertexColors=true;
  const arms=makeArms(actor,armMat);
  const ball=new T.Group();group.add(ball);
  oval(ball,cream,0,0,0,.061,.039,.039);
  // Cross the strands over the bundle and tie them at its waist.
  const strands:T.BufferGeometry[]=[];
  for(const turn of [-1,1])for(let strand=0;strand<4;strand++){
    const points=Array.from({length:13},(_,j)=>{
      const u=(j-6)/6,r=.040*Math.sqrt(1-.90*u*u);
      const a=strand*Math.PI/2+turn*u*1.7;
      return new T.Vector3(.057*u,r*Math.cos(a),r*Math.sin(a));
    });
    strands.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),12,.0029,5,false));
  }
  ball.add(new T.Mesh(mergeGeometries(strands),sea));
  strands.forEach(g=>g.dispose());
  const tie=new T.Mesh(new T.TorusGeometry(.04,.0045,8,24),brass);
  tie.rotation.y=Math.PI/2;ball.add(tie);
  oval(ball,brass,.006,.037,.012,.014,.014,.014);

  const tray=new T.Vector3(),port=new T.Vector3(),lift=new T.Vector3(),end=new T.Vector3(),reach=new T.Vector3();
  let firedAt=-Infinity,teasedAt=-Infinity,netId=0,teases=0,notified=true;
  let hovered=false,height=0,lean=0,startHeight=0,startLean=0,stage='ready';
  const startTips=Array.from({length:8},()=>new T.Vector3()),tips=startTips.map(p=>p.clone());
  let hatLift=0,startHat=0,expression=0,startExpression=0;
  let gaze=0,lastTime=0;
  function update(time:number){
    const age=time-firedAt,play=time-teasedAt;
    gaze=T.MathUtils.damp(gaze,hovered?1:0,14,Math.max(0,time-lastTime));
    lastTime=time;
    const puff=play<.82&&teases%2===1?pulse(play,0,.24,.65):0;
    const peek=play<.82&&teases%2===0?pulse(play,0,.27,.78):0;
    const settle=1-smooth(age,0,.12);
    height=startHeight*settle-.047*pulse(age,0,.12,.32)+.028*pulse(age,.18,.34,.58)+.014*puff;
    lean=startLean*settle-.21*pulse(age,.02,.15,.34)-.20*pulse(age,.27,.43,.62)+.13*pulse(age,.58,.72,.91)+.12*peek;
    expression=startExpression*settle+puff;
    face.position.y=height;face.rotation.set(0,.22*(1-gaze),lean);
    face.scale.set(1+.15*expression,1-.09*expression,1+.08*expression);
    hatLift=startHat*settle+.10*pulse(play,.20,.39,.59)*(teases%2)+.024*pulse(age,.57,.68,.87);
    hat.position.set(-.026,.324+hatLift,-.008);
    hat.rotation.z=.17+hatLift*3;
    const blink=pulse(time%3.3,2.92,3.01,3.12);
    eyes.forEach((eye,i)=>{
      eye.scale.y=(1-.85*blink)*(1-.06*expression)*(1-(i===0?.65:.12)*peek);
      pupils[i].position.set(.009*(1-gaze),.002+.007*gaze-.01*pulse(age,0,.16,.42),.018);
      cheeks[i].scale.set(.034+.013*expression,.012+.017*expression,.014+.014*expression);
    });
    group.worldToLocal(station.tray.getWorldPosition(tray));
    group.worldToLocal(station.port.getWorldPosition(port));
    lift.copy(tray).lerp(port,.52);lift.y+=.135;lift.z+=.03;
    ball.position.copy(tray).lerp(lift,smooth(age,.12,.32)).lerp(port,smooth(age,.32,.51));
    ball.position.y-=.04*smooth(age,.51,.58);
    ball.scale.setScalar(1-smooth(age,.51,.58));
    if(age>=RULES.cooldown){ball.position.copy(tray);ball.scale.setScalar(smooth(age,RULES.cooldown,.79));}
    ball.visible=ball.scale.x>.001;
    station.lid.rotation.x=-1.42*pulse(age,.10,.39,.65);
    if(!notified&&age>=RULES.cooldown){notified=true;onLoaded();}
    stage=age<.54?'loading':age<RULES.cooldown?'rebound':play<.82?(teases%2?'puff':'peek'):age<1.20?'celebrating':'ready';
    for(let i=0;i<8;i++){
      const angle=(i+.4)*Math.PI/4;
      end.set(Math.cos(angle)*(.207+.015*Math.sin(i)),.043+.014*Math.sin(time*2+i),Math.sin(angle)*.167);
      if(i<2){
        const grasp=smooth(age,0,.12)*(1-smooth(age,.54,.65));
        end.lerp(reach.copy(ball.position).add(endOffset[i]),grasp);
        if(i===1)end.lerp(reach.set(-.078,.31+hatLift,.047),pulse(age,.64,.83,1.14));
        const cover=peek>0&&i===1?peek*(.70+.30*Math.cos(play*10)):peek;
        end.lerp(reach.set(i===0?.06:-.055,.195,.155),cover);
        if(i===1&&teases%2)end.lerp(reach.set(-.073,.32+hatLift,.064),pulse(play,.28,.56,.80));
      }
      end.lerp(startTips[i],settle);tips[i].copy(end);
      arms.pose(i,height,end,.02+peek*.045);
    }
  }
  const endOffset=[new T.Vector3(.016,-.020,-.024),new T.Vector3(-.02,-.016,.03)];
  update(0);
  return {
    group,actor,arms:arms.mesh,update,setHovered(value:boolean){hovered=value;},
    tease(time:number){
      if(time-firedAt<RULES.cooldown||time-teasedAt<.82)return false;
      teasedAt=time;teases++;update(time);return true;
    },
    fire(time:number,id:number){
      update(time);startHeight=height;startLean=lean;startHat=hatLift;startExpression=expression;
      tips.forEach((p,i)=>startTips[i].copy(p));teasedAt=-Infinity;firedAt=time;netId=id;notified=false;
    },
    reset(){firedAt=teasedAt=-Infinity;netId=teases=gaze=lastTime=0;notified=true;hovered=false;update(0);},
    snapshot(){return {stage,netId,teases,ball:ball.visible&&stage==='loading'?ball.position.toArray():null,height,lean};},
  };
}
