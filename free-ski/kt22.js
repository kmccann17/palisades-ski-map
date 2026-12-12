// Blender shape keys sampled on the Mapbox 14/2719/6250 pixel grid.
// R,G = little endian bare height above 1500 m, B = 150" pack, A = drift.
import {lonMetres,latMetres} from './geo.js';
export const key='14/2719/6250';
export const revision='kt22-survey-1';
let loading;
export function loadMountain(){
  return loading??=fetch(new URL('./assets/kt22.bin',import.meta.url)).then(async response=>{
    if(!response.ok)throw Error('KT-22 survey unavailable');
    return new Mountain(new Uint8Array(await response.arrayBuffer()));
  }).catch(error=>{console.warn(error.message);return null;});
}
const clamp=x=>Math.max(0,Math.min(1,x));
export class Mountain{
  constructor(bytes){
    if(bytes.length!==512*512*4)throw Error('Incomplete KT-22 grid');
    this.bytes=bytes;
    this.base=new Float32Array(512*512);
    for(let i=0;i<this.base.length;i++)this.base[i]=1500+(bytes[4*i]+256*bytes[4*i+1])/32;
    this.surface=this.base;
    this.depth=0;
    this.urls=new Map();
    this.generation=0;
  }
  shape(depth){
    const t=clamp(depth/150),b=this.bytes;
    return this.base.map((z,i)=>z+t*b[4*i+2]/25+t*t*b[4*i+3]/100);
  }
  // Blend the snow-coverage threshold back to the adjacent unsurveyed tiles.
  retention(u,v,fallback){
    const i=(Math.floor(v*512)*512+Math.floor(u*512))*4;
    const k=clamp(Math.min(u,v,1-u,1-v)*14);
    return fallback*(1-k)+k*Math.max(.05,this.bytes[i+2]/95.25);
  }
  height(x,z,fallback){
    if(x< -700||x>1600||z> -600||z< -2700)return fallback;
    const u=((-120.252+x/lonMetres+180)/360*16384-2719)*512;
    const lat=(39.175-z/latMetres)*Math.PI/180;
    const v=((1-Math.asinh(Math.tan(lat))/Math.PI)*8192-6250)*512;
    const w=clamp(Math.min(u,v,511-u,511-v)/3);
    if(!w)return fallback;
    const i=Math.floor(u),j=Math.floor(v),k=j*512+i,p=u-i,q=v-j,h=this.surface;
    const a=h[k]*(1-p)+h[k+1]*p,b=h[k+512]*(1-p)+h[k+513]*p;
    return fallback*(1-w)+w*(a*(1-q)+b*q);
  }
  transform(url){
    const id=url.match(/\/(1[45]\/\d+\/\d+)\.png(?:raw)?(?:\?|$)/)?.[1];
    return {url:this.urls.get(id)??url};
  }
  async bake(depth,local){
    const seq=++this.generation;
    if(this.urls.size&&this.depth===depth&&this.local===local)return false;
    const grid=this.shape(depth),jobs=[];
    function tile(id,size,x0,y0,stride){
      const c=document.createElement('canvas');
      c.width=c.height=size;
      const ctx=c.getContext('2d'),image=ctx.createImageData(size,size);
      for(let j=0;j<size;j++)for(let i=0;i<size;i++){
        const h=grid[(y0+j*stride)*512+x0+i*stride];
        const n=local?Math.round((h+32768)*256):Math.round((h+10000)*10);
        const k=(j*size+i)*4;
        image.data[k]=n>>16;image.data[k+1]=(n>>8)&255;
        image.data[k+2]=n&255;image.data[k+3]=255;
      }
      ctx.putImageData(image,0,0);
      jobs.push(new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve([id,blob]):reject(Error('Snow surface encoding failed')))));
    }
    if(local)tile(key,512,0,0,1);
    else{
      tile(key,256,0,0,2);
      for(let y=0;y<2;y++)for(let x=0;x<2;x++)tile('15/'+(5438+x)+'/'+(12500+y),256,x*256,y*256,1);
    }
    const result=await Promise.all(jobs);
    if(seq!==this.generation)return false;
    const old=this.urls;
    this.urls=new Map(result.map(([id,blob])=>[id,URL.createObjectURL(blob)]));
    setTimeout(()=>old.forEach(url=>URL.revokeObjectURL(url)),12000);
    this.surface=grid;this.depth=depth;this.local=local;
    return true;
  }
}
