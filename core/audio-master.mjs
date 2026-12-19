import {ffmpegCommand} from './ffmpeg.mjs';
import {analyzePcm,validateVisemes} from './lip-sync.mjs';
import {alignThaiLocally,bindThaiAlignment} from './thai-alignment.mjs';
import {analyzeTrack} from './studio-audio.mjs';

const audioArgs=['-map','0:a:0','-ac','1'];
export async function analyzeVoice(file,visemes,alignment,{analyzeMusic=false,signal}={}) {
  const {buffer}=await ffmpegCommand(['-i',file,...audioArgs,'-ar','16000','-f','s16le','pipe:1'],{stdout:true});
  const duration=buffer.length/32000;
  if(!(duration>.05)) throw Error('Voice audio has no valid samples');
  const timeline=analyzePcm(buffer);
  const active=timeline.frames.filter(({open})=>open>.08).length;
  if(!active) throw Error('Voice audio is silent');
  let peak=0,clipped=0;
  for(let i=0;i<buffer.length;i+=2) {
    const value=Math.abs(buffer.readInt16LE(i));
    peak=Math.max(peak,value);
    if(value>=32760) clipped++;
  }
  if(alignment?.provider==='mfa-thai-local') {
    const mapped=await alignThaiLocally(alignment,buffer,duration,{signal});
    timeline.method='local-mfa-thai-phonemes';
    timeline.alignmentSha256=mapped.sha256;
    timeline.visemes=mapped.visemes;
  } else if(alignment) {
    timeline.method='external-mfa-thai-phonemes';
    timeline.alignmentSha256=alignment.sha256;
    timeline.visemes=await bindThaiAlignment(alignment,file,duration);
  } else if(visemes) {
    timeline.method='external-viseme-alignment';
    timeline.visemes=validateVisemes(visemes,duration);
  }
  return {duration,timeline,track:analyzeMusic?analyzeTrack(buffer,16000):null,
    metrics:{peakDb:+(20*Math.log10(peak/32768)).toFixed(2),clippedSamples:clipped,activeFrames:active}};
}

const targets='I=-16:TP=-1.8:LRA=9';
function measurements(stderr) {
  const raw=stderr.match(/\{\s*"input_i"[\s\S]*?\}/g)?.at(-1);
  if(!raw) throw Error('Loudness measurement missing');
  return JSON.parse(raw);
}

export async function mixAudio(list,music,output) {
  const mixer=!music?'[0:a]aformat=sample_rates=48000:channel_layouts=mono[mix]':
    '[0:a]aformat=sample_rates=48000:channel_layouts=mono,asplit=2[voice][key];'+
    '[1:a]aformat=sample_rates=48000:channel_layouts=mono,volume=0.32[bed];'+
    '[bed][key]sidechaincompress=threshold=0.025:ratio=7:attack=18:release=260[ducked];'+
    '[voice][ducked]amix=inputs=2:duration=first:dropout_transition=0,volume=2,'+
    'acompressor=threshold=0.19:ratio=2.5:attack=5:release=90[mix]';
  const inputs=['-f','concat','-safe','0','-i',list,...(music?['-i',music]:[])];
  const first=await ffmpegCommand([...inputs,'-filter_complex',mixer+';[mix]loudnorm='+targets+':print_format=json[out]',
    '-map','[out]','-f','null','-'],{info:true});
  const m=measurements(first.stderr);
  const loudness=Number(m.input_i), truePeak=Number(m.input_tp);
  if(!Number.isFinite(loudness)||!Number.isFinite(truePeak))
    throw Error('Unable to normalize audio loudness');
  const gain=-16-loudness;
  await ffmpegCommand([...inputs,'-filter_complex',mixer+';[mix]volume='+gain+
    'dB,alimiter=limit=0.78:level=0:attack=2:release=45,atrim=start=0.002,asetpts=PTS-STARTPTS[out]',
    '-map','[out]','-ar','48000','-c:a','pcm_s16le',output]);
}

export async function measureFinal(file) {
  const result=await ffmpegCommand(['-i',file,'-af','loudnorm='+targets+':print_format=json',
    '-vf','blackdetect=d=0.15:pix_th=0.10:pic_th=0.98','-f','null','-'],{info:true});
  const m=measurements(result.stderr);
  const video=result.stderr.match(/Video: h264[^\r\n]*?\b(\d{2,5})x(\d{2,5})\b[^\r\n]*?\b([\d.]+) fps/);
  const time=result.stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const frames=Number([...result.stderr.matchAll(/frame=\s*(\d+)/g)].at(-1)?.[1]);
  if(!video||!time||!result.stderr.includes('Audio: aac')) throw Error('Expected H.264 and AAC streams');
  return {codec:'h264',audioCodec:'aac',width:+video[1],height:+video[2],fps:+video[3],
    duration:+time[1]*3600+ +time[2]*60+ +time[3],frames,integratedLufs:+m.input_i,truePeakDbtp:+m.input_tp,
    blackSegments:[...result.stderr.matchAll(/black_start:([\d.]+)\s+black_end:([\d.]+)/g)].map(match=>({start:+match[1],end:+match[2]}))};
}
