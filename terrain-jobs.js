import {cast,slopes} from './terrain-math.js';
let worker,next=0,disabled=false;
const pending=new Map();
function fallback(){
  disabled=true;
  worker?.terminate();
  for(const job of pending.values())job.reject();
  pending.clear();
}
function start(){
  worker=new Worker(new URL('./terrain-worker.js',import.meta.url),{type:'module'});
  worker.onerror=worker.onmessageerror=fallback;
  worker.onmessage=({data:{id,result,error}})=>{
    const job=pending.get(id);
    pending.delete(id);
    if(error)job.reject(error);else job.resolve(result);
  };
}
export async function computeTerrain(task,input){
  if(!disabled){
    try{
      if(!worker)start();
      return await new Promise((resolve,reject)=>{
        const id=++next;
        pending.set(id,{resolve,reject});
        worker.postMessage({id,task,input});
      });
    }catch{fallback();}
  }
  return task==='cast'?cast(input,()=>new Promise(r=>setTimeout(r,0))):slopes(input);
}
