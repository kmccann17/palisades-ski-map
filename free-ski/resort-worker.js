import {encode} from './resort-grid.js';
let bytes,latest;
self.onmessage=async({data})=>{
  const {seq,depth,local}=data;
  if(data.bytes)bytes=data.bytes;
  latest=seq;
  try{
    const result=await encode(bytes,depth,local,()=>latest===seq,true);
    if(result)self.postMessage({seq,result},[result.grid.buffer]);
  }catch(e){self.postMessage({seq,error:e.message});}
};
