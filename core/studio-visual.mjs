import {escapeXml} from './scene.mjs';
import {captionAt} from './editorial.mjs';
import {GateError} from './harness.mjs';

const tags=new Set(['timeline','map','chart','pitch','equation','shot','lyrics','visualizer','evidence']);
const timed=(time,a,b)=>Math.max(0,Math.min(1,(time-a)/Math.max(.001,b-a)));
const color=value=>/^#[a-f\d]{6}$/i.test(value);
const goodText=value=>typeof value==='string'&&value.length>0&&value.length<=180;
const gate=(code,message)=>{throw new GateError(code,message,{blocked:true});};
const finite=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;

export function validateStudioScene(scene,sources=[]) {
  if(scene.camera&&(!['static','pan','tilt','orbit','push'].includes(scene.camera.move)||
    !finite(scene.camera.amount??.35,0,1)))
    gate('CAMERA_PLAN','Camera motion requires an approved motion and amount between 0 and 1.');
  if(scene.classification!==undefined&&!['fact','fiction','reconstruction'].includes(scene.classification))
    gate('CLASSIFICATION','Invalid scene classification.');
  if(scene.classification==='fact'&&(!Array.isArray(scene.sourceIndices)||!scene.sourceIndices.length||
    scene.sourceIndices.some(i=>!Number.isInteger(i)||!sources[i])))
    gate('SCENE_SOURCE','Fact scenes must cite a valid source index.');
  if(scene.alternativeCaptions) {
    if(typeof scene.alternativeCaptions!=='object'||Array.isArray(scene.alternativeCaptions)||
      Object.keys(scene.alternativeCaptions).length>8||Object.entries(scene.alternativeCaptions).some(([lang,caption])=>
        !/^[a-z]{2,3}(?:-[a-zA-Z]{2,8})?$/.test(lang)||!goodText(caption)))
      gate('SCENE_CAPTION','Alternative captions need a language tag and short caption text.');
  }
  const data=scene.studioVisual;
  if(data) {
    if(!tags.has(data.kind)) gate('VISUAL_KIND','Unsupported studio visual kind.');
    const entries=data.entries;
    if(data.kind!=='visualizer'&&(!Array.isArray(entries)||!entries.length||entries.length>30))
      gate('VISUAL_DATA','Expected 1–30 studio visual entries.');
    if(data.kind==='timeline'&&entries.some(e=>!goodText(e.date)||!goodText(e.label)))
      gate('TIMELINE_DATA','Timeline requires date and label for every event.');
    if(data.kind==='evidence'&&entries.some(e=>!goodText(e.text)||!Number.isInteger(e.sourceIndex)||!sources[e.sourceIndex]))
      gate('EVIDENCE_SOURCE','Evidence cards need text and a valid source index.');
    if(data.kind==='map'&&entries.some(e=>!goodText(e.label)||!finite(e.lon,-180,180)||!finite(e.lat,-90,90)))
      gate('MAP_DATA','Map requires longitude and latitude in degrees with labels.');
    if(data.kind==='chart'&&(!goodText(data.unit)||entries.some(e=>!goodText(e.label)||
      !finite(e.value,0,1e12)||(e.from!==undefined&&!finite(e.from,0,1e12)))))
      gate('CHART_DATA','Chart requires nonnegative numeric values and a unit.');
    if(data.kind==='pitch'&&entries.some(e=>!goodText(e.label)||!['home','away'].includes(e.team)||
      ![e.x,e.y,e.toX??e.x,e.toY??e.y].every(v=>finite(v,0,1))))
      gate('PITCH_DATA','Player positions must use normalized coordinates and a team.');
    if(['equation','shot','lyrics'].includes(data.kind)&&entries.some(e=>!goodText(e.text)))
      gate('TEXT_DATA','Equations, shots and lyrics require text.');
    if(data.kind==='lyrics'&&entries.some((e,i)=>!finite(e.start,0,120)||(i>0&&e.start<=entries[i-1].start)))
      gate('LYRIC_TIMING','Lyric timings must increase in seconds.');
    if(data.kind==='lyrics'&&(!goodText(data.credit)||!goodText(data.license)))
      gate('LYRIC_LICENSE','Lyrics require a credit and license.');
  }
  if(scene.pixel) validatePixels(scene.pixel);
}

const glyphs='0123456789abcdefghijklmnopqrstuvwxyz';
function grid(rows,max,paletteSize) {
  return Array.isArray(rows)&&rows.length>0&&rows.length<=max&&typeof rows[0]==='string'&&
    rows[0].length>0&&rows[0].length<=max&&rows.every(line=>typeof line==='string'&&
    line.length===rows[0].length&&[...line].every(c=>c==='.'||(glyphs.includes(c)&&glyphs.indexOf(c)<paletteSize)));
}
export function validatePixels(pixel) {
  const {palette,tilemap,sprites,actors,background='#131a2b'}=pixel;
  if(!color(background)||!Array.isArray(palette)||palette.length>36||!palette.length||
    !palette.every(color)||!grid(tilemap,90,palette.length)||
    !sprites||typeof sprites!=='object'||Object.keys(sprites).length>30||
    !Object.values(sprites).every(frames=>Array.isArray(frames)&&frames.length>0&&frames.length<=30&&
      frames.every(rows=>grid(rows,64,palette.length)))||
    !Array.isArray(actors)||actors.length>20||actors.some(actor=>!Object.hasOwn(sprites,actor.sprite)||
      ![actor.x,actor.y,actor.toX??actor.x,actor.toY??actor.y].every(v=>Number.isInteger(v)&&finite(v,-64,320))||
      !finite(actor.fps??6,1,24)))
    gate('PIXEL_DATA','Invalid palette, tilemap, sprite sheet or actor movement.');
}

function blocks(rows,palette,x,y,size) {
  const output=[];
  for(let row=0;row<rows.length;row++) {
    const line=rows[row];
    for(let col=0;col<line.length;) {
      const char=line[col];
      let end=col+1;
      while(line[end]===char) end++;
      if(char!=='.') output.push('<rect x="'+(x+col*size)+'" y="'+(y+row*size)+'" width="'+((end-col)*size)+
        '" height="'+size+'" fill="'+palette[glyphs.indexOf(char)]+'"/>');
      col=end;
    }
  }
  return output.join('');
}

export function pixelFrame(scene,time,seconds,cues=[]) {
  const pixel=scene.pixel;
  if(!pixel) gate('PIXEL_MISSING','Pixel art requires explicit tilemap and sprite data.');
  const {palette,tilemap,sprites,actors,background='#131a2b'}=pixel;
  const progress=timed(time,0,seconds);
  const gridSize=Math.min(6,Math.max(1,Math.floor(180/tilemap[0].length)));
  const scenery=blocks(tilemap,palette,0,22,gridSize);
  const figures=actors.map(actor=>{
    const clip=sprites[actor.sprite], frame=clip[Math.floor(time*(actor.fps??6))%clip.length];
    const x=Math.round(actor.x+((actor.toX??actor.x)-actor.x)*progress);
    const y=Math.round(actor.y+((actor.toY??actor.y)-actor.y)*progress);
    return blocks(frame,palette,x,y,2);
  }).join('');
  const captions=captionAt(cues,time).map((line,i)=>
    '<text x="90" y="'+(299+i*9)+'" text-anchor="middle">'+escapeXml(line)+'</text>').join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="320"><rect width="180" height="320" fill="'+background+
    '"/><g shape-rendering="crispEdges">'+scenery+figures+
    '<rect x="0" y="281" width="180" height="39" fill="#131a2b"/></g>'+
    '<g font-family="sans-serif" font-size="8" fill="#ffffff"><text x="8" y="16">'+
    escapeXml(scene.label??'')+'</text>'+(scene.classification==='reconstruction'?
      '<text x="8" y="30" fill="#fff1a0">ภาพจำลอง / Reconstruction</text>':'')+captions+'</g></svg>';
}

const themes={
  anime:['#223345','#eea760','#e5f5e7'],'motion-comic':['#271d31','#dd8576','#ffeed7'],
  papercraft:['#d7c9a5','#793d5a','#232832'],'paper-cutout':['#ddd4bf','#494874','#272939'],
  'pencil-sketch':['#efe4d4','#664a49','#27242f'],watercolor:['#c6d8d2','#36545f','#202f3b'],
  'hand-drawn':['#f4e8cc','#72494e','#2d2933'],doodle:['#ece4c8','#423f69','#343031'],
  default:['#172637','#ffb57a','#f2f3ed']
};
const svgText=(x,y,size,content,fill,anchor='start')=>
  '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+fill+'" text-anchor="'+anchor+'">'+escapeXml(content)+'</text>';

function celFigure(x,y,scale,phase,accent) {
  const blink=Math.sin(phase*2.8)>0.975;
  const expression=blink?'M-40 -5h24M18 -5h24':'M-39 -8q11-9 22 0M18 -8q11-9 22 0';
  return '<g transform="translate('+x+' '+y+') scale('+scale+')">'+
    '<path d="M-102 152Q-95 84-38 70H43q55 16 60 82z" fill="'+accent+'" stroke="#111927" stroke-width="8"/>'+
    '<path d="M-56-55Q-38-114 26-98Q82-87 65-17L49 35 12 65-33 54-62 17Z" fill="#f4c6a9" stroke="#111927" stroke-width="8"/>'+
    '<path d="M-56-55Q-38-114 26-98Q82-87 65-17L40-57 20-31 2-56-27-33-36-60-58-23Z" fill="#232943"/>'+
    '<path d="M-30 47L11 53 47 27 39 50 11 69Z" fill="#d58673"/>'+
    '<path d="'+expression+'" fill="none" stroke="#172237" stroke-width="5"/>'+
    '<path d="M-7 34q16 10 30-1" fill="none" stroke="#aa5655" stroke-width="5"/></g>';
}

function styleArtwork(scene,style,time,seconds,accent,fg) {
  const progress=timed(time,0,seconds),sway=18*Math.sin(time*1.2);
  if(style==='anime'||style==='motion-comic') {
    const graphic='<path d="M69 625L112 248 591 190 669 593 591 827 106 791Z" fill="#44556d"/>'+
      Array.from({length:14},(_,i)=>'<path d="M'+(22+i*52)+' '+(240+i%3*23)+
        'l'+(i<7?80:-67)+' 74" stroke="'+accent+'" opacity=".45"/>').join('');
    if(style==='motion-comic') {
      return '<rect x="77" y="217" width="566" height="590" fill="#3c3457" stroke="'+accent+'" stroke-width="6"/>'+
        '<path d="M76 567L643 474" stroke="'+accent+'" stroke-width="10"/>'+
        celFigure(259+sway,390,1.05,time,accent)+celFigure(474+sway,670,.72,time+.7,'#9bc9d3');
    }
    return graphic+celFigure(366+sway,513,1.7+.2*progress,time,accent);
  }
  if(['papercraft','paper-cutout','watercolor'].includes(style)) {
    const hills=['M0 710Q110 159 390 720T720 670V935H0Z','M0 760Q380 408 720 720V930H0Z',
      'M0 820Q280 580 620 811L720 780V960H0Z'];
    return hills.map((shape,i)=>'<path transform="translate('+(sway*(i+1))+' '+(i*10)+
      ')" d="'+shape+'" fill="'+[accent,'#678b92','#a2b7a0'][i]+'" opacity="'+(style==='watercolor'?0.5+i*.15:1)+'"/>').join('')+
      '<path d="M263 711L341 537 429 711Z" fill="#272b43"/><rect x="338" y="566" width="90" height="145" fill="#df9f77"/>';
  }
  if(style==='kinetic-typography') return svgText(360,532+sway,42,scene.label??'',fg,'middle')+
    '<path d="M73 580h'+(565*progress)+'" stroke="'+accent+'" stroke-width="9"/>';
  const stride=Math.sin(time*3.5)*45;
  return '<g transform="translate('+sway+' 0)" stroke="'+accent+'" stroke-width="7" stroke-linecap="round">'+
    '<circle cx="366" cy="345" r="56" fill="none"/><path d="M365 402v182m0-126l'+(-91+stride)+
    ' 74m91-74l'+(88-stride)+' 35m-88 91l'+(-72+stride)+' 105m72-105l'+(68-stride)+' 105"/></g>'+
    '<path d="M75 690H645M85 280l86 65m461-69l-88 70" stroke="'+accent+'" opacity=".55"/>';
}

export function studioFrame(scene,{style,time,seconds,cues=[],track=null}) {
  const [bg,accent,fg]=themes[style]??themes.default;
  const data=scene.studioVisual;
  const progress=timed(time,0,seconds);
  let picture='';
  if(data?.kind==='visualizer') {
    const row=track?.bands[Math.floor(time/track.step)]??[];
    const beat=track?.onsetCandidates.some(value=>Math.abs(value-time)<.06);
    picture='<path d="M75 656H645" stroke="'+fg+'" stroke-width="'+(beat?8:2)+'"/>'+
      row.map((value,i)=>{
        const h=Math.min(400,Math.sqrt(value)*850);
        return '<rect x="'+(82+82*i)+'" y="'+(649-h)+'" width="55" height="'+h+'" rx="6" fill="'+accent+'"/>';
      }).join('');
  } else if(data?.kind==='chart') {
    const rows=data.entries.map(e=>({...e,animated:(e.from??0)+(e.value-(e.from??0))*progress}));
    rows.sort((a,b)=>b.animated-a.animated);
    const max=Math.max(1,...data.entries.flatMap(e=>[e.value,e.from??0]));
    picture=rows.slice(0,8).map((e,i)=>{
      const y=240+i*87;
      return svgText(65,y,24,e.label,fg)+'<rect x="65" y="'+(y+13)+'" width="'+(455*e.animated/max)+
        '" height="25" rx="4" fill="'+accent+'"/>'+svgText(660,y+29,23,Number(e.animated.toFixed(2))+' '+data.unit,fg,'end');
    }).join('');
  } else if(data?.kind==='timeline') {
    const start=Math.min(data.entries.length-1,Math.floor(progress*data.entries.length));
    picture='<path d="M100 225V850" stroke="'+accent+'" stroke-width="6"/>'+
      data.entries.slice(Math.max(0,start-4),Math.max(0,start-4)+5).map((e,i)=>{
        const y=265+i*135;
        return '<circle cx="100" cy="'+y+'" r="10" fill="'+accent+'"/>'+
          svgText(132,y-10,31,e.date,accent)+svgText(132,y+30,26,e.label,fg);
      }).join('');
  } else if(data?.kind==='map') {
    const x=e=>65+(e.lon+180)/360*590;
    const y=e=>245+(90-e.lat)/180*540;
    const n=Math.max(1,Math.ceil(progress*data.entries.length));
    picture='<rect x="65" y="245" width="590" height="540" fill="none" stroke="'+accent+'" opacity=".6"/>'+
      '<polyline fill="none" stroke="'+accent+'" stroke-width="4" points="'+data.entries.slice(0,n).map(e=>x(e)+','+y(e)).join(' ')+'"/>'+
      data.entries.slice(0,n).map(e=>'<circle cx="'+x(e)+'" cy="'+y(e)+'" r="8" fill="'+accent+'"/>'+
        svgText(Math.min(610,x(e)+12),Math.max(223,y(e)-8),22,e.label,fg)).join('');
  } else if(data?.kind==='pitch') {
    picture='<rect x="104" y="215" width="512" height="655" rx="9" fill="#245643" stroke="#ffffff"/>'+
      '<path d="M104 542H616M200 215V300H520V215M200 870V785H520V870" fill="none" stroke="#ffffff"/>'+
      '<circle cx="360" cy="542" r="65" fill="none" stroke="#ffffff"/>'+data.entries.map(e=>{
        const x=114+492*(e.x+((e.toX??e.x)-e.x)*progress);
        const y=225+635*(e.y+((e.toY??e.y)-e.y)*progress);
        return '<circle cx="'+x+'" cy="'+y+'" r="17" fill="'+(e.team==='home'?'#f4a268':'#75c6ed')+'"/>'+
          svgText(x,y+5,14,e.label,'#152533','middle');
      }).join('');
  } else if(data?.kind==='evidence') {
    const entry=data.entries[Math.min(data.entries.length-1,Math.floor(progress*data.entries.length))];
    picture='<rect x="54" y="338" width="612" height="365" rx="18" fill="#263c4c"/>'+
      svgText(95,421,32,'EVIDENCE / หลักฐาน',accent)+svgText(95,520,27,entry.text,fg)+
      svgText(95,645,23,'Reference '+(entry.sourceIndex+1),accent);
  } else if(data) {
    const entry=data.kind==='lyrics'?data.entries.findLast(e=>e.start<=time):
      data.entries[Math.min(data.entries.length-1,Math.floor(progress*data.entries.length))];
    picture='<path d="M65 490H655M65 655H655" stroke="'+accent+'" opacity=".7"/>'+
      svgText(360,580,data.kind==='equation'?37:34,entry?.text??'',fg,'middle');
  } else picture=styleArtwork(scene,style,time,seconds,accent,fg);
  const subtitles=captionAt(cues,time).map((line,i)=>svgText(350,979+i*39,27,line,'#ffffff','middle')).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 720 1280">'+
    '<rect width="720" height="1280" fill="'+bg+'"/><g font-family="Tahoma, Noto Sans Thai, sans-serif">'+
    svgText(57,128,30,scene.label??'',fg)+(scene.classification==='reconstruction'?
      svgText(57,168,23,'ภาพจำลอง / Reconstruction',accent):'')+picture+
    '<rect x="56" y="927" rx="16" width="592" height="124" fill="#202635"/>'+subtitles+'</g></svg>';
}
