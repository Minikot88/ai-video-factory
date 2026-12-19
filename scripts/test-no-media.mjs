import {spawn} from 'node:child_process';
import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const files=(await readdir(path.join(root,'tests'))).filter(name=>name.endsWith('.test.mjs'))
  .map(name=>path.join(root,'tests',name));
const tests=spawn(process.execPath,['--test',...files],{
  cwd:root,stdio:'inherit',windowsHide:true,env:{...process.env,AVF_TEST_NO_MEDIA:'1'}
});
tests.on('error',error=>{console.error(error.message);process.exitCode=1;});
tests.on('exit',code=>{process.exitCode=code??1;});
