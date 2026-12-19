import {GateError} from './harness.mjs';

export const capabilities=Object.freeze([
  {id:'host-plan',skills:['llm','web-search'],cost:'host',credential:'host',status:'external-input'},
  {id:'file',skills:['tts','image-reference'],cost:'local',credential:null,status:'tested'},
  {id:'edge',skills:['tts'],cost:'free-network',credential:null,status:'tested-windows'},
  {id:'gemini',skills:['tts'],cost:'metered',credential:'GEMINI_API_KEY',status:'unverified-live'},
  {id:'elevenlabs',skills:['tts'],cost:'metered',credential:'ELEVENLABS_API_KEY',status:'unverified-live'},
  {id:'procedural',skills:['music','sfx','2d','render'],cost:'local',credential:null,status:'tested-windows'},
  {id:'three',skills:['3d','2.5d','render'],cost:'local',credential:null,status:'tested-windows'},
  {id:'photo',skills:['image-to-motion'],cost:'local',credential:null,status:'local'},
  {id:'viseme-file',skills:['speech-alignment-input'],cost:'local',credential:null,status:'tested'},
  {id:'mfa-thai-json',skills:['speech-alignment-input','thai-phoneme-to-viseme'],cost:'local',credential:null,status:'fixture-tested'},
  {id:'mfa-thai-local',skills:['speech-alignment','thai-phoneme-to-viseme'],cost:'local',credential:null,status:'alignment-unverified'},
  {id:'comfyui',skills:['image-generation','text-to-video','image-to-video'],cost:'local',credential:null,status:'generation-unverified'},
  {id:'gemini-media',skills:['image-generation','image-editing','text-to-video','image-to-video','reference-to-video'],cost:'metered',credential:'GEMINI_API_KEY',status:'generation-unverified'},
  {id:'reference-local',skills:['reference-intelligence'],cost:'local',credential:null,status:'mock-tested'},
  {id:'unconfigured',skills:['vision-evaluation','music-generation','3d-asset-generation'],cost:null,credential:null,status:'unavailable'}
]);

export function providerWizard(skill,{offline=false,allowMetered=false,env=process.env}={}) {
  const candidates=capabilities.filter(provider=>provider.id!=='unconfigured'&&provider.skills.includes(skill));
  const checks=candidates.map(provider=>{
    const configured=provider.id==='comfyui'?Boolean(env.AVF_COMFY_WORKFLOWS):provider.id==='mfa-thai-local'?
      Boolean(env.AVF_MFA_THAI_DICTIONARY&&env.AVF_MFA_THAI_MODEL):
      provider.credential&&provider.credential!=='host'?Boolean(env[provider.credential]):true;
    const authorized=(provider.cost!=='metered'||allowMetered)&&
      (!offline||['local','host'].includes(provider.cost));
    return {provider:provider.id,cost:provider.cost,configured,authorized,verification:provider.status};
  });
  return {skill,choices:checks,recommended:checks.find(provider=>provider.configured&&provider.authorized)?.provider??null,
    status:checks.some(provider=>provider.configured&&provider.authorized)?'CONFIGURATION_ONLY':'BLOCKED'};
}

export function providerInfo(id) {
  const provider=capabilities.find(entry=>entry.id===id&&entry.skills.includes('tts'));
  if(!provider) throw new GateError('VOICE_PROVIDER_UNKNOWN','Unsupported voice provider: '+id,{blocked:true});
  return provider;
}

export function checkVoicePolicy(id,{allowPaid=false,paidCalls=0}={}) {
  const provider=providerInfo(id);
  if(provider.cost==='metered') {
    if(!allowPaid||paidCalls<1) throw new GateError('PAID_NOT_AUTHORIZED',
      'Metered speech requires --allow-paid and an explicit --paid-calls limit.',{blocked:true});
    if(!process.env[provider.credential]) throw new GateError('CREDENTIAL_MISSING',
      'Set '+provider.credential+' for the selected provider.',{blocked:true});
  }
  return provider;
}

// Callers supply adapters; the registry enforces policy independently of the vendor.
export async function withFallback(primary,fallback,run,{onFallback}={}) {
  try {return await run(primary);}
  catch(error) {
    if(!fallback||primary===fallback||error.blocked||providerInfo(fallback).cost==='metered') throw error;
    await onFallback?.({from:primary,to:fallback});
    return run(fallback);
  }
}
