// Blender exports 4 columns by 5 rows in z14 tile order. Sample across
// internal borders exactly as if this were a single unbroken raster.
export const west=2717,north=6249,cols=4,rows=5,side=512;
export const area=side*side,count=cols*rows;
export const clamp=x=>Math.max(0,Math.min(1,x));
export function offset(x,y){
  return ((y>>9)*cols+(x>>9))*area+(y&511)*side+(x&511);
}
export function tileNumber(x,y){
  return x>=west&&x<west+cols&&y>=north&&y<north+rows?(y-north)*cols+x-west:-1;
}
export function shape(bytes,depth){
  const t=clamp(depth/150),result=new Float32Array(area*count);
  for(let i=0,j=0;i<result.length;i++,j+=4){
    result[i]=1500+(bytes[j]+256*bytes[j+1])/32+t*bytes[j+2]/25+t*t*bytes[j+3]/100;
  }
  return result;
}
export async function encode(bytes,depth,local,current,worker=false){
  const grid=shape(bytes,depth),size=local?512:256;
  const c=worker?new OffscreenCanvas(size,size):document.createElement('canvas');
  c.width=c.height=size;
  const ctx=c.getContext('2d'),image=ctx.createImageData(size,size),pixels=image.data;
  const blobs=[];
  async function tile(id,start,stride){
    for(let j=0,k=0;j<size;j++){
      let p=start+j*side*stride;
      for(let i=0;i<size;i++,p+=stride){
        const h=grid[p];
        const n=local?Math.round((h+32768)*256):Math.round((h+10000)*10);
        pixels[k++]=n>>16;pixels[k++]=(n>>8)&255;pixels[k++]=n&255;pixels[k++]=255;
      }
    }
    ctx.putImageData(image,0,0);
    const blob=worker?await c.convertToBlob():await new Promise(resolve=>c.toBlob(resolve));
    if(!blob)throw Error('Snow surface encoding failed');
    blobs.push([id,blob]);
  }
  for(let index=0;index<count;index++){
    if(!current())return null;
    const x=west+index%cols,y=north+Math.floor(index/cols),start=index*area;
    await tile('14/'+x+'/'+y,start,local?1:2);
    if(!local)for(let j=0;j<2;j++)for(let i=0;i<2;i++){
      await tile('15/'+(x*2+i)+'/'+(y*2+j),start+j*256*side+i*256,1);
    }
  }
  return {grid,blobs};
}
