import fs from 'node:fs/promises';
import {atomicJson,GateError} from './harness.mjs';
import {hash} from './scene.mjs';
import {contained} from './ai-media.mjs';

const idPattern=/^[a-z][a-z0-9-]{0,63}$/;
const episodeOrder=e=>e.season*10000+e.episode;
const fail=(code,message)=>{throw new GateError(code,message,{blocked:true});};
const text=(value,limit=2000)=>typeof value==='string'&&value.trim()&&value.length<=limit;
const record=value=>value&&typeof value==='object'&&!Array.isArray(value);

export function validateSeries(document) {
  if(document?.schema!==1||!idPattern.test(document.id??'')||!text(document.title,200)||
    !record(document.bible)||!Array.isArray(document.episodes)||document.episodes.length>400)
    fail('SERIES_SCHEMA','Invalid series state.');
  const {characters,world}=document.bible;
  if(!record(characters)||!record(world)||Object.keys(characters).length>100||
    Object.keys(world).length>250||!Object.entries(characters).every(([key,c])=>idPattern.test(key)&&
    text(c?.appearance)&&text(c?.wardrobe)&&text(c?.personality)&&text(c?.voice,100)))
    fail('SERIES_BIBLE','Characters require appearance, wardrobe, personality and voice.');
  if(!Object.entries(world).every(([key,value])=>idPattern.test(key)&&text(value)))
    fail('SERIES_WORLD','World entries must have IDs and textual descriptions.');
  const positions=new Set();
  const identifiers=new Set();
  for(const episode of document.episodes) {
    if(!idPattern.test(episode?.id??'')||!Number.isInteger(episode.season)||episode.season<1||episode.season>99||
      !Number.isInteger(episode.episode)||episode.episode<1||episode.episode>999||
      positions.has(episodeOrder(episode))||identifiers.has(episode.id)||
      !text(episode.logline)||!Array.isArray(episode.cast)||!Array.isArray(episode.dependsOn)||
      !Array.isArray(episode.reads)||!record(episode.writes)||
      !episode.cast.every(key=>Object.hasOwn(characters,key))||
      !episode.reads.every(key=>idPattern.test(key))||
      !Object.entries(episode.writes).every(([key,value])=>idPattern.test(key)&&text(value)))
      fail('EPISODE_SCHEMA','Invalid or duplicate episode or season position.');
    positions.add(episodeOrder(episode));identifiers.add(episode.id);
  }
  const ordered=[...document.episodes].sort((a,b)=>episodeOrder(a)-episodeOrder(b));
  const known=new Set(), facts=new Set(Object.keys(world));
  for(const episode of ordered) {
    if(episode.dependsOn.some(key=>!known.has(key))||episode.reads.some(key=>!facts.has(key)))
      fail('EPISODE_DEPENDENCY','Episode references unknown or future continuity: '+episode.id);
    known.add(episode.id);
    for(const key of Object.keys(episode.writes)) facts.add(key);
  }
  return ordered;
}

export function episodeContext(document,id) {
  const ordered=validateSeries(document);
  const episode=ordered.find(entry=>entry.id===id);
  if(!episode) fail('EPISODE_UNKNOWN','Episode is absent from the approved series state.');
  const earlier=ordered.filter(entry=>episodeOrder(entry)<episodeOrder(episode));
  const latest=Object.assign(Object.create(null),document.bible.world,...earlier.map(entry=>entry.writes));
  const cast=Object.fromEntries(episode.cast.map(key=>[key,document.bible.characters[key]]));
  const facts=Object.fromEntries(episode.reads.map(key=>[key,latest[key]]));
  const upstream=earlier.filter(entry=>episode.dependsOn.includes(entry.id)).map(entry=>({
    id:entry.id,logline:entry.logline,recap:entry.recap??null,cliffhanger:entry.cliffhanger??null
  }));
  const content={series:document.id,episode,cast,facts,upstream};
  return {...content,contextSha256:hash(content)};
}

export function seriesChanges(previous,next) {
  const old=validateSeries(previous);
  const updated=validateSeries(next);
  if(previous.id!==next.id) fail('SERIES_ID','Series IDs differ.');
  const prior=new Map(old.map(episode=>[episode.id,episodeContext(previous,episode.id).contextSha256]));
  const invalid=new Set(updated.filter(episode=>prior.has(episode.id)&&
    prior.get(episode.id)!==episodeContext(next,episode.id).contextSha256).map(episode=>episode.id));
  for(const episode of updated)
    if(episode.dependsOn.some(id=>invalid.has(id))) invalid.add(episode.id);
  const existing=new Set(updated.map(episode=>episode.id));
  return {invalidated:[...invalid],added:updated.filter(episode=>!prior.has(episode.id)).map(episode=>episode.id),
    removed:old.filter(episode=>!existing.has(episode.id)).map(episode=>episode.id)};
}

export async function readSeries(file) {
  if((await fs.stat(file)).size>2*1024*1024) fail('SERIES_SIZE','Series JSON exceeds 2 MiB.');
  const document=JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''));
  validateSeries(document);
  return document;
}

export async function bindSeries(dir,binding) {
  if(!binding) return null;
  if(!/^[a-f0-9]{64}$/.test(binding.contextSha256??'')) fail('SERIES_BINDING','Pin the approved episode context SHA-256.');
  const file=await contained(dir,binding.file);
  const value=episodeContext(await readSeries(file),binding.episode);
  if(value.contextSha256!==binding.contextSha256) fail('SERIES_STALE','Episode continuity changed; review and approve the new context.');
  return value;
}

export async function saveSeries(file,next,expected) {
  validateSeries(next);
  const lock=await fs.open(file+'.lock','wx');
  try {
    let existing;
    try {existing=await readSeries(file);} catch(error) {if(error.code!=='ENOENT') throw error;}
    if((existing?hash(existing):'new')!==expected)
      fail('SERIES_CONFLICT','Series state changed; inspect the latest revision before writing.');
    const impact=existing?seriesChanges(existing,next):{invalidated:[],added:next.episodes.map(e=>e.id),removed:[]};
    await atomicJson(file,next);
    return {revision:hash(next),...impact};
  } finally {
    await lock.close();
    await fs.unlink(file+'.lock');
  }
}
