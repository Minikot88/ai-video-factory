export const SAMPLE_RATE=16000;

// 20 ms measurements of decoded mono PCM. Mouth shape is estimated acoustically.
export function analyzePcm(buffer, rate=SAMPLE_RATE) {
  const window=Math.round(rate/50);
  const frames=[];
  for(let start=0;start+window*2<=buffer.length;start+=window*2) {
    let power=0, derivative=0, previous=0;
    for(let i=0;i<window;i++) {
      const value=buffer.readInt16LE(start+i*2)/32768;
      power+=value*value;
      derivative+=(value-previous)**2;
      previous=value;
    }
    frames.push({time:start/2/rate,rms:Math.sqrt(power/window),
      brightness:Math.sqrt(derivative/Math.max(power,1e-9))});
  }
  const levels=frames.map(x=>x.rms).sort((a,b)=>a-b);
  const reference=Math.max(.012,levels[Math.floor(levels.length*.86)]||0);
  const floor=Math.min(.008,Math.max(.002,reference*.065));
  return {method:'pcm-envelope',sampleRate:rate,step:window/rate,
    frames:frames.map(({time,rms,brightness})=>{
      const open=rms<floor?0:Math.min(1,Math.sqrt((rms-floor)/reference));
      return {time,open:+open.toFixed(3),shape:open===0?'closed':brightness>.27?'wide':brightness<.11?'round':'open'};
    })};
}

export function validateVisemes(input, duration) {
  if(!Array.isArray(input)||!input.length) throw Error('Expected non-empty viseme array');
  let end=0;
  for(const cue of input) {
    if(!Number.isFinite(cue.start)||!Number.isFinite(cue.end)||cue.start<end||
      cue.end<=cue.start||cue.end>duration+.05||!['closed','open','wide','round'].includes(cue.shape)||
      (cue.openness!==undefined&&(!Number.isFinite(cue.openness)||cue.openness<0||cue.openness>1)))
      throw Error('Invalid or overlapping viseme cue');
    end=cue.end;
  }
  return input;
}

export function mouthAt(timeline, time) {
  if(timeline?.visemes) {
    const cues=timeline.visemes;
    let low=0,high=cues.length;
    while(low<high) {
      const mid=Math.floor((low+high)/2);
      if(cues[mid].end<=time) low=mid+1;
      else high=mid;
    }
    const cue=cues[low];
    if(!cue||time<cue.start||cue.shape==='closed') return {shape:'closed',open:0};
    if(cue.openness===undefined) return {shape:cue.shape,open:.8};
    const width=Math.min(.025,(cue.end-cue.start)/2);
    const previous=cues[low-1], next=cues[low+1];
    const start=previous&&cue.start-previous.end<.001?(previous.openness??cue.openness):0;
    const end=next&&next.start-cue.end<.001?(next.openness??cue.openness):0;
    const fadeIn=Math.max(0,1-(time-cue.start)/width);
    const fadeOut=Math.max(0,1-(cue.end-time)/width);
    const open=cue.openness+(Math.min(start,cue.openness)-cue.openness)*fadeIn+
      (Math.min(end,cue.openness)-cue.openness)*fadeOut;
    return {shape:cue.shape,open};
  }
  const sample=time/(timeline?.step||.02), index=Math.floor(sample);
  const a=timeline?.frames[index];
  if(!a) return {shape:'closed',open:0};
  const b=timeline.frames[index+1];
  return {shape:a.shape,open:a.open+((b?.open??0)-a.open)*(sample-index)};
}
