import {GateError,digest} from './harness.mjs';
import path from 'node:path';
import fs from 'node:fs/promises';
import {contained} from './ai-media.mjs';
import {bindSeries} from './series.mjs';
import {rendererFor,routeStudio} from './studio-route.mjs';
import {validateStudioScene} from './studio-visual.mjs';
import {prepareExternalRenderer} from './external-renderers.mjs';

const blocked=(code,message)=>new GateError(code,message,{blocked:true});
const speakerId=/^[a-z][a-z0-9-]{0,63}$/;
const voiceId=/^[A-Za-z0-9][A-Za-z0-9-]{1,99}$/;

export function screenplayScenes(scenes) {
  return scenes.flatMap(scene=>{
    if(!scene.dialogue) return [scene];
    if(!Array.isArray(scene.dialogue)||!scene.dialogue.length||scene.dialogue.length>20||
      scene.dialogue.some(turn=>!speakerId.test(turn?.speaker??'')||typeof turn?.text!=='string'||!turn.text.trim()||
        (turn.seconds!==undefined&&(!Number.isFinite(turn.seconds)||turn.seconds<0||turn.seconds>120))))
      throw blocked('DIALOGUE','Dialogue requires ordered turns with speaker and text.');
    if(['audioFile','alignment','visemes','wordTimings'].some(key=>scene[key]!==undefined))
      throw blocked('DIALOGUE_AUDIO','Put per-line voice, alignment and timing on individual scenes.');
    const {dialogue,...stage}=scene;
    return dialogue.map((turn,i)=>({...stage,shot:stage.shot??('dialogue-'+(i+1)),
      speaker:turn.speaker,text:turn.text,seconds:turn.seconds??(stage.seconds===undefined?undefined:stage.seconds/dialogue.length)}));
  });
}

export function sceneVoice(project,scene) {
  if(!scene.speaker) return project;
  const registry=project.studio?.speakers;
  const voice=registry&&Object.hasOwn(registry,scene.speaker)?registry[scene.speaker]:null;
  if(!speakerId.test(scene.speaker)||!voiceId.test(voice??''))
    throw blocked('VOICE_IDENTITY','Unknown or invalid registered speaker: '+scene.speaker);
  if(project.config.provider!=='edge') return project;
  return {...project,config:{...project.config,voice}};
}

export async function prepareStudio(dir,p,style,options={}) {
  let renderer=rendererFor(style);
  if(renderer.status==='BLOCKED') {
    if(!p.scenes.every(scene=>scene.footage||scene.renderer))
      throw blocked('RENDERER_UNAVAILABLE','Requested style requires licensed footage or a matching renderer: '+style);
    renderer={id:p.scenes.some(scene=>scene.renderer)?'authored-scene':'licensed-footage',status:'IMPLEMENTED',needs:[]};
  }
  const series=await bindSeries(dir,p.studio?.series);
  const footage=new Map(), external=new Map();
  for(const scene of p.scenes) {
    validateStudioScene(scene,p.sources);
    if(p.studio?.editorial==='factual'&&!['fact','reconstruction'].includes(scene.classification))
      throw blocked('FACT_CLASSIFICATION','Factual projects require explicit fact or reconstruction labels for every scene.');
    if(p.studio?.editorial==='factual'&&scene.classification==='reconstruction'&&
      (!Array.isArray(scene.sourceIndices)||!scene.sourceIndices.length||
        scene.sourceIndices.some(i=>!Number.isInteger(i)||!p.sources?.[i])))
      throw blocked('RECONSTRUCTION_SOURCE','Historical reconstruction needs a source index and a visible reconstruction label.');
    const voice=sceneVoice(p,scene);
    if((style==='pixel-art'||scene.classification==='reconstruction')&&scene.generation)
      throw blocked('VISUAL_QA','Pixel art and reconstruction labels require a local render path.');
    if(scene.renderer) {
      if(scene.generation||scene.footage||scene.photo||scene.model||scene.pixel||scene.studioVisual||
        ['pixel-art','product-photo'].includes(style)||scene.classification==='reconstruction')
        throw blocked('RENDERER_CONFLICT','Choose one visual source. Built-in photo, pixel and reconstruction gates require their own render path.');
      external.set(scene.id,await prepareExternalRenderer(dir,scene.renderer,options.env));
    }
    if(scene.footage) {
      if(scene.generation||style==='pixel-art'||scene.classification==='reconstruction')
        throw blocked('FOOTAGE_CONFLICT','Footage cannot replace a generation, pixel art or labelled reconstruction scene.');
      const source=scene.footage;
      if(typeof source.credit!=='string'||!source.credit.trim()||
        typeof source.license!=='string'||!source.license.trim())
        throw blocked('FOOTAGE_LICENSE','Footage requires source credit and license.');
      const file=await contained(dir,source.file);
      if(path.extname(file).toLowerCase()!=='.mp4'||(await fs.stat(file)).size>512*1024*1024)
        throw blocked('FOOTAGE_FORMAT','Use a source MP4 of up to 512 MiB.');
      const header=Buffer.alloc(8);
      const handle=await fs.open(file,'r');
      try {await handle.read(header,0,8,0);} finally {await handle.close();}
      if(header.toString('ascii',4)!=='ftyp') throw blocked('FOOTAGE_FORMAT','Expected an MP4 signature.');
      footage.set(scene.id,{file,sha256:await digest(file),kind:'video',provider:'licensed-footage',
        mode:'supplied-clip',credit:source.credit,license:source.license});
    }
    if(style==='pixel-art'&&!scene.pixel) throw blocked('PIXEL_MISSING','Every pixel-art scene requires a tilemap and sprite data.');
    if(scene.speaker&&series&&(!Object.hasOwn(series.cast,scene.speaker)||
      (p.config.provider==='edge'&&voice.config.voice!==series.cast[scene.speaker].voice)))
      throw blocked('SERIES_VOICE','Speaker does not match the approved episode cast.');
    if(['lyrics','visualizer'].includes(scene.studioVisual?.kind)){
      if(p.config.provider!=='file'||!scene.audioCredit?.creator||!scene.audioCredit?.license)
        throw blocked('MUSIC_LICENSE','Lyrics/visualizer scenes require local audio with creator and license.');
      await contained(dir,scene.audioFile);
    }
  }
  const route=routeStudio(p.topic??'Video project',{...options,style,
    hasPhoto:p.scenes.some(scene=>scene.photo),hasAudio:p.config.provider==='file'});
  const blockers=route.renderer.status==='BLOCKED'?route.blockers.filter(reason=>!route.renderer.needs.includes(reason)):route.blockers;
  if(external.size) renderer={...renderer,external:[...new Set([...external.values()].map(plan=>plan.id))]};
  return {route:{...route,renderer,blockers},series,renderer,footage,external};
}
