/** Bake the existing RoomEnvironment PMREM once; preserve RGBA16F samples without quantization. */
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
const root=resolve('.'),output='public/environment';await mkdir(output,{recursive:true});
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>');return;}
  const path=resolve(root,'.'+pathname);if(!pathname.startsWith('/node_modules/three/')||!path.startsWith(resolve(root,'node_modules/three')+sep)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type','text/javascript');res.end(await readFile(path));
}catch(e){res.writeHead(500);res.end(String(e));}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
try{
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const data=await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js'),{RoomEnvironment}=await import('/node_modules/three/examples/jsm/environments/RoomEnvironment.js');
    const renderer=new T.WebGLRenderer(),generator=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),target=generator.fromScene(room,.04),gl=renderer.getContext();
    const pixels=new Uint16Array(target.width*target.height*4);renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);const readError=gl.getError();
    const texture=new T.DataTexture(pixels,target.width,target.height,T.RGBAFormat,T.HalfFloatType);texture.mapping=T.CubeUVReflectionMapping;texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,2,.1,20);camera.position.set(0,0,5);scene.background=new T.Color('#102b40');
    for(let i=0;i<6;i++){const mesh=new T.Mesh(new T.SphereGeometry(.32,32,24),new T.MeshStandardMaterial({color:i<3?'#e5ba68':'#38a4a2',metalness:i<3?1:0,roughness:[.12,.5,.95][i%3]}));mesh.position.set((i%3-1)*.9,i<3?.45:-.45,0);scene.add(mesh);}
    const comparison=new T.WebGLRenderTarget(512,256);renderer.setRenderTarget(comparison);
    const render=environment=>{scene.environment=environment;renderer.render(scene,camera);const bytes=new Uint8Array(512*256*4);renderer.readRenderTargetPixels(comparison,0,0,512,256,bytes);return bytes;};
    const original=render(target.texture),baked=render(texture);let maxDifference=0,differentBytes=0;for(let i=0;i<original.length;i++){const d=Math.abs(original[i]-baked[i]);maxDifference=Math.max(maxDifference,d);if(d)differentBytes++;}
    let nonfinite=0,nonzero=0;for(let i=0;i<pixels.length;i++){if(!Number.isFinite(T.DataUtils.fromHalfFloat(pixels[i])))nonfinite++;if(pixels[i])nonzero++;}
    const bytes=new Uint8Array(pixels.buffer);let raw='';for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));
    const result={width:target.width,height:target.height,type:target.texture.type,format:target.texture.format,mapping:target.texture.mapping,colorSpace:target.texture.colorSpace,readError,nonfinite,nonzero,maxDifference,differentBytes,binary:btoa(raw)};
    room.dispose();generator.dispose();target.dispose();texture.dispose();comparison.dispose();renderer.dispose();return result;
  });
  assert.deepEqual(errors,[]);assert.equal(data.readError,0);assert.equal(data.nonfinite,0);assert.ok(data.nonzero>0);assert.equal(data.maxDifference,0,'baked upload must reproduce the original environment on metal and rough surfaces');
  const binary=Buffer.from(data.binary,'base64');delete data.binary;const compressed=gzipSync(binary,{level:9});await writeFile(`${output}/room.pmrem`,compressed);
  data.sha256=createHash('sha256').update(binary).digest('hex');data.bytes=binary.length;data.browser=browser.version();data.generator='Three.js 0.184.0 RoomEnvironment, PMREM fromScene sigma=.04 size=256; project precision patch';
  data.file='room.pmrem';data.encoding='gzip compressed little-endian RGBA16F';data.compressedBytes=compressed.length;data.compressedSha256=createHash('sha256').update(compressed).digest('hex');
  data.sources={};for(const path of ['node_modules/three/examples/jsm/environments/RoomEnvironment.js','node_modules/three/src/extras/PMREMGenerator.js'])data.sources[path]=createHash('sha256').update(await readFile(path)).digest('hex');
  await writeFile(`${output}/manifest.json`,JSON.stringify(data,null,2));console.log(JSON.stringify(data));
}finally{await browser.close();await new Promise(r=>server.close(r));}
