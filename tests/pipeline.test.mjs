import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { render, importPlan } from '../core/pipeline.mjs';
import { validate, frame, wrapText } from '../core/scene.mjs';
const exec=promisify(execFile);
test('scene validation and escaped SVG',()=>{
  const s={id:'scene-1',index:0,text:'สวัสดี <test>',label:'A&B',visual:'gate'};
  validate({schema:1,scenes:[s]});
  assert.throws(()=>validate({schema:1,scenes:[s,s]}));
  assert.match(frame(s,0),/A&amp;B/);
  assert.ok(wrapText('ภาษาไทยสำหรับการทดสอบ',8).length>1);
});
test('real video render and incremental cache using test tone audio',{skip:process.env.AVF_TEST_NO_MEDIA==='1'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'video-factory-'));
  try {
    await exec(ffmpeg.path,['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','sine=frequency=440:duration=0.5',path.join(dir,'tone.wav')]);
    const scenes=[1,2].map(i=>({id:'scene-'+i,index:i,text:'ทดสอบฉาก '+i,label:'ฉาก '+i,visual:'gate',seconds:1,audioFile:'tone.wav'}));
    const p={schema:1,topic:'ทดสอบ',config:{width:360,height:640,fps:15,threads:2,provider:'file'},sources:[],scenes};
    await fs.writeFile(path.join(dir,'project.json'),JSON.stringify(p));
    const first=await render(dir,{draft:true});
    assert.ok(first.duration>=1.9);
    assert.deepEqual(first.scenes.map(s=>s.cacheHit),[false,false]);
    p.scenes[1].text='แก้ไขฉากที่สอง';
    await fs.writeFile(path.join(dir,'project.json'),JSON.stringify(p));
    const second=await render(dir,{draft:true});
    assert.deepEqual(second.scenes.map(s=>s.cacheHit),[true,false]);
    const {stderr}=await exec(ffmpeg.path,['-hide_banner','-i',path.join(dir,'output','final.mp4')]).catch(e=>e);
    assert.match(stderr,/Video: h264/); assert.match(stderr,/Audio: aac/);
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
test('import rejects absent evidence',async()=>{
  await assert.rejects(importPlan({topic:'test',sources:[],scenes:[]}));
});
