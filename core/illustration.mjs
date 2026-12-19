import {escapeXml} from './scene.mjs';
import {mouthAt} from './lip-sync.mjs';
import {captionAt} from './editorial.mjs';

const artwork={
  gate:'<path fill="#b84633" d="M92 174Q320 213 548 174L530 211Q320 245 109 211Z M124 262H516V286H124Z"/><path stroke="#8a352c" stroke-width="37" d="M177 209l-13 306m302-306 13 306"/><path fill="#665a51" d="M0 328Q170 308 340 344T720 322V620H0Z"/><path fill="none" stroke="#8d7b65" stroke-width="8" d="M0 365Q170 345 340 381T720 360"/>',
  bay:'<path fill="#3c7081" d="M0 290Q160 160 380 300T720 220V600H0Z"/><path fill="#79a1a5" d="M0 415Q180 320 390 390T720 400V600H0Z"/><path fill="#c5a272" d="M0 420Q180 320 320 400T720 485L720 600H0Z"/><path stroke="#f2dfad" fill="none" stroke-width="4" d="M28 505Q150 451 300 488M430 434q100-30 210 0"/>',
  eruption:'<path fill="#445460" d="M0 505l185-106 118-160 54-22 53 19L570 420l150 85v96H0Z"/><path fill="#f08a53" d="M306 239l52-22 51 20-50 16Z"/><path stroke="#e39666" stroke-width="6" fill="none" d="M355 246q15 52 58 82l31 65"/>',
  ash:'<path fill="#544b49" d="M0 360Q220 313 370 360T720 352V600H0Z"/><path fill="#8c7563" d="M0 390Q190 355 375 406T720 393V600H0Z"/><path fill="#c2a28a" d="M0 425Q190 390 375 444T720 432V496Q520 520 360 479T0 490Z"/><path stroke="#a94433" stroke-width="22" d="M248 305v144m150-144v144M202 299h242m-220 37h198"/>',
  measure:'<path fill="#20353e" d="M44 132H595V564H44Z"/><path stroke="#c0a37a" stroke-width="3" stroke-dasharray="7 5" d="M74 227H566M74 325H566M74 423H566"/><path stroke="#c25740" stroke-width="21" d="M181 227v236m194-236v236M140 226h278m-255 50h232"/><path fill="#8b735d" opacity=".84" d="M61 328H578V550H61Z"/><path stroke="#f5d090" stroke-width="5" d="M527 228v232m-12-232h24m-24 98h24m-24 134h24"/>',
  memory:'<path fill="#3d5955" d="M0 382Q240 313 440 385T720 353V600H0Z"/><path fill="#b69c72" d="M360 359l64 0 137 241H172Z"/><path stroke="#af5941" stroke-width="16" d="M350 280v108m86-108v108m-108-108h126m-105 31h87"/><path stroke="#536b5a" stroke-width="16" d="M126 228v278m433-322v334"/><path fill="#536b5a" d="M61 257l69-135 72 135Zm423-45 76-143 77 143Z"/>'
};
export const motifs=['gate','bay','eruption','ash','measure','memory'];
const palettes=[['#37627a','#d7ae83'],['#2a596b','#9dc3ba'],['#282b44','#b17978'],['#55576a','#bf9b8b'],['#1d4050','#6b8b81'],['#314f55','#e3a971']];

function presenter(t, timeline, expression, id='guide') {
  const mouth=mouthAt(timeline,t), blink=Math.abs((t+1.1)%3.8-2)<.11;
  const smile=expression==='warm'?1.3:1;
  let hue=0;
  for(const char of id) hue=(hue*31+char.codePointAt(0))%360;
  return '<g transform="translate(112 '+(745+Math.sin(t*1.6)*3)+')">'+
    '<path d="M-48 88Q-39 26 0 23Q42 25 48 88Z" fill="hsl('+hue+' 39% 34%)"/>'+
    '<circle cy="-4" r="34" fill="#e5ae83"/><path d="M-34 2Q-42-46 0-46Q40-44 34-1L18-18Q5-12-26-17Z" fill="#27333a"/>'+
    '<ellipse cx="-11" cy="-4" rx="3" ry="'+(blink?1:4)+'"/><ellipse cx="11" cy="-4" rx="3" ry="'+(blink?1:4)+'"/>'+
    '<ellipse cy="11" rx="'+(mouth.shape==='wide'?9:6)*smile+'" ry="'+(1+mouth.open*8)+'" fill="#733f40"/>'+
    '<path d="M-14 32L0 59l15-27" fill="none" stroke="#e6b978" stroke-width="4"/></g>';
}

export function illustration(scene,{style,time,seconds,cues,timeline}) {
  const index=Math.max(0,motifs.indexOf(scene.motif??(scene.visual==='volcano'?'eruption':scene.visual==='gate'?'gate':'memory')));
  const [dark,light]=palettes[index], t=time;
  const motion=['motion-graphics','infographic','whiteboard'].includes(style);
  const paper=style==='whiteboard', fg=paper?'#22343c':'#ffd993', background=paper?'#f7f2df':'#10242e';
  const items=(scene.items?.length?scene.items:[scene.label||scene.visual]).slice(0,4);
  const animatedBars=items.map((item,i)=>{
    const progress=Math.max(0,Math.min(1,(t-i*.27)*1.5)), y=516+i*74;
    return '<g opacity="'+progress+'"><path d="M88 '+(y+19)+'h'+(18+progress*63)+'" stroke="'+(i%2?'#67a6a1':'#df805a')+'" stroke-width="7" stroke-linecap="round"/><text x="192" y="'+(y+27)+'" font-size="31" fill="'+fg+'">'+escapeXml(item)+'</text></g>';
  }).join('');
  const dust=index===2||index===3?Array.from({length:28},(_,i)=>{
    const q=(t*.31+i*.13)%1;
    return '<circle cx="'+(320+(i%2?1:-1)*(i*7+q*78))+'" cy="'+(398-q*(index===2?260:135))+'" r="'+(3+q*(i%4+3))+'" fill="'+(i%4?'#dbb595':'#ffaa67')+'" opacity="'+(.14+.35*(1-q))+'"/>';
  }).join(''):'';
  const lines=captionAt(cues,t).map((line,i)=>'<text x="350" y="'+(987+i*37)+'" text-anchor="middle" fill="#fff6e4" font-size="28">'+escapeXml(line)+'</text>').join('');
  const transition=.16*(1-Math.min(1,Math.min(t,seconds-t)*3));
  const picture='<g transform="translate('+(-20+Math.sin(t*.39+index)*19)+' '+(170+Math.cos(t*.53)*9)+') scale(1.13)">'+artwork[motifs[index]]+'</g>'+dust;
  const rise=Math.min(1,t*1.5), reveal=1-(1-rise)**3;
  const diagram='<rect x="72" y="192" width="576" height="307" rx="18" fill="'+dark+'" opacity=".7"/>'+
    '<clipPath id="card"><rect x="72" y="192" width="576" height="307" rx="18"/></clipPath>'+
    '<g clip-path="url(#card)" opacity="'+(.3+.7*reveal)+'"><g transform="translate('+
    (84+Math.cos(t*.65+index)*14)+' '+(94+15*(1-reveal))+') scale(.84)">'+artwork[motifs[index]]+'</g>'+dust+'</g>'+
    '<path d="M87 504h546M87 812h546" stroke="'+fg+'" opacity=".24"/>'+animatedBars;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 720 1280"><defs>'+
    '<linearGradient id="sky" x2="0%" y2="100%"><stop stop-color="'+dark+'"/><stop offset="1" stop-color="'+light+'"/></linearGradient>'+
    '<clipPath id="picture"><rect x="35" y="160" width="650" height="701" rx="26"/></clipPath></defs>'+
    '<rect width="720" height="1280" fill="'+background+'"/><g font-family="Tahoma,Noto Sans Thai,Arial,sans-serif">'+
    '<rect x="35" y="160" width="650" height="701" rx="26" fill="'+(motion?background:'url(#sky)')+'" stroke="'+fg+'" stroke-opacity=".5"/>'+
    '<g clip-path="url(#picture)">'+(motion?diagram:picture)+(!motion&&scene.presenter!==false?presenter(t,timeline,scene.expression,scene.characterId):'')+
    '<rect x="35" y="160" width="650" height="701" fill="#10242e" opacity="'+transition+'"/></g>'+
    '<text x="64" y="112" fill="'+fg+'" font-size="27">'+escapeXml(scene.label||'')+'</text>'+
    '<rect x="58" y="928" width="595" height="126" rx="20" fill="#142630"/>'+lines+
    '<path d="M64 1100h576" stroke="'+fg+'" opacity=".21"/><path d="M64 1100h'+(576*Math.min(1,t/seconds))+'" stroke="'+fg+'" stroke-width="3"/></g></svg>';
}
