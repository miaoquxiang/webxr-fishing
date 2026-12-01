interface Resources {geometries:number;textures:number}
interface Observation extends Resources {frame:number;at:number}
/** Retains every-frame high-water marks separately from cumulative frame timing. */
export class ResourceWindow {
  private lifetime:{geometries:Observation;textures:Observation}|null=null;
  private state:null|{label:string;baseline:Observation;last:Observation;peak:{geometries:Observation;textures:Observation};frames:number}=null;
  begin(label:string,resources:Resources,frame:number,at:number){
    if(this.state)throw new Error(`resource window already started: ${this.state.label}`);
    const observation={...resources,frame,at};
    this.state={label,baseline:observation,last:observation,peak:{geometries:observation,textures:observation},frames:0};
    return this.snapshot();
  }
  record(resources:Resources,frame:number,at:number){
    const observation={geometries:resources.geometries,textures:resources.textures,frame,at};
    if(!this.lifetime)this.lifetime={geometries:observation,textures:observation};
    for(const key of ['geometries','textures'] as const)if(observation[key]>this.lifetime[key][key])this.lifetime[key]=observation;
    if(!this.state)return;
    this.state.last=observation;this.state.frames++;
    for(const key of ['geometries','textures'] as const)if(observation[key]>this.state.peak[key][key])this.state.peak[key]=observation;
  }
  snapshot(){return this.state?structuredClone(this.state):null;}
  lifetimeSnapshot(){return this.lifetime?structuredClone(this.lifetime):null;}
}
