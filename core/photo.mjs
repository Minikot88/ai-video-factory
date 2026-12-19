import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {escapeXml} from './scene.mjs';
import {captionAt} from './editorial.mjs';
import {digest,GateError} from './harness.mjs';

export async function preparePhoto(dir,photo) {
  if(!photo?.file||!photo.credit||!photo.license)
    throw new GateError('PHOTO_PROVENANCE','Product scene requires photo.file, credit and license.',{blocked:true});
  const root=await fs.realpath(dir);
  const file=await fs.realpath(path.resolve(root,photo.file));
  const relative=path.relative(root,file);
  if(!relative.startsWith('assets'+path.sep)||(await fs.stat(file)).size>24*1024*1024)
    throw new GateError('PHOTO_SCOPE','Photo must be inside assets/ and under 24 MiB.',{blocked:true});
  const metadata=await sharp(file,{limitInputPixels:25_000_000}).metadata();
  if(!['jpeg','png','webp'].includes(metadata.format)||Math.min(metadata.width,metadata.height)<200||(metadata.pages??1)>1)
    throw new GateError('PHOTO_FORMAT','Expected a single JPEG, PNG or WebP of at least 200 × 200.',{blocked:true});
  return {file,sha256:await digest(file),width:metadata.width,height:metadata.height};
}

export async function photoSource(photo) {
  const data=await sharp(photo.file,{limitInputPixels:25_000_000}).rotate()
    .resize(1050,1050,{fit:'inside',withoutEnlargement:true}).png().toBuffer();
  return 'data:image/png;base64,'+data.toString('base64');
}

export function photoFrame(scene,{image,shot,time,seconds,cues}) {
  const phase=Math.min(1,Math.max(0,time/seconds));
  const eased=phase*phase*(3-2*phase);
  const scale=shot==='detail'?1.1+.09*eased:shot==='pull-back'?1.10-.10*eased:1+.075*eased;
  const offset=shot==='pan'?32*(eased-.5):0;
  const lines=captionAt(cues,time).map((line,i)=>'<text x="353" y="'+(979+39*i)+
    '" text-anchor="middle" fill="#fff3df" font-size="30">'+escapeXml(line)+'</text>').join('');
  const title=escapeXml(scene.label??'');
  const opacity=.86+.14*Math.min(1,Math.max(0,Math.min(time,seconds-time)*4));
  return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 720 1280">'+
    '<defs><radialGradient id="studio"><stop stop-color="#665043"/><stop offset="1" stop-color="#1d1714"/></radialGradient></defs>'+
    '<rect width="720" height="1280" fill="url(#studio)"/>'+
    '<g font-family="Tahoma, Noto Sans Thai, sans-serif"><text x="64" y="131" fill="#ffe5bc" font-size="31">'+title+'</text>'+
    '<path d="M64 165h590" stroke="#dfb681" opacity=".48"/>'+
    '<rect x="48" y="225" width="624" height="641" rx="32" fill="#110e0c" opacity=".60"/>'+
    '<rect x="56" y="208" width="608" height="642" rx="30" fill="#342824" stroke="#d8b08a" stroke-opacity=".38"/>'+
    '<g opacity="'+opacity+'" transform="translate('+(360+offset)+' 530) scale('+scale+')">'+
    '<image x="-246" y="-250" width="492" height="500" preserveAspectRatio="xMidYMid meet" href="'+image+'"/></g>'+
    '<rect x="58" y="925" width="594" height="128" rx="20" fill="#201916"/>'+lines+
    '<path d="M62 1091h'+(588*phase)+'" stroke="#e8c28b" stroke-width="3"/></g></svg>';
}
