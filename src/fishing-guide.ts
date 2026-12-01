import * as T from 'three';
import {paintPondIcon,pondUI} from './pond-controls';

/** The web guide and the world-space guide share one silent illustrated sequence. */
export class FishingGuide {
  readonly canvas=document.createElement('canvas');
  readonly texture:T.CanvasTexture;
  private elapsed=0;
  private frame=-1;
  constructor(){
    this.canvas.width=640;this.canvas.height=300;this.canvas.className='fishing-guide';
    this.canvas.setAttribute('role','img');this.canvas.setAttribute('aria-label','瞄准鱼群前方，发网，捕获。大鱼需要多次命中。');
    this.texture=new T.CanvasTexture(this.canvas);this.texture.colorSpace=T.SRGBColorSpace;
  }
  replay(){this.elapsed=0;this.frame=-1;}
  update(dt:number){
    this.elapsed=Math.min(7,this.elapsed+dt);
    const frame=Math.floor(this.elapsed*20);if(frame===this.frame)return;this.frame=frame;
    const c=this.canvas.getContext('2d')!,t=this.elapsed%3.51,big=this.elapsed>=3.51;
    c.clearRect(0,0,640,300);
    const g=c.createLinearGradient(0,0,640,300);
    g.addColorStop(0,pondUI.control);g.addColorStop(1,pondUI.panelShade);
    c.fillStyle=g;c.strokeStyle=pondUI.border;c.lineWidth=2;
    c.beginPath();c.roundRect(2,2,636,296,27);c.fill();c.stroke();
    const x=100+Math.min(t,2.25)*140;
    c.textAlign='center';c.textBaseline='middle';c.save();c.translate(x,150);c.scale(-1,1);
    c.font=(big?'112':'84')+'px "Segoe UI Emoji"';if(big||t<2.5)c.fillText(big?'🦈':'🐠',0,0);c.restore();
    if(big){for(let i=0;i<3;i++){c.fillStyle=i<(t<2.25?3:2)?pondUI.coral:pondUI.border;c.beginPath();c.arc(x-25+i*25,78,8,0,Math.PI*2);c.fill();}}
    c.strokeStyle=pondUI.warmInk;c.lineWidth=4;
    c.beginPath();c.ellipse(415,174,48,16,0,0,Math.PI*2);c.stroke();
    if(t>1.0&&t<2.6){const q=Math.min(1,(t-1)/1.25),nx=240+175*q,ny=248-88*q-85*Math.sin(Math.PI*q),r=14+38*q;
      c.save();c.translate(nx,ny);c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();c.clip();
      for(let i=-100;i<101;i+=16){c.beginPath();c.moveTo(i-50,-60);c.lineTo(i+50,60);c.moveTo(i+50,-60);c.lineTo(i-50,60);c.stroke();}c.restore();
    }
    paintPondIcon(c,'point',t<1?300+t*105:413,216,50,pondUI.ink);
    if(!big&&t>2.25){c.font='48px system-ui';c.fillStyle=pondUI.coral;c.fillText('✦',420+(t-2.25)*60,110-(t-2.25)*43);}
    this.texture.needsUpdate=true;
  }
}
