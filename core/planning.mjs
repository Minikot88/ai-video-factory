import {GateError} from './harness.mjs';
import {selectStyle} from './style.mjs';

export function requestRoute(topic,hasPhoto=false) {
  if(hasPhoto||/สินค้า|โฆษณา|unboxing|product|commerce|faceless|ugc/i.test(topic)) {
    const type=/แกะกล่อง|unboxing/i.test(topic)?'unboxing':
      /รีวิว|review|ugc|faceless|ไม่เห็นหน้า/i.test(topic)?'faceless-product-review':'product-showcase';
    return {type,style:hasPhoto?'product-photo':selectStyle(topic),needsPhoto:!hasPhoto};
  }
  const style=selectStyle(topic);
  const type=/สารคดี|documentary/i.test(topic)?'documentary':
    /สอน|อธิบาย|educat|explain/i.test(topic)?'educational':'social-video';
  return {type,style,needsPhoto:false};
}

export function researchReport(sources=[]) {
  const unique=new Map();
  for(const source of sources) {
    let url;
    try {url=new URL(source.url);}
    catch {throw new GateError('REFERENCE_URL','Invalid source URL',{blocked:true});}
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||
        !/^\d{4}-\d{2}-\d{2}$/.test(source.accessed)||Number.isNaN(Date.parse(source.accessed)))
      throw new GateError('REFERENCE_METADATA','Each source needs a public HTTP(S) URL and access date',{blocked:true});
    url.hash='';
    const entry=unique.get(url.href)??{url:url.href,accessed:source.accessed,claims:[],rank:source.primary===true?'primary':'unranked'};
    for(const claim of [source.claim,...(source.claims??[])])
      if(typeof claim==='string'&&claim.trim()&&!entry.claims.includes(claim.trim())) entry.claims.push(claim.trim());
    unique.set(url.href,entry);
  }
  const references=[...unique.values()].sort((a,b)=>Number(b.rank==='primary')-Number(a.rank==='primary'));
  return {references,claimReview:'host-authored; the local gate validates provenance metadata',
    supportedClaimCount:references.reduce((sum,entry)=>sum+entry.claims.length,0)};
}

export function creativePlan(project,style) {
  const photo=style==='product-photo';
  const bible=photo?{palette:['#1d1714','#e8c28b','#fff1de'],lighting:'warm studio surround; preserve original photograph lighting',
    typography:'Tahoma / Noto Sans Thai',camera:'two-dimensional framing with eased translation',
    environment:'layered studio card',identity:'asset checksum and preserved image proportions'}:
    {palette:['#142630','#ffd890','#fff6e3'],lighting:'renderer shot lighting',typography:'Tahoma / Noto Sans Thai',
      camera:'renderer perspective or procedural composition',environment:'procedural',identity:'character IDs and asset checksums'};
  const shots=['hero','detail','pull-back','pan'];
  return {bible,storyboard:project.scenes.map((scene,i)=>({
    id:scene.id,objective:scene.visualIntent??scene.label??scene.id,shot:scene.shot??(photo?shots[i%shots.length]:'programmed'),
    seconds:scene.seconds??null,subject:scene.photo?.credit??scene.characterId??scene.visual,
    safeArea:{left:.08,right:.10,top:.07,bottom:.18}
  }))};
}
