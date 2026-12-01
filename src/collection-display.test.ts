import {describe,it,expect} from 'vitest';
import * as T from 'three';
import {SPECIES,type SpeciesId} from './game';
import {BAY} from './bay-config';
import {GARDEN_SLOTS} from './garden';
import {nextSpecimen,collectionPosition} from './collection-display';
import {SpecimenView} from './specimen-view';
describe('collection presentation',()=>{
  it('cycles all species in either direction without changing collection data',()=>{
    expect(nextSpecimen('clownfish',-1)).toBe('manta');expect(nextSpecimen('manta',1)).toBe('clownfish');
    let id:SpeciesId=SPECIES[0].id;const seen=new Set<string>();for(let i=0;i<8;i++){seen.add(id);id=nextSpecimen(id,1);}expect(seen.size).toBe(8);expect(id).toBe('clownfish');
  });
  it('keeps eight swimming silhouettes apart and clear of all decoration slots',()=>{
    for(let t=0;t<360;t+=.5){const positions=SPECIES.map(s=>collectionPosition(s.id,t));
      SPECIES.forEach((s,i)=>{const p=positions[i],radius=s.size*.85/2;expect(Math.abs(p.x)+radius).toBeLessThan(BAY.water.x);expect(Math.abs(p.z)+radius).toBeLessThan(BAY.water.z);
        for(let j=0;j<i;j++)expect(Math.hypot(p.x-positions[j].x,p.z-positions[j].z)).toBeGreaterThan(radius+SPECIES[j].size*.85/2+.02);
        for(const slot of GARDEN_SLOTS)expect(Math.hypot(p.x-slot.x,p.z-slot.z)).toBeGreaterThan(radius+.18+.02);
        const q=collectionPosition(s.id,t+.01);expect(Math.hypot(q.x-p.x,q.z-p.z)).toBeGreaterThan(.00002);
      });
    }
  });
  it('provides eight discrete inspection angles and never substitutes an unavailable model',()=>{
    const parent=new T.Group();parent.position.set(1,-.4,-3);parent.rotation.x=.4;parent.updateMatrixWorld(true);
    const view=new SpecimenView(parent),template=new T.Group();template.add(new T.Mesh(new T.BoxGeometry(.22,.1,.22),new T.MeshBasicMaterial()));for(const name of ['tail','fin_left','fin_right']){const joint=new T.Group();joint.name=name;template.add(joint);}view.register('clownfish',template,new T.AnimationClip('Swimming_Normal',1,[]));expect(view.select('clownfish')).toBe(true);view.group.visible=true;view.update(.1);
    const start=view.snapshot();expect(start.loaded).toBe(1);for(let i=0;i<8;i++)view.turn();view.update(.1);expect(view.snapshot().angle).toBe(0);expect(view.snapshot().position).toEqual(start.position);expect(view.select('manta')).toBe(false);
    expect(view.snapshot().displayed).toEqual([]);
    const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();view.group.traverse(n=>{if(n instanceof T.Mesh){geometries.add(n.geometry);for(const m of Array.isArray(n.material)?n.material:[n.material])materials.add(m);}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
  });
});
