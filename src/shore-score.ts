import * as THREE from 'three';
import type {FishingGame} from './game';
import {paintPondIcon,paintPondStar,pondUI} from './pond-controls';

type Round = Pick<FishingGame,'mode'|'remaining'|'score'|'captures'|'stars'|'completed'|'challengeValue'>;

/** One painted scorecard for the projected web HUD and the world-space XR mesh. */
export class ShoreScore {
  readonly canvas = document.createElement('canvas');
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly texture: THREE.CanvasTexture;
  private last = '';
  private previousScore = 0;
  private previousStars = 0;
  private flashUntil = 0;
  private seaStars:number|null=null;
  private launched=-Infinity;
  private bright = false;

  constructor() {
    this.canvas.id = 'shore-score';
    this.canvas.width = 512;
    this.canvas.height = 144;
    this.canvas.setAttribute('role','img');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.23,.346),
      new THREE.MeshBasicMaterial({map:this.texture,transparent:true,depthWrite:false,toneMapped:false}));
  }

  update(round:Round,now:number,freeCatches:number) {
    const {score,captures,stars,mode,completed,challengeValue}=round;
    const challenge=mode!=='free';
    const seconds=challenge&&!completed?Math.ceil(round.remaining):null;
    const permanent=Math.floor(freeCatches/5);
    if(!challenge&&this.seaStars!==null&&permanent>this.seaStars)this.launched=now;
    this.seaStars=permanent;
    const flight=(now-this.launched)/680;
    if(score>this.previousScore || stars>this.previousStars)this.flashUntil=now+320;
    this.previousScore=score; this.previousStars=stars;
    const flash=now<this.flashUntil;
    const title=completed?'挑战完成':'得分';
    const summary=(completed?`挑战完成 · 成绩 ${challengeValue} · `:'')+
      `得分 ${score} · 捕获 ${captures} 条${challenge?` · ${stars} 星`:''}`+
      (seconds===null?'':` · 剩余 ${seconds} 秒`);
    const key=[summary,mode,freeCatches,challengeValue].join("|")+(flight<1?Math.floor(flight*24):"");
    if(key===this.last && flash===this.bright)return;
    this.last=key; this.bright=flash;
    this.canvas.setAttribute('aria-label',summary);
    const c=this.canvas.getContext('2d')!;
    c.clearRect(0,0,512,144);
    const fill=c.createLinearGradient(0,0,512,144);
    fill.addColorStop(0,pondUI.panel);fill.addColorStop(1,pondUI.panelShade);
    c.fillStyle=fill;c.strokeStyle=flash?pondUI.coral:pondUI.border;c.lineWidth=flash?3.5:2;
    c.beginPath();c.roundRect(3,3,506,138,22);c.fill();c.stroke();
    c.strokeStyle='#4c655e';c.lineWidth=2;c.beginPath();c.moveTo(221,22);c.lineTo(221,122);c.stroke();
    c.textBaseline='middle';c.textAlign='left';c.fillStyle=pondUI.secondary;c.font='500 24px system-ui';
    c.fillText(title,24,35);
    c.font='600 66px system-ui';c.fillStyle=pondUI.ink;c.fillText(String(score),22,92,183);
    if(challenge){
      if(seconds!==null){
        const lowTime=seconds<=10;
        const timerInk=lowTime?pondUI.warmInk:pondUI.ink;
        paintPondIcon(c,'clock',254,41,32,timerInk);
        const time=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
        c.fillStyle=timerInk;c.font='600 36px ui-monospace,monospace';c.fillText(time,276,42,92);
      }
      for(let i=0;i<3;i++)paintPondStar(c,395+i*42,41,18,i<stars);
      paintPondIcon(c,mode==='multi'?'net':mode==='giants'?'fin':'fish',255,102,35,pondUI.secondary);
      c.fillStyle=pondUI.ink;c.font='550 33px system-ui';c.fillText('× '+challengeValue,282,103,197);
    }else{
      c.textAlign='right';c.font='600 33px system-ui';c.fillStyle=pondUI.warmInk;
      c.fillText(String(permanent),483,41,171);
      const starX=483-Math.min(171,c.measureText(String(permanent)).width)-23;
      paintPondStar(c,starX,39,17,true);
      for(let i=0;i<5;i++){
        paintPondIcon(c,'fish',255+i*54,99,36,i<freeCatches%5?pondUI.warmInk:pondUI.border);
      }
      if(flight<1){
        c.fillStyle=pondUI.warmInk;c.textAlign='center';c.font='24px system-ui';
        for(let i=0;i<5;i++){
          const start=255+i*54;
          c.fillText(flight<.57?'•':'✦',start+(starX-start)*flight,99-60*flight);
        }
      }
    }
    this.texture.needsUpdate=true;
  }
}
