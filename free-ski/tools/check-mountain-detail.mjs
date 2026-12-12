import assert from 'node:assert/strict';
import {decodeTerrain,nativeHeight,patchOffset,crownProfile} from '../../mountain-detail.js';
const rgba=new Uint8Array(512*512*4);
for(let i=0;i<512*512;i++){
  const raw=(32768+2047.5+(i%512)+Math.floor(i/512))*256;
  rgba.set([raw>>16,raw>>8,raw,255],i*4);
}
const {native,shadow}=decodeTerrain(rgba);
assert.equal(native[0],2047.5);
assert.equal(native[1],2048.5);
assert.equal(shadow[0],2048.5);
const tiles=new Map([['14/1/0',new Float32Array(512*512).fill(2559.5)]]);
const at=(x,y)=>nativeHeight(native,tiles,14,0,0,x/512,y/512);
assert.equal(at(511.5,0),2559);
assert.equal(at(.25,.5),2048.25);
assert.equal(at(0,511.5),2558.5);
assert.equal(patchOffset(0),-.5);
assert.equal(patchOffset(1),.5);
assert.ok(1600*patchOffset(.505)<4.01);
for(let i=0;i<200;i++)assert.ok(patchOffset(i/200)<patchOffset((i+1)/200));
assert.ok(crownProfile(2800,.1,.4).height<crownProfile(2100,.1,.4).height);
assert.ok(crownProfile(2800,.1,.4).width>crownProfile(2100,.1,.4).width);
console.log('Native elevation, seams, detail mesh and canopy profiles passed');
