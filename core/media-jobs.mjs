import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {GateError} from './harness.mjs';
import {hash} from './scene.mjs';
import {ffmpegCommand} from './ffmpeg.mjs';
import {cachedMedia,generateMedia,mediaConfiguration,mediaFingerprint,mediaPlan,mediaPolicy,probeComfy,saveMedia} from './ai-media.mjs';
import {alignmentDiagnostics,alignmentFingerprint,prepareThaiAlignment} from './thai-alignment.mjs';

export async function providerInputs(dir,scene,{env=process.env}={}) {
  if(scene.alignment&&scene.visemes)
    throw new GateError('ALIGNMENT_CONFLICT','Choose MFA alignment or inline visemes for '+scene.id,{blocked:true});
  const media=await mediaPlan(dir,scene.generation,{env});
  const alignment=scene.alignment?await prepareThaiAlignment(dir,scene.alignment,env):null;
  return {media,alignment};
}

export function inputFingerprint({media,alignment}) {
  return {media:media&&mediaFingerprint(media),alignment:alignmentFingerprint(alignment)};
}

export async function checkProviderInput(input,options={}) {
  const {media,alignment}=input;
  let mediaStatus=media&&mediaConfiguration(media);
  if(media) {
    let authorization='READY_FOR_EXPLICIT_RENDER';
    try {mediaPolicy(media,options);}
    catch(error) {authorization=error.code;}
    mediaStatus={...mediaStatus,authorization};
    if(options.probeLocal&&media.provider==='comfyui') {
      try {mediaStatus.probe=await probeComfy(media,{fetcher:options.fetcher});}
      catch(error) {mediaStatus.probe={status:'PROBE_FAILED',
        code:error.cause?.code??error.code??error.name,generationVerified:false};}
    }
    mediaStatus.configurationReady=authorization==='READY_FOR_EXPLICIT_RENDER'&&mediaStatus.probe?.status!=='PROBE_FAILED';
  }
  return {media:mediaStatus,alignment:alignmentDiagnostics(alignment)};
}

async function validateGenerated(file,kind) {
  if(kind==='image') {
    const source=sharp(file,{limitInputPixels:25_000_000});
    const info=await source.metadata();
    if(!['jpeg','png','webp'].includes(info.format)||(info.pages??1)!==1||Math.min(info.width,info.height)<64)
      throw Error('Expected a single image frame of at least 64 × 64.');
    await source.stats();
    return;
  }
  const header=Buffer.alloc(8);
  const handle=await fs.open(file,'r');
  try {await handle.read(header,0,8,0);} finally {await handle.close();}
  if(header.toString('ascii',4)!=='ftyp') throw Error('Expected MP4 container.');
  await ffmpegCommand(['-xerror','-protocol_whitelist','file','-f','mov','-i',file,'-map','0:v:0','-frames:v','1','-f','null','-']);
}

export function mediaCacheFile(sceneId,plan,cache) {
  return path.join(cache,'ai-'+hash(['media-v1',sceneId,mediaFingerprint(plan)])+(plan.kind==='video'?'.mp4':'.image'));
}

export function mediaTask(sceneId,plan,cache,options,deps=[]) {
  const file=plan&&mediaCacheFile(sceneId,plan,cache);
  return {
    id:sceneId+':generate',deps,retries:0,restartSafe:false,
    input:{scene:sceneId,provider:plan?.provider??null,mode:plan?.mode??null},
    async run({reserve}) {
      if(!plan) return null;
      if(options.dryRun) return {dryRun:await checkProviderInput({media:plan},options)};
      const existing=await cachedMedia(file);
      if(existing) return existing;
      const buffer=await generateMedia(plan,{options,reserve});
      return saveMedia(file,buffer,plan,validateGenerated);
    },
    async restore(output) {
      if(!file) return null;
      const existing=await cachedMedia(file);
      return existing?.sha256===output?.sha256?existing:undefined;
    },
    validate(output) {
      if(!output) return {status:'SKIPPED',evidence:{reason:'GENERATION_NOT_REQUESTED'}};
      if(output.dryRun) return {status:'SKIPPED',validation:'DRY_RUN',evidence:output.dryRun};
      return {status:output.cacheHit?'CACHED':'COMPLETED',evidence:{provider:output.provider,mode:output.mode,sha256:output.sha256}};
    }
  };
}
