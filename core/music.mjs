import fs from 'node:fs/promises';
// Original instrumental accompaniment generated locally at 24 kHz.
export async function compose(file,seconds,sceneDurations=[]) {
  const rate=24000, n=Math.ceil(seconds*rate), buf=Buffer.alloc(44+n*2);
  buf.write('RIFF',0);buf.writeUInt32LE(36+n*2,4);buf.write('WAVEfmt ',8);
  buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);
  buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*2,28);buf.writeUInt16LE(2,32);
  buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(n*2,40);
  const chords=[[48,55,60,64],[45,52,57,60],[41,48,53,57],[43,50,55,59]];
  const melody=[0,2,1,3,2,1,3,1], beat=.6;
  const hz=m=>440*2**((m-69)/12);
  let cueIndex=0, nextCue=sceneDurations[0]??Infinity, cueStart=-2;
  for(let i=0;i<n;i++) {
    const t=i/rate, bar=Math.floor(t/(beat*4)), chord=chords[bar%4];
    const bt=t%beat, ct=t%(beat*4), note=chord[melody[Math.floor(t/(beat/2))%8]]+12;
    const mt=t%(beat/2), env=Math.min(1,mt*100)*Math.exp(-mt*8);
    let v=.12*Math.sin(2*Math.PI*hz(chord[0])*t)*Math.min(1,ct*8)*Math.exp(-ct*1.1);
    v+=.13*env*(Math.sin(2*Math.PI*hz(note)*mt)+.22*Math.sin(4*Math.PI*hz(note)*mt));
    v+=.045*Math.sin(2*Math.PI*(70*bt+20*(1-Math.exp(-bt*22))))*Math.exp(-bt*22);
    if(t>=nextCue) {
      cueStart=nextCue;
      nextCue+=sceneDurations[++cueIndex]??Infinity;
    }
    const sweep=t-cueStart;
    if(sweep<.44) v+=.052*Math.sin(2*Math.PI*(320*sweep-240*sweep*sweep))*Math.sin(Math.PI*sweep/.44)**2;
    v*=Math.min(1,t/1.5,(seconds-t)/1.5);
    buf.writeInt16LE(Math.round(Math.max(-1,Math.min(1,v))*32767),44+i*2);
  }
  await fs.writeFile(file,buf);
}
