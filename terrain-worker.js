import {cast,slopes} from './terrain-math.js';
self.onmessage=async({data:{id,task,input}})=>{
  try{
    const result=task==='cast'?await cast(input):slopes(input);
    const buffers=task==='cast'?[result.buffer]:Object.values(result).map(v=>v.buffer);
    self.postMessage({id,result},buffers);
  }catch(error){self.postMessage({id,error:String(error)});}
};
