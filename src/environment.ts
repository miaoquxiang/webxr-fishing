import { publicAssetUrl } from './art-assets';
import * as T from 'three';

/** The exact RoomEnvironment RGBA16F CubeUV result, baked with the pinned Three version. */
export async function loadEnvironment() {
  const started=performance.now(),response=await fetch(publicAssetUrl('/environment/room.pmrem'));
  if(!response.ok)throw new Error(`environment asset: expected HTTP 200, actual ${response.status}`);
  if(!response.body)throw new Error('environment asset: expected response body, actual null');
  const buffer=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(buffer.byteLength!==768*1024*4*2)throw new Error(`environment asset: expected 6291456 decoded bytes, actual ${buffer.byteLength}`);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');
  const expected='0312b431007b01cdff5888325312aaddb923f620b7376aed018160dde7d59a8a';
  if(digest!==expected)throw new Error(`environment asset: expected SHA-256 ${expected}, actual ${digest}`);
  const pixels=new Uint16Array(buffer.byteLength/2),view=new DataView(buffer);for(let i=0;i<pixels.length;i++)pixels[i]=view.getUint16(i*2,true);
  const texture=new T.DataTexture(pixels,768,1024,T.RGBAFormat,T.HalfFloatType);texture.mapping=T.CubeUVReflectionMapping;texture.colorSpace=T.LinearSRGBColorSpace;texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
  return {texture,elapsedMs:performance.now()-started,decodedBytes:buffer.byteLength,sha256:digest};
}
