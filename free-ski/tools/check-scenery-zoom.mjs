import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../vendor/three.module.min.js';
import {scenery} from '../scenery.js';
import {loadWorld} from '../world.js';

globalThis.fetch=async url=>new Response(await readFile(url));

const world=await loadWorld();
const scene=new T.Scene();
const landscape=scenery(scene,world,{mapbox:true});
const props=scene.children.filter(object=>object.isInstancedMesh);
const samples=new Map();
let forestCount=0;
for(let i=0;i<props.length;i+=2){
  const [detail,distant]=props.slice(i,i+2);
  assert.equal(detail.count,distant.count);
  assert.equal(detail.instanceMatrix,distant.instanceMatrix,'Both models use the same placement buffer');
  const kind=detail.geometry.type==='IcosahedronGeometry'?'rocks':'forest';
  if(kind==='forest')forestCount+=detail.count;
  samples.set(kind,[detail,distant]);
}
assert.equal(samples.size,2);
assert.ok(forestCount>=120000,`The shared forest contains ${forestCount} trees`);

for(const [kind,[detail,distant]] of samples){
  const matrix=detail.instanceMatrix.array;
  const before=Array.from(matrix.slice(12,15));
  const center=detail.boundingSphere.center.clone();
  landscape.updateView(center);
  assert.equal(detail.visible,true,`${kind} has close geometry`);

  const transition=center.clone().add(new T.Vector3(0,340,0));
  landscape.updateView(transition);
  assert.equal(detail.visible,true,`${kind} keeps close geometry in the blend`);
  assert.equal(distant.visible,true,`${kind} blends distant geometry in before removing detail`);

  landscape.updateView(center.clone().add(new T.Vector3(0,2500,0)));
  assert.equal(detail.visible,false);
  assert.equal(distant.visible,true,`${kind} remains present at overview distance`);
  assert.deepEqual(Array.from(matrix.slice(12,15)),before);

  landscape.updateView(transition,1.3);
  assert.deepEqual([matrix[12],matrix[14]],[before[0],before[2]]);
  assert.ok(Math.abs(matrix[13]-before[1]*1.3)<.001);
  landscape.updateView(center);
  assert.deepEqual(Array.from(matrix.slice(12,15)),before);

  landscape.show(kind,false);
  landscape.updateView(transition);
  assert.equal(detail.visible,false);
  assert.equal(distant.visible,false);
  landscape.show(kind,true);
}

console.log(`${forestCount} trees share their positions between both views. The tree and rock blend checks passed.`);
