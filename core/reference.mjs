import fs from 'node:fs/promises';
import path from 'node:path';
import {contained} from './ai-media.mjs';
import {digest,GateError} from './harness.mjs';
import {ffmpegCommand} from './ffmpeg.mjs';
import {analyzeTrack} from './studio-audio.mjs';

const extToFormat={'.mp4':'mov','.mov':'mov','.m4v':'mov','.mkv':'matroska','.webm':'matroska'};
function palette(buffer) {
  const swatches=new Map();
  for(let i=0;i+2<buffer.length;i+=3) {
    const values=[buffer[i],buffer[i+1],buffer[i+2]].map(v=>Math.min(255,Math.round(v/32)*32));
    const hex='#'+values.map(v=>v.toString(16).padStart(2,'0')).join('');
    swatches.set(hex,(swatches.get(hex)??0)+1);
  }
  return [...swatches].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([color,weight])=>({color,weight}));
}

export function summarizeReference({stderr='',rgb=Buffer.alloc(0),audio=Buffer.alloc(0),seconds=120}={}) {
  const times=[...stderr.matchAll(/\bpts_time:([\d.]+)/g)].map(match=>+match[1]).filter(t=>t>0&&t<=seconds);
  const cuts=[...new Set(times)];
  const deltas=cuts.map((cut,i)=>cut-(cuts[i-1]??0));
  const audioFeatures=audio.length?analyzeTrack(audio,8000):null;
  return {sampleSeconds:seconds,cutCandidates:cuts,estimatedShotSeconds:deltas,palette:palette(rgb),
    audio:audioFeatures?{method:audioFeatures.method,onsets:audioFeatures.onsetCandidates,windowSeconds:audioFeatures.step}:null,
    method:'heuristic shot-change threshold, quantized RGB, and audio energy onsets',
    needsEditorialReview:['stylistic labels','narrative','typography','lighting intent','motion direction','licensing']};
}

export async function analyzeReference(dir,input,{decode=ffmpegCommand}={}) {
  if(!input||input.analysisAuthorized!==true||typeof input.credit!=='string'||!input.credit.trim()||
    typeof input.license!=='string'||!input.license.trim())
    throw new GateError('REFERENCE_PERMISSION','Provide explicit analysis authorization, credit and rights.',{blocked:true});
  if(input.url&&!input.file) {
    let url;
    try {url=new URL(input.url);} catch {}
    if(!url||url.protocol!=='https:'||url.username||url.password)
      throw new GateError('REFERENCE_URL','Reference URL must use HTTPS without embedded credentials.',{blocked:true});
    return {source:{url:url.href,credit:input.credit,license:input.license},status:'HOST_ANALYSIS_REQUIRED',
      note:'Use host-provided observations or an authorized local copy; no URL download is performed.'};
  }
  const file=await contained(dir,input.file);
  const format=extToFormat[path.extname(file).toLowerCase()];
  if(!format||(await fs.stat(file)).size>512*1024*1024)
    throw new GateError('REFERENCE_FORMAT','Use MP4, MOV, MKV or WebM up to 512 MiB.',{blocked:true});
  const seconds=input.maxSeconds??120;
  if(!Number.isInteger(seconds)||seconds<1||seconds>120) throw Error('Reference sample limit is 1–120 seconds.');
  const source=['-protocol_whitelist','file','-f',format,'-i',file,'-t',String(seconds)];
  const cuts=await decode([...source,'-an','-vf',"fps=4,scale=160:-2,select='gt(scene,0.36)',showinfo",
    '-f','null','-'],{info:true,timeoutMs:60000});
  const rgb=await decode([...source,'-an','-vf','fps=1/3,scale=32:18','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
    {stdout:true,timeoutMs:60000});
  let audio;
  if(cuts.stderr.includes('Audio:')) audio=await decode([...source,'-map','0:a:0','-ar','8000','-ac','1',
    '-f','s16le','pipe:1'],{stdout:true,timeoutMs:60000});
  const report=summarizeReference({stderr:cuts.stderr,rgb:rgb.buffer,audio:audio?.buffer,seconds});
  return {source:{path:input.file,sha256:await digest(file),credit:input.credit,license:input.license},
    status:'LOCAL_ANALYSIS',...report};
}
