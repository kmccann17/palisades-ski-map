import {decodeTerrain} from './mountain-detail.js';
export function readTerrain(image) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,0,0);
  return decodeTerrain(ctx.getImageData(0,0,512,512).data);
}

// Project the same canopy survey used by the skiing simulation onto the
// satellite tile grid. Interpolate the 16 m samples between cell centres.
export async function canopySurvey(){
  const response=await fetch(new URL('./free-ski/assets/canopy.bin',import.meta.url));
  if(!response.ok)throw Error('Canopy data unavailable');
  const data=new Uint8Array(await response.arrayBuffer());
  const lonScale=111319.49*Math.cos(39.175*Math.PI/180);
  const row=y=>300+(39.175-Math.atan(Math.sinh(Math.PI*(1-2*y/32768)))*180/Math.PI)*111319.49/16;
  return (bx,by,w,h)=>{
    const mask=new Uint8Array(w*h);
    const start=300+(bx/32768*360-180+120.252)*lonScale/16;
    const stride=360/32768/512*lonScale/16;
    for(let y=0;y<h;y++){
      const v=row(by+y/512);
      if(v<0||v>=600)continue;
      const f=v-Math.floor(v),offset=Math.floor(v)*601;
      for(let x=0;x<w;x++){
        const u=start+x*stride;
        if(u<0||u>=600)continue;
        const t=u-Math.floor(u),j=offset+Math.floor(u);
        mask[y*w+x]=(1-f)*((1-t)*data[j]+t*data[j+1])+f*((1-t)*data[j+601]+t*data[j+602]);
      }
    }
    return mask;
  };
}

// Both resorts share one snow field. Order matches BBOX (south, west, north, east).
export const basinBounds=[38.80,-120.46,39.39,-119.73];

// Rasterize the shoreline in the satellite block's own Mercator grid. A
// scanline mask avoids a point-in-polygon test for each of millions of pixels.
export function lakeMask(ring,z,bx,by,w,h){
  const scale=2**z*512;
  const points=ring.map(([lon,lat])=>[
    (lon+180)/360*scale-bx*512,
    (1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*scale/2-by*512
  ]);
  const rows=new Array(h);
  let previous=points.at(-1);
  for(const current of points){
    const [x0,y0]=previous,[x1,y1]=current;
    previous=current;
    const end=Math.min(h,Math.ceil(Math.max(y0,y1)-.5));
    for(let y=Math.max(0,Math.ceil(Math.min(y0,y1)-.5));y<end;y++){
      (rows[y]??=[]).push(x0+(y+.5-y0)*(x1-x0)/(y1-y0));
    }
  }
  const mask=new Uint8Array(w*h);
  for(let y=0;y<h;y++){
    if(!rows[y])continue;
    const xs=rows[y].sort((a,b)=>a-b);
    for(let i=0;i+1<xs.length;i+=2){
      const left=Math.max(0,Math.ceil(xs[i]-.5)),right=Math.min(w,Math.ceil(xs[i+1]-.5));
      if(right>left)mask.fill(1,y*w+left,y*w+right);
    }
  }
  return mask;
}

// Repeatable sampling keeps stands in place during terrain rebuilds.
export function groveRandom(seed){
  let a=seed|0;
  return ()=>{
    a=(Math.imul(a,1664525)+1013904223)|0;
    return (a>>>0)/4294967296;
  };
}
