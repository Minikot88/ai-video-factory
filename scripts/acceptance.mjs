// Four real article-backed films using the recorded Thai Edge narration cache.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {render} from '../core/pipeline.mjs';
import {hash} from '../core/scene.mjs';

const [sourceArg,destArg,...selected]=process.argv.slice(2);
if(!sourceArg||!destArg) throw Error('Usage: node scripts/acceptance.mjs SOURCE_PROJECT DESTINATION [STYLE...]');
const source=path.resolve(sourceArg), dest=path.resolve(destArg);
const original=JSON.parse(await fs.readFile(path.join(source,'project.json'),'utf8'));
const films=['2d-cartoon','2.5d-documentary','3d-cartoon','motion-graphics'];
const details=[
  ['gate',['โทริอิ','สูงเดิม 3 เมตร'],'เปิดเรื่องด้วยส่วนยอดของประตูที่โผล่จากพื้น'],
  ['bay',['อ่าวคาโงชิมะ','เกาะซากุระจิมะ'],'ภาพอ่าวและภูเขาอธิบายตำแหน่งของซากุระจิมะ'],
  ['eruption',['12 มกราคม 1914','เถ้าและหินพัมมิซ'],'เห็นเถ้าเริ่มฟุ้งขึ้นรอบปล่อง'],
  ['ash',['เขตคุโรคามิ','เถ้าทับถม'],'ภาพตัดขวางแสดงเถ้าทับถมรอบเสาประตู'],
  ['measure',['ประมาณ 3 เมตร','ส่วนฝังประมาณ 2 เมตร'],'ภาพแผนผังแสดงยอดประตูและส่วนที่ถูกฝัง'],
  ['memory',['ร่องรอยการปะทุ','คุโรคามิในปัจจุบัน'],'จบด้วยทางเดินไปยังประตูและตัวละครคนเดิม']
];
const scenes=original.scenes.map((scene,i)=>{
  const [motif,items,visualIntent]=details[i];
  return {...scene,motif,items,visualIntent,characterId:'kurokami-guide',expression:i===5?'warm':'neutral'};
});
for(const style of selected.length?selected:films) {
  if(!films.includes(style)) throw Error('Unknown acceptance film: '+style);
  const dir=path.join(dest,style);
  await fs.mkdir(path.join(dir,'cache'),{recursive:true});
  const project={...original,id:path.basename(dir),config:{...original.config,style},scenes};
  const projectFile=path.join(dir,'project.json');
  const saved=JSON.stringify(project,null,2);
  for(const scene of scenes) {
    const {voice,rate,provider}=original.config;
    assert.equal(provider,'edge');
    const key=hash(['voice-v1',scene.text,voice,rate,provider,'','']);
    await fs.copyFile(path.join(source,'cache',key+'.mp3'),path.join(dir,'cache',key+'.mp3'));
  }
  await fs.writeFile(projectFile,saved);
  const baseline=await render(dir);
  const {scenes:verified}=baseline;
  assert.equal(baseline.frames,1800);
  assert.ok(Math.abs(baseline.duration-60)<=.03);
  assert.equal(verified.length,6);
  assert.equal(baseline.blackSegments.length,0);
  assert.ok(verified.every(scene=>scene.spoken>2&&scene.metrics.clippedSamples===0));
  const altered=structuredClone(project);
  altered.scenes[2].label='วันที่ซากุระจิมะปะทุ';
  let edited;
  try {
    await fs.writeFile(projectFile,JSON.stringify(altered,null,2));
    edited=await render(dir);
    assert.deepEqual(edited.scenes.map(scene=>scene.cacheHit),[true,true,false,true,true,true]);
  } finally {await fs.writeFile(projectFile,saved);}
  const restored=await render(dir);
  assert.ok(restored.scenes.every(scene=>scene.cacheHit));
  const evidence={style,baseline:summary(baseline),edited:summary(edited),restored:summary(restored)};
  await fs.writeFile(path.join(dir,'acceptance.json'),JSON.stringify(evidence,null,2));
  console.log(JSON.stringify(evidence));
}

function summary(report) {
  const {duration,width,height,fps,integratedLufs,truePeakDbtp,blackSegments,scenes}=report;
  return {duration,width,height,fps,integratedLufs,truePeakDbtp,blackSegments,
    cacheHits:scenes.map(scene=>scene.cacheHit),device:scenes.find(scene=>scene.renderer)?.renderer.device??null};
}
