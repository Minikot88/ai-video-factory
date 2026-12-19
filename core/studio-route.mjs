import os from 'node:os';
import {selectStyle,styles,usesThree} from './style.mjs';
import {externalRenderers} from './external-renderers.mjs';

const match=(brief,entries,fallback)=>entries.find(([,pattern])=>pattern.test(brief))?.[0]??fallback;
const types=[
  ['sports',/ฟุตบอล|กีฬา|แท็กติก|football|soccer|sports/],
  ['product',/สินค้า|โฆษณา|unboxing|product|commerce|ugc/],
  ['documentary',/สารคดี|ประวัติศาสตร์|documentary|historical timeline/],
  ['education',/วิทยาศาสตร์|วิศวกรรม|สอน|อธิบาย|science|engineering|education|explainer|how it works/],
  ['music',/เพลง|มิวสิก|วิชวลไลเซอร์|lyrics?|visualizer|music video|asmr|ambient/],
  ['series',/ซีรีส์|ตอนต่อ|หลายตอน|series|episodic/],
  ['film',/หนังสั้น|ภาพยนตร์|ละคร|ตัวอย่างหนัง|short film|trailer|teaser|drama/],
  ['story',/เรื่องเล่า|storybook|storytelling/]
];
const genres=[
  ['horror',/สยอง|horror/],['comedy',/ตลก|comedy/],['thriller',/ระทึก|thriller/],
  ['mystery',/ปริศนา|mystery/],['action',/แอ็กชัน|แอคชั่น|action/],
  ['adventure',/ผจญภัย|adventure/],['romance',/โรแมนติก|romance/],
  ['fantasy',/แฟนตาซี|fantasy/],['science-fiction',/ไซไฟ|sci.fi|science fiction/],
  ['historical-fiction',/อิงประวัติศาสตร์|historical fiction/],['drama',/ดราม่า|drama/]
];
const styleRules=[
  ['pixel-art',/พิกเซล|pixel|8.bit|16.bit|32.bit|retro rpg/],
  ['claymation',/ดินน้ำมัน|claymation/],['papercraft',/กระดาษพับ|papercraft/],
  ['paper-cutout',/กระดาษตัด|paper cutout/],['stickman',/คนก้างปลา|stickman/],
  ['motion-comic',/โมชั่นคอมิก|motion comic|manga animation|webtoon/],
  ['anime',/อนิเมะ|อะนิเมะ|anime|cel.shaded|chibi/],['hand-drawn',/วาดมือ|hand.drawn/],
  ['watercolor',/สีน้ำ|watercolor/],['pencil-sketch',/ดินสอ|pencil sketch/],
  ['stop-motion',/สต็อปโมชัน|stop.motion/],['isometric',/ไอโซเมตริก|isometric/],
  ['low-poly',/โลว์โพลี|low.poly/],['realistic-3d',/สมจริง.*3d|realistic 3d/],
  ['doodle',/ดูเดิล|doodle/],['kinetic-typography',/kinetic typography|ตัวอักษรเคลื่อนไหว/]
];
export const studioStyles=styleRules.map(([style])=>style);
export const backendRegistry=Object.freeze([
  {id:'svg',status:'IMPLEMENTED'},{id:'studio-svg',status:'IMPLEMENTED'},
  {id:'pixel-svg',status:'IMPLEMENTED'},{id:'three',status:'IMPLEMENTED',requires:'Chromium WebGL2'},
  {id:'photo',status:'IMPLEMENTED'},{id:'licensed-footage',status:'IMPLEMENTED',requires:'user-supplied MP4'},
  {id:'ffmpeg',status:'IMPLEMENTED'},...externalRenderers
]);
const held=new Set(['claymation','realistic-3d','stop-motion','isometric']);
export const platformFormats=Object.freeze({
  'youtube-shorts':{aspectRatio:'9:16',width:1080,height:1920,maxSeconds:180},
  'youtube':{aspectRatio:'16:9',width:1920,height:1080},
  tiktok:{aspectRatio:'9:16',width:1080,height:1920},
  'instagram-reels':{aspectRatio:'9:16',width:1080,height:1920},
  'facebook-reels':{aspectRatio:'9:16',width:1080,height:1920},
  default:{aspectRatio:'9:16',width:1080,height:1920}
});

export function rendererFor(style) {
  if(held.has(style)) return {id:null,status:'BLOCKED',needs:['approved rendered footage or a configured external renderer']};
  if(style==='low-poly'||usesThree(style)) return {id:'three',status:'IMPLEMENTED',needs:['Chromium WebGL2']};
  if(style==='product-photo') return {id:'photo',status:'IMPLEMENTED',needs:['licensed photo']};
  if(style==='pixel-art') return {id:'pixel-svg',status:'IMPLEMENTED',needs:['palette, sprites, tilemap']};
  if(studioStyles.includes(style)) return {id:'studio-svg',status:'IMPLEMENTED',needs:[]};
  if(styles.includes(style)||style==='legacy') return {id:'svg',status:'IMPLEMENTED',needs:[]};
  return {id:null,status:'BLOCKED',needs:['known visual style']};
}

export function routeStudio(brief,options={}) {
  if(typeof brief!=='string'||!brief.trim()||brief.length>8000) throw Error('Expected a nonempty brief up to 8,000 characters.');
  const text=brief.normalize('NFKC').toLowerCase();
  const type=match(text,types,'social-video'),genre=match(text,genres,null);
  const series=/ซีรีส์|หลายตอน|ตอนไหน|series|episodes?/i.test(text);
  const style=options.style??match(text,styleRules,
    options.hasPhoto&&type==='product'?'product-photo':selectStyle(text,options.scenes??[]));
  const platform=match(text,[
    ['youtube-shorts',/shorts/],['tiktok',/tiktok|ติ๊กต็อก/],
    ['instagram-reels',/instagram|ไอจี/],['facebook-reels',/facebook|เฟซบุ๊ก/],
    ['youtube',/youtube|ยูทูบ/]
  ],'default');
  const ratio=text.match(/\b(9:16|16:9|1:1|4:5)\b/)?.[1];
  const format=ratio?{aspectRatio:ratio,width:ratio==='16:9'?1920:1080,height:ratio==='9:16'?1920:ratio==='4:5'?1350:1080}:
    {...platformFormats[platform]};
  const length=text.match(/(\d+(?:\.\d+)?)\s*(วินาที|นาที|seconds?|minutes?)(?![a-z])/);
  const durationSeconds=length?Number(length[1])*(/^(นาที|minute)/.test(length[2])?60:1):null;
  const renderer=rendererFor(style);
  const audio=options.hasAudio?'file':options.offline?'file':'edge';
  const route={type,genre,style,series,platform,format,renderer,durationSeconds,
    audience:/เด็ก|kids|children/.test(text)?'children':/มือใหม่|beginner/.test(text)?'beginner':'general',
    language:/ภาษาอังกฤษ|in english/.test(text)?'en':/[\u0e00-\u0e7f]|ภาษาไทย|thai/.test(text)?'th':'en',
    providers:{planning:'host-plan',voice:audio,generation:null},hardware:{platform:os.platform(),arch:os.arch()},
    verification:type==='documentary'||type==='education'||type==='sports'?'source-review-required':'project-dependent',
    blockers:[...(renderer.status==='BLOCKED'?renderer.needs:[]),
      ...(type==='product'&&!options.hasPhoto?['licensed photo or explicitly authorized generation']:[]),
      ...(type==='music'&&!options.hasAudio?['licensed audio and its source credit']:[]),
      ...(durationSeconds&&format.maxSeconds&&durationSeconds>format.maxSeconds?['requested duration exceeds the selected preset']:[])]};
  return route;
}
