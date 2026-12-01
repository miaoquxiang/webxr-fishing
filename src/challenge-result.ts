import * as THREE from 'three';
import {CHALLENGES,type FishingGame} from './game';
import {paintPondIcon,paintPondStar,pondUI,type PondIcon} from './pond-controls';
import {ScenePanel} from './scene-ui';

export const CHALLENGE_RESULT_WIDTH=2.40;
export const CHALLENGE_RESULT_BOTTOM=.15;

const goalLabels={quantity:'捕获',multi:'单网最多',giants:'捕获大鱼'} as const;
type ResultAction='retry'|'garden';
type FinishedRound=Pick<FishingGame,'mode'|'score'|'captures'|'challengeValue'|'stars'>;

export class ChallengeResult {
  readonly panel:ScenePanel;
  readonly element=document.createElement('section');
  readonly canvas=document.createElement('canvas');
  private readonly texture:THREE.CanvasTexture;
  private readonly rows:Record<ResultAction,number>;
  private startedAt:number|null=null;
  private litStars=-1;

  constructor(shore:THREE.Group,app:HTMLElement,actions:Record<ResultAction,()=>void>){
    this.panel=new ScenePanel(shore,'lagoon');
    this.panel.group.position.set(0,0,0);
    this.rows={
      retry:this.panel.add('再玩一局',actions.retry,{x:0,y:0,icon:'rotate'}),
      garden:this.panel.add('去鱼池',actions.garden,{x:0,y:0,icon:'pond'}),
    };
    this.panel.positionRow(this.rows.retry,-.564,.276,1.06,.18);
    this.panel.positionRow(this.rows.garden,.564,.276,1.06,.18);
    this.panel.markCurrentChoice(this.rows.retry);
    this.panel.layoutMenuSurface(CHALLENGE_RESULT_WIDTH,.92,CHALLENGE_RESULT_BOTTOM,[],.42,62);

    this.canvas.width=1024;
    this.canvas.height=210;
    this.canvas.setAttribute('role','img');
    this.texture=new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace=THREE.SRGBColorSpace;
    const summary=new THREE.Mesh(new THREE.PlaneGeometry(2.32,.476),
      new THREE.MeshBasicMaterial({map:this.texture,transparent:true,depthWrite:false,toneMapped:false}));
    summary.position.set(0,.673,.001);
    this.panel.group.add(summary);

    this.element.id='challenge-result';
    this.element.setAttribute('aria-label','挑战结算');
    const controls=document.createElement('div');
    controls.className='challenge-result-actions';
    controls.append(
      this.button('再玩一局','rotate',actions.retry,true),
      this.button('去鱼池','pond',actions.garden),
    );
    this.element.append(this.canvas,controls);
    app.append(this.element);
    this.setVisible(false,false);
  }

  private button(label:string,icon:PondIcon,action:()=>void,primary=false){
    const button=document.createElement('button');
    button.type='button';
    if(primary)button.className='challenge-result-retry';
    const mark=document.createElement('canvas');
    mark.width=mark.height=48;
    mark.setAttribute('aria-hidden','true');
    paintPondIcon(mark.getContext('2d')!,icon,24,24,43,primary?pondUI.warmInk:pondUI.secondary);
    button.append(mark,label);
    button.addEventListener('click',action);
    return button;
  }

  setVisible(visible:boolean,inXR:boolean){
    this.panel.group.visible=visible&&inXR;
    this.element.hidden=!visible||inXR;
  }

  actionCenter(action:ResultAction){return this.panel.rowCenter(this.rows[action]);}

  reset(){
    this.startedAt=null;
    this.litStars=-1;
  }

  update(round:FinishedRound,now:number){
    const challenge=CHALLENGES.find(item=>item.id===round.mode);
    if(!challenge)return;
    const {score,captures,challengeValue,stars}=round;
    const label=goalLabels[challenge.id];
    if(this.startedAt===null){
      this.startedAt=now;
      const total=challenge.id==='quantity'?'':` · 共捕获 ${captures} 条`;
      this.canvas.setAttribute('aria-label',
        `${challenge.name} · 挑战完成 · 得分 ${score} · ${label} ${challengeValue} 条${total} · ${stars} 星`);
    }
    const lit=Math.min(stars,Math.floor((now-this.startedAt)/190));
    if(lit===this.litStars)return;
    this.litStars=lit;

    const c=this.canvas.getContext('2d')!;
    c.clearRect(0,0,this.canvas.width,this.canvas.height);
    c.textBaseline='middle';
    c.textAlign='left';
    c.fillStyle=pondUI.ink;
    c.font='600 42px system-ui';
    c.fillText(challenge.name+' · 挑战完成',25,35,920);
    c.strokeStyle=pondUI.border;
    c.lineWidth=1.4;
    c.beginPath();
    c.moveTo(26,67);c.lineTo(998,67);
    c.moveTo(249,91);c.lineTo(249,182);
    c.moveTo(533,91);c.lineTo(533,182);
    c.stroke();

    c.fillStyle=pondUI.secondary;
    c.font='500 36px system-ui';
    c.fillText('得分',25,104);
    c.fillText(label,280,104);
    c.font='600 65px system-ui';
    c.fillStyle=pondUI.ink;
    c.fillText(String(score),25,162,202);
    c.fillText(String(challengeValue),280,162,173);
    const numberWidth=Math.min(173,c.measureText(String(challengeValue)).width);
    c.font='500 33px system-ui';
    c.fillStyle=pondUI.secondary;
    c.fillText('条',290+numberWidth,171);

    for(let i=0;i<3;i++)paintPondStar(c,649+i*118,117,31,i<lit);
    const next=challenge.targets.find(target=>target>challengeValue);
    c.textAlign='center';
    c.font='500 36px system-ui';
    c.fillStyle=next===undefined?pondUI.warmInk:pondUI.secondary;
    c.fillText(next===undefined?'三星达成':`下一星还差 ${next-challengeValue} 条`,767,178,450);
    this.texture.needsUpdate=true;
  }
}
