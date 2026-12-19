import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import ffmpeg from './media.mjs';
import sharp from 'sharp';
import { hash, validate, frame } from './scene.mjs';
import { compose } from './music.mjs';
import { ffmpegCommand, concatList } from './ffmpeg.mjs';
import { analyzeVoice, measureFinal, mixAudio } from './audio-master.mjs';
import { cueText } from './editorial.mjs';
import { illustration } from './illustration.mjs';
import { styles, usesThree } from './style.mjs';
import { atomicJson, bounded, digest, GateError, openHarness } from './harness.mjs';
import { checkVoicePolicy, providerInfo, withFallback } from './providers.mjs';
import { creativePlan, requestRoute, researchReport } from './planning.mjs';
import { preparePhoto, photoFrame, photoSource } from './photo.mjs';
import { checkProviderInput, inputFingerprint, mediaCacheFile, mediaTask, providerInputs } from './media-jobs.mjs';
import { cachedMedia, mediaPolicy } from './ai-media.mjs';
import { rendererFor, routeStudio, studioStyles } from './studio-route.mjs';
import { prepareStudio, sceneVoice, screenplayScenes } from './studio-project.mjs';
import { pixelFrame, studioFrame } from './studio-visual.mjs';
import { timedWords } from './studio-audio.mjs';
import { assertExternalReady, externalDiagnostics, externalFingerprint, renderExternal } from './external-renderers.mjs';
import { assertAlignmentReady } from './thai-alignment.mjs';
import os from 'node:os';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const config = JSON.parse(await fs.readFile(path.join(root,'config.json'),'utf8'));
const write = async (p,v) => fs.writeFile(p,typeof v==='string'?v:JSON.stringify(v,null,2));
const mkdir = p => fs.mkdir(p,{recursive:true});
async function duration(p) {
  return new Promise((resolve,reject)=>{
    const c=spawn(process.env.VIDEO_FACTORY_FFMPEG||ffmpeg.path,['-hide_banner','-nostdin','-i',p],{windowsHide:true});
    let s=''; c.stderr.on('data',b=>s+=b); c.on('error',reject);
    c.on('close',()=>{const m=s.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
      m?resolve(+m[1]*3600+ +m[2]*60+ +m[3]):reject(Error('Invalid media '+p));});
  });
}
const sample = [
 ['ประตูที่เหลือเพียงยอด','ถ้าประตูศาลเจ้าสูงสามเมตร เหลือให้เห็นเพียงส่วนบน คุณคิดว่าเกิดอะไรขึ้นกับที่นี่','gate'],
 ['ซากุระจิมะ','ที่คาโงชิมะ ประเทศญี่ปุ่น ภูเขาไฟซากุระจิมะตั้งอยู่ใกล้เมือง และเป็นส่วนหนึ่งของภูมิทัศน์ที่ผู้คนคุ้นตา','volcano'],
 ['การปะทุปี 1914','วันที่สิบสองมกราคม ปีหนึ่งพันเก้าร้อยสิบสี่ การปะทุครั้งใหญ่เริ่มขึ้น เถ้าและหินพัมมิซลอยขึ้นสู่ท้องฟ้า','volcano'],
 ['เถ้าถ่านปกคลุม','ในเขตคุโรคามิ เถ้าภูเขาไฟและหินพัมมิซสะสมจนกลบเสาโทริอิของศาลเจ้า เหลือส่วนยอดอยู่เหนือพื้นดิน','gate'],
 ['ร่องรอยของเวลา','ประตูเดิมสูงประมาณสามเมตร ส่วนล่างราวสองเมตรถูกฝังไว้ ร่องรอยนี้ช่วยให้เราเห็นขนาดของการปะทุ','gate'],
 ['สิ่งที่ยังคงอยู่','วันนี้ประตูที่ถูกฝังยังเป็นหลักฐานของเหตุการณ์ครั้งนั้น และเตือนให้เห็นพลังของภูเขาไฟที่อยู่คู่กับชุมชน','gate']
];
const refs = [
 'https://www.kagoshima-yokanavi.jp/en/spot/10024',
 'https://www.mlit.go.jp/tagengo-db/en/H30-01379.html',
 'https://www.city.kagoshima.lg.jp/kikikanri/leadingcity/history.html'
];
export async function create(topic,base='projects') {
  if(!topic?.trim()) throw Error('Topic required');
  if(!/ศาลเจ้า.*(ญี่ปุ่น|ภูเขาไฟ)|sakurajima|kurokami/i.test(topic))
    throw Error('Automatic research requires a Codex-authored research and scene plan for this topic. See README.');
  const id=Date.now()+'-sakurajima', dir=path.resolve(base,id);
  for(const sub of ['research','script','storyboard','scenes','characters','assets','audio','subtitles','cache','preview','output']) await mkdir(path.join(dir,sub));
  const motifs=['gate','bay','eruption','ash','measure','memory'];
  const p={schema:1,id,topic,config:{...config},sources:refs.map(url=>({url,accessed:'2026-12-17',status:'reviewed'})),
    scenes:sample.map(([label,text,visual],index)=>({
      id:'scene-'+(index+1),index,label,text,visual,motif:motifs[index],characterId:'kurokami-guide',seconds:10
    }))};
  await write(path.join(dir,'project.json'),p);
  await write(path.join(dir,'research','references.md'),p.sources.map(s=>'- '+s.url+' ('+s.accessed+')').join('\n'));
  await write(path.join(dir,'script','script.json'),p.scenes);
  await write(path.join(dir,'storyboard','scenes.json'),p.scenes.map(({id,label,visual})=>({id,label,visual})));
  return dir;
}
export async function importPlan(plan,base='projects') {
  if(!plan.topic || !Array.isArray(plan.scenes)||!Array.isArray(plan.sources) ||
    (!plan.sources.length&&!(plan.style==='product-photo'&&plan.scenes.every(scene=>scene.photo))&&
      !(plan.studio?.editorial==='fiction'&&plan.scenes.every(scene=>scene.classification==='fiction'))) ||
    plan.sources.some(s=>!/^https?:\/\//.test(s.url)||!s.accessed))
    throw Error('Plan requires topic and dated source URLs');
  const id=Date.now()+'-video', dir=path.resolve(base,id);
  const routing=routeStudio(plan.topic,{scenes:plan.scenes,hasPhoto:plan.scenes.some(scene=>scene.photo),
    ...(plan.style&&plan.style!=='auto'?{style:plan.style}:{})});
  const style=plan.style==='auto'||!plan.style?
    (plan.scenes.some(scene=>scene.photo)?'product-photo':routing.style):plan.style;
  if(!styles.includes(style)&&!studioStyles.includes(style)) throw Error('Unknown visual style');
  const {title,description,caption,hashtags,styleRationale}=plan;
  const dimensions=plan.studio?{width:routing.format.width,height:routing.format.height}:{};
  const p={schema:1,id,topic:plan.topic,title,description,caption,hashtags,styleRationale,
    config:{...config,...dimensions,style,...(plan.studio?.voiceProvider?{provider:plan.studio.voiceProvider}:{})},
    studio:plan.studio,sources:plan.sources,scenes:screenplayScenes(plan.scenes).map((s,index)=>({...s,index,id:'scene-'+(index+1)}))};
  validate(p);
  for(const sub of ['research','script','storyboard','scenes','characters','assets','audio','subtitles','cache','preview','output'])
    await mkdir(path.join(dir,sub));
  await write(path.join(dir,'project.json'),p);
  await write(path.join(dir,'research','references.md'),p.sources.map(s=>'- '+s.url+' ('+s.accessed+')').join('\n'));
  await write(path.join(dir,'script','script.json'),p.scenes);
  await write(path.join(dir,'storyboard','scenes.json'),p.scenes);
  return dir;
}
async function voice(s,p,dir,key,options,reserve) {
  const file=path.join(dir,'cache',key+'.mp3');
  if(p.config.provider!=='file') {try {await fs.access(file);await duration(file);return file;} catch {}}
  if(p.config.provider==='file') { const source=path.resolve(dir,s.audioFile||''); await duration(source); return source; }
  if(options.offline) throw new GateError('OFFLINE','Network voice unavailable in offline mode');
  if(providerInfo(p.config.provider).cost==='metered') {
    checkVoicePolicy(p.config.provider,options);
    await reserve('metered-voice',options.paidCalls);
    const {synthesizePaid}=await import('./paid.mjs');
    await synthesizePaid(s.text,p.config,file); await duration(file); return file;
  }
  if(p.config.provider!=='edge') throw Error('Unsupported voice provider');
  const parts=[s.text];
  const files=[];
  for(let i=0;i<parts.length;i++) {
    const chunkFile=path.join(dir,'cache',key+'-'+i+'.mp3');
    try {await duration(chunkFile);files.push(chunkFile);continue;} catch {}
    let last;
    for(let attempt=0;attempt<1;attempt++) {
      await reserve('free-voice',options.freeCalls);
      const c=new MsEdgeTTS({connectionTimeoutMs:15000,synthesisTimeoutMs:30000});
      try {
        await c.setMetadata(p.config.voice,OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
        const safe=parts[i].replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
        const rate=String(p.config.rate||'+0%');
        const {audioStream}=rate==='+0%'?c.toStream(safe):c.toStream(safe,{rate});
        const chunks=[]; for await(const chunk of audioStream) chunks.push(chunk);
        if(!chunks.length) throw Error('No audio');
        await fs.writeFile(chunkFile,Buffer.concat(chunks)); await duration(chunkFile);
        last=null; break;
      } catch(e) {last=e;} finally {c.close();}
    }
    if(last) throw new GateError('EDGE_SYNTHESIS_FAILED','Edge TTS synthesis failed.',{retryable:true});
    files.push(chunkFile);
  }
  const list=path.join(dir,'cache',key+'-audio.txt');
  await write(list,concatList(files));
  await ffmpegCommand(['-f','concat','-safe','0','-i',list,'-c:a','libmp3lame',file]);
  await duration(file); return file;
}
export async function render(dir,options={}) {
  dir=path.resolve(dir);
  const cache=path.join(dir,'cache');
  await mkdir(cache);
  const lock=path.join(cache,'render.lock');
  let handle;
  try {handle=await fs.open(lock,'wx');}
  catch(error) {
    if(error.code!=='EEXIST') throw error;
    if(!options.resume) throw Error('Project render lock exists. Use resume after the previous process exits.');
    const recovery=await fs.open(lock+'.recovery','wx');
    try {
      const owner=Number(await fs.readFile(lock,'utf8'));
      if(!Number.isInteger(owner)||owner<=0) throw Error('Invalid lock owner; inspect the lock before recovery.');
      try {process.kill(owner,0);throw Error('A render process still owns this project.');}
      catch(probe) {if(probe.code!=='ESRCH') throw probe;}
      await fs.unlink(lock);
      handle=await fs.open(lock,'wx');
    } finally {
      await recovery.close();
      await fs.unlink(lock+'.recovery');
    }
  }
  try {
    await handle.writeFile(String(process.pid));
    return await renderProject(dir,options);
  } finally {
    await handle.close();
    await fs.unlink(lock);
  }
}

async function encodeScene(context,asset,audio,{software=false,generated=null}={}) {
  const {s,clip,track,lipFile,meta,model}=asset;
  const {p,cache,draft,style,w,h,fps,threads}=context;
  const pixel=style==='pixel-art', dataScene=s.studioVisual?.kind;
  const {duration:spoken,timeline,metrics,track:spectrum}=await analyzeVoice(audio,s.visemes,asset.alignment,
    {analyzeMusic:dataScene==='visualizer',signal:context.signal});
  const frameCount=Math.ceil(Math.max(s.seconds||0,spoken+.3)*fps);
  const seconds=frameCount/fps;
  if(seconds>120) throw new GateError('SCENE_DURATION','Scene exceeds 120 seconds: '+s.id,{blocked:true});
  const cues=s.wordTimings?timedWords(s.wordTimings,spoken):cueText(s.text,spoken);
  const animFps=pixel?12:draft?10:15;
  const sourceWidth=pixel?180:draft?360:540, sourceHeight=pixel?320:draft?640:960;
  const temp=await fs.mkdtemp(path.join(cache,'frames-'));
  let renderer=null, three, authored;
  try {
    const times=Array.from({length:Math.ceil(seconds*animFps)},(_,i)=>i/animFps);
    const filename=i=>path.join(temp,String(i).padStart(5,'0')+(pixel?'.png':'.jpg'));
    if(asset.external) {
      authored=await renderExternal(asset.external,temp,{width:w,height:h,fps,frames:frameCount,threads},
        {allowed:context.options.allowExternalRenderers,signal:context.signal});
      renderer={id:asset.external.id,sourceSha256:asset.external.files[0].sha256};
    } else if(generated?.kind==='video') {
      renderer={provider:generated.provider,mode:generated.mode,sha256:generated.sha256};
    } else if(generated?.kind==='image'||style==='product-photo') {
      const image=await photoSource(generated??asset.photo);
      if(generated) renderer={provider:generated.provider,mode:generated.mode,sha256:generated.sha256};
      for(let i=0;i<times.length;i++) {
        const svg=photoFrame(s,{image,shot:asset.shot,time:times[i],seconds,cues});
        await sharp(Buffer.from(svg)).resize(sourceWidth,sourceHeight).jpeg({quality:89}).toFile(filename(i));
      }
    } else if(pixel||dataScene||(studioStyles.includes(style)&&!usesThree(style))||s.classification==='reconstruction') {
      renderer={id:pixel?'pixel-svg':'studio-svg'};
      for(let i=0;i<times.length;i++) {
        const time=times[i];
        const svg=pixel?pixelFrame(s,time,seconds,cues):studioFrame(s,{style,time,seconds,cues,track:spectrum});
        const image=sharp(Buffer.from(svg));
        if(pixel) await image.png().toFile(filename(i));
        else await image.resize(sourceWidth,sourceHeight).jpeg({quality:89}).toFile(filename(i));
      }
    } else if(usesThree(style)) {
      const {openThree}=await import('./three-renderer.mjs');
      three=await openThree({software});
      renderer=await three.setup({scene:s,style,timeline,cues,model,seconds,width:sourceWidth,height:sourceHeight});
      for(let start=0;start<times.length;start+=10) {
        const frames=await three.capture(times.slice(start,start+10));
        await Promise.all(frames.map((data,i)=>fs.writeFile(filename(start+i),Buffer.from(data,'base64'))));
      }
    } else {
      for(let i=0;i<times.length;i++) {
        const time=times[i];
        const svg=style==='legacy'?frame(s,time,timeline):illustration(s,{style,time,seconds,cues,timeline});
        await sharp(Buffer.from(svg)).resize(sourceWidth,sourceHeight).jpeg({quality:89}).toFile(filename(i));
      }
    }
    const generatedVideo=generated?.kind==='video';
    const integerScale=Math.floor(Math.min(w/180,h/320));
    const scale=pixel?'scale='+180*integerScale+':'+320*integerScale+':flags=neighbor':
      'scale='+w+':'+h+':force_original_aspect_ratio=decrease';
    const filter='fps='+fps+','+scale+',pad='+w+':'+h+':(ow-iw)/2:(oh-ih)/2:color=0x142630,setsar=1,tpad=stop_mode=clone:stop_duration='+(generatedVideo||authored?seconds+1:1);
    const encoded=path.join(temp,'scene.mp4');
    const sourceVideo=authored?.file??(generatedVideo?generated.file:null);
    const videoInput=sourceVideo?['-protocol_whitelist','file','-f','mov','-i',sourceVideo,'-map','0:v:0']:
      authored?.sequence?['-framerate',String(fps),'-start_number','0','-i',authored.sequence]:
      ['-framerate',String(animFps),'-i',path.join(temp,pixel?'%05d.png':'%05d.jpg')];
    await ffmpegCommand([...(authored?['-xerror']:[]),...videoInput,'-vf',filter,
      '-frames:v',String(frameCount),'-an','-c:v','libx264','-preset','fast','-crf','19',
      '-threads',String(threads),'-pix_fmt','yuv420p',encoded]);
    const wav=path.join(temp,'voice.wav');
    const count=Math.round(frameCount*48000/fps);
    await ffmpegCommand(['-i',audio,'-map','0:a:0','-ac','1',
      '-af','aresample=48000,apad,atrim=end_sample='+count,'-c:a','pcm_s16le',wav]);
    await fs.rename(encoded,clip);await fs.rename(wav,track);
    await write(lipFile,timeline);
  } finally {
    try {await three?.close();} finally {await fs.rm(temp,{recursive:true,force:true});}
  }
  const info={frames:frameCount,seconds,spoken,cues,metrics,method:timeline.method,renderer};
  await atomicJson(meta,{...info,checksums:await artifactChecksums(asset)});
  return {info,cacheHit:false};
}
async function packageFilm({out,p,style,studio},timeline,media,creative,research,final) {
  const {clips,stats,captions,elapsed,results}=timeline;
  const stamp=(t,separator)=>{
    const ms=Math.round(t*1000);
    const fields=[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60];
    return fields.map(value=>String(value).padStart(2,'0')).join(':')+separator+String(ms%1000).padStart(3,'0');
  };
  const subtitle=(separator,entries=captions)=>entries.map((c,i)=>`${i+1}\n${stamp(c.start,separator)} --> ${stamp(c.end,separator)}\n${c.text}\n`).join('\n');
  const srt=subtitle(',');
  await write(path.join(out,'subtitles.srt'),srt);
  await write(path.join(out,'subtitles.vtt'),'WEBVTT\n\n'+subtitle('.'));
  const localized=new Map();
  let offset=0;
  for(const [i,scene] of p.scenes.entries()) {
    const end=offset+stats[i].seconds;
    for(const [language,text] of Object.entries(scene.alternativeCaptions??{})) {
      const tag=language.toLowerCase(), values=localized.get(tag)??[];
      values.push({start:offset,end,text});localized.set(tag,values);
    }
    offset=end;
  }
  for(const [language,entries] of localized)
    await write(path.join(out,'subtitles.'+language+'.vtt'),'WEBVTT\n\n'+subtitle('.',entries));
  const references=(p.sources||[]).map(s=>'- '+s.url+' ('+s.accessed+')'+(s.claim?' '+s.claim:'')).join('\n');
  await write(path.join(out,'references.md'),references);
  await write(path.join(out,'credits.md'),['Original procedural art and production utilities.',
    'Audio provider: '+p.config.provider,...p.scenes.flatMap(s=>[s.model,s.photo,s.audioCredit].filter(Boolean)
      .map(asset=>[asset.credit??asset.creator,asset.license,asset.source].filter(Boolean).join(' / ')))].join('\n'));
  const title=p.title??p.topic, description=p.description??p.topic;
  const hashtags=p.hashtags??['#สารคดี','#แอนิเมชัน'];
  await write(path.join(out,'caption.txt'),(p.caption??description)+'\n'+hashtags.join(' '));
  await write(path.join(out,'publishing.json'),{title,description,hashtags,style,
    platform:studio.route.platform,series:studio.series?.series??null,episode:studio.series?.episode.id??null});
  const thumbs=[];
  for(let i=0;i<clips.length;i++) {
    const {buffer}=await ffmpegCommand(['-ss',String(stats[i].seconds/2),'-i',clips[i],'-frames:v','1','-f','image2pipe','-vcodec','png','pipe:1'],{stdout:true});
    if(i===0) await sharp(buffer).resize(360,640,{fit:'contain',background:'#142630'}).png().toFile(path.join(out,'thumbnail.png'));
    thumbs.push({input:await sharp(buffer).resize(180,320,{fit:'contain',background:'#142630'}).png().toBuffer(),left:i%3*180,top:Math.floor(i/3)*320});
  }
  await sharp({create:{width:540,height:Math.ceil(clips.length/3)*320,channels:3,background:'#142630'}})
    .composite(thumbs).png().toFile(path.join(out,'contact-sheet.png'));
  const qa={...media,style,plannedDuration:elapsed,scenes:stats,video:final};
  await write(path.join(out,'qa.json'),qa);
  await exportMetadata(out,p,qa,creative,research,results,srt,subtitle('.'),studio);
  return qa;
}

async function artifactChecksums({clip,track,lipFile}) {
  const [video,voice,alignment]=await Promise.all([clip,track,lipFile].map(digest));
  return {video,voice,alignment};
}

async function cacheBytes(cache) {
  const entries=await fs.readdir(cache,{withFileTypes:true});
  const sizes=await Promise.all(entries.filter(entry=>entry.isFile()).map(async entry=>{
    try {return (await fs.stat(path.join(cache,entry.name))).size;}
    catch(error) {if(error.code==='ENOENT') return 0;throw error;}
  }));
  return sizes.reduce((sum,n)=>sum+n,0);
}

async function inspectScene(asset) {
  let found=false;
  try {
    const info=JSON.parse(await fs.readFile(asset.meta,'utf8'));
    found=true;
    if(!Number.isInteger(info.frames)||info.frames<1||!Array.isArray(info.cues)||
      !Number.isFinite(info.seconds)||!Number.isFinite(info.spoken)) throw Error('Invalid cache metadata');
    const checksums=await artifactChecksums(asset);
    if(info.checksums) {
      if(Object.keys(checksums).some(key=>checksums[key]!==info.checksums[key])) throw Error('Checksum mismatch');
    } else {
      await ffmpegCommand(['-xerror','-i',asset.clip,'-i',asset.track,'-map','0:v:0','-map','1:a:0','-f','null','-']);
      const timeline=JSON.parse(await fs.readFile(asset.lipFile,'utf8'));
      if(!Array.isArray(timeline.frames)||!timeline.frames.length) throw Error('Missing alignment');
      await atomicJson(asset.meta,{...info,checksums});
    }
    const {checksums:_,...publicInfo}=info;
    return {info:publicInfo,cacheHit:true,problem:null};
  } catch(error) {
    return {info:null,cacheHit:false,problem:found?'CACHE_INTEGRITY':null};
  }
}

async function prepareScene(context,s,shot) {
  const {dir,style,cache,w,h,fps}=context;
  const p=sceneVoice(context.p,s);
  const providers=context.providerScenes.get(s.id);
  const footage=context.studio.footage.get(s.id);
  const external=context.studio.external.get(s.id);
  let audioHash='';
  if(p.config.provider==='file') audioHash=hash((await fs.readFile(path.resolve(dir,s.audioFile))).toString('base64'));
  const settings=[p.config.voice,p.config.rate,p.config.provider,s.audioFile||'',audioHash];
  if(p.config.provider==='gemini') settings.push(p.config.geminiVoice);
  if(p.config.provider==='elevenlabs') settings.push(p.config.elevenVoiceId);
  const vk=hash(['voice-v1',pronunciationText(s.text,p.pronunciation),...settings]);
  let model,photo;
  if(s.model) {
    if(!usesThree(style)) throw new GateError('MODEL_STYLE','Model requires a Three.js style',{blocked:true});
    model=await (await import('./three-renderer.mjs')).prepareModel(dir,s.model);
  }
  if(style==='product-photo') photo=await preparePhoto(dir,s.photo);
  const version=usesThree(style)?'three-v5':['motion-graphics','infographic','whiteboard'].includes(style)?
    'diagram-v4':photo?'photo-v1':'renderer-v3';
  const fields=[studioStyles.includes(style)||s.studioVisual||s.classification==='reconstruction'?'studio-v1':version,
    style,s,w,h,fps,vk,model&&hash(model),p.config.software===true];
  if(photo) fields.push(photo.sha256,shot);
  if(s.fallbackAudioFile) fields.push(await digest(path.resolve(dir,s.fallbackAudioFile)));
  if(footage) fields.push(footage.sha256);
  if(external) fields.push(externalFingerprint(external));
  if(providers.media||providers.alignment) fields.push(inputFingerprint(providers));
  const key=hash(fields);
  const asset={s,shot,model,photo,vk,key,alignment:providers.alignment,clip:path.join(cache,key+'.mp4'),meta:path.join(cache,key+'.json'),
    track:path.join(cache,key+'.wav'),lipFile:path.join(cache,key+'-lip.json')};
  asset.footage=footage;
  asset.external=external;
  const reference=providers.media?.reference;
  if(reference) asset.generationReference={sha256:reference.sha256,credit:reference.credit,license:reference.license};
  asset.cached=await inspectScene(asset);
  if(providers.media&&asset.cached.info) {
    const generated=await cachedMedia(mediaCacheFile(s.id,providers.media,cache));
    if(!generated||asset.cached.info.renderer?.sha256!==generated.sha256)
      asset.cached={info:null,cacheHit:false,problem:'MEDIA_CACHE_CHANGED'};
  }
  return asset;
}

const task=(id,deps,run,validate,input={},retries=0)=>({id,deps,run,validate,input,retries});
const result=(evidence,status='COMPLETED',validation='PASS')=>({evidence,status,validation});

function sceneTasks(context,scene,index) {
  const {dir,options,style}=context;
  const p=sceneVoice(context.p,scene);
  const id=stage=>scene.id+':'+stage;
  const asset=id('assets'), speech=id('voice'), motion=id('motion'), qc=id('quality'), repair=id('repair');
  const plan=context.providerScenes.get(scene.id).media;
  const generation=plan?mediaTask(scene.id,plan,context.cache,options,[asset]):null;
  const generatedDeps=generation?[generation.id]:[];
  const getGenerated=get=>generation?get(generation.id):get(asset).footage;
  return [
    task(asset,['scene-plan'],({get})=>prepareScene(context,scene,get('scene-plan')[index].shot),
      data=>result({scene:scene.id,key:data.key,assetSha256:data.external?.files[0].sha256??data.photo?.sha256??null,
        cacheProblem:data.cached.problem}),{scene:scene.id}),
    {...task(speech,[asset],async({get,reserve})=>{
      const data=get(asset);
      if(data.cached.info) return {audio:null,provider:'scene-cache'};
      let selected=p.config.provider;
      const audio=await withFallback(selected,scene.fallbackAudioFile?'file':null,
        provider=>{
          selected=provider;
          const input={...scene,text:pronunciationText(scene.text,p.pronunciation)};
          return voice(provider===p.config.provider?input:{...input,audioFile:scene.fallbackAudioFile},
            {...p,config:{...p.config,provider}},dir,data.vk,options,reserve);
        });
      return {audio,provider:selected};
    },async value=>result({provider:value.provider,sha256:value.audio?await digest(value.audio):null},
      value.audio?'COMPLETED':'CACHED'),{scene:scene.id},
      providerInfo(p.config.provider).cost==='metered'?0:context.limits.retries),
      restartSafe:providerInfo(p.config.provider).cost!=='metered'},
    ...(generation?[generation]:[]),
    task(motion,[asset,speech,...generatedDeps],async({get})=>{
      const data=get(asset);
      if(data.cached.info) return data.cached;
      if(await cacheBytes(context.cache)>context.limits.cacheMiB*1024*1024)
        throw new GateError('CACHE_BUDGET','Cache is above its configured storage budget.',{blocked:true});
      const generated=getGenerated(get);
      try {return await encodeScene(context,data,get(speech).audio,{software:p.config.software===true,generated});}
      catch(error) {
        if(data.external||generated||!usesThree(style)||p.config.software||!/WebGL|browserType\.launch|context lost/i.test(error.message)) throw error;
        const rendered=await encodeScene(context,data,get(speech).audio,{software:true});
        return {...rendered,fallback:'software'};
      }
    },value=>result({frames:value.info.frames,cacheHit:value.cacheHit,renderer:value.info.renderer,
      fallback:value.fallback??null},value.cacheHit?'CACHED':'COMPLETED'),{scene:scene.id}),
    task(qc,[asset,motion],async({get})=>{
      const data=get(asset);
      const verified=await inspectScene(data);
      return {passed:verified.info!==null,problem:verified.problem,checksums:verified.info?await artifactChecksums(data):null};
    },value=>result(value,'COMPLETED',value.passed?'PASS':'REPAIR_REQUIRED'),{scene:scene.id}),
    task(repair,[asset,speech,motion,qc,...generatedDeps],async({get,reserve})=>{
      const data=get(asset), quality=get(qc);
      let rendered=get(motion), fixed=data.cached.problem;
      if(!quality.passed) {
        const audio=get(speech).audio??await voice({...scene,text:pronunciationText(scene.text,p.pronunciation)},
          p,dir,data.vk,options,reserve);
        rendered=await encodeScene(context,data,audio,{software:p.config.software===true,generated:getGenerated(get)});
        if(!(await inspectScene(data)).info) throw new GateError('SCENE_QUALITY','Scene failed integrity check following repair.');
        fixed=quality.problem??'SCENE_QUALITY';
      }
      const generated=getGenerated(get);
      return {...rendered,scene:scene.id,clip:data.clip,track:data.track,lipFile:data.lipFile,repair:fixed,
        visualIntent:scene.visualIntent??null,assetIdentity:generated?{
          scene:scene.id,provider:generated.provider,mode:generated.mode,sha256:generated.sha256,
          reference:data.generationReference,credit:generated.credit,license:generated.license
        }:data.external?{scene:scene.id,provider:data.external.id,sha256:data.external.files[0].sha256,
          credit:data.external.credit,license:data.external.license}:
          data.photo?{scene:scene.id,sha256:data.photo.sha256,credit:scene.photo.credit,license:scene.photo.license}:null};
    },value=>result({frames:value.info.frames,cacheHit:value.cacheHit,repair:value.repair,
      reason:value.repair?'SCENE_ARTIFACT_REBUILT':'SCENE_QUALITY_PASSED',
      assetIdentity:value.assetIdentity},value.repair?'COMPLETED':'SKIPPED'),{scene:scene.id})
  ];
}

function pronunciationText(text,dictionary) {
  if(!dictionary) return text;
  if(typeof dictionary!=='object'||Array.isArray(dictionary)||Object.keys(dictionary).length>100)
    throw new GateError('PRONUNCIATION_DICTIONARY','Pronunciation dictionary must contain at most 100 entries.',{blocked:true});
  for(const [written,spoken] of Object.entries(dictionary).sort((a,b)=>b[0].length-a[0].length)) {
    if(!written||typeof spoken!=='string'||spoken.length>100)
      throw new GateError('PRONUNCIATION_ENTRY','Invalid pronunciation entry.',{blocked:true});
    text=text.replaceAll(written,()=>spoken);
  }
  return text;
}

function buildTimeline(results,fps) {
  let totalFrames=0;
  const captions=[],stats=[];
  for(const value of results) {
    const {scene,cacheHit,info,lipFile,visualIntent}=value;
    stats.push({id:scene,cacheHit,...info,lipTimeline:lipFile,visualIntent});
    for(const cue of info.cues)
      captions.push({start:totalFrames/fps+cue.start,end:totalFrames/fps+cue.end,text:cue.lines.join('\n')});
    totalFrames+=info.frames;
  }
  return {clips:results.map(value=>value.clip),tracks:results.map(value=>value.track),
    stats,captions,totalFrames,elapsed:totalFrames/fps,results};
}

async function exportMetadata(out,p,qa,creative,research,results,srt,vtt,studio) {
  const caption=p.caption??p.description??p.topic;
  const hashtags=p.hashtags??['#สารคดี','#แอนิเมชัน'];
  const docs={
    'qa-report.json':qa,'captions.srt':srt,'captions.vtt':'WEBVTT\n\n'+vtt,
    'publishing-caption.txt':caption+'\n'+hashtags.join(' '),'storyboard.json':creative.storyboard,
    'script.md':p.scenes.map(s=>'## '+s.id+'\n\n'+s.text).join('\n\n'),'research-report.json':research,
    'project-manifest.json':{
      id:p.id,request:p.topic,workflowVersion:2,status:'COMPLETED',style:qa.style,styleBible:creative.bible,
      route:studio.route,episodeContextSha256:studio.series?.contextSha256??null,
      scenes:creative.storyboard,assets:results.map(value=>value.assetIdentity).filter(Boolean),
      provider:p.config.provider,checkpoint:'../harness/checkpoint.json',quality:'qa-report.json',output:'final.mp4'
    }
  };
  await Promise.all(Object.entries(docs).map(([name,data])=>write(path.join(out,name),data)));
}

async function renderProject(dir,input) {
  const {draft=false,style:override,resume=false,stopAfter,signal}=input;
  const p=JSON.parse(await fs.readFile(path.join(dir,'project.json'),'utf8'));
  validate(p);
  const options={allowPaid:input.allowPaid===true,offline:input.offline===true,
    paidCalls:bounded(input.paidCalls,0,0,500),freeCalls:bounded(input.freeCalls,100,0,1000)};
  if(input.allowCloudMedia===true) options.allowCloudMedia=true;
  if(input.allowExternalRenderers===true) options.allowExternalRenderers=true;
  const w=draft?360:p.config.width,h=draft?640:p.config.height,fps=draft?15:p.config.fps;
  if(![w,h].every(value=>Number.isInteger(value)&&value>=2&&value<=3840&&value%2===0)||
     !Number.isInteger(fps)||fps<10||fps>60) throw Error('Invalid dimensions or frame rate');
  const route=requestRoute(p.topic,p.scenes.some(scene=>scene.photo));
  const selection=override??p.config.style??'legacy';
  const style=selection==='auto'?(p.studio?routeStudio(p.topic,{hasPhoto:p.scenes.some(scene=>scene.photo),scenes:p.scenes}).style:route.style):selection;
  if(style==='pixel-art'&&(w<180||h<320)) throw new GateError('PIXEL_RESOLUTION','Pixel art requires room for integer scaling.',{blocked:true});
  const studio=await prepareStudio(dir,p,style,options);
  const limits={jobs:bounded(input.jobs??p.config.jobs,1,1,Math.min(4,os.availableParallelism())),
    retries:bounded(input.retries??p.config.retries,1,0,2),
    cacheMiB:bounded(input.cacheMiB??p.config.cacheMiB,4096,32,32768),
    threads:bounded(p.config.threads,2,1,32),paidCalls:options.paidCalls,freeCalls:options.freeCalls};
  limits.threads=Math.min(limits.threads,Math.max(1,Math.floor(os.availableParallelism()/limits.jobs)));
  if(usesThree(style)) limits.jobs=1; // One browser/GPU scene per project.
  const cache=path.join(dir,'cache'), out=path.join(dir,draft&&style!=='legacy'?'preview':'output');
  const providerScenes=new Map(await Promise.all(p.scenes.map(async scene=>[scene.id,await providerInputs(dir,scene)])));
  const enabled=[...providerScenes].filter(([,entry])=>entry.media||entry.alignment);
  const context={dir,p,options,limits,style,cache,out,draft,w,h,fps,threads:limits.threads,providerScenes,studio,signal};
  const candidate=path.join(out,'final.pending.mp4');
  const final=path.join(out,'final.mp4');
  const sceneNodes=p.scenes.flatMap((scene,i)=>sceneTasks(context,scene,i));
  const repairNodes=p.scenes.map(scene=>scene.id+':repair');
  const tasks=[
    task('interpret',[],()=>({...route,style,studio:studio.route,series:studio.series?.contextSha256??null}),value=>result(value)),
    task('capabilities',['interpret'],()=>{
      if(options.offline&&options.allowPaid) throw new GateError('OFFLINE_METERED','Offline workflow cannot authorize metered calls.',{blocked:true});
      if(route.needsPhoto&&!override&&selection==='auto') throw new GateError('PHOTO_REQUIRED','Supply a licensed product photo for this workflow.',{blocked:true});
      for(const plan of studio.external.values()) assertExternalReady(plan,options.allowExternalRenderers);
      for(const [,entry] of enabled) {
        assertAlignmentReady(entry.alignment);
        if(entry.media) {
          if(style==='product-photo') throw new GateError('MEDIA_PRODUCT_STYLE','Generated media is separate from the product-photo preservation workflow.',{blocked:true});
          mediaPolicy(entry.media,options);
        }
      }
      return checkVoicePolicy(p.config.provider,options);
    },provider=>result({voice:provider.id,cost:provider.cost,renderer:studio.renderer.id,limits})),
    task('research',['capabilities'],()=>researchReport(p.sources),
      data=>result({sources:data.references.length,claims:data.supportedClaimCount,semanticReview:data.claimReview},
        data.references.length?'COMPLETED':'SKIPPED',data.references.length?'METADATA_PASS':'NO_FACTUAL_SOURCES_SUPPLIED')),
    task('creative',['research'],()=>creativePlan(p,style),value=>result({styleBible:value.bible})),
    task('script',['research'],()=>p.scenes.map(s=>({id:s.id,text:s.text})),
      value=>result({scenes:value.length,scriptSha256:hash(value)})),
    task('storyboard',['creative','script'],({get})=>get('creative').storyboard,
      value=>result({shotCount:value.length,storyboardSha256:hash(value)})),
    task('scene-plan',['storyboard'],({get})=>get('storyboard'),value=>result({scenes:value.map(shot=>shot.id)})),
    ...sceneNodes,
    task('audio-mix',repairNodes,async({get})=>{
      const timeline=buildTimeline(repairNodes.map(get),fps);
      const list=path.join(cache,'voice-concat.txt');
      await write(list,concatList(timeline.tracks));
      const music=p.scenes.some(scene=>['visualizer','lyrics'].includes(scene.studioVisual?.kind))?null:
        path.join(cache,'music-'+hash(['music-v2',timeline.elapsed,timeline.stats.map(x=>x.seconds)])+'.wav');
      if(music) {try {await fs.access(music);} catch {await compose(music,timeline.elapsed,timeline.stats.map(x=>x.seconds));}}
      const master=path.join(cache,'master.wav');
      await mixAudio(list,music,master);
      return {...timeline,master};
    },async value=>result({frames:value.totalFrames,plannedSeconds:value.elapsed,masterSha256:await digest(value.master)})),
    task('render',['audio-mix'],async({get})=>{
      const timeline=get('audio-mix'),list=path.join(cache,'concat.txt');
      await mkdir(out);
      await write(list,concatList(timeline.clips));
      await ffmpegCommand(['-f','concat','-safe','0','-i',list,'-i',timeline.master,'-map','0:v:0','-map','1:a:0',
        '-af','apad,atrim=duration='+timeline.elapsed,'-t',String(timeline.elapsed),'-c:v','copy','-c:a','aac','-b:a','160k','-movflags','+faststart',candidate]);
      return candidate;
    },async file=>result({candidateSha256:await digest(file)})),
    task('final-quality',['render','audio-mix'],async({get})=>{
      const media=await measureFinal(get('render')),timeline=get('audio-mix');
      if(media.width!==w||media.height!==h||media.frames!==timeline.totalFrames||Math.abs(media.duration-timeline.elapsed)>.05||
        Math.abs(media.fps-fps)>.05||!Number.isFinite(media.integratedLufs)||Math.abs(media.integratedLufs+16)>2||
        !Number.isFinite(media.truePeakDbtp)||media.truePeakDbtp>-.8||media.blackSegments.length)
        throw new GateError('FINAL_QUALITY','Output failed technical QA: '+JSON.stringify(media));
      return media;
    },media=>result(media)),
    task('export',['render','audio-mix','final-quality','creative','research'],async({get})=>{
      const stage=await fs.mkdtemp(path.join(out,'.package-'));
      try {
        const qa=await packageFilm({...context,out:stage},get('audio-mix'),get('final-quality'),get('creative'),get('research'),final);
        const manifest={'final.mp4':await digest(get('render'))};
        for(const name of await fs.readdir(stage)) manifest[name]=await digest(path.join(stage,name));
        await atomicJson(path.join(stage,'sha256.json'),manifest);
        for(const name of await fs.readdir(stage)) await fs.rename(path.join(stage,name),path.join(out,name));
        await fs.rename(get('render'),final);
        return qa;
      } finally {await fs.rm(stage,{recursive:true,force:true});}
    },async qa=>result({videoSha256:await digest(qa.video),projectManifest:'project-manifest.json',
      contactSheet:'contact-sheet.png',quality:'qa-report.json'}))
  ];
  const inputs=[1,p,w,h,fps,style,options,limits];
  if(studio.series) inputs.push(studio.series.contextSha256);
  if(studio.footage.size) inputs.push([...studio.footage].map(([id,file])=>[id,file.sha256]));
  if(studio.external.size) inputs.push([...studio.external].map(([id,plan])=>[id,externalFingerprint(plan)]));
  if(enabled.length) inputs.push(enabled.map(([id,entry])=>[id,inputFingerprint(entry)]));
  const harness=await openHarness(dir,{fingerprint:hash(inputs),limits,resume,stopAfter,signal});
  const finished=await harness.run(tasks);
  return finished.outputs.get('export')??{status:finished.status,checkpoint:harness.checkpoint};
}

export async function dryRunProviders(dir,input={}) {
  dir=path.resolve(dir);
  const p=JSON.parse(await fs.readFile(path.join(dir,'project.json'),'utf8'));
  validate(p);
  const options={...input,dryRun:true};
  const style=p.config.style&&p.config.style!=='auto'?p.config.style:p.config.style==='auto'?
    (p.studio?routeStudio(p.topic,{scenes:p.scenes,hasPhoto:p.scenes.some(scene=>scene.photo)}).style:
      requestRoute(p.topic,p.scenes.some(scene=>scene.photo)).style):'legacy';
  const studio=await prepareStudio(dir,p,style,options);
  const scenes=await Promise.all(p.scenes.map(async scene=>[scene.id,await providerInputs(dir,scene,options)]));
  const tasks=scenes.flatMap(([id,entry])=>[
    task(id+':provider-check',[],async()=>{
      const checked=await checkProviderInput({alignment:entry.alignment},options);
      const renderer=studio.external.get(id);
      return {...checked,renderer:renderer?externalDiagnostics(renderer,options.allowExternalRenderers):null};
    },
      checked=>result(checked)),
    mediaTask(id,entry.media,path.join(dir,'cache'),options,[id+':provider-check'])
  ]);
  const harness=await openHarness(dir,{fingerprint:hash(scenes.map(([id,entry])=>[id,inputFingerprint(entry),
    studio.external.has(id)?externalFingerprint(studio.external.get(id)):null])),
    limits:{jobs:1,retries:0},namespace:'provider-dry-run'});
  const {status,outputs}=await harness.run(tasks);
  return {status,dryRun:true,checkpoint:harness.checkpoint,studio:studio.route,series:studio.series?.contextSha256??null,scenes:scenes.map(([id])=>({
    id,alignment:outputs.get(id+':provider-check').alignment,renderer:outputs.get(id+':provider-check').renderer,
    media:outputs.get(id+':generate')?.dryRun.media??null
  }))};
}
