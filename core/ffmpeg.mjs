import {spawn} from 'node:child_process';
import ffmpeg from './media.mjs';

export function ffmpegCommand(args,{info=false,stdout=false,timeoutMs=300000}={}) {
  return new Promise((resolve,reject)=>{
    const child=spawn(process.env.VIDEO_FACTORY_FFMPEG||ffmpeg.path,[
      '-hide_banner','-nostdin','-loglevel',info?'info':'error','-y',...args
    ],{windowsHide:true,stdio:['ignore',stdout?'pipe':'ignore','pipe']});
    const chunks=[];let stderr='',timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;child.kill();},timeoutMs);
    timer.unref();
    child.stdout?.on('data',chunk=>chunks.push(chunk));
    child.stderr.setEncoding('utf8').on('data',chunk=>{stderr=(stderr+chunk).slice(-96_000);});
    child.on('error',error=>{clearTimeout(timer);reject(error);});
    child.on('close',code=>{
      clearTimeout(timer);
      if(timedOut) reject(Error('FFmpeg exceeded its time limit.'));
      else if(code===0) resolve({stderr,buffer:Buffer.concat(chunks)});
      else reject(Error(stderr||'FFmpeg exit '+code));
    });
  });
}

export function concatList(files) {
  return files.map(file=>{
    if(/[\r\n]/.test(file)) throw Error('Multiline media path');
    return "file '"+file.replaceAll('\\','/').replaceAll("'","'\\''")+"'";
  }).join('\n');
}
