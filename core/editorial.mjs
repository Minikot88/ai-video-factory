import {wrapText} from './scene.mjs';

export function cueText(text, seconds) {
  const rows=wrapText(text,26);
  const groups=[];
  for(let i=0;i<rows.length;i+=2) groups.push(rows.slice(i,i+2));
  const weights=groups.map(group=>group.join('').length);
  const total=weights.reduce((sum,weight)=>sum+weight,0);
  let start=0;
  return groups.map((lines,i)=>{
    const end=i===groups.length-1?seconds:start+seconds*weights[i]/total;
    const cue={start,end,lines}; start=end; return cue;
  });
}

export function captionAt(cues, time) {
  return cues.find(cue=>time>=cue.start&&time<cue.end)?.lines??[];
}
