import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {contained} from './ai-media.mjs';
import {GateError,digest} from './harness.mjs';
import {validateVisemes} from './lip-sync.mjs';
import {installedFile,runLocal} from './local-engine.mjs';

const silence=new Set(['','sil','sp','spn','<eps>','<sil>']);
const closed=new Set(['p','ph','pʰ','b','m','ʔ']);
const rounded=new Set(['o','u','ɔ','w','ua','uə','ʊ','ɒ']);
const wide=new Set(['i','e','ɛ','j','y','ia','iə','ɪ','æ']);
const modifiers=/[˥˦˧˨˩ːˑʼˀ\u0300\u0301\u0302\u0303\u0304\u030c\u0329\u032f\u035c\u0361\u031a]/gu;
const normalPhone=label=>label.normalize('NFD').trim().toLowerCase().replace(modifiers,'');

function phoneShape(base) {
  if(silence.has(base)||closed.has(base)) return 'closed';
  if(rounded.has(base)) return 'round';
  if(wide.has(base)) return 'wide';
  return 'open';
}
export const thaiPhoneShape=label=>phoneShape(normalPhone(label));

function phoneOpening(base,shape) {
  if(shape==='closed') return 0;
  if(shape==='round'||shape==='wide') return ['w','j','y'].includes(base) ? .35 : .66;
  return /^[aəɤɨɯʌ]/u.test(base) ? .87 : .42;
}

export function mfaVisemes(document,duration,tier='phones') {
  const tiers=document?.tiers;
  const speakerTiers=tiers&&Object.keys(tiers).filter(name=>name.endsWith(' - '+tier));
  const entries=(tiers&&Object.hasOwn(tiers,tier)?tiers[tier]:speakerTiers?.length===1?tiers[speakerTiers[0]]:null)?.entries;
  if(!Array.isArray(entries)||!entries.length||entries.length>12000)
    throw Error('Expected a nonempty MFA JSON phone tier.');
  const cues=entries.map(entry=>{
    if(!Array.isArray(entry)||entry.length!==3||typeof entry[2]!=='string'||entry[2].length>64)
      throw Error('Expected MFA phone intervals [start, end, label].');
    const base=normalPhone(entry[2]), shape=phoneShape(base);
    return {start:entry[0],end:entry[1],shape,openness:phoneOpening(base,shape)};
  });
  if(!cues.some(cue=>cue.shape!=='closed')) throw Error('MFA tier does not contain an open speech interval.');
  return validateVisemes(cues,duration);
}

async function readTimings(file) {
  if((await fs.stat(file)).size>1024*1024) throw Error('MFA alignment JSON exceeds 1 MiB.');
  const bytes=await fs.readFile(file);
  return {document:JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,'')),sha256:createHash('sha256').update(bytes).digest('hex')};
}

export async function prepareThaiAlignment(dir,config,env=process.env) {
  const tier=config.tier??'phones';
  if(typeof tier!=='string'||!tier.trim()||tier.length>128)
    throw new GateError('ALIGNMENT_CONFIG','Use a nonempty MFA phone tier name.',{blocked:true});
  if(config.provider==='mfa-thai-local') {
    if(typeof config.transcript!=='string'||!config.transcript.trim()||config.transcript.length>8000||/[\0\r\n]/.test(config.transcript)||
       config.file!==undefined||config.audioSha256!==undefined)
      throw new GateError('ALIGNMENT_CONFIG','Local MFA requires a single-line, dictionary-tokenized transcript.',{blocked:true});
    const [executable,dictionary,model]=await Promise.all([
      installedFile(env.AVF_MFA_BIN||'mfa',{executable:true,env}),installedFile(env.AVF_MFA_THAI_DICTIONARY),installedFile(env.AVF_MFA_THAI_MODEL)]);
    const dependencies={executable,dictionary,model};
    return {provider:config.provider,tier,transcript:config.transcript.normalize('NFC').trim(),dependencies,
      missing:Object.keys(dependencies).filter(key=>!dependencies[key]),
      modelSha256:model?await digest(model.file):null,dictionarySha256:dictionary?await digest(dictionary.file):null};
  }
  if(config.provider!=='mfa-thai-json'||!/^[a-f0-9]{64}$/i.test(config.audioSha256??''))
    throw new GateError('ALIGNMENT_CONFIG','Set the MFA provider, a phone tier if needed, and the source audio SHA-256.',{blocked:true});
  const file=await contained(dir,config.file);
  const input=await readTimings(file);
  mfaVisemes(input.document,Number.MAX_SAFE_INTEGER,tier);
  return {...input,provider:config.provider,tier,audioSha256:config.audioSha256.toLowerCase()};
}

export async function bindThaiAlignment(alignment,audio,duration) {
  if(alignment.audioSha256!==await digest(audio))
    throw new GateError('ALIGNMENT_AUDIO_MISMATCH','MFA timings do not match the selected audio SHA-256.',{blocked:true});
  return mfaVisemes(alignment.document,duration,alignment.tier);
}

export function alignmentFingerprint(alignment) {
  if(!alignment) return null;
  return alignment.provider==='mfa-thai-local'?['mfa-local-v1',alignment.tier,alignment.transcript,
    alignment.dependencies.executable,alignment.modelSha256,alignment.dictionarySha256]:
    ['mfa-json-v2',alignment.tier,alignment.audioSha256,alignment.sha256];
}

export function alignmentDiagnostics(alignment) {
  if(!alignment) return null;
  return alignment.provider==='mfa-thai-local'?{provider:alignment.provider,
    status:alignment.missing.length?'RUNTIME_MISSING':'FILES_FOUND',missing:alignment.missing,forcedAlignmentVerified:false}:
    {provider:alignment.provider,status:'TIMINGS_PARSED',agreementWithAudio:'checked during render',sha256:alignment.sha256,
      forcedAlignmentVerified:false};
}

export function assertAlignmentReady(alignment) {
  if(alignment?.missing?.length) throw new GateError('ALIGNMENT_RUNTIME_MISSING',
    'Local MFA requires '+alignment.missing.join(', ')+'.',{blocked:true});
}

export function mfaCommand(alignment,stage) {
  const {executable,dictionary,model}=alignment.dependencies;
  return {id:'mfa-thai-local',file:executable.file,cwd:stage,args:['align_one','--output_format','json','--no_tokenization',
    '--num_jobs','1','--no_use_mp','--temporary_directory',path.join(stage,'work'),path.join(stage,'voice.wav'),
    path.join(stage,'voice.lab'),dictionary.file,model.file,path.join(stage,'timings.json')]};
}

function waveHeader(length) {
  const h=Buffer.alloc(44);
  h.write('RIFF');h.writeUInt32LE(36+length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);
  h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(16000,24);h.writeUInt32LE(32000,28);
  h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(length,40);
  return h;
}

export async function alignThaiLocally(alignment,pcm,duration,{signal}={}) {
  assertAlignmentReady(alignment);
  if(duration>120) throw new GateError('SCENE_DURATION','MFA input exceeds 120 seconds.',{blocked:true});
  const {dictionary,model}=alignment.dependencies;
  if(await digest(dictionary.file)!==alignment.dictionarySha256||await digest(model.file)!==alignment.modelSha256)
    throw new GateError('ALIGNMENT_MODEL_CHANGED','Local MFA model or dictionary changed after planning.',{blocked:true});
  const stage=await fs.mkdtemp(path.join(os.tmpdir(),'avf-mfa-'));
  try {
    await fs.writeFile(path.join(stage,'voice.wav'),Buffer.concat([waveHeader(pcm.length),pcm]));
    await fs.writeFile(path.join(stage,'voice.lab'),alignment.transcript+'\n','utf8');
    await runLocal(mfaCommand(alignment,stage),{signal,timeoutMs:180000});
    const {document,sha256}=await readTimings(await contained(stage,'timings.json'));
    return {visemes:mfaVisemes(document,duration,alignment.tier),sha256};
  } finally {await fs.rm(stage,{recursive:true,force:true});}
}
