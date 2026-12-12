import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {basinBounds,lakeMask,groveRandom} from '../../alpine.js';

const source=await readFile(new URL('../../index.html',import.meta.url),'utf8');
const ring=JSON.parse(source.match(/const LAKE_RING=(.*?);/)[1]);
const [south,west,north,east]=basinBounds;
for(const [lon,lat] of ring){
  assert.ok(lon>west+.06&&lon<east-.06&&lat>south+.06&&lat<north-.06,'Snow margin around every shore');
}
const project=(lon,lat)=>[(lon+180)/360*4096,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2048];
const [x,y]=project(-120.04,39.1).map(Math.floor);
const mask=lakeMask(ring,12,x-1,y-1,1536,1536);
for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++){
  const part=lakeMask(ring,12,x-1+dx,y-1+dy,512,512);
  for(let row=0;row<512;row++){
    const start=(dy*512+row)*1536+dx*512;
    assert.deepEqual(part.subarray(row*512,row*512+512),mask.subarray(start,start+512));
  }
}
for(const [lon,lat,water] of [[-120.04,39.1,1],[-120.04,38.98,1],[-120.04,39.21,1],
  [-120.23,39.15,0],[-119.86,39.12,0],[-120.03,38.89,0],[-120.04,39.30,0]]){
  const [u,v]=project(lon,lat),tileX=Math.floor(u),tileY=Math.floor(v);
  const tile=lakeMask(ring,12,tileX,tileY,512,512);
  assert.equal(tile[Math.floor((v-tileY)*512)*512+Math.floor((u-tileX)*512)],water);
}
const a=groveRandom(53),b=groveRandom(53),c=groveRandom(54);
for(let i=0;i<100;i++){const v=a();assert.equal(v,b());assert.notEqual(v,c());}
console.log('Basin bounds, land and lake samples, tile seams and repeatable grove seeds passed.');
