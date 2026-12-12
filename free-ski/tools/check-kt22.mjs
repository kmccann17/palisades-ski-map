import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Mountain,loadMountain} from '../resort-snow.js';
import {shape,offset,west,north,side,cols,rows,count,area} from '../resort-grid.js';
import {loadWorld} from '../world.js';
import {toLocal} from '../geo.js';

globalThis.fetch=async url=>new Response(await readFile(url));
assert.throws(()=>new Mountain(new Uint8Array(5)));
const [world,kt]=await Promise.all([loadWorld(),loadMountain()]);
const [x,z]=toLocal({lng:-120.24057,lat:39.18911});
const bare=world.height(x,z);
assert.ok(Math.abs(bare-2169.03)<.1);
let last=bare;
for(const depth of [12,28,72,130,150]){
  kt.surface=shape(kt.bytes,depth);
  const h=world.height(x,z);
  assert.ok(h>last);
  assert.equal(h,kt.height(x,z,0));
  last=h;
}
assert.equal(kt.height(8000,8000,1876),1876);
const width=cols*side,height=rows*side;
for(let i=0;i<Math.max(width,height);i++){
  const edge=(x,y)=>assert.equal(kt.surface[offset(x,y)],kt.base[offset(x,y)]);
  if(i<width){edge(i,0);edge(i,height-1);}
  if(i<height){edge(0,i);edge(width-1,i);}
}
assert.equal(kt.baseTile(west-1,north),null);
for(let i=0;i<count;i++){
  const col=i%cols,row=Math.floor(i/cols);
  const tile=kt.baseTile(west+col,north+row);
  assert.equal(tile.length,area);
  assert.equal(tile[0],kt.base[offset(col*side,row*side)]);
  const center=offset(col*side+256,row*side+256);
  assert.ok(kt.surface[center]>kt.base[center]);
}
const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
const osm=JSON.parse(html.split('const EMBEDDED_OSM = ')[1].split('\n')[0]);
let points=0;
for(const way of osm.elements){
  if(!way.tags?.aerialway&&!way.tags?.['piste:type'])continue;
  for(const p of way.geometry??[]){
    const u=(p.lon+180)/360*16384,v=(1-Math.asinh(Math.tan(p.lat*Math.PI/180))/Math.PI)*8192;
    assert.equal(kt.weight(u,v),1,way.tags.name);
    points++;
  }
}
assert.ok(points>0);
console.log(points,'mapped piste and lift vertices inside the full survey');
const key='14/'+west+'/'+north;
const buffers=[];
globalThis.document={createElement:()=>({
  getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(im){buffers.push(im.data.slice());}};},
  toBlob(cb){cb(new Blob());}
})};
const timer=globalThis.setTimeout;
globalThis.setTimeout=(cb)=>cb();
for(const local of [true,false]){
  buffers.length=0;
  await kt.bake(72,local);
  assert.ok(kt.transform('https://example.org/'+key+'.png').url.startsWith('blob:'));
  assert.equal(kt.transform('/14/2716/6250.png').url,'/14/2716/6250.png');
  assert.equal(buffers.length,count*(local?1:5));
  const px=349,py=271;
  const img=local?buffers[0]:buffers[4];
  const offset=4*(local?py*512+px:(py-256)*256+px-256);
  const v=img[offset]*65536+img[offset+1]*256+img[offset+2];
  assert.ok(Math.abs(kt.surface[py*512+px]-(local?v/256-32768:v/10-10000))<.051);
}
globalThis.setTimeout=timer;
console.log('Palisades survey grid, snow shape keys, terrain encodings and Free Ski heights passed.');
