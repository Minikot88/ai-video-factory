import fs from 'node:fs/promises';
import path from 'node:path';
import { create, dryRunProviders, importPlan, render } from './pipeline.mjs';
import { capabilities, providerWizard } from './providers.mjs';
import { atomicJson } from './harness.mjs';
import { backendRegistry,routeStudio,rendererFor,studioStyles } from './studio-route.mjs';
import { styles } from './style.mjs';
import { episodeContext, readSeries, saveSeries, seriesChanges } from './series.mjs';
import { hash } from './scene.mjs';
import { analyzeReference } from './reference.mjs';
const [cmd,...args]=process.argv.slice(2);
const option=name=>args.find(arg=>arg.startsWith('--'+name+'='))?.slice(name.length+3);
const number=name=>option(name)===undefined?undefined:Number(option(name));
try {
  if(cmd==='create') console.log(await create(args.join(' ')));
  else if(cmd==='import') console.log(await importPlan(JSON.parse(await fs.readFile(args[0],'utf8'))));
  else if(cmd==='capabilities') console.log(JSON.stringify(capabilities,null,2));
  else if(cmd==='route') console.log(JSON.stringify(routeStudio(args.filter(value=>!value.startsWith('--')).join(' '),{
    offline:args.includes('--offline'),hasPhoto:args.includes('--has-photo'),hasAudio:args.includes('--has-audio'),style:option('style')
  }),null,2));
  else if(cmd==='renderers') console.log(JSON.stringify({backends:backendRegistry,
    styles:[...styles,...studioStyles].map(style=>({style,...rendererFor(style)}))},null,2));
  else if(cmd==='provider-wizard') console.log(JSON.stringify(providerWizard(args[0],{offline:args.includes('--offline'),
    allowMetered:args.includes('--allow-paid')&&args.includes('--allow-cloud-media')&&number('paid-calls')>0}),null,2));
  else if(cmd==='series') {
    const [action,file,argument]=args;
    let result;
    if(action==='status') {
      const state=await readSeries(file);
      result={id:state.id,revision:hash(state),episodes:state.episodes.map(episode=>episode.id)};
    } else if(action==='context') result=episodeContext(await readSeries(file),argument);
    else if(action==='impact') result=seriesChanges(await readSeries(file),await readSeries(argument));
    else if(action==='save') result=await saveSeries(file,await readSeries(argument),option('expected'));
    else throw Error('Usage: series status FILE | context FILE EPISODE | impact FILE CANDIDATE | save FILE CANDIDATE --expected=REVISION');
    console.log(JSON.stringify(result,null,2));
  }
  else if(cmd==='reference-check') {
    const input=JSON.parse(await fs.readFile(args[1],'utf8'));
    console.log(JSON.stringify(await analyzeReference(path.resolve(args[0]),input),null,2));
  }
  else if(cmd==='status') console.log(await fs.readFile(path.join(args[0],'harness','checkpoint.json'),'utf8'));
  else if(cmd==='provider-check'||(cmd==='render'&&args.includes('--dry-run'))) {
    const report=await dryRunProviders(args[0],{probeLocal:args.includes('--probe-local'),offline:args.includes('--offline'),
      allowExternalRenderers:args.includes('--allow-external-renderers'),allowPaid:args.includes('--allow-paid'),
      allowCloudMedia:args.includes('--allow-cloud-media'),paidCalls:number('paid-calls')??0});
    console.log(JSON.stringify(report,null,2));
    if(report.scenes.some(scene=>scene.media?.probe?.status==='PROBE_FAILED'||
      [scene.alignment?.status,scene.renderer?.status].includes('RUNTIME_MISSING'))) process.exitCode=2;
  }
  else if(cmd==='render'||cmd==='resume') {
    const controller=new AbortController();
    process.once('SIGINT',()=>controller.abort());
    process.once('SIGTERM',()=>controller.abort());
    console.log(JSON.stringify(await render(args[0],{
      draft:args.includes('--draft'),allowPaid:args.includes('--allow-paid'),offline:args.includes('--offline'),
      allowCloudMedia:args.includes('--allow-cloud-media'),allowExternalRenderers:args.includes('--allow-external-renderers'),
      style:option('style'),jobs:number('jobs'),retries:number('retries'),paidCalls:number('paid-calls'),
      freeCalls:number('free-calls'),cacheMiB:number('cache-mib'),stopAfter:option('stop-after'),resume:cmd==='resume',signal:controller.signal
    }),null,2));
  } else if(cmd==='product') {
    const [topic,image]=args;
    const credit=option('credit'),license=option('license'),source=option('source');
    if(!topic||!image||!credit||!license) throw Error('Usage: product TOPIC PHOTO --credit=CREATOR --license=LICENSE');
    const ext=path.extname(image).toLowerCase();
    if(!['.jpg','.jpeg','.png','.webp'].includes(ext)) throw Error('Expected JPEG, PNG or WebP');
    await fs.access(image);
    const file='assets/product'+ext;
    const dir=await importPlan({topic,style:'product-photo',sources:[],scenes:[
      {label:'ภาพรวมสินค้า',text:'มาดูภาพรวมของสินค้าชิ้นนี้กันค่ะ',visualIntent:'แสดงภาพต้นฉบับครบทั้งเฟรม',shot:'hero'},
      {label:'รายละเอียดจากภาพ',text:'ลองสังเกตรูปทรง สี และรายละเอียดที่มองเห็นได้จากภาพ',visualIntent:'เน้นรายละเอียดในมุมเดิม',shot:'detail'},
      {label:'เลือกให้เหมาะกับคุณ',text:'ตรวจสอบข้อมูลและรายละเอียดเพิ่มเติมก่อนตัดสินใจนะคะ',visualIntent:'กลับมาที่ภาพรวม',shot:'pull-back'}
    ].map(scene=>({...scene,seconds:5,visual:'character',photo:{file,credit,license,source}}))});
    await fs.copyFile(image,path.join(dir,file));
    console.log(dir);
  }
  else if(cmd==='edit-scene') {
    const [dir,id,patchFile]=args;
    const file=path.join(dir,'project.json'), p=JSON.parse(await fs.readFile(file,'utf8'));
    const scene=p.scenes.find(s=>s.id===id);
    const patch=JSON.parse(await fs.readFile(patchFile,'utf8'));
    const editable=['text','label','visual','visualIntent','motif','shot','seconds','expression',
      'characterId','presenter','items','photo','model','visemes','audioFile','fallbackAudioFile','generation','alignment',
      'studioVisual','pixel','speaker','classification','sourceIndices','wordTimings','alternativeCaptions','audioCredit','camera','footage','renderer'];
    if(!scene||!patch||Array.isArray(patch)||typeof patch!=='object'||
      !Object.keys(patch).every(key=>editable.includes(key))) throw Error('Invalid scene or patch fields');
    Object.assign(scene,patch);
    if(typeof scene.text!=='string'||!scene.text.trim()||
      (scene.seconds!==undefined&&(!Number.isFinite(scene.seconds)||scene.seconds<0||scene.seconds>120)))
      throw Error('Invalid narration or scene duration');
    await atomicJson(file,p);
    console.log(file);
  } else if(cmd==='edit') {
    const [dir,id,...words]=args;
    const file=path.join(dir,'project.json'), p=JSON.parse(await fs.readFile(file,'utf8'));
    const s=p.scenes.find(s=>s.id===id);
    if(!s||!words.length) throw Error('Scene and narration required');
    s.text=words.join(' '); await atomicJson(file,p); console.log(file);
  } else throw Error('Usage: route BRIEF | create TOPIC | import PLAN | render DIR | resume DIR | provider-check DIR | provider-wizard CAPABILITY | renderers | series ACTION | reference-check DIR JSON | product TOPIC PHOTO | status DIR | capabilities | edit DIR SCENE_ID TEXT');
} catch(e) {console.error(e.message);process.exit(1);}
