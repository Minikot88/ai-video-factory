import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openHarness,GateError,validateDag} from '../core/harness.mjs';
import {checkVoicePolicy,withFallback} from '../core/providers.mjs';
import {render} from '../core/pipeline.mjs';
import {ffmpegCommand} from '../core/ffmpeg.mjs';

const options={fingerprint:'fixture',limits:{jobs:2,retries:1}};
const gate=value=>({evidence:{value}});
async function workspace(run) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'avf-harness-'));
  try {return await run(dir);}
  finally {await fs.rm(dir,{recursive:true,force:true});}
}
const checkpoint=dir=>fs.readFile(path.join(dir,'harness','checkpoint.json'),'utf8').then(JSON.parse);

test('DAG rejects missing dependencies and cycles',()=>{
  assert.throws(()=>validateDag([{id:'x',deps:['missing']}]),/Unknown/);
  assert.throws(()=>validateDag([{id:'x',deps:['y']},{id:'y',deps:['x']}]),/cycle/);
});

test('bounded runner retries only the transient task, runs parallel branches and preserves budgets',()=>workspace(async dir=>{
  const runner=await openHarness(dir,options);
  let running=0,max=0,transient=0;
  const branch=async()=>{running++;max=Math.max(max,running);await new Promise(resolve=>setTimeout(resolve,35));running--;return true;};
  await runner.run([
    {id:'a',run:branch,validate:gate},{id:'b',run:branch,validate:gate},
    {id:'c',deps:['a','b'],run:async({reserve})=>{
      if(++transient===1) throw new GateError('TRANSIENT','temporary failure',{retryable:true});
      await reserve('external',1);return true;
    },validate:gate}
  ]);
  const state=await checkpoint(dir);
  assert.equal(max,2);
  assert.equal(state.tasks.c.attempts,2);
  assert.equal(state.tasks.a.attempts,1);
  const resumed=await openHarness(dir,{...options,resume:true});
  await assert.rejects(resumed.run([{id:'new',run:({reserve})=>reserve('external',1),validate:gate}]),/budget exhausted/);
}));

test('failed quality gate stops at the configured bound and blocks dependents',()=>workspace(async dir=>{
  const runner=await openHarness(dir,{...options,limits:{jobs:1,retries:2}});
  let calls=0;
  await assert.rejects(runner.run([
    {id:'gate',run:()=>++calls,validate:()=>{throw new GateError('BAD_FRAME','bad frame',{retryable:true});}},
    {id:'export',deps:['gate'],run:()=>assert.fail('export ran'),validate:gate}
  ]),/bad frame/);
  assert.equal(calls,3);
  const state=await checkpoint(dir);
  assert.equal(state.tasks.gate.status,'FAILED');
  assert.equal(state.tasks.export.status,'PENDING');
}));

test('adapter failure simulation respects fallback and call policy without a network request',async()=>{
  const calls=[];
  const adapter=id=>{calls.push(id);if(id==='edge') throw Error('simulated failure');return id;};
  assert.equal(await withFallback('edge','file',adapter),'file');
  await assert.rejects(withFallback('edge','gemini',adapter),/simulated/);
  assert.deepEqual(calls,['edge','file','edge']);
  assert.throws(()=>checkVoicePolicy('gemini',{allowPaid:true}),/explicit/);
});

test('real media pauses, resumes, and repairs just one corrupted scene',
  {skip:process.env.AVF_TEST_NO_MEDIA==='1'},()=>workspace(async dir=>{
  await ffmpegCommand(['-f','lavfi','-i','sine=frequency=460:duration=0.4',path.join(dir,'tone.wav')]);
  const project={schema:1,topic:'ทดสอบระบบ',config:{width:360,height:640,fps:15,threads:1,provider:'edge',style:'2d-cartoon'},sources:[],
    scenes:[1,2].map(i=>({id:'scene-'+i,index:i,text:'ทดสอบ',label:'ฉาก '+i,visual:'gate',seconds:1,fallbackAudioFile:'tone.wav'}))};
  await fs.writeFile(path.join(dir,'project.json'),JSON.stringify(project));
  const opts={draft:true,offline:true,jobs:2};
  assert.equal((await render(dir,{...opts,stopAfter:'scene-1:repair'})).status,'PAUSED');
  let state=await checkpoint(dir);
  assert.equal(state.tasks['scene-1:voice'].output.provider,'file');
  assert.equal(state.tasks.export.status,'PENDING');
  const final=await render(dir,{...opts,resume:true});
  assert.equal(final.frames,30);
  const corrupted=final.scenes[0].lipTimeline.replace(/-lip\.json$/,'.mp4');
  await fs.writeFile(corrupted,'intentional damaged cache');
  const repaired=await render(dir,opts);
  assert.deepEqual(repaired.scenes.map(scene=>scene.cacheHit),[false,true]);
  state=await checkpoint(dir);
  assert.equal(state.tasks['scene-1:repair'].output.repair,'CACHE_INTEGRITY');
  assert.equal(state.tasks['scene-2:repair'].status,'SKIPPED');
  assert.equal(state.effects['metered-voice'],undefined);
  assert.equal(state.tasks.export.status,'COMPLETED');
}));
