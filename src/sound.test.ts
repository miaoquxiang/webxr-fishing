import {afterEach,describe,it,expect,vi} from 'vitest';
import {GameSound} from './sound';
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();});
function audioMock(failed:boolean|'output'=false){
  let constructors=0,resumes=0;const gains:{value:number}[]=[];
  class Context {
    state='running';destination={};currentTime=0;
    constructor(){constructors++;if(failed===true)throw Error('audio device unavailable');}
    createGain(){const gain={value:1,setTargetAtTime:vi.fn(),setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn()};gains.push(gain);return {gain,connect:vi.fn(()=>{if(failed==='output')throw Error('output connection unavailable');}),disconnect:vi.fn()};}
    createOscillator(){return {frequency:{value:0},type:'sine',connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn(),onended:null};}
    async resume(){resumes++;}
  }
  vi.stubGlobal('AudioContext',Context);return {gains,constructors:()=>constructors,resumes:()=>resumes};
}
describe('audio startup preparation',()=>{
  it('stays silent before a gesture even when browser permits a running context',async()=>{
    vi.useFakeTimers();const mock=audioMock(),errors:unknown[]=[];const sound=new GameSound(1,e=>errors.push(e));sound.prepare();sound.prepare();sound.cue('capture');vi.advanceTimersByTime(5400);
    expect(mock.constructors()).toBe(1);expect(mock.resumes()).toBe(0);expect(mock.gains[0].value).toBe(0);expect(sound.stats.notes).toBe(0);
    sound.unlock();sound.unlock();await Promise.resolve();expect(mock.resumes()).toBe(1);expect(mock.gains[0].value).toBe(.2);sound.cue('cast');expect(sound.stats.notes).toBe(2);expect(errors).toEqual([]);
  });
  it('retains the volume-off rule after a gesture',()=>{
    vi.useFakeTimers();const mock=audioMock();const sound=new GameSound(0,()=>{});sound.prepare();sound.unlock();sound.cue('capture');vi.advanceTimersByTime(5400);expect(mock.gains[0].value).toBe(0);expect(sound.stats.notes).toBe(0);
  });
  it('reports a preparation failure once and does not automatically retry',()=>{
    vi.useFakeTimers();const mock=audioMock(true),errors:unknown[]=[];const sound=new GameSound(1,e=>errors.push(String(e)));sound.prepare();sound.unlock();sound.prepare();vi.advanceTimersByTime(5400);
    expect(mock.constructors()).toBe(1);expect(errors).toEqual(['Error: audio device unavailable']);expect(sound.stats.failures).toBe(1);
    sound.setLevel(2);expect(mock.constructors()).toBe(2);expect(sound.stats.failures).toBe(2);
  });
  it('does not start ambient notes after a partial preparation failure before a gesture',()=>{
    vi.useFakeTimers();const mock=audioMock('output'),errors:unknown[]=[];const sound=new GameSound(1,e=>errors.push(String(e)));sound.prepare();sound.cue('capture');vi.advanceTimersByTime(5400);expect(mock.gains[0].value).toBe(0);expect(sound.stats.notes).toBe(0);expect(errors).toEqual(['Error: output connection unavailable']);
  });
});
