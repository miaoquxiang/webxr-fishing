import {describe,it,expect} from 'vitest';
import {SaveStore,SAVE_KEY,emptySave,parseSave} from './save';

describe('confirmed backup replacement',()=>{
  it('invalid imports preserve memory, durable save and error disposition',()=>{
    let durable=JSON.stringify(emptySave());const events:unknown[]=[];
    const store=new SaveStore({getItem:()=>durable,setItem:(_,value)=>{durable=value;}},(...e)=>events.push(e));
    store.data.collection.clownfish=12;store.save();const before=durable;
    for(const raw of ['{','{"version":2}',JSON.stringify({...emptySave(),collection:{clownfish:-1}})])expect(()=>store.restore(raw)).toThrow();
    expect(durable).toBe(before);expect(store.data.collection.clownfish).toBe(12);expect(store.state).toBe('saved');expect(events).toEqual([]);
  });
  it('write failure keeps live progress and explicit retry policy; valid replacement can recover',()=>{
    let durable=JSON.stringify(emptySave()),fail=false;const events:unknown[]=[];
    const store=new SaveStore({getItem:()=>durable,setItem:(key,value)=>{expect(key).toBe(SAVE_KEY);if(fail)throw Error('quota denied');durable=value;}},(...e)=>events.push(e));
    store.data.collection.clownfish=8;store.save();const before=durable;
    const next=emptySave();next.collection['blue-tang']=3;fail=true;expect(store.restore(JSON.stringify(next))).toBe(false);
    expect(store.data.collection).toEqual({clownfish:8});expect(durable).toBe(before);expect(store.state).toBe('failed');expect(events).toEqual([['failed','Error: quota denied']]);
    fail=false;expect(store.restore(JSON.stringify(next))).toBe(true);expect(store.data).toEqual(next);expect(parseSave(durable)).toEqual(next);expect(store.state).toBe('saved');
  });
  it('only explicit valid replacement overwrites a corrupt source',()=>{
    let durable='damaged original';const store=new SaveStore({getItem:()=>durable,setItem:(_,v)=>{durable=v;}},()=>{});
    expect(store.original).toBe('damaged original');expect(()=>store.restore('bad backup')).toThrow();expect(durable).toBe('damaged original');
    const next=emptySave();expect(store.restore(JSON.stringify(next))).toBe(true);expect(store.original).toBe(JSON.stringify(next));expect(store.state).toBe('saved');
  });
});
