import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {analyzePcm,mouthAt,validateVisemes} from '../core/lip-sync.mjs';
import {selectStyle} from '../core/style.mjs';
import {cueText} from '../core/editorial.mjs';
import {illustration} from '../core/illustration.mjs';
import {prepareModel} from '../core/three-renderer.mjs';

test('Thai and English briefs select the seven styles',()=>{
  const cases={
    'การ์ตูนสองมิติ':'2d-cartoon','สารคดีภาพการปะทุ':'2.5d-documentary',
    'ทำตัวละคร 3D':'3d-cartoon','Make a motion graphics opener':'motion-graphics',
    'อินโฟกราฟิกสถิติ':'infographic','Explain on a whiteboard':'whiteboard',
    'Cinematic documentary on Japan':'cinematic-documentary'
  };
  for(const [topic,style] of Object.entries(cases)) assert.equal(selectStyle(topic),style);
});

test('mouth timing follows PCM and closes in silence; alignment cues take precedence',()=>{
  const pcm=Buffer.alloc(16000*2);
  for(let i=3200;i<9600;i++) pcm.writeInt16LE(Math.round(7000*Math.sin(i*.15)),i*2);
  const timeline=analyzePcm(pcm);
  assert.equal(mouthAt(timeline,.1).open,0);
  assert.ok(mouthAt(timeline,.3).open>.5);
  assert.equal(mouthAt(timeline,.9).open,0);
  timeline.visemes=validateVisemes([{start:.2,end:.3,shape:'round'}],1);
  assert.equal(mouthAt(timeline,.25).shape,'round');
  assert.equal(mouthAt(timeline,.37).shape,'closed');
  assert.throws(()=>validateVisemes([{start:.5,end:.6,shape:'unknown'}],1));
});

test('illustration changes with time, escapes text, and keeps every caption word',()=>{
  const text='ทดสอบการบรรยายภาษาไทยสำหรับฉากการปะทุ อ่านได้ชัดเจนและมีหลายบรรทัด';
  const cues=cueText(text,5);
  assert.equal(cues.flatMap(x=>x.lines).join('').replaceAll(' ',''),text.replaceAll(' ',''));
  const scene={label:'<eruption>',motif:'eruption'};
  const options={seconds:5,cues,timeline:{frames:[]},style:'2d-cartoon'};
  assert.match(illustration(scene,{...options,time:1}),/&lt;eruption&gt;/);
  assert.notEqual(illustration(scene,{...options,time:1}),illustration(scene,{...options,time:2}));
});

test('model preparation rejects external resources and project escape',async()=>{
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'factory-model-'));
  try {
    await fs.mkdir(path.join(tmp,'assets'));
    await fs.writeFile(path.join(tmp,'assets','test.gltf'),JSON.stringify({
      asset:{version:'2.0'},buffers:[{uri:'https://example.com/model.bin',byteLength:8}]
    }));
    const meta={file:'assets/test.gltf',credit:'Test author',license:'CC0'};
    await assert.rejects(prepareModel(tmp,meta),/embedded/);
    await fs.writeFile(path.join(tmp,'elsewhere.gltf'),'{}');
    await assert.rejects(prepareModel(tmp,{...meta,file:'elsewhere.gltf'}),/inside project/);
  } finally {await fs.rm(tmp,{recursive:true,force:true});}
});
