import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {routeStudio,rendererFor,studioStyles} from '../core/studio-route.mjs';
import {episodeContext,seriesChanges,saveSeries,bindSeries,validateSeries} from '../core/series.mjs';
import {pixelFrame,studioFrame,validateStudioScene} from '../core/studio-visual.mjs';
import {screenplayScenes,sceneVoice} from '../core/studio-project.mjs';
import {analyzeReference,summarizeReference} from '../core/reference.mjs';
import {providerWizard} from '../core/providers.mjs';
import {generateMedia,mediaPlan} from '../core/ai-media.mjs';
import {analyzeTrack,timedWords} from '../core/studio-audio.mjs';
import {openHarness} from '../core/harness.mjs';
import {dryRunProviders,importPlan,render} from '../core/pipeline.mjs';

async function workspace(run) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'avf-2-studio-'));
  try {return await run(dir);}
  finally {await fs.rm(dir,{recursive:true,force:true});}
}
const briefCases=[
  ['สารคดีประวัติศาสตร์สไตล์ Pixel Art','documentary','pixel-art'],
  ['หนังสั้นสยองขวัญแบบ Claymation','film','claymation'],
  ['ซีรีส์ฟุตบอลแบบ Anime','sports','anime'],
  ['วิดีโอวิทยาศาสตร์แบบ 3D','education','3d-cartoon'],
  ['เรื่องเล่าแฟนตาซีแบบ Papercraft','story','papercraft'],
  ['แอนิเมชันอธิบายเทคโนโลยีแบบ Stickman','education','stickman']
];
const world=()=>({schema:1,id:'orchard',title:'The Orchard',
  bible:{characters:{nia:{appearance:'brown braid',wardrobe:'jacket',personality:'curious',voice:'en-US-JennyNeural'}},
    world:{town:'western valley',weather:'clear'}},
  episodes:[
    {id:'pilot',season:1,episode:1,logline:'Find a key',cast:['nia'],reads:['town'],writes:{key:'brass'},dependsOn:[]},
    {id:'locks',season:1,episode:2,logline:'Test the key',cast:['nia'],reads:['key'],writes:{door:'open'},dependsOn:['pilot']},
    {id:'return',season:2,episode:1,logline:'Return to the square',cast:[],reads:['weather'],writes:{},dependsOn:[]}
  ]});
const pixel={palette:['#ffffff','#111111'],tilemap:['111','101'],sprites:{idle:[['.0','10']]},
  actors:[{sprite:'idle',x:5,y:30,toX:11}]};

test('Thai mixed-genre brief separates content, genre, series, style and platform',()=>{
  for(const [brief,type,style] of briefCases) {const out=routeStudio(brief);assert.equal(out.type,type);assert.equal(out.style,style);}
  const brief=routeStudio('ซีรีส์ฟุตบอลแบบ Anime สำหรับ TikTok 20 วินาที',{offline:true});
  assert.equal(brief.series,true);
  assert.equal(brief.durationSeconds,20);
  assert.equal(brief.format.aspectRatio,'9:16');
  assert.equal(brief.providers.voice,'file');
  assert.equal(routeStudio(briefCases[1][0]).genre,'horror');
  assert.equal(rendererFor('claymation').status,'BLOCKED');
  assert.equal(routeStudio('การ์ตูน 1 นาที 16:9').format.width,1920);
});

test('series edit changes dependent episodes while preserving unrelated state; revision checks are atomic',()=>workspace(async dir=>{
  const file=path.join(dir,'series.json'), first=world(), fresh=await saveSeries(file,first,'new');
  const snap=episodeContext(first,'locks');
  assert.deepEqual(snap.facts,{key:'brass'});
  assert.equal((await bindSeries(dir,{file:'series.json',episode:'locks',contextSha256:snap.contextSha256})).cast.nia.voice,'en-US-JennyNeural');
  const next=structuredClone(first);
  next.episodes[0].writes.key='silver';
  assert.deepEqual(seriesChanges(first,next).invalidated,['pilot','locks']);
  assert.deepEqual((await saveSeries(file,next,fresh.revision)).invalidated,['pilot','locks']);
  await assert.rejects(saveSeries(file,first,fresh.revision),/state changed/);
  await assert.rejects(bindSeries(dir,{file:'series.json',episode:'locks',contextSha256:snap.contextSha256}),/continuity changed/);
  next.episodes[0].dependsOn=['return'];
  assert.throws(()=>validateSeries(next),/future continuity/);
}));

test('dialogue turns expand in order and voice selection does not modify shared config',()=>{
  const input={label:'Door',dialogue:[{speaker:'nia',text:'Hello'},{speaker:'rio',text:'Open it'}],seconds:10};
  const scenes=screenplayScenes([input]);
  assert.deepEqual(scenes.map(scene=>[scene.speaker,scene.seconds]),[['nia',5],['rio',5]]);
  const project={config:{provider:'edge',voice:'th-TH-PremwadeeNeural'},studio:{speakers:{nia:'en-US-JennyNeural'}}};
  assert.equal(sceneVoice(project,scenes[0]).config.voice,'en-US-JennyNeural');
  assert.equal(project.config.voice,'th-TH-PremwadeeNeural');
  assert.throws(()=>sceneVoice(project,scenes[1]),/Unknown/);
});

test('integer pixel scene validation and frame geometry stay deterministic without rasterizing',()=>{
  const scene={label:'test<&',pixel};
  validateStudioScene(scene);
  const a=pixelFrame(scene,0,2),b=pixelFrame(scene,2,2);
  assert.match(a,/width="180" height="320"/);
  assert.match(a,/shape-rendering="crispEdges"/);
  assert.match(a,/test&lt;&amp;/);
  assert.notEqual(a,b);
  assert.throws(()=>validateStudioScene({pixel:{...pixel,palette:['url(https://example.com)']}}),/Invalid palette/);
});

test('documentary, chart, geography, tactical and equation gates validate before drawing',()=>{
  assert.throws(()=>validateStudioScene({classification:'fact',sourceIndices:[0]}),/cite/);
  const sources=[{url:'https://example.com',accessed:'2026-01-01'}];
  const options={style:'infographic',time:1,seconds:2};
  const make=(kind,entries,more={})=>({classification:'fact',sourceIndices:[0],studioVisual:{kind,entries,...more}});
  const data=[
    make('timeline',[{date:'2026',label:'Entry'}]),make('map',[{label:'Point',lon:100,lat:14}]),
    make('chart',[{label:'Quantity',value:5,from:2}],{unit:'kg'}),
    make('pitch',[{label:'8',team:'home',x:.4,y:.7,toX:.5}]),
    make('equation',[{text:'a + b = c'}]),make('evidence',[{text:'Claim',sourceIndex:0}])
  ];
  for(const scene of data) {validateStudioScene(scene,sources);assert.match(studioFrame(scene,options),/^<svg/);}
  assert.match(studioFrame({classification:'reconstruction'},options),/Reconstruction/);
  assert.throws(()=>validateStudioScene(make('map',[{label:'wrong',lon:191,lat:11}]),sources),/longitude/);
  assert.throws(()=>validateStudioScene(make('chart',[{label:'wrong',value:-1}],{unit:'kg'}),sources),/nonnegative/);
});

test('bounded reference analysis uses null output and no downloads for URL metadata',()=>workspace(async dir=>{
  const fake=path.join(dir,'clip.mp4');
  await fs.writeFile(fake,'metadata-only fixture');
  const requests=[];
  const mock=async(args)=>{
    requests.push(args);
    return args.includes('null')?{stderr:'showinfo pts_time:1.5\nshowinfo pts_time:4.0'}:
      {buffer:Buffer.from([14,51,79,14,51,79])};
  };
  const result=await analyzeReference(dir,{file:'clip.mp4',analysisAuthorized:true,credit:'Creator',license:'Allowed',maxSeconds:10},{decode:mock});
  assert.deepEqual(result.cutCandidates,[1.5,4]);
  assert.equal(result.palette[0].weight,2);
  assert.ok(requests.every(args=>args.includes('-protocol_whitelist')&&args.includes('file')));
  assert.equal((await analyzeReference(dir,{url:'https://example.com/clip',analysisAuthorized:true,credit:'Author',license:'Allowed'},{decode:mock})).status,'HOST_ANALYSIS_REQUIRED');
  assert.equal(requests.length,2);
  assert.deepEqual(summarizeReference().cutCandidates,[]);
  await assert.rejects(analyzeReference(dir,{file:'clip.mp4'},{decode:mock}),/authorization/);
}));

test('audio timing and local provider diagnostics use bounded, non-generative inputs',()=>{
  const stats=analyzeTrack(Buffer.alloc(1600),8000);
  assert.equal(stats.waveform.length,2);
  assert.ok(stats.bands[0].every(value=>value===0));
  assert.deepEqual(timedWords([{start:0,end:.2,text:'ทดสอบ'}],1)[0].lines,['ทดสอบ']);
  assert.throws(()=>timedWords([{start:0,end:2,text:'bad'}],1),/inside the audio/);
  const out=providerWizard('image-generation',{offline:true,env:{AVF_COMFY_WORKFLOWS:'configured',GEMINI_API_KEY:'fake'}});
  assert.equal(out.recommended,'comfyui');
  assert.equal(JSON.stringify(out).includes('fake'),false);
  assert.equal(providerWizard('3d-asset-generation').status,'BLOCKED');
});

test('new Gemini media modes match the mock contract and remain metered',()=>workspace(async dir=>{
  let calls=0;
  const file=path.join(dir,'placeholder.txt');
  await fs.writeFile(file,'non-media contract data');
  const {digest}=await import('../core/harness.mjs');
  const reference={file,mime:'image/png',sha256:await digest(file)};
  for(const mode of ['image-editing','reference-to-video']) {
    await assert.rejects(generateMedia({provider:'gemini-media',mode,credentialPresent:true},{
      fetcher:async()=>{calls++;},options:{allowCloudMedia:true,paidCalls:1}
    }),/requires/);
  }
  assert.equal(calls,0);
  for(const [mode,kind] of [['image-editing','image'],['reference-to-video','video']]) {
    const data=await generateMedia({provider:'gemini-media',mode,kind,reference,model:'mock',credentialPresent:true,prompt:'mock'},
      {env:{GEMINI_API_KEY:'mock'},options:{allowCloudMedia:true,allowPaid:true,paidCalls:1},reserve:async()=>{},
        fetcher:async(_url,request)=>{
          const body=JSON.parse(request.body);
          assert.deepEqual(body.input.map(value=>value.type),['image','text']);
          if(kind==='video') assert.equal(body.generation_config.video_config.task,'reference_to_video');
          return Response.json({status:'completed',['output_'+kind]:{
            mime_type:kind==='video'?'video/mp4':'image/png',data:'bW9jaw=='
          }});
        }});
    assert.equal(data.toString(),'mock');
  }
  await assert.rejects(mediaPlan(dir,{provider:'comfyui',mode:'image-editing',prompt:'mock'}),/not configured/);
}));

test('dry run validates new format, artwork inputs and a state-bound scene cache key without encoding',()=>workspace(async dir=>{
  const routing='เรื่องเล่าแฟนตาซีแบบ Pixel Art';
  const project=await importPlan({topic:routing,studio:{editorial:'fiction'},sources:[],
    scenes:[{label:'opening',text:'Scene A',visual:'character',classification:'fiction',pixel},
      {label:'scene 2',text:'Scene B',visual:'character',classification:'fiction',pixel}]},dir);
  const report=await dryRunProviders(project);
  assert.equal(report.studio.style,'pixel-art');
  const evaluate=async scene=>{
    await render(project,{offline:true,stopAfter:scene+':assets'});
    return JSON.parse(await fs.readFile(path.join(project,'harness','checkpoint.json'),'utf8'));
  };
  const firstClean=await evaluate('scene-1');
  const first=await evaluate('scene-2');
  const file=path.join(project,'project.json'), p=JSON.parse(await fs.readFile(file,'utf8'));
  p.scenes[1].pixel.actors[0].x=15;
  await fs.writeFile(file,JSON.stringify(p));
  const nextClean=await evaluate('scene-1');
  const next=await evaluate('scene-2');
  assert.equal(firstClean.tasks['scene-1:assets'].output.key,nextClean.tasks['scene-1:assets'].output.key);
  assert.notEqual(first.tasks['scene-2:assets'].output.key,next.tasks['scene-2:assets'].output.key);
  assert.equal(next.tasks['scene-1:voice'].status,'PENDING');
  await assert.rejects(fs.access(path.join(project,'output','final.mp4')),e=>e.code==='ENOENT');
}));

test('paused workflow restores its checkpoint and only runs the remaining task',()=>workspace(async dir=>{
  const calls=[];
  const tasks=[{id:'context',run:()=>{calls.push('context');return 42;},validate:value=>({evidence:{value}}),
    restore:output=>output.value},{id:'shot',deps:['context'],run:({get})=>{calls.push('shot');return get('context')+1;},
    validate:value=>({evidence:{value}})}];
  const options={fingerprint:'same',limits:{jobs:1,retries:0}};
  const first=await openHarness(dir,{...options,stopAfter:'context'});
  assert.equal((await first.run(tasks)).status,'PAUSED');
  const resume=await openHarness(dir,{...options,resume:true});
  assert.equal((await resume.run(tasks)).outputs.get('shot'),43);
  assert.deepEqual(calls,['context','shot']);
}));

test('shipped schemas enumerate current style and input contracts',async()=>{
  const schema=JSON.parse(await fs.readFile(new URL('../schemas/project.schema.json',import.meta.url),'utf8'));
  assert.ok(studioStyles.every(style=>schema.properties.config.properties.style.enum.includes(style)));
  const scene=schema.properties.scenes.items.properties;
  assert.ok(scene.pixel&&scene.wordTimings&&scene.classification);
});
