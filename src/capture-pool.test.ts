import * as T from 'three';
import {describe,it,expect,vi} from 'vitest';
import {CatchFeedback} from './catch-feedback';
import {FishingGame,fishPosition,type GameEvent} from './game';
import {staticCaptureTemplate} from './static-capture-template';
function fixture(){
  const root=new T.Group(),geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(Array(12).fill(0),4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));const skin=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial()),bone=new T.Bone();skin.add(bone);root.add(skin);skin.bind(new T.Skeleton([bone]));return {source:skin,template:staticCaptureTemplate(root)};
}
function capture(){const game=new FishingGame();game.fish=[{id:900,species:'shark',hp:1,lane:1,phase:0,bornAt:0,capturedAt:null}];game.cast(fishPosition(game.fish[0],.6),'pool-test');game.advance(.6);return game.drainEvents().find(e=>e.type==='fish.captured') as Extract<GameEvent,{type:'fish.captured'}>;}
describe('capture instance resource pool',()=>{
  it('reuses prepared GPU texture identity across capture cleanup and resets transforms',()=>{
    const {source,template}=fixture(),issues:unknown[]=[],feedback=new CatchFeedback(new T.Group(),e=>issues.push(e)),prepared:T.Texture[]=[];feedback.prepare(template,1,t=>prepared.push(t),'shark');expect(new Set(prepared).size).toBe(3);const disposals=prepared.map(t=>vi.spyOn(t,'dispose')),geometryDispose=vi.spyOn(source.geometry,'dispose');let identity:T.Texture|undefined;
    for(let i=0;i<8;i++){const event={...capture(),at:i*2,fishId:i};feedback.capture(event,template);let skin:T.SkinnedMesh|undefined;feedback.group.traverse(o=>{if(o instanceof T.SkinnedMesh)skin=o;});identity??=skin!.skeleton.boneTexture!;expect(skin!.skeleton.boneTexture).toBe(identity);expect(feedback.snapshot()[0].ghostScale).toBe(1);feedback.update(event.at+.4,true);feedback.clear();}
    expect(feedback.poolSnapshot()[0]).toMatchObject({capacity:3,created:3,free:3,active:0,misses:0});expect(issues).toEqual([]);for(const dispose of disposals)expect(dispose).not.toHaveBeenCalled();expect(geometryDispose).not.toHaveBeenCalled();expect(source.skeleton.boneTexture).toBeNull();
  });
  it('keeps skeletons independent for overlapping effects and visibly reports a capacity violation',()=>{
    const {template}=fixture(),issues:unknown[]=[],feedback=new CatchFeedback(new T.Group(),e=>issues.push(e));feedback.prepare(template,1,()=>{},'shark');for(let i=0;i<4;i++)feedback.capture({...capture(),at:i*.01,fishId:i},template);
    const skeletons=new Set<T.Skeleton>();feedback.group.traverse(o=>{if(o instanceof T.SkinnedMesh)skeletons.add(o.skeleton);});expect(skeletons.size).toBe(4);expect(feedback.snapshot()).toHaveLength(4);expect(issues).toHaveLength(1);expect(feedback.poolSnapshot()[0]).toMatchObject({capacity:3,created:4,active:4,misses:1});feedback.clear();expect(feedback.poolSnapshot()[0]).toMatchObject({active:0,free:4,misses:1});
  });
  it('cleans only newly-owned textures when preparation fails and never publishes a partial pool',()=>{
    const {source,template}=fixture(),feedback=new CatchFeedback(new T.Group()),created:T.Texture[]=[],disposed:T.Texture[]=[];const sourceDispose=vi.spyOn(source.skeleton,'dispose');
    expect(()=>feedback.prepare(template,1,t=>{created.push(t);t.addEventListener('dispose',()=>disposed.push(t));if(created.length===2)throw Error('upload failed');},'shark')).toThrow('upload failed');expect(disposed).toEqual(created);expect(feedback.poolSnapshot()).toEqual([]);expect(sourceDispose).not.toHaveBeenCalled();
  });
});
