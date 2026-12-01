import * as T from 'three';
import {compileShadowPrograms} from './shadow-preparation';

type Reporter=(type:string,state:unknown,error?:boolean)=>void;
export interface ProgramPreparation {state:'idle'|'compiling'|'ready'|'unsupported'|'failed'|'context-lost';started:number;elapsedMs:number;submissionMs:number;reflectionMs:number;parallel:boolean;programs:number;polls:number;}

/** Submit once, then poll the standard nonblocking completion query. Keep normal shader diagnostics.
 * A context loss ends only this wait; the application's existing render/session policy continues.
 */
export async function preparePrograms(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,templates:T.Object3D[],state:ProgramPreparation,report:Reporter,shadows?:T.Object3D) {
  const gl=renderer.getContext(),started=performance.now();
  Object.assign(state,{state:'compiling',started,elapsedMs:0,submissionMs:0,reflectionMs:0,programs:0,polls:0});
  const finish=(result:ProgramPreparation['state'])=>{state.state=result;state.elapsedMs=performance.now()-started;report('renderer.programs.prepared',{...state});};
  try {
    const extension=gl.getExtension('KHR_parallel_shader_compile');state.parallel=extension!==null;
    report('renderer.programs.preparing',{started,parallel:state.parallel,shaderErrorChecks:renderer.debug.checkShaderErrors});
    if(gl.isContextLost()){finish('context-lost');return;}
    renderer.compile(scene,camera);
    for(const template of templates)renderer.compile(template,camera,scene);
    if(shadows)compileShadowPrograms(renderer,scene,camera,shadows);
    state.submissionMs=performance.now()-started;
    const programs=(renderer.info.programs??[]).map(p=>({id:p.id,handle:p.program as WebGLProgram,reflect:()=>{p.getUniforms();p.getAttributes();}}));state.programs=programs.length;
    if(!extension){finish('unsupported');return;}
    await new Promise<void>(resolve=>{
      let lastNotice=started;
      const poll=()=>{
        try {
          state.polls++;
          if(gl.isContextLost()){finish('context-lost');resolve();return;}
          const pending=programs.filter(p=>!gl.getProgramParameter(p.handle,extension.COMPLETION_STATUS_KHR)).length;
          if(!pending){
            const failed=programs.filter(p=>gl.getProgramParameter(p.handle,gl.LINK_STATUS)!==true).map(p=>p.id);
            if(failed.length)report('renderer.programs.link.failed',{expected:'linked programs',actual:failed,...state},true);
            if(!failed.length){const reflectionStarted=performance.now();for(const program of programs)program.reflect();state.reflectionMs=performance.now()-reflectionStarted;}
            finish(failed.length?'failed':'ready');resolve();return;
          }
          const now=performance.now();state.elapsedMs=now-started;
          if(now-lastNotice>=1000){report('renderer.programs.waiting',{...state,pending});lastNotice=now;}
          setTimeout(poll,10);
        } catch(error){report('renderer.programs.prepare.failed',{error:String(error),...state},true);finish('failed');resolve();}
      };
      poll();
    });
  } catch(error){report('renderer.programs.prepare.failed',{error:String(error),...state},true);finish('failed');}
}
