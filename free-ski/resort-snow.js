import {lonMetres,latMetres} from './geo.js';
import {clamp,shape,encode,west,north,cols,rows,side,area,count,offset,tileNumber} from './resort-grid.js';
export const revision='palisades-survey-1';
let loading;
export function loadMountain(){
  return loading??=fetch(new URL('./assets/palisades.bin',import.meta.url)).then(async response=>{
    if(!response.ok)throw Error('Palisades survey unavailable');
    return new Mountain(new Uint8Array(await response.arrayBuffer()));
  }).catch(error=>{console.warn(error.message);return null;});
}
export class Mountain{
  constructor(bytes){
    if(bytes.length!==area*count*4)throw Error('Incomplete Palisades grid');
    this.bytes=bytes;
    this.base=shape(bytes,0);
    this.surface=this.base;
    this.depth=0;
    this.urls=new Map();
    this.generation=0;
  }
  baseTile(x,y){
    const i=tileNumber(x,y);
    return i<0?null:this.base.subarray(i*area,(i+1)*area);
  }
  weight(x,y){
    const u=x-west,v=y-north;
    const t=clamp((Math.min(u,v,cols-u,rows-v)-.006)/.059);
    return t*t*(3-2*t);
  }
  retention(x,y,fallback){
    const k=this.weight(x,y);
    if(!k)return fallback;
    const i=offset(Math.floor((x-west)*side),Math.floor((y-north)*side))*4;
    return fallback*(1-k)+k*Math.max(.05,this.bytes[i+2]/95.25);
  }
  height(x,z,fallback){
    const u=((-120.252+x/lonMetres+180)/360*16384-west)*side;
    if(u<=0||u>=cols*side-1)return fallback;
    const lat=(39.175-z/latMetres)*Math.PI/180;
    const v=((1-Math.asinh(Math.tan(lat))/Math.PI)*8192-north)*side;
    const w=clamp(Math.min(u,v,cols*side-1-u,rows*side-1-v)/3);
    if(!w)return fallback;
    const i=Math.floor(u),j=Math.floor(v),p=u-i,q=v-j,h=this.surface;
    const a=h[offset(i,j)]*(1-p)+h[offset(i+1,j)]*p;
    const b=h[offset(i,j+1)]*(1-p)+h[offset(i+1,j+1)]*p;
    return fallback*(1-w)+w*(a*(1-q)+b*q);
  }
  transform(url){
    const id=url.match(/\/(1[45]\/\d+\/\d+)\.png(?:raw)?(?:\?|$)/)?.[1];
    return {url:this.urls.get(id)??url};
  }
  async prepare(seq,depth,local){
    if(!this.noWorker&&typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'){
      try{
        const first=!this.worker;
        this.worker??=new Worker(new URL('./resort-worker.js',import.meta.url),{type:'module'});
        return await new Promise((resolve,reject)=>{
          this.cancel=()=>resolve(null);
          this.worker.onmessage=({data})=>{
            if(seq!==data.seq)return;
            if(data.error)reject(Error(data.error));else resolve(data.result);
          };
          this.worker.onmessageerror=this.worker.onerror=reject;
          this.worker.postMessage({bytes:first?this.bytes:undefined,seq,depth,local});
        });
      }catch{
        this.noWorker=true;
        this.worker?.terminate();
      }
    }
    return encode(this.bytes,depth,local,()=>this.generation===seq);
  }
  async bake(depth,local){
    const seq=++this.generation;
    this.cancel?.();
    if(this.urls.size&&this.depth===depth&&this.local===local)return false;
    const result=await this.prepare(seq,depth,local);
    if(!result||seq!==this.generation)return false;
    const old=this.urls;
    this.urls=new Map(result.blobs.map(([id,blob])=>[id,URL.createObjectURL(blob)]));
    setTimeout(()=>old.forEach(url=>URL.revokeObjectURL(url)),12000);
    this.surface=result.grid;this.depth=depth;this.local=local;
    return true;
  }
}
