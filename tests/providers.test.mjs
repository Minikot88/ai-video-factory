import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {generateMedia,mediaPlan,probeComfy} from '../core/ai-media.mjs';
import {dryRunProviders,render} from '../core/pipeline.mjs';
import {bindThaiAlignment,mfaVisemes,prepareThaiAlignment,thaiPhoneShape} from '../core/thai-alignment.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
const arbitraryBytes='mock-transport-payload-not-an-image-or-a-video';
const jobId='00000000-0000-0000-0000-000000000001';
const projectScene={id:'scene-1',text:'draft input',label:'fixture',visual:'gate'};
async function workspace(fn) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'avf-provider-'));
  try {return await fn(dir);}
  finally {await fs.rm(dir,{recursive:true,force:true});}
}

function workflow(mode) {
  return {
    mode,promptNode:'1',outputNode:'2',imageNode:'3',
    graph:{
      1:{class_type:'CLIPTextEncode',inputs:{text:'configured node'}},
      2:{class_type:mode==='image-generation'?'SaveImage':'SaveVideo',inputs:{source:['1',0],
        ...(mode==='image-to-video'?{reference:['3',0]}:{})}},
      ...(mode==='image-to-video'?{3:{class_type:'LoadImage',inputs:{image:'unused'}}}:{})
    }
  };
}

test('ComfyUI configuration validates origin, workflow graph, and output bindings',()=>workspace(async dir=>{
  const spec={provider:'comfyui',mode:'image-generation',prompt:'private',workflow:'operator.json'};
  const env={AVF_COMFY_WORKFLOWS:dir};
  await fs.writeFile(path.join(dir,spec.workflow),JSON.stringify(workflow(spec.mode)));
  const plan=await mediaPlan(dir,spec,{env});
  assert.equal(plan.endpoint,'http://127.0.0.1:8188');
  await assert.rejects(mediaPlan(dir,spec,{env:{...env,AVF_COMFY_URL:'http://example.com'}}),/loopback/);
  const malformed=workflow(spec.mode);
  malformed.graph[2].inputs.source=['2',0];
  await fs.writeFile(path.join(dir,spec.workflow),JSON.stringify(malformed));
  await assert.rejects(mediaPlan(dir,spec,{env}),/contains a cycle/);
}));

test('local adapter integration exercises ComfyUI HTTP protocol with non-media mock payloads',()=>workspace(async dir=>{
  const seen=[];
  let mode='image-generation';
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    const body=Buffer.concat(await Array.fromAsync(req)).toString();
    seen.push({method:req.method,path:url.pathname,body});
    const send=value=>res.end(JSON.stringify(value));
    if(url.pathname==='/system_stats') send({system:{},devices:[]});
    else if(url.pathname==='/object_info') send(Object.fromEntries(
      ['CLIPTextEncode','SaveImage','SaveVideo','LoadImage'].map(k=>[k,{}])));
    else if(url.pathname==='/upload/image') send({name:'reference.png',type:'input',subfolder:''});
    else if(url.pathname==='/prompt') send({prompt_id:jobId});
    else if(url.pathname==='/history/'+jobId) send({[jobId]:{outputs:{2:mode==='image-generation'?
      {images:[{filename:'mock.png',type:'output'}]}:{videos:[{filename:'mock.mp4',type:'output'}]}}}});
    else if(url.pathname==='/view') res.end(arbitraryBytes);
    else {res.statusCode=404;res.end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  try {
    const referenceFile=path.join(dir,'reference.mock');
    await fs.writeFile(referenceFile,arbitraryBytes);
    for(mode of ['image-generation','text-to-video','image-to-video']) {
      const plan={provider:'comfyui',mode,kind:mode==='image-generation'?'image':'video',
        endpoint:'http://127.0.0.1:'+server.address().port,workflow:{...workflow(mode),promptInput:'text'},prompt:'private',
        ...(mode==='image-to-video'?{reference:{file:referenceFile,mime:'image/png',sha256:digest(arbitraryBytes)}}:{})};
      assert.equal((await probeComfy(plan)).generationVerified,false);
      assert.equal((await generateMedia(plan,{pause:async()=>{}})).toString(),arbitraryBytes);
    }
    assert.equal(seen.filter(request=>request.path==='/prompt').length,3);
    const upload=seen.find(request=>request.path==='/upload/image');
    assert.ok(upload?.body.includes(arbitraryBytes));
    assert.equal(JSON.parse(seen.filter(request=>request.path==='/prompt').at(-1).body).prompt['3'].inputs.image,'reference.png');
  } finally {await new Promise(resolve=>server.close(resolve));}
}));

test('cloud policy blocks all transport without explicit authorization; mock covers polling and output',async()=>{
  const env={GEMINI_API_KEY:'mock-key'};
  const plan=await mediaPlan('.', {provider:'gemini-media',mode:'text-to-video',prompt:'private'},{env});
  let calls=0,counter=[];
  const mock=async(url,options)=>{
    calls++;
    assert.equal(options.redirect,'error');
    if(options.method==='POST') {
      const body=JSON.parse(options.body);
      assert.equal(body.generation_config.video_config.task,'text_to_video');
      assert.ok(body.store&&body.background);
      return Response.json({id:'v1_mock',status:'in_progress'});
    }
    assert.match(url,/interactions\/v1_mock$/);
    return Response.json({status:'completed',steps:[{type:'model_output',content:[
      {type:'video',mime_type:'video/mp4',data:Buffer.from(arbitraryBytes).toString('base64')}]}]});
  };
  await assert.rejects(generateMedia(plan,{env,fetcher:mock,options:{allowPaid:true,paidCalls:1}}),/requires/);
  await assert.rejects(generateMedia(plan,{env,fetcher:mock,options:{allowPaid:true,allowCloudMedia:true,paidCalls:NaN}}),/requires/);
  assert.equal(calls,0);
  const options={allowPaid:true,allowCloudMedia:true,paidCalls:1};
  const bytes=await generateMedia(plan,{env,fetcher:mock,options,pause:async()=>{},reserve:(...args)=>counter.push(args)});
  assert.equal(calls,2);
  assert.deepEqual(counter,[['metered-voice',1]]);
  assert.equal(bytes.toString(),arbitraryBytes);
  const image=await mediaPlan('.',{provider:'gemini-media',mode:'image-generation',prompt:'private'},{env});
  const mockUnsafe=async()=>Response.json({status:'completed',output_image:{mime_type:'image/png',uri:'https://example.com/file'}});
  await assert.rejects(generateMedia(image,{env,fetcher:mockUnsafe,options,reserve:async()=>{}}),/unapproved download/);
});

test('Gemini image and image-to-video request contracts work with simulated JSON responses',()=>workspace(async dir=>{
  const env={GEMINI_API_KEY:'mock-key'};
  const options={allowPaid:true,allowCloudMedia:true,paidCalls:2};
  const file=path.join(dir,'reference.mock');
  await fs.writeFile(file,arbitraryBytes);
  for(const mode of ['image-generation','image-to-video']) {
    const image=mode==='image-generation';
    const plan=image?await mediaPlan(dir,{provider:'gemini-media',mode,prompt:'test'},{env}):
      {provider:'gemini-media',mode,prompt:'test',kind:'video',model:'gemini-omni-1.2-flash',
        credentialPresent:true,reference:{file,mime:'image/jpeg',sha256:digest(arbitraryBytes)}};
    const kind=image?'image':'video';
    const response=await generateMedia(plan,{env,options,reserve:async()=>{},fetcher:async(url,req)=>{
      assert.match(url,/\/v1beta\/interactions$/);
      assert.equal(req.headers['Api-Revision'],'2026-05-20');
      const payload=JSON.parse(req.body);
      if(image) {
        assert.equal(payload.model,'gemini-nano-banana-3');
        assert.deepEqual(payload.response_format,{type:'image'});
      }
      else {
        assert.equal(payload.generation_config.video_config.task,'image_to_video');
        assert.deepEqual(payload.input.map(item=>item.type),['image','text']);
      }
      return Response.json({status:'completed',steps:[{type:'model_output',content:[
        {type:kind,mime_type:image?'image/png':'video/mp4',data:Buffer.from(arbitraryBytes).toString('base64')}]}]});
    }});
    assert.equal(response.toString(),arbitraryBytes);
  }
}));

test('Harness dry run and default render enforce media policy before creating media',()=>workspace(async dir=>{
  const p={schema:1,topic:'test',config:{width:360,height:640,fps:15,provider:'file'},sources:[],
    scenes:[{...projectScene,generation:{provider:'gemini-media',mode:'image-generation',prompt:'do not log this phrase'}}]};
  await fs.writeFile(path.join(dir,'project.json'),JSON.stringify(p));
  const run=await dryRunProviders(dir);
  assert.equal(run.scenes[0].media.generationVerified,false);
  const state=await fs.readFile(run.checkpoint,'utf8');
  assert.equal(JSON.parse(state).tasks['scene-1:generate'].validation,'DRY_RUN');
  assert.doesNotMatch(state,/do not log this phrase/);
  await assert.rejects(render(dir),/--allow-cloud-media/);
  await assert.rejects(fs.stat(path.join(dir,'output')),error=>error.code==='ENOENT');
  assert.deepEqual(await fs.readdir(path.join(dir,'cache')),[]);
}));

test('Thai MFA importer checks ordering and binds phoneme timing to exactly the same source bytes',()=>workspace(async dir=>{
  const doc={tiers:{phones:{type:'interval',entries:[[0,.12,'m'],[.12,.3,'uː˥˩'],[.3,.5,'i˧'],[.5,.61,'sil']]}}};
  assert.deepEqual(mfaVisemes(doc,.62).map(cue=>cue.shape),['closed','round','wide','closed']);
  assert.equal(thaiPhoneShape('p̚'),'closed');
  assert.throws(()=>mfaVisemes(doc,.2),/overlapping/);
  await fs.writeFile(path.join(dir,'phones.json'),JSON.stringify(doc));
  const file=path.join(dir,'voice.mock');
  await fs.writeFile(file,arbitraryBytes);
  const alignment=await prepareThaiAlignment(dir,{provider:'mfa-thai-json',file:'phones.json',audioSha256:digest(arbitraryBytes)});
  assert.equal((await bindThaiAlignment(alignment,file,.62)).length,4);
  await fs.writeFile(file,'changed test bytes');
  await assert.rejects(bindThaiAlignment(alignment,file,.62),/SHA-256/);
}));
