import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const origin='http://video-factory.invalid';
const html='<meta charset="utf-8"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module" src="/core/three-stage.mjs"></script>';

async function browserPath() {
  const env=process.env;
  const candidates=process.platform==='darwin'?
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']:
    process.platform==='win32'?[
      path.join(env.ProgramFiles||'C:/Program Files','Google/Chrome/Application/chrome.exe'),
      path.join(env['ProgramFiles(x86)']||'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe')
    ]:['/usr/bin/chromium','/usr/bin/google-chrome'];
  if(env.VIDEO_FACTORY_CHROMIUM) return env.VIDEO_FACTORY_CHROMIUM;
  for(const file of candidates) {
    try {await fs.access(file);return file;} catch {}
  }
  throw Error('Chrome/Chromium required for this style. Set VIDEO_FACTORY_CHROMIUM to its executable.');
}

export async function prepareModel(dir, model) {
  if(!model) return null;
  if(!model.file||!model.credit||!model.license) throw Error('Model requires file, credit and license');
  const projectRoot=await fs.realpath(dir);
  const assetRoot=await fs.realpath(path.join(projectRoot,'assets'));
  if(path.relative(projectRoot,assetRoot)!=='assets') throw Error('assets/ must reside inside the project');
  const file=await fs.realpath(path.resolve(dir,model.file));
  const relative=path.relative(assetRoot,file);
  if(!relative||relative.startsWith('..'+path.sep)||relative==='..'||path.isAbsolute(relative))
    throw Error('Model must be inside project assets/');
  if((await fs.stat(file)).size>32*1024*1024) throw Error('Model exceeds 32 MiB');
  const bytes=await fs.readFile(file);
  const ext=path.extname(file).toLowerCase();
  let json;
  if(ext==='.glb') {
    const length=bytes.length>=20?bytes.readUInt32LE(12):0;
    if(bytes.length<20||bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||
       bytes.readUInt32LE(8)!==bytes.length||bytes.toString('ascii',16,20)!=='JSON'||length>bytes.length-20)
      throw Error('Invalid GLB 2.0');
    json=JSON.parse(bytes.toString('utf8',20,20+length));
  } else if(ext==='.gltf') json=JSON.parse(bytes.toString('utf8'));
  else throw Error('Expected GLB or self-contained glTF 2.0');
  for(const item of [...(json.buffers||[]),...(json.images||[])]) {
    if(item.uri&&!/^data:[^,]*;base64,[a-z0-9+/=\s]+$/i.test(item.uri))
      throw Error('Model resources must be embedded');
  }
  return {ext,base64:bytes.toString('base64'),animation:model.animation,face:model.face};
}

export async function openThree({software=false}={}) {
  const args=['--disable-crashpad-for-testing'];
  if(software) args.push('--use-gl=angle','--use-angle=swiftshader');
  const browser=await chromium.launch({headless:true,executablePath:await browserPath(),args,
    ignoreDefaultArgs:['--enable-unsafe-swiftshader'],chromiumSandbox:true,timeout:15000});
  try {
    const context=await browser.newContext({serviceWorkers:'block'});
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin) return route.abort();
      if(url.pathname==='/') return route.fulfill({contentType:'text/html',body:html});
      const pathname=url.pathname;
      const allowed=pathname==='/core/three-stage.mjs'||pathname==='/core/lip-sync.mjs'||
        /^\/three\/(?:build|src|examples\/jsm)\/[a-zA-Z0-9_./-]+\.js$/.test(pathname);
      if(!allowed||pathname.includes('..')) return route.abort();
      const file=pathname.startsWith('/three/')?'node_modules'+pathname:pathname.slice(1);
      return route.fulfill({path:path.join(root,file),contentType:'text/javascript'});
    });
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin);
    try {await page.waitForFunction(()=>typeof window.videoFactory==='object',null,{timeout:8000});}
    catch(error) {throw Error('Three.js stage failed: '+(errors.join(', ')||error.message));}
    return {
      setup:payload=>page.evaluate(payload=>window.videoFactory.setup(payload),payload),
      capture:(times)=>page.evaluate(times=>times.map(time=>window.videoFactory.capture(time)),times),
      close:()=>browser.close()
    };
  } catch(error) {await browser.close();throw error;}
}
