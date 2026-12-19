import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';

export class GateError extends Error {
  constructor(code,message,{retryable=false,blocked=false}={}) {
    super(message);
    Object.assign(this,{code,retryable,blocked});
  }
}

export async function digest(file) {
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function atomicJson(file,value) {
  const temporary=file+'.'+randomUUID()+'.tmp';
  try {
    const handle=await fs.open(temporary,'wx');
    try {await handle.writeFile(JSON.stringify(value,null,2)+'\n');await handle.sync();}
    finally {await handle.close();}
    await fs.rename(temporary,file);
  } finally {await fs.rm(temporary,{force:true});}
}

export function validateDag(tasks) {
  const registered=new Map();
  for(const task of tasks) {
    if(!/^[a-z0-9:-]+$/.test(task.id)||registered.has(task.id)) throw Error('Invalid or duplicate task ID: '+task.id);
    registered.set(task.id,task);
  }
  const visited=new Set(), active=new Set();
  function visit(id) {
    if(visited.has(id)) return;
    if(active.has(id)) throw Error('Workflow cycle at '+id);
    if(!registered.has(id)) throw Error('Unknown workflow dependency: '+id);
    active.add(id);
    for(const dep of registered.get(id).deps??[]) visit(dep);
    active.delete(id);
    visited.add(id);
  }
  for(const id of registered.keys()) visit(id);
}

const success=new Set(['COMPLETED','CACHED','SKIPPED']);
export const bounded=(value,fallback,min,max)=>{
  if(value===undefined) return fallback;
  if(!Number.isInteger(value)||value<min||value>max) throw Error('Resource limit must be between '+min+' and '+max);
  return value;
};

export async function openHarness(dir,{fingerprint,limits,resume=false,stopAfter,signal,namespace=''}) {
  if(namespace&&!/^[a-z-]+$/.test(namespace)) throw Error('Invalid harness namespace');
  const folder=path.join(dir,'harness',namespace);
  await fs.mkdir(folder,{recursive:true});
  const checkpoint=path.join(folder,'checkpoint.json'), log=path.join(folder,'events.ndjson');
  let previous;
  try {previous=JSON.parse(await fs.readFile(checkpoint,'utf8'));}
  catch(error) {if(error.code!=='ENOENT') throw error;}
  if(resume&&previous?.fingerprint!==fingerprint)
    throw new GateError('RESUME_MISMATCH','Resume requires the same inputs and render options; start a new render for revised inputs.',{blocked:true});
  const state=resume?previous:{schema:1,runId:randomUUID(),fingerprint,limits,tasks:{},effects:{},status:'PENDING'};
  let queue=Promise.resolve(), stopped=false;
  function record(event,fields={},mutate=()=>{}) {
    const write=queue.then(async()=>{
      mutate();
      const time=new Date().toISOString();
      state.updatedAt=time;
      await atomicJson(checkpoint,state);
      await fs.appendFile(log,JSON.stringify({time,runId:state.runId,event,...fields})+'\n');
    });
    queue=write.catch(()=>{});
    return write;
  }
  async function reserve(kind,maximum) {
    await record('budget.reserved',{kind},()=>{
      const spent=state.effects[kind]??0;
      if(spent>=maximum) throw new GateError('BUDGET_EXHAUSTED','Request budget exhausted for '+kind,{blocked:true});
      state.effects[kind]=spent+1;
    });
  }
  const halted=()=>stopped||signal?.aborted===true;

  async function execute(stage) {
    const id=stage.id;
    const before=state.tasks[id];
    if(resume&&success.has(before?.status)&&stage.restore) {
      const restored=await stage.restore(before.output);
      if(restored!==undefined) {
        await record('task.restored',{id,status:'CACHED'},()=>{state.tasks[id]={...before,status:'CACHED'};});
        if(id===stopAfter) stopped=true;
        return restored;
      }
      await record('task.invalidated',{id,code:'CHECKPOINT_ARTIFACT_INVALID'},()=>{delete state.tasks[id];});
    }
    let recoveries=before?.recoveries??0;
    const normalMax=1+(stage.retries??limits.retries);
    // A completed record can rerun when there is no safe reconstruction function.
    const interrupted=resume&&!success.has(before?.status)&&state.tasks[id]===before;
    const already=interrupted?before?.attempts??0:0;
    if(interrupted&&before?.status==='RUNNING'&&already>=normalMax&&recoveries===0&&stage.restartSafe!==false)
      recoveries=1;
    const max=normalMax+recoveries;
    for(let attempt=already+1;attempt<=max;attempt++) {
      const status=attempt===1?'RUNNING':'RETRYING';
      await record('task.started',{id,status,attempt},()=>{
        state.tasks[id]={id,input:stage.input??{},dependencies:stage.deps??[],status,attempts:attempt,recoveries};
      });
      try {
        const result=await stage.run({attempt,reserve});
        const outcome=await stage.validate(result);
        if(!outcome?.evidence) throw new GateError('GATE_NO_EVIDENCE','Missing gate evidence for '+id);
        const status=outcome.status??'COMPLETED';
        if(!success.has(status)) throw new GateError('GATE_INVALID_STATUS','Invalid completion status for '+id);
        await record('task.finished',{id,status,attempt},()=>{
          Object.assign(state.tasks[id],{status,output:outcome.evidence,validation:outcome.validation??'PASS'});
        });
        if(id===stopAfter) stopped=true;
        return result;
      } catch(error) {
        const code=error instanceof GateError?error.code:'ENGINE_ERROR';
        const retry=error.retryable===true&&attempt<max&&!halted();
        const status=retry?'RETRYING':error.blocked?'BLOCKED':'FAILED';
        await record('task.error',{id,status,code,attempt},()=>{Object.assign(state.tasks[id],{status,error:{code}});});
        if(!retry) throw error;
      }
    }
    throw new GateError('ATTEMPTS_EXHAUSTED','Attempt budget exhausted for '+id,{blocked:true});
  }

  async function run(tasks) {
    validateDag(tasks);
    if(stopAfter&&!tasks.some(task=>task.id===stopAfter)) throw Error('Unknown stop task: '+stopAfter);
    const outputs=new Map(), pending=new Map(tasks.map(task=>[task.id,task]));
    const priority=new Set();
    function trace(id) {
      if(priority.has(id)) return;
      priority.add(id);
      for(const dep of pending.get(id).deps??[]) trace(dep);
    }
    if(stopAfter) trace(stopAfter);
    await record('workflow.started',{resume},()=>{
      state.status='RUNNING';
      for(const task of tasks) state.tasks[task.id]??={id:task.id,status:'PENDING',input:task.input??{},dependencies:task.deps??[],attempts:0};
    });
    try {
      while(pending.size&&!halted()) {
        const ready=[...pending.values()].filter(task=>(!stopAfter||priority.has(task.id))&&
          (task.deps??[]).every(dep=>outputs.has(dep)));
        if(!ready.length) throw new GateError('DAG_STALLED','No runnable task remains in the planned dependency graph.');
        const batch=ready.slice(0,stopAfter?1:limits.jobs);
        const results=await Promise.allSettled(batch.map(task=>execute({
          ...task,run:context=>task.run({...context,get:id=>{
            if(!(task.deps??[]).includes(id)) throw Error('Undeclared dependency '+id);
            return outputs.get(id);
          }})
        })));
        for(let i=0;i<results.length;i++) {
          const result=results[i];
          if(result.status==='fulfilled') {outputs.set(batch[i].id,result.value);pending.delete(batch[i].id);}
        }
        const failure=results.find(result=>result.status==='rejected');
        if(failure) throw failure.reason;
      }
      const status=pending.size?'PAUSED':'COMPLETED';
      await record('workflow.finished',{status},()=>{state.status=status;});
      return {status,outputs};
    } catch(error) {
      const status=error.blocked?'BLOCKED':'FAILED';
      await record('workflow.finished',{status},()=>{state.status=status;});
      throw error;
    }
  }
  return {run,checkpoint,log};
}
