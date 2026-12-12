import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {bumpGeometry,bumpPoint,bumpRow,bumpMaterial} from '../../slope-forms.js';

const geo=bumpGeometry(T);
const {position,normal}=geo.attributes;
for(let i=0;i<position.count;i++){
  assert.ok(normal.getZ(i)>0,'All faces point out of the snow');
  assert.ok(Number.isFinite(position.getZ(i)));
}
for(let i=0;i<32;i++){
  const a=i*Math.PI/16;
  assert.equal(bumpPoint(1,a)[2],0);
  assert.ok(bumpPoint(.999,a)[2]<.000005,'Soft transition into the trough');
}
assert.ok(bumpPoint(0,0)[1]>0,'Crest leans downhill');
for(let u=-30;u<=30;u+=4.5){
  const a=bumpRow(u,6,1),b=bumpRow(u+4.5,6,1);
  assert.ok(b[0]-a[0]>3.8);
}
const sun=new T.Vector3(0,1,0),height={value:1};
const mat=bumpMaterial(T,height,sun);
height.value=.4;sun.set(1,0,0);
assert.equal(mat.uniforms.height.value,.4);
assert.equal(mat.uniforms.sunDir.value.x,1);
console.log('Mogul normals, edges, fall line, spacing and lighting controls passed.');
