import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {contained} from './ai-media.mjs';
import {digest,GateError} from './harness.mjs';
import {installedFile,runLocal} from './local-engine.mjs';

const blenderScript=fileURLToPath(new URL('../scripts/blender-scene.py',import.meta.url));
const block=(code,message)=>new GateError(code,message,{blocked:true});
const registry={
  blender:{extension:/\.blend$/i,requirements:['Blender executable']},
  remotion:{extension:/\.[cm]?[jt]sx?$/i,requirements:['Remotion CLI 4.0.424 or newer','installed Chromium-compatible browser']},
  manim:{extension:/\.py$/i,requirements:['Manim Community executable with Cairo']}
};
export const externalRenderers=Object.entries(registry).map(([id,{requirements}])=>({id,status:'IMPLEMENTED',
  requires:requirements.join('; '),verification:'engine-output-unverified'}));

async function rendererRuntime(id,env) {
  if(id==='blender') return {executable:await installedFile(env.AVF_BLENDER_BIN||'blender',{executable:true,env})};
  if(id==='manim') return {executable:await installedFile(env.AVF_MANIM_BIN||'manim',{executable:true,env})};
  const [cli,browser]=await Promise.all([installedFile(env.AVF_REMOTION_CLI),
    installedFile(env.AVF_REMOTION_BROWSER,{executable:true,env})]);
  return {cli:cli&&/\.(?:[cm]?js)$/i.test(cli.file)?cli:null,browser};
}

export async function prepareExternalRenderer(dir,spec,env=process.env) {
  if(!spec||!Object.hasOwn(registry,spec.id)) throw block('RENDERER_CONFIG','Expected blender, remotion or manim.');
  const {id,entry,credit,license,assets=[],revision=''}=spec;
  if(typeof spec.file!=='string'||!registry[id].extension.test(spec.file)||
    [credit,license].some(value=>typeof value!=='string'||!value.trim()||value.length>300)||
    typeof revision!=='string'||revision.length>100||!Array.isArray(assets)||assets.length>100||new Set(assets).size!==assets.length||
    (id==='blender'?entry!==undefined:typeof entry!=='string'||!(id==='manim'?/^[A-Za-z_][\w]{0,95}$/:/^[A-Za-z0-9][\w-]{0,95}$/).test(entry)))
    throw block('RENDERER_CONFIG','Check renderer source type, entry, credit, license, revision and assets.');
  const files=[];
  for(const name of [spec.file,...assets]) {
    const file=await contained(dir,name);
    if((await fs.stat(file)).size>512*1024*1024) throw block('RENDERER_SOURCE_SIZE','Renderer input exceeds 512 MiB.');
    files.push({name,file,sha256:await digest(file)});
  }
  const runtime=await rendererRuntime(id,env);
  return {id,entry,credit,license,files,runtime,revision,dir:path.resolve(dir),
    missing:Object.keys(runtime).filter(key=>!runtime[key])};
}

export function externalFingerprint(plan) {
  return ['external-v1',plan.id,plan.entry,plan.credit,plan.license,plan.revision,
    plan.files.map(({name,sha256})=>[name,sha256]),plan.runtime];
}

export function externalDiagnostics(plan,allowExternalRenderers=false) {
  return {id:plan.id,status:plan.missing.length?'RUNTIME_MISSING':'FILES_FOUND',missing:plan.missing,
    authorization:allowExternalRenderers?'AUTHORIZED':'REQUIRES_OPT_IN',
    sourceSha256:plan.files[0].sha256,assets:plan.files.length-1,renderVerified:false};
}

export function assertExternalReady(plan,allowed) {
  if(!allowed) throw block('RENDERER_NOT_AUTHORIZED','Use --allow-external-renderers for trusted local authoring files.');
  if(plan.missing.length) throw block('RENDERER_RUNTIME_MISSING',plan.id+' requires '+plan.missing.join(', ')+'.');
}

export function externalCommand(plan,stage,{width,height,fps,frames,threads}) {
  const source=plan.files[0].file;
  const {executable,cli,browser}=plan.runtime;
  const output=path.join(stage,'avf-scene.mp4');
  const command={id:plan.id,cwd:plan.dir};
  if(plan.id==='blender') return {...command,file:executable.file,args:['--background','--factory-startup',
    '--disable-autoexec',source,'--threads',String(threads),'--python-exit-code','1','--python',blenderScript,'--',
    stage,String(width),String(height),String(fps),String(frames)]};
  if(plan.id==='remotion') return {...command,file:process.execPath,args:[cli.file,'render',source,plan.entry,output,
    '--codec=h264','--muted','--width='+width,'--height='+height,'--fps='+fps,'--duration='+frames,
    '--concurrency='+threads,'--browser-executable='+browser.file,'--bundle-cache=false']};
  return {...command,file:executable.file,args:['render','--renderer','cairo','--format','mp4','--disable_caching','--silent',
    '--media_dir',stage,'--output_file','avf-scene','--resolution',width+','+height,'--fps',String(fps),source,plan.entry]};
}

async function manimOutput(dir,depth=0) {
  const files=[];
  if(depth>8) return files;
  for(const item of await fs.readdir(dir,{withFileTypes:true})) {
    const file=path.join(dir,item.name);
    if(item.isFile()&&item.name==='avf-scene.mp4') files.push(file);
    if(item.isDirectory()&&item.name!=='partial_movie_files') files.push(...await manimOutput(file,depth+1));
  }
  return files;
}

export async function renderExternal(plan,stage,dimensions,{allowed,signal,run=runLocal}={}) {
  assertExternalReady(plan,allowed);
  for(const input of plan.files) {
    if(await digest(await contained(plan.dir,input.name))!==input.sha256)
      throw block('RENDERER_INPUT_CHANGED','Renderer input changed after planning. Retry from the current project state.');
  }
  await run(externalCommand(plan,stage,dimensions),{signal});
  if(plan.id==='blender') {
    const files=(await fs.readdir(stage,{withFileTypes:true})).filter(item=>item.isFile()&&/^frame-\d{6}\.png$/.test(item.name))
      .map(item=>item.name).sort();
    if(!files.length||files.length>dimensions.frames||files.some((name,index)=>name!=='frame-'+String(index).padStart(6,'0')+'.png'))
      throw new GateError('RENDERER_OUTPUT','Blender did not write a contiguous frame sequence.');
    return {sequence:path.join(stage,'frame-%06d.png')};
  }
  const outputs=plan.id==='manim'?await manimOutput(stage):[path.join(stage,'avf-scene.mp4')];
  if(outputs.length!==1) throw new GateError('RENDERER_OUTPUT','Expected exactly one renderer MP4.');
  const file=await contained(stage,path.relative(stage,outputs[0]));
  const header=Buffer.alloc(8), handle=await fs.open(file,'r');
  try {await handle.read(header,0,8,0);} finally {await handle.close();}
  if(header.toString('ascii',4)!=='ftyp') throw new GateError('RENDERER_OUTPUT','Renderer did not write an MP4 container.');
  return {file};
}
