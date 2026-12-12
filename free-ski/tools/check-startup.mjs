import assert from 'node:assert/strict';
import {FrameBudget} from '../../frame-budget.js';
import {computeTerrain} from '../../terrain-jobs.js';
import {readCache,saveCache} from '../../terrain-cache.js';

const budget=new FrameBudget();
function frames(n,ms,moving=true){
  for(let i=0;i<n;i++)budget.sample(ms,moving);
}
frames(100,60,false);
frames(10,1000);
frames(39,50);
assert.equal(budget.level,0);
frames(1,50);
assert.equal(budget.level,1);
frames(40,50);
assert.equal(budget.level,2);
frames(299,20);
assert.equal(budget.level,2);
frames(301,20);
assert.equal(budget.level,0);

// Exercise fallback paths with no browser storage or worker.
const grid={W:8,H:8,e:new Float32Array(64).fill(2222),px:10};
const {sl,ao}=await computeTerrain('slopes',grid);
assert.ok(sl.every(x=>x===0)&&ao.every(x=>x===1));
for(const name of ['day','dawn','dusk','night']){
  const light=await computeTerrain('cast',{...grid,name,angle:[145,35],altitude:.6,march:4});
  assert.equal(light.length,64);
  assert.ok(light.every(Number.isFinite));
  await saveCache(name,light);
  assert.equal(await readCache(name,64),undefined);
}

// The pitched overview requests coarser tiles than the nominal camera zoom.
// Check coverage at both resorts and across the seam west of High Camp.
const {readFile}=await import('node:fs/promises');
const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
assert.match(html,/encoding:'terrarium',minzoom:7,maxzoom:14/);
for(let z=7;z<=14;z++){
  for(const [lon,lat] of [[-120.2362,39.1963],[-120.2482,39.1508],[-120.32,39.18]]){
    const x=Math.floor((lon+180)/360*2**z);
    const y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2**(z-1));
    const tile=await readFile(new URL(`../assets/dem/${z}/${x}/${y}.png`,import.meta.url));
    assert.equal(tile.toString('ascii',1,4),'PNG');
    assert.equal(tile.readUInt32BE(16),512);
    assert.equal(tile.readUInt32BE(20),512);
  }
}
console.log('Startup and terrain coverage checks passed');
