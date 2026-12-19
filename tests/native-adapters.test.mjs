import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {dryRunProviders,render} from '../core/pipeline.mjs';
import {externalCommand,externalFingerprint,prepareExternalRenderer,renderExternal} from '../core/external-renderers.mjs';
import {alignmentDiagnostics,alignmentFingerprint,mfaCommand,mfaVisemes,prepareThaiAlignment} from '../core/thai-alignment.mjs';
import {mouthAt} from '../core/lip-sync.mjs';
import {mediaPlan} from '../core/ai-media.mjs';
import {checkProviderInput} from '../core/media-jobs.mjs';

async function workspace(fn) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'avf-native-'));
  try {return await fn(dir);}
  finally {await fs.rm(dir,{recursive:true,force:true});}
}

const license={credit:'Operator',license:'Owned by operator'};
const dimensions={width:360,height:640,fps:30,frames:47,threads:2};

test('native renderer config produces platform-safe command arguments without executing any engine',()=>workspace(async dir=>{
  const options={AVF_BLENDER_BIN:process.execPath,AVF_MANIM_BIN:process.execPath,AVF_REMOTION_BROWSER:process.execPath,
    AVF_REMOTION_CLI:path.join(dir,'local cli.cjs')};
  for(const file of ['local cli.cjs','intro space.blend','intro space.tsx','intro space.py','declared dependency.txt'])
    await fs.writeFile(path.join(dir,file),'non-media fixture');
  const inputs=[{id:'blender',file:'intro space.blend'},{id:'remotion',file:'intro space.tsx',entry:'Intro-Scene'},
    {id:'manim',file:'intro space.py',entry:'Intro_Scene'}];
  const stage=path.join(dir,'staging space');
  const plans=await Promise.all(inputs.map(spec=>prepareExternalRenderer(dir,{...spec,...license,assets:['declared dependency.txt']},options)));
  assert.ok(plans.every(plan=>!plan.missing.length));
  const [blender,remotion,manim]=plans.map(plan=>externalCommand(plan,stage,dimensions));
  assert.ok(blender.args.indexOf('--disable-autoexec')<blender.args.indexOf(path.join(dir,inputs[0].file)));
  assert.deepEqual(blender.args.slice(-5),[stage,'360','640','30','47']);
  assert.deepEqual(remotion.args.slice(0,5),[options.AVF_REMOTION_CLI,'render',path.join(dir,inputs[1].file),
    'Intro-Scene',path.join(stage,'avf-scene.mp4')]);
  assert.ok(remotion.args.includes('--duration=47')&&remotion.args.includes('--muted'));
  assert.deepEqual(manim.args.slice(-6),['--resolution','360,640','--fps','30',path.join(dir,inputs[2].file),'Intro_Scene']);
  assert.ok([blender,remotion,manim].every(command=>command.cwd===dir));
  const old=externalFingerprint(plans[2]);
  await fs.writeFile(path.join(dir,'declared dependency.txt'),'revised');
  const changed=await prepareExternalRenderer(dir,{...inputs[2],...license,assets:['declared dependency.txt']},options);
  assert.notDeepEqual(externalFingerprint(changed),old);
  let dispatched=0;
  await assert.rejects(renderExternal(plans[2],stage,dimensions,{allowed:true,run:async()=>{dispatched++;}}),/input changed/);
  assert.equal(dispatched,0);
  await fs.mkdir(stage);
  await assert.rejects(renderExternal(changed,stage,dimensions,{allowed:true,run:async()=>{dispatched++;}}),/one renderer MP4/);
  assert.equal(dispatched,1);
  assert.deepEqual(await fs.readdir(stage),[]);
  await assert.rejects(prepareExternalRenderer(dir,{...inputs[2],...license,assets:['../absent.txt']},options));
}));

test('Harness exposes renderer readiness, gates external execution, and invalidates only edited scene fingerprints',async t=>workspace(async dir=>{
  const stored=process.env.AVF_MANIM_BIN;
  t.after(()=>{if(stored===undefined) delete process.env.AVF_MANIM_BIN; else process.env.AVF_MANIM_BIN=stored;});
  process.env.AVF_MANIM_BIN=process.execPath;
  const project={schema:1,topic:'source fixtures',config:{width:360,height:640,fps:15,provider:'edge'},sources:[],
    scenes:['a','b'].map(id=>({id,label:id,text:'test',visual:'motion',renderer:{id:'manim',file:id+'.py',entry:'Demo',...license}}))};
  for(const scene of project.scenes) await fs.writeFile(path.join(dir,scene.renderer.file),'# source fixture');
  await fs.writeFile(path.join(dir,'project.json'),JSON.stringify(project));
  const diagnostics=await dryRunProviders(dir,{env:{PATH:''}});
  assert.equal(diagnostics.scenes[0].renderer.status,'RUNTIME_MISSING');
  assert.equal(diagnostics.scenes[0].renderer.renderVerified,false);
  await assert.rejects(render(dir,{stopAfter:'a:assets'}),/--allow-external-renderers/);
  const inspect=async id=>{
    const run=await render(dir,{stopAfter:id+':assets',allowExternalRenderers:true});
    const state=JSON.parse(await fs.readFile(run.checkpoint,'utf8'));
    assert.equal(state.tasks[id+':motion'].status,'PENDING');
    assert.equal(state.tasks[id+':voice'].status,'PENDING');
    return state.tasks[id+':assets'].output.key;
  };
  const first=await inspect('a'), untouched=await inspect('b');
  await fs.writeFile(path.join(dir,'a.py'),'# edited source fixture');
  assert.notEqual(await inspect('a'),first);
  assert.equal(await inspect('b'),untouched);
  assert.deepEqual(await fs.readdir(path.join(dir,'cache')),[]);
}));

test('Thai MFA distinguishes readiness from alignment and preserves measured closures and gaps',()=>workspace(async dir=>{
  const dictionary=path.join(dir,'thai.dict'),model=path.join(dir,'thai.zip');
  await fs.writeFile(dictionary,'non-media dictionary fixture');
  await fs.writeFile(model,'non-media model metadata fixture');
  const config={provider:'mfa-thai-local',transcript:'สวัสดี ครับ'};
  const ready=await prepareThaiAlignment(dir,config,{AVF_MFA_BIN:process.execPath,AVF_MFA_THAI_DICTIONARY:dictionary,AVF_MFA_THAI_MODEL:model});
  assert.equal(alignmentDiagnostics(ready).status,'FILES_FOUND');
  assert.equal(alignmentDiagnostics(ready).forcedAlignmentVerified,false);
  assert.ok(mfaCommand(ready,dir).args.includes('--no_tokenization'));
  assert.deepEqual(mfaCommand(ready,dir).args.slice(-3),[dictionary,model,path.join(dir,'timings.json')]);
  assert.notDeepEqual(alignmentFingerprint(ready),alignmentFingerprint({...ready,transcript:'สวัสดี ค่ะ'}));
  assert.deepEqual(alignmentDiagnostics(await prepareThaiAlignment(dir,config,{PATH:''})).missing,['executable','dictionary','model']);
  const phones={tiers:{'voice - phones':{entries:[[0,.1,'p̚'],[.1,.25,'ɔː˨˩'],[.25,.4,'æ˨'],[.45,.58,'aː']]}}};
  const visemes=mfaVisemes(phones,.58);
  assert.deepEqual(visemes.map(cue=>cue.shape),['closed','round','wide','open']);
  assert.equal(mouthAt({visemes},.09).open,0);
  assert.ok(mouthAt({visemes},.105).open<mouthAt({visemes},.17).open);
  assert.equal(mouthAt({visemes},.42).open,0);
  assert.equal(mouthAt({visemes},.58).open,0);
  assert.throws(()=>mfaVisemes({tiers:{...phones.tiers,'other - phones':phones.tiers['voice - phones']}},1),/phone tier/);
}));

test('Comfy diagnostics check reachable graph and report readiness without posting generation',()=>workspace(async dir=>{
  const file=path.join(dir,'approved.json');
  const graph={1:{class_type:'Prompt',inputs:{text:'default'}},2:{class_type:'SaveVideo',inputs:{video:['1',0]}},
    3:{class_type:'Unrelated',inputs:{}}};
  await fs.writeFile(file,JSON.stringify({mode:'text-to-video',promptNode:'1',outputNode:'2',revision:'model-v2',graph}));
  const plan=await mediaPlan(dir,{provider:'comfyui',mode:'text-to-video',prompt:'internal',workflow:'approved.json'},
    {env:{AVF_COMFY_WORKFLOWS:dir}});
  assert.deepEqual(Object.keys(plan.workflow.graph),['1','2']);
  const seen=[];
  const fetcher=async(url,req)=>{
    assert.equal(req.method,undefined);
    const route=new URL(url).pathname;
    seen.push(route);
    return Response.json(route==='/system_stats'?{system:{},devices:[]}:{Prompt:{},SaveVideo:{output_node:true}});
  };
  const {media}=await checkProviderInput({media:plan},{probeLocal:true,fetcher});
  assert.deepEqual(seen,['/system_stats','/object_info']);
  assert.equal(media.configurationReady,true);
  assert.match(media.workflowSha256,/^[\da-f]{64}$/);
  assert.equal(media.generationVerified,false);
  assert.equal(media.probe.generationVerified,false);
  assert.doesNotMatch(JSON.stringify(media),/internal|default/);
  const failed=await checkProviderInput({media:plan},{probeLocal:true,fetcher:async()=>Response.json({}, {status:503})});
  assert.equal(failed.media.configurationReady,false);
  assert.equal(failed.media.probe.status,'PROBE_FAILED');
}));
