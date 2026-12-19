import {GateError} from './harness.mjs';

export function timedWords(words,duration) {
  if(!Array.isArray(words)||!words.length||words.length>1500)
    throw new GateError('WORD_TIMING','Expected 1–1,500 timed words.',{blocked:true});
  let last=0;
  return words.map(word=>{
    if(!Number.isFinite(word.start)||!Number.isFinite(word.end)||word.start<last||
      word.end<=word.start||word.end>duration+.05||typeof word.text!=='string'||!word.text.trim()||
      word.text.length>80||/[\r\n]/.test(word.text))
      throw new GateError('WORD_TIMING','Word timings must be ordered and lie inside the audio.',{blocked:true});
    last=word.end;
    return {start:word.start,end:word.end,lines:[word.text]};
  });
}

export function analyzeTrack(pcm,rate) {
  if(!Buffer.isBuffer(pcm)||!Number.isFinite(rate)||rate<1000) throw Error('Expected mono signed-16 PCM.');
  const frequencies=[90,180,360,720,1440,2880,5200].filter(hz=>hz<rate/2);
  const width=Math.floor(rate*.05), bands=[], peaks=[], beats=[];
  const coefficients=frequencies.map(hz=>2*Math.cos(2*Math.PI*hz/rate));
  const sampleCount=Math.min(Math.floor(pcm.length/2),rate*120);
  let prior=0, lastBeat=-1;
  for(let start=0;start+width<=sampleCount;start+=width) {
    const one=coefficients.map(()=>0), two=coefficients.map(()=>0);
    let energy=0;
    for(let i=0;i<width;i++) {
      const value=pcm.readInt16LE((start+i)*2)/32768;
      energy+=value*value;
      const weighted=value*(.5-.5*Math.cos(2*Math.PI*i/width));
      for(let k=0;k<coefficients.length;k++) {
        const next=weighted+coefficients[k]*one[k]-two[k];
        two[k]=one[k];one[k]=next;
      }
    }
    const rms=Math.sqrt(energy/width), time=start/rate;
    peaks.push(Number(rms.toFixed(4)));
    bands.push(coefficients.map((a,k)=>Number((Math.sqrt(Math.max(0,one[k]**2+two[k]**2-a*one[k]*two[k]))/width).toFixed(4))));
    if(time-lastBeat>.23&&rms>.035&&rms>prior*1.75) {beats.push(time);lastBeat=time;}
    prior=.78*prior+.22*rms;
  }
  return {step:width/rate,bands,frequencies,waveform:peaks,onsetCandidates:beats,
    method:'Goertzel bands, RMS and energy-onset heuristic'};
}
