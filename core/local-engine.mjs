import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {GateError} from './harness.mjs';

export async function installedFile(value,{executable=false,env=process.env}={}) {
  if(!value) return null;
  const search=Object.entries(env).find(([key])=>key.toLowerCase()==='path')?.[1];
  const name=process.platform==='win32'&&executable&&!path.extname(value)?value+'.exe':value;
  const candidates=path.isAbsolute(name)?[name]:executable&&path.basename(name)===name?
    (search??'').split(path.delimiter).filter(item=>path.isAbsolute(item)).map(dir=>path.join(dir,name)):[];
  for(const candidate of candidates) {
    if(executable&&process.platform==='win32'&&path.extname(candidate).toLowerCase()!=='.exe') continue;
    try {
      const file=await fs.realpath(candidate), stat=await fs.stat(file);
      if(!stat.isFile()) continue;
      if(executable&&process.platform!=='win32') await fs.access(file,fs.constants.X_OK);
      return {file,size:stat.size,mtimeMs:stat.mtimeMs};
    } catch(error) {
      if(!['ENOENT','EACCES','ENOTDIR'].includes(error.code)) throw error;
    }
  }
  return null;
}

// Only the environment needed by local executables is inherited. Workspaces and binaries still require operator trust.
function engineEnvironment(env) {
  return Object.fromEntries(Object.entries(env).filter(([key])=>
    /^(PATH|PATHEXT|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|USERPROFILE|HOME|HOMEDRIVE|HOMEPATH|TEMP|TMP|TMPDIR|APPDATA|LOCALAPPDATA|PROGRAMFILES(?:\(X86\))?|PROGRAMDATA|DISPLAY|WAYLAND_DISPLAY|XDG_.*|LANG|LC_.*|VIRTUAL_ENV|CONDA_PREFIX|FONTCONFIG_.*)$/i.test(key)));
}

export async function runLocal(command,{signal,timeoutMs=900000,env=process.env}={}) {
  const stop=signal?AbortSignal.any([AbortSignal.timeout(timeoutMs),signal]):AbortSignal.timeout(timeoutMs);
  if(stop.aborted) throw new GateError('ENGINE_CANCELLED',command.id+' stopped before launch.');
  return new Promise((resolve,reject)=>{
    let launchError;
    const child=spawn(command.file,command.args,{cwd:command.cwd,env:engineEnvironment(env),
      shell:false,windowsHide:true,stdio:'ignore',signal:stop,killSignal:'SIGKILL'});
    child.on('error',error=>{launchError=error;});
    child.on('close',code=>{
      if(stop.aborted) reject(new GateError('ENGINE_CANCELLED',command.id+' timed out or was cancelled.'));
      else if(launchError) reject(new GateError('ENGINE_LAUNCH',command.id+' could not start ('+launchError.code+').'));
      else if(code===0) resolve();
      else reject(new GateError('ENGINE_EXIT',command.id+' exited with '+(code??'a signal')+'. Check the authoring project and installed runtime.'));
    });
  });
}
