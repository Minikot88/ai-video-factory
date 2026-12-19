import { createHash } from 'node:crypto';
import { mouthAt } from './lip-sync.mjs';
export const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const escapeXml = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function validate(p) {
  if (p.schema !== 1 || !Array.isArray(p.scenes) || !p.scenes.length) throw Error('Invalid project');
  const ids = new Set();
  for (const s of p.scenes) {
    if (!/^[a-z0-9-]+$/.test(s.id) || ids.has(s.id) || !s.text?.trim()) throw Error('Invalid scene');
    ids.add(s.id);
  }
}
export function wrapText(text, limit=30) {
  const segments=[...new Intl.Segmenter('th',{granularity:'word'}).segment(text)].map(x=>x.segment);
  const lines=[]; let line='';
  for(const word of segments) {
    if([...line+word].length>limit && line) {lines.push(line.trim());line='';}
    line+=word;
  }
  if(line) lines.push(line.trim());
  return lines;
}
// All coordinates are in a fixed portrait design space.
export function frame(scene, t, timeline) {
  const wave = Math.sin(t * 2 + scene.index);
  const mouth=mouthAt(timeline,t);
  const x = 360 + 12 * wave;
  const volcano = scene.visual === 'volcano';
  const gate = scene.visual === 'gate';
  const sun = 120 + 12 * Math.cos(t);
  const mountain = '<path d="M0 630 L125 520 260 340 350 320 430 430 720 620 V850 H0Z" fill="#526779"/><path d="M260 340 L350 320 430 430 360 392 320 414Z" fill="#b9c7c6"/>';
  const torii = '<g fill="#c8422d" stroke="#752d26" stroke-width="4"><path d="M175 470 L210 470 225 790 180 790Z M510 470 L545 470 540 790 495 790Z"/><path d="M120 440 Q360 460 600 440 L585 477 Q360 495 135 477Z M160 535 H560 V558 H160Z"/></g>';
  const smoke = volcano ? Array.from({length:12},(_,i)=>`<circle cx="${335+Math.sin(i*2+t)*i*5}" cy="${320-i*15-(t*18%15)}" r="${13+i*2}" fill="#665a60" opacity=".65"/>`).join('') : '';
  const person = `<g transform="translate(${x} ${690+3*wave})"><path d="M-27 25 Q0 5 27 25 L38 95 H-38Z" fill="#327d83"/><circle cy="-5" r="30" fill="#efbb91"/><path d="M-31 -4 Q-34 -47 0 -40 Q36 -40 31 -3 Q8 -20 -31 -4" fill="#29333d"/><circle cx="-10" cy="-3" r="3"/><circle cx="10" cy="-3" r="3"/><ellipse cy="10" rx="${mouth.shape==='wide'?8:6}" ry="${1+mouth.open*6}" fill="#763f36"/></g>`;
  const ground=gate?'<path d="M0 580 Q150 565 330 585 T720 570 V850 H0Z" fill="#81715d"/><path d="M0 610 Q200 590 400 615 T720 605" fill="none" stroke="#9c8971" stroke-width="8"/>':'';
  const dust=volcano?Array.from({length:18},(_,i)=>
    `<circle cx="${(i*83+Math.sin(t+i)*15+720)%720}" cy="${(i*47+t*(22+i%5*4))%720}" r="2.5" fill="#d6b9a3" opacity=".7"/>`).join(''):'';
  const diagram=['infographic','whiteboard','motion'].includes(scene.visual);
  const items=(scene.items||[]).slice(0,4);
  const chart=diagram?`<rect x="40" y="160" width="640" height="620" rx="24" fill="${scene.visual==='whiteboard'?'#ffffff':'#203b49'}"/>`+
    items.map((item,i)=>`<g><rect x="85" y="${230+i*125}" width="${80+Math.min(1,Math.max(0,t-i*.3))*70}" height="50" rx="12" fill="#e8b367"/><text x="175" y="${266+i*125}" font-size="27" font-family="Tahoma,Arial,sans-serif" fill="${scene.visual==='whiteboard'?'#203b49':'#ffffff'}">${escapeXml(item)}</text></g>`).join(''):'';
  const label = escapeXml(scene.label || '');
  const captions=wrapText(scene.text,32).slice(0,4).map((line,i)=>
    `<text x="360" y="${1010+i*36}" text-anchor="middle" fill="#ffffff" font-family="Tahoma,Arial,sans-serif" font-size="25">${escapeXml(line)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 720 1280"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#476e91"/><stop offset="1" stop-color="#f5c791"/></linearGradient></defs><rect width="720" height="1280" fill="#203b49"/><rect width="720" height="850" fill="url(#sky)"/><circle cx="585" cy="${sun}" r="48" fill="#ffe0a2"/>${mountain}${smoke}<path d="M0 730 Q180 660 360 730 T720 700 V900 H0Z" fill="#70836b"/>${diagram?chart:(gate?torii:person)}${ground}${dust}<rect y="850" width="720" height="430" fill="#203b49"/><text x="360" y="940" text-anchor="middle" fill="#ffe0a2" font-family="Tahoma,Arial,sans-serif" font-size="32">${label}</text><path d="M60 970 H660" stroke="#52717c" stroke-width="2"/>${captions}<rect x="60" y="1100" width="${600*Math.min(1,Math.max(0,t/10))}" height="5" fill="#e8b367"/></svg>`;
}
