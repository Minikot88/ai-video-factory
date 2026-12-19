// Stop an actual CLI worker on its first scene encode and resume from disk.
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {hash} from '../core/scene.mjs';
import {render} from '../core/pipeline.mjs';

const [sourcePath,outputPath]=process.argv.slice(2);
if(!sourcePath||!outputPath) throw Error('Usage: node scripts/verify-recovery.mjs SOURCE NEW_OUTPUT');
const source=path.resolve(sourcePath), dir=path.resolve(outputPath);
await fs.mkdir(dir);
await fs.mkdir(path.join(dir,'cache'));
const project=JSON.parse(await fs.readFile(path.join(source,'project.json'),'utf8'));
project.config.style='2d-cartoon';
project.scenes=project.scenes.slice(0,2);
for(const scene of project.scenes) {
  const {voice,rate,provider}=project.config;
  const name=hash(['voice-v1',scene.text,voice,rate,provider,'',''])+'.mp3';
  await fs.copyFile(path.join(source,'cache',name),path.join(dir,'cache',name));
}
await fs.writeFile(path.join(dir,'project.json'),JSON.stringify(project,null,2));
const cli=fileURLToPath(new URL('../core/cli.mjs',import.meta.url));
const worker=spawn(process.execPath,[cli,'render',dir,'--draft','--offline'],{stdio:'ignore',windowsHide:true});
const exit=new Promise((resolve,reject)=>{worker.once('exit',resolve);worker.once('error',reject);});
const checkpoint=path.join(dir,'harness','checkpoint.json');
const motion=project.scenes[0].id+':motion';
let interrupted;
try {
  for(let i=0;i<1000;i++) {
    try {interrupted=JSON.parse(await fs.readFile(checkpoint,'utf8'));}
    catch(error) {if(error.code!=='ENOENT') throw error;}
    if(interrupted?.tasks[motion]?.status==='RUNNING') break;
    await pause(15);
  }
  assert.equal(interrupted?.tasks[motion]?.status,'RUNNING');
  assert.equal(worker.kill('SIGKILL'),true);
  await exit;
  const stopped=JSON.parse(await fs.readFile(checkpoint,'utf8'));
  assert.equal(stopped.tasks[motion].status,'RUNNING');
  assert.equal(stopped.tasks.export.status,'PENDING');
  const qa=await render(dir,{draft:true,offline:true,resume:true});
  const resumed=JSON.parse(await fs.readFile(checkpoint,'utf8'));
  assert.equal(resumed.runId,stopped.runId);
  assert.equal(resumed.tasks[motion].attempts,2);
  assert.equal(resumed.tasks[motion].recoveries,1);
  assert.equal(resumed.status,'COMPLETED');
  assert.equal(qa.frames,300);
  const report={interrupted:motion,before:'RUNNING',after:resumed.status,attempts:resumed.tasks[motion].attempts,
    frames:qa.frames,video:qa.video,runId:resumed.runId};
  await fs.writeFile(path.join(dir,'recovery-evidence.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
} finally {worker.kill();}
