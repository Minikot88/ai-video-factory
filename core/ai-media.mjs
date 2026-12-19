import fs from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {GateError,digest,atomicJson} from './harness.mjs';

export const mediaModes=['image-generation','image-editing','text-to-video','image-to-video','reference-to-video'];
const google='https://generativelanguage.googleapis.com';
const imageTypes=['image/png','image/jpeg','image/webp'];
const maxBytes=64*1024*1024;
const blocked=(code,message)=>new GateError(code,message,{blocked:true});
const modelByMode={image:'gemini-nano-banana-3',video:'gemini-omni-1.2-flash'};

export async function contained(dir,name) {
  if(typeof name!=='string'||path.isAbsolute(name)) throw blocked('ASSET_PATH','Expected a project-relative asset path.');
  const root=await fs.realpath(dir), file=await fs.realpath(path.resolve(root,name));
  const relative=path.relative(root,file);
  if(!relative||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))
    throw blocked('ASSET_PATH','Asset must remain inside the configured directory.');
  if(!(await fs.stat(file)).isFile()) throw blocked('ASSET_PATH','Expected an asset file.');
  return file;
}

async function jsonFile(file,limit=2*1024*1024) {
  if((await fs.stat(file)).size>limit) throw blocked('CONFIG_SIZE','JSON input exceeds size limit.');
  return JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''));
}

export async function mediaPlan(dir,spec,{env=process.env}={}) {
  if(!spec) return null;
  const {provider,mode,prompt}=spec;
  if(!mediaModes.includes(mode)||typeof prompt!=='string'||!prompt.trim()||prompt.length>8000)
    throw blocked('MEDIA_CONFIG','Specify a supported mode and prompt of 1–8000 characters.');
  if(!['comfyui','gemini-media'].includes(provider)) throw blocked('MEDIA_PROVIDER','Choose comfyui or gemini-media.');
  const plan={provider,mode,prompt,kind:mode.startsWith('image-')&&mode!=='image-to-video'?'image':'video'};
  const usesReference=['image-to-video','image-editing','reference-to-video'].includes(mode);
  if(provider==='comfyui'&&['image-editing','reference-to-video'].includes(mode))
    throw blocked('MEDIA_CAPABILITY','This capability is not configured for the ComfyUI adapter.');
  if(spec.reference&&!usesReference) throw blocked('MEDIA_REFERENCE','This mode does not accept a reference.');
  if(usesReference) {
    if(!spec.reference?.credit||!spec.reference?.license)
      throw blocked('MEDIA_REFERENCE','This mode requires a reference image, credit and license.');
    const file=await contained(dir,spec.reference.file);
    const mime={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'}[path.extname(file).toLowerCase()];
    if(!mime||(await fs.stat(file)).size>8*1024*1024)
      throw blocked('MEDIA_REFERENCE','Reference must be PNG, JPEG or WebP under 8 MiB.');
    const metadata=await sharp(file,{limitInputPixels:25_000_000}).metadata();
    if('image/'+metadata.format!==mime||(metadata.pages??1)!==1)
      throw blocked('MEDIA_REFERENCE','Reference type must match the file extension and contain one image.');
    plan.reference={file,mime,sha256:await digest(file),credit:spec.reference.credit,license:spec.reference.license};
  }
  if(provider==='gemini-media') {
    plan.model=modelByMode[plan.kind];
    plan.credentialPresent=Boolean(env.GEMINI_API_KEY);
    return plan;
  }
  let endpoint;
  try {endpoint=new URL(env.AVF_COMFY_URL||'http://127.0.0.1:8188');}
  catch {throw blocked('COMFY_ENDPOINT','Invalid ComfyUI URL.');}
  if(endpoint.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(endpoint.hostname)||
    endpoint.pathname!=='/'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash)
    throw blocked('COMFY_ENDPOINT','ComfyUI must use an HTTP loopback origin.');
  if(!env.AVF_COMFY_WORKFLOWS||!/^[-a-z0-9_]+\.json$/i.test(spec.workflow??''))
    throw blocked('COMFY_WORKFLOW','Set AVF_COMFY_WORKFLOWS and name an operator-approved API workflow.');
  const config=await jsonFile(await contained(env.AVF_COMFY_WORKFLOWS,spec.workflow));
  const {graph,promptNode,promptInput='text',imageNode,outputNode,revision=''}=config??{};
  const nodes=Object.entries(graph??{});
  if(config?.mode!==mode||Array.isArray(graph)||typeof revision!=='string'||revision.length>100||
    nodes.length<2||nodes.length>200||!nodes.every(([id,node])=>/^\d+$/.test(id)&&
    typeof node?.class_type==='string'&&node.inputs&&typeof node.inputs==='object'&&!Array.isArray(node.inputs))||
    !Object.hasOwn(graph,promptNode)||typeof graph[promptNode].inputs[promptInput]!=='string'||
    !Object.hasOwn(graph,outputNode)||(plan.reference&&(!Object.hasOwn(graph,imageNode)||graph[imageNode].class_type!=='LoadImage')))
    throw blocked('COMFY_WORKFLOW','Workflow mode, API graph or configured bindings are invalid.');
  if(nodes.some(([,node])=>/API|Cloud|\b(?:api|cloud)\b/.test(node.class_type)))
    throw blocked('COMFY_METERED_NODE','Cloud/API nodes are disallowed in a local workflow.');
  const reachable=new Set(), active=new Set();
  const visit=id=>{
    if(active.has(id)) throw blocked('COMFY_CYCLE','ComfyUI workflow contains a cycle.');
    if(reachable.has(id)) return;
    active.add(id);
    for(const value of Object.values(graph[id].inputs))
      if(Array.isArray(value)&&value.length===2&&typeof value[0]==='string'&&
         Number.isInteger(value[1])&&Object.hasOwn(graph,value[0])) visit(value[0]);
    active.delete(id);
    reachable.add(id);
  };
  visit(String(outputNode));
  if(!reachable.has(String(promptNode))||(plan.reference&&!reachable.has(String(imageNode))))
    throw blocked('COMFY_BINDING','Prompt/reference bindings must feed the configured output.');
  const selectedGraph=Object.fromEntries(nodes.filter(([id])=>reachable.has(id)));
  return {...plan,endpoint:endpoint.origin,workflow:{graph:selectedGraph,promptNode,promptInput,imageNode,outputNode,revision}};
}

export function mediaConfiguration(plan) {
  return {provider:plan.provider,mode:plan.mode,cost:plan.provider==='gemini-media'?'metered':'local',
    model:plan.model??null,credentialsPresent:plan.credentialPresent??null,reference:plan.reference?.sha256??null,
    ...(plan.workflow?{endpoint:plan.endpoint,workflowSha256:createHash('sha256').update(JSON.stringify(plan.workflow)).digest('hex'),
      outputNode:plan.workflow.outputNode,revision:plan.workflow.revision}:{}),
    status:'CONFIG_VALID',generationVerified:false};
}

export function mediaPolicy(plan,options) {
  if(plan.provider!=='gemini-media') return;
  if(options.offline||!options.allowPaid||!options.allowCloudMedia||!Number.isInteger(options.paidCalls)||options.paidCalls<1)
    throw blocked('MEDIA_PAID_NOT_AUTHORIZED','Cloud generation requires --allow-paid, --allow-cloud-media and --paid-calls=N.');
  if(!plan.credentialPresent) throw blocked('MEDIA_CREDENTIAL_MISSING','Set GEMINI_API_KEY.');
}

export function mediaFingerprint(plan) {
  const {credentialPresent,reference,...rest}=plan;
  return {...rest,reference:reference&&{mime:reference.mime,sha256:reference.sha256}};
}

async function bytes(response,limit) {
  const chunks=[];let size=0;
  for await(const chunk of response.body??[]) {
    size+=chunk.length;
    if(size>limit) throw Error('Provider response exceeds size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function client(fetcher,deadline) {
  return async (url,options={},binary=false)=>{
    const left=deadline-Date.now();
    if(left<=0) throw Error('Provider request timed out.');
    const response=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(left)});
    if(!response.ok) throw Error('Provider HTTP '+response.status);
    const body=await bytes(response,binary?maxBytes:Math.ceil(maxBytes*4/3)+1024*1024);
    return binary?body:JSON.parse(body.toString('utf8'));
  };
}

export async function probeComfy(plan,{fetcher=fetch}={}) {
  const get=client(fetcher,Date.now()+8000);
  const stats=await get(plan.endpoint+'/system_stats');
  if(!stats?.system||!Array.isArray(stats.devices)) throw Error('Unexpected ComfyUI system response.');
  const nodes=await get(plan.endpoint+'/object_info');
  const classes=[...new Set(Object.values(plan.workflow.graph).map(node=>node.class_type))];
  for(const name of classes) {
    if(!Object.hasOwn(nodes,name)) throw Error('ComfyUI node unavailable: '+name);
    if(nodes[name].api_node===true||nodes[name].is_api_node===true) throw Error('ComfyUI API node prohibited: '+name);
  }
  const outputClass=plan.workflow.graph[plan.workflow.outputNode].class_type;
  if(nodes[outputClass].output_node===false) throw blocked('COMFY_OUTPUT_NODE','Configured ComfyUI output does not save a result.');
  for(const node of Object.values(plan.workflow.graph)) {
    const fields=nodes[node.class_type].input;
    for(const [input,value] of Object.entries(node.inputs)) {
      if(typeof value!=='string') continue;
      const allowed=(fields?.required?.[input]??fields?.optional?.[input])?.[0];
      if(Array.isArray(allowed)&&!allowed.includes(value)&&
          !(plan.reference&&node===plan.workflow.graph[plan.workflow.imageNode]&&input==='image'))
        throw Error('Configured ComfyUI selection is not installed for '+node.class_type);
    }
  }
  return {status:'REACHABLE',nodes:classes,devices:stats.devices.length,generationVerified:false};
}

async function comfy(plan,request,pause,deadline) {
  const {graph,promptNode,promptInput,imageNode,outputNode}=plan.workflow;
  const prompt=structuredClone(graph);
  prompt[promptNode].inputs[promptInput]=plan.prompt;
  if(plan.reference) {
    const form=new FormData();
    form.set('image',new Blob([await referenceBytes(plan.reference)],{type:plan.reference.mime}),
      'avf-'+randomUUID()+path.extname(plan.reference.file));
    const upload=await request(plan.endpoint+'/upload/image',{method:'POST',body:form});
    if(!/^[\w.-]+$/.test(upload.name??'')||upload.subfolder||upload.type!=='input')
      throw Error('Unexpected ComfyUI upload result.');
    prompt[imageNode].inputs.image=upload.name;
  }
  const job=await request(plan.endpoint+'/prompt',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({prompt})});
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(job.prompt_id??'')) throw Error('ComfyUI did not accept workflow.');
  while(Date.now()<deadline) {
    const status=(await request(plan.endpoint+'/history/'+job.prompt_id))[job.prompt_id];
    if(status?.status?.status_str==='error') throw Error('ComfyUI workflow failed.');
    const output=status?.outputs?.[outputNode];
    if((output&&status?.status?.completed!==false)||status?.status?.completed===true) {
      const keys=plan.kind==='image'?['images']:['videos','gifs','images'];
      const choices=keys.flatMap(key=>Array.isArray(output?.[key])?output[key]:[]);
      const ext=plan.kind==='image'?/\.(png|jpe?g|webp)$/i:/\.mp4$/i;
      const item=choices.find(entry=>typeof entry?.filename==='string'&&ext.test(entry.filename)&&entry.type==='output');
      if(!item||/[\\/\0]/.test(item.filename)||String(item.subfolder??'').split(/[\\/]/)
        .some(segment=>segment==='.'||segment==='..'||/[:\0]/.test(segment)))
        throw Error('Expected safe saved output was not returned by ComfyUI.');
      const params=new URLSearchParams({filename:item.filename,subfolder:item.subfolder??'',type:'output'});
      return request(plan.endpoint+'/view?'+params,{},true);
    }
    await pause(1000);
  }
  throw Error('ComfyUI job timed out; inspect its queue before submitting another job.');
}

async function referenceBytes(reference) {
  const data=await fs.readFile(reference.file);
  if(data.length>8*1024*1024||createHash('sha256').update(data).digest('hex')!==reference.sha256)
    throw blocked('MEDIA_REFERENCE_CHANGED','Reference changed after validation.');
  return data;
}

async function gemini(plan,request,env,pause,deadline) {
  const headers={'x-goog-api-key':env.GEMINI_API_KEY,'content-type':'application/json','Api-Revision':'2026-05-20'};
  const input=plan.reference?[
    {type:'image',mime_type:plan.reference.mime,data:(await referenceBytes(plan.reference)).toString('base64')},
    {type:'text',text:plan.prompt}]:plan.prompt;
  const body={model:plan.model,input,response_format:{type:plan.kind}};
  if(plan.kind==='video') {
    body.background=true;
    body.store=true; // Required for polling async interactions.
    body.generation_config={video_config:{task:plan.mode.replaceAll('-','_')}};
  }
  let response=await request(google+'/v1beta/interactions',{method:'POST',headers,body:JSON.stringify(body)});
  while(['in_progress','queued','pending'].includes(response.status)&&Date.now()<deadline) {
    if(!/^[\w-]+$/.test(response.id??'')) throw Error('Invalid interaction ID.');
    await pause(1000);
    response=await request(google+'/v1beta/interactions/'+response.id,{headers});
  }
  if(response.status!=='completed') throw Error('Gemini interaction did not complete.');
  const item=response.steps?.filter(step=>step.type==='model_output').flatMap(step=>step.content??[])
    .findLast(part=>part.type===plan.kind&&(part.data||part.uri))??response['output_'+plan.kind];
  if(!item||(plan.kind==='image'?!imageTypes.includes(item.mime_type):item.mime_type!=='video/mp4'))
    throw Error('Gemini response did not contain the requested media.');
  if(!item.data&&item.uri) {
    const url=new URL(item.uri);
    if(url.origin!==google||url.username||url.password||
      !/^\/v1beta\/files\/[\w-]+:download$/.test(url.pathname)||url.search!=='?alt=media')
      throw Error('Gemini returned an unapproved download URL.');
    return request(url.href,{headers},true);
  }
  if(typeof item.data!=='string'||!/^[a-z0-9+/]+={0,2}$/i.test(item.data)) throw Error('Invalid inline media data.');
  return Buffer.from(item.data,'base64');
}

export async function generateMedia(plan,{fetcher=fetch,env=process.env,pause=delay,timeoutMs=600000,options={},reserve}={}) {
  mediaPolicy(plan,options);
  const deadline=Date.now()+timeoutMs;
  const request=client(fetcher,deadline);
  if(plan.provider==='gemini-media') {
    if(!env.GEMINI_API_KEY||typeof reserve!=='function') throw blocked('MEDIA_POLICY','Cloud request lacks credentials or budget enforcement.');
    // Preserve the existing checkpoint counter and share one limit with paid TTS.
    await reserve('metered-voice',options.paidCalls);
  } else await probeComfy(plan,{fetcher});
  return plan.provider==='comfyui'?comfy(plan,request,pause,deadline):gemini(plan,request,env,pause,deadline);
}

export async function cachedMedia(file) {
  try {
    const metadata=await jsonFile(file+'.json');
    if(metadata.sha256===await digest(file)) return {file,...metadata,cacheHit:true};
  } catch {}
  return null;
}

export async function saveMedia(file,buffer,plan,validate) {
  if(buffer.length<16||buffer.length>maxBytes) throw Error('Invalid media byte count.');
  const temp=file+'.'+randomUUID()+path.extname(file);
  try {
    await fs.writeFile(temp,buffer,{flag:'wx'});
    await validate(temp,plan.kind);
    const metadata={sha256:await digest(temp),provider:plan.provider,mode:plan.mode,kind:plan.kind};
    await fs.rename(temp,file);
    await atomicJson(file+'.json',metadata);
    return {file,...metadata,cacheHit:false};
  } finally {await fs.rm(temp,{force:true});}
}
