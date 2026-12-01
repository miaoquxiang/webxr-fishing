import * as T from 'three';
import type { SpeciesId } from './game';
import type { DecorationId } from './garden';

let grain:T.DataTexture|undefined;
/** Original deterministic surface grain; shared by static mineral materials. No image downloads. */
export function surfaceGrain() {
  if(grain)return grain;
  const size=64,bytes=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const noise=Math.sin(x*127.1+y*311.7)*43758.5453;
    const value=Math.round(216+(noise-Math.floor(noise))*39),i=(y*size+x)*4;
    bytes.set([value,value,value,255],i);
  }
  grain=new T.DataTexture(bytes,size,size,T.RGBAFormat);grain.name='original_mineral_grain';
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(5,5);
  grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;
  return grain;
}

export function ceramic(color:string) {
  return new T.MeshPhysicalMaterial({color,roughness:.34,metalness:0,clearcoat:.24,clearcoatRoughness:.30});
}

const fishRoughness:Record<SpeciesId,number>={clownfish:.35,puffer:.44,manta:.32,'blue-tang':.37,'yellow-tang':.37,cardinal:.40,swordfish:.34,shark:.41};
/** Once per loaded asset, before immutable templates are cloned; preserve maps and material flags. */
export function finishAssetMaterials(root:T.Object3D,kind:'fish'|'decoration',id:SpeciesId|DecorationId,bay=false) {
  const cache=new Map<string,T.MeshStandardMaterial>();
  root.traverse(object=>{
    if(!(object instanceof T.Mesh))return;
    const hasUV=!!object.geometry.getAttribute('uv');
    const finish=(source:T.Material)=>{
      if(!(source instanceof T.MeshStandardMaterial))return source;
      const key=`${source.uuid}:${hasUV}`;
      const cached=cache.get(key);if(cached)return cached;
      const material=source.clone();
      if(source.metalness>.15)material.roughness=Math.max(.27,source.roughness);
      else if(kind==='fish')material.roughness=source.roughness<.25?source.roughness:fishRoughness[id as SpeciesId];
      else if(source.roughness>=.75) {
        material.roughness=.96;
        // Some authored scallops and wings have no UVs. Never invent UVs or attach an unusable map.
        if(hasUV){material.roughnessMap=surfaceGrain();material.bumpMap=surfaceGrain();material.bumpScale=.002;}
      } else if(id==='coral'||id==='reef')material.roughness=Math.max(.66,source.roughness);
      else if(id==='barrel'&&source.metalness===0)material.roughness=Math.max(.64,source.roughness);
      if(bay){
        if(kind==='fish'){
          // Keep authored eyes glossy and mouths matte; skin has a broad, quieter highlight.
          if(source.roughness>=.25&&source.roughness<.65&&source.metalness<=.15)material.roughness=fishRoughness[id as SpeciesId]+.06;
          if(source.roughness>=.65)material.roughness=source.roughness;
          material.envMapIntensity=source.roughness<.25?.9:.65;
        }else{
          material.envMapIntensity=.48;
          if(source.metalness>.15)material.roughness=Math.max(.38,material.roughness);
          if(id==='shell'&&source.roughness<.75)material.roughness=.40;
          if(id==='barrel'&&source.metalness<=.15){material.roughness=.82;if(hasUV){material.roughnessMap=surfaceGrain();material.bumpMap=surfaceGrain();material.bumpScale=.0008;}}
        }
      }
      material.userData={...source.userData,finishVersion:bay?5:4,kind,id};cache.set(key,material);return material;
    };
    object.material=Array.isArray(object.material)?object.material.map(finish):finish(object.material);
  });
}
