import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const source=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const [action='install',...flags]=process.argv.slice(2);
const explicit=flags.find(flag=>flag.startsWith('--skills-dir='))?.slice(13);
const parent=path.resolve(explicit??path.join(os.homedir(),'.agents','skills'));
const target=path.join(parent,'ai-video-factory');
const token=randomUUID();

async function exists(file) {
  try {await fs.access(file);return true;}
  catch(error) {if(error.code==='ENOENT') return false;throw error;}
}

function invoke(script,args,cwd) {
  return new Promise((resolve,reject)=>{
    const worker=spawn(process.execPath,[script,...args],{cwd,stdio:'inherit',windowsHide:true});
    worker.on('error',reject);
    worker.on('close',code=>code===0?resolve():reject(Error('Child command exited '+code)));
  });
}

async function npmCli() {
  const fromNode=path.dirname(process.execPath);
  const guesses=[
    process.env.npm_execpath,path.join(fromNode,'node_modules','npm','bin','npm-cli.js'),
    ...String(process.env.PATH??'').split(path.delimiter).filter(Boolean).map(dir=>path.join(dir,'npm'))
  ];
  for(const guess of guesses) {
    if(!guess||!await exists(guess)) continue;
    const file=await fs.realpath(guess);
    if(file.endsWith('.js')) return file;
  }
  throw Error('npm CLI was not found. Install Node.js with npm or run this script through npm.');
}

async function verifyBundle() {
  const manifest=await fs.readFile(path.join(source,'SHA256SUMS'),'utf8');
  const entries=manifest.trim().split(/\r?\n/).map(line=>{
    const match=line.match(/^([a-f0-9]{64})  ([\w./-]+)$/);
    if(!match||match[2].split('/').some(part=>!part||part==='.'||part==='..'))
      throw Error('Invalid checksum manifest entry');
    return {checksum:match[1],name:match[2]};
  });
  const names=new Set(entries.map(entry=>entry.name));
  if(names.size!==entries.length||!['SKILL.md','package.json','package-lock.json','scripts/install.mjs'].every(name=>names.has(name)))
    throw Error('Incomplete checksum manifest');
  for(const {checksum,name} of entries) {
    const file=path.join(source,name);
    const resolved=await fs.realpath(file);
    if(path.relative(source,resolved).replaceAll(path.sep,'/')!==name ||
      createHash('sha256').update(await fs.readFile(file)).digest('hex')!==checksum)
      throw Error('Bundle verification failed for '+name);
  }
  return entries;
}

async function main() {
  if(!['install','upgrade','uninstall'].includes(action)) throw Error('Use install, upgrade or uninstall.');
  if(Number(process.versions.node.split('.')[0])<22) throw Error('Node.js 22 or newer is required.');
  const active=await exists(target);
  if(active&&(await fs.lstat(target)).isSymbolicLink()) throw Error('Refusing to replace a linked skill directory.');
  const backupParent=path.join(path.dirname(parent),'ai-video-factory-backups');
  const backup=path.join(backupParent,new Date().toISOString().replaceAll(':','-')+'-'+token);
  if(action==='uninstall') {
    if(!active) throw Error('Skill directory does not exist.');
    await fs.mkdir(backupParent,{recursive:true});
    await fs.rename(target,backup);
    console.log(JSON.stringify({status:'UNINSTALLED',backup,projectsPreserved:true}));
    return;
  }
  if(active&&action==='install') throw Error('Skill already exists. Use upgrade to preserve a rollback copy.');
  if(action==='upgrade'&&!active) throw Error('Existing skill required for upgrade.');
  if(active&&source===target) throw Error('Run upgrade from the extracted ZIP, outside the installed directory.');
  const entries=await verifyBundle();
  const npm=await npmCli();
  // Keep staged and backup SKILL.md outside the directory scanned by Codex.
  await fs.mkdir(backupParent,{recursive:true});
  await fs.mkdir(parent,{recursive:true});
  const stage=await fs.mkdtemp(path.join(backupParent,'staged-'));
  let backedUp=false;
  try {
    for(const {name} of entries) {
      const file=path.join(stage,name);
      await fs.mkdir(path.dirname(file),{recursive:true});
      await fs.copyFile(path.join(source,name),file);
    }
    await fs.copyFile(path.join(source,'SHA256SUMS'),path.join(stage,'SHA256SUMS'));
    const lock=JSON.parse(await fs.readFile(path.join(stage,'package-lock.json'),'utf8'));
    console.log(JSON.stringify({platform:process.platform,arch:process.arch,cpus:os.availableParallelism(),
      ramGiB:+(os.totalmem()/1024**3).toFixed(1),dependencyPackages:Object.keys(lock.packages).length-1,
      browser:'Installed Chrome or Chromium required for WebGL; GPU is probed at render time'}));
    const localCache=path.join(stage,'.npm-cache');
    const npmCache=flags.find(flag=>flag.startsWith('--npm-cache='))?.slice(12);
    await invoke(npm,['ci','--ignore-scripts','--no-audit','--no-fund','--cache',
      npmCache?path.resolve(npmCache):localCache],stage);
    await fs.rm(localCache,{recursive:true,force:true});
    if(flags.includes('--test-no-media')) await invoke(npm,['run','test:no-media'],stage);
    else if(flags.includes('--test')) await invoke(npm,['test'],stage);
    if(active) {await fs.rename(target,backup);backedUp=true;}
    await fs.rename(stage,target);
    if(backedUp&&await exists(path.join(backup,'projects'))) {
      try {await fs.rename(path.join(backup,'projects'),path.join(target,'projects'));}
      catch(error) {
        await fs.rename(target,stage);
        throw error;
      }
    }
    console.log(JSON.stringify({status:'INSTALLED',target,backup:backedUp?backup:null}));
  } catch(error) {
    if(backedUp&&!await exists(target)) await fs.rename(backup,target);
    throw error;
  } finally {await fs.rm(stage,{recursive:true,force:true});}
}

try {await main();}
catch(error) {console.error(error.message);process.exitCode=1;}
