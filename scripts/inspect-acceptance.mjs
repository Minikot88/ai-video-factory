import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ffmpegCommand} from '../core/ffmpeg.mjs';

const root=path.resolve(process.argv[2]??'projects/advanced-acceptance');
const names=['2d-cartoon','2.5d-documentary','3d-cartoon','motion-graphics'];
const evidence=[];

function envelope(buffer) {
  const windows=[];
  const samples=160;
  for(let offset=0;offset+samples*2<=buffer.length;offset+=samples*2) {
    let sum=0;
    for(let i=0;i<samples;i++) sum+=(buffer.readInt16LE(offset+i*2)/32768)**2;
    windows.push(Math.sqrt(sum/samples));
  }
  return windows;
}

function correlation(a,b,offset) {
  let sx=0,sy=0,sxx=0,syy=0,sxy=0,n=0;
  for(let i=Math.max(0,-offset);i<Math.min(a.length,b.length-offset);i++) {
    const x=a[i], y=b[i+offset];
    sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;n++;
  }
  return (n*sxy-sx*sy)/Math.sqrt((n*sxx-sx*sx)*(n*syy-sy*sy));
}

const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
async function decodeAudio(file) {
  return (await ffmpegCommand(['-i',file,'-map','0:a:0','-ar','16000','-ac','1','-f','s16le','pipe:1'],{stdout:true})).buffer;
}

for(const style of names) {
  const dir=path.join(root,style,'output');
  const qa=JSON.parse(await fs.readFile(path.join(dir,'qa.json')));
  const file=path.join(dir,'final.mp4');
  const pcm=await decodeAudio(file);
  const mixed=envelope(pcm);
  let start=0;
  const scenes=[];
  for(const scene of qa.scenes) {
    const track=scene.lipTimeline.replace(/-lip\.json$/,'.wav');
    const voice=envelope(await decodeAudio(track));
    const clip=mixed.slice(start,start+voice.length);
    const ranked=Array.from({length:21},(_,i)=>({lagMs:(i-10)*10,r:correlation(voice,clip,i-10)})).sort((a,b)=>b.r-a.r);
    const {lagMs,r}=ranked[0];
    assert.ok(Math.abs(lagMs)<=30 && r>.65,style+' '+scene.id+' audio alignment');
    const {buffer}=await ffmpegCommand(['-i',file,'-ss',String(start*.01+.55),'-t','0.85',
      '-vf','fps=6,scale=96:170','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{stdout:true});
    const stride=96*170*3;
    let delta=0;
    for(let i=stride;i<buffer.length;i++) delta+=Math.abs(buffer[i]-buffer[i-stride]);
    const meanFrameDelta=delta/Math.max(1,buffer.length-stride);
    assert.ok(meanFrameDelta>.035,style+' '+scene.id+' frame variation');
    scenes.push({id:scene.id,lagMs,r:+r.toFixed(3),meanFrameDelta:+meanFrameDelta.toFixed(3)});
    start+=Math.round(scene.seconds*100);
  }
  const report={style,videoFrames:qa.frames,decodedAudioSeconds:pcm.length/32000,
    integratedLufs:qa.integratedLufs,truePeakDbtp:qa.truePeakDbtp,decodedAudioSha256:digest(pcm),scenes};
  await fs.writeFile(path.join(dir,'media-verification.json'),JSON.stringify(report,null,2));
  evidence.push(report);
}
assert.equal(new Set(evidence.map(item=>item.decodedAudioSha256)).size,1);
console.log(JSON.stringify(evidence));
