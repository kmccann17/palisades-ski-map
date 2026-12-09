import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chairAt,loadWorld} from '../world.js';
import {newSession} from '../simulation.js';
import {guideRun} from '../run-guidance.js';

globalThis.fetch=async url=>new Response(await readFile(url));
const world=await loadWorld();
const step=1/60;
const results={};
for(const lift of world.lifts){
  const sim=newSession(world),p=sim.p;
  sim.base(lift);
  assert.ok(sim.board(),`Board from the ${lift.name} loading lane`);
  assert.equal(p.lift,lift);
  const mark=lift.boarding.mark,states=new Set();
  const pickupDistance=[];
  let speed=0,unloaded=false,touchedSnow=false;
  for(let tick=0;tick<60*310;tick++){
    states.add(p.mode);
    if(p.mode==='waiting'){
      assert.ok(Math.hypot(p.x-mark.x,p.z-mark.z)<.001,`Wait on the mark at ${lift.name}`);
    }
    if(p.mode==='loading'){
      speed=Math.max(speed,p.speed);
      if(!lift.surface){
        const chair=chairAt(lift,p.liftClock,p.chairIndex);
        pickupDistance.push(Math.hypot(p.x-chair.x,p.z-chair.z));
      }
    }
    const mode=p.mode,previous={x:p.x,y:p.y,z:p.z};
    sim.step(step,{tuck:p.mode==='lift'});
    assert.ok(Number.isFinite(p.x+p.y+p.z+p.skiSpeed),`Finite motion on ${lift.name}`);
    if(mode==='unloading'){
      const travel=Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z);
      assert.ok(travel<.13,`Continuous ski-off from ${lift.name}`);
      if(p.grounded)touchedSnow=true;
      if(p.mode==='ski'){
        unloaded=true;
        assert.ok(touchedSnow&&p.speed>=2.8,`Glide off ${lift.name} with skis on the snow`);
        if(lift.unloading.run)assert.ok(lift.unloading.run.path.project(p.x,p.z).distance<.35,
          `Join the selected run from ${lift.name}`);
        break;
      }
    }
  }
  assert.ok(unloaded,`Unload from ${lift.name}`);
  for(const phase of ['waiting','loading','lift','unloading'])assert.ok(states.has(phase),`${lift.name}: ${phase}`);
  assert.ok(speed<1.9,`Pickup speed on ${lift.name} was ${speed.toFixed(2)} m/s`);
  if(!lift.surface)assert.ok(Math.max(...pickupDistance)<.055,`Stay attached to the incoming carrier on ${lift.name}`);
  results[lift.kind]=(results[lift.kind]??0)+1;
}

const source=await readFile(new URL('../original-map/index.html',import.meta.url),'utf8');
const embedded=source.split('\n').find(line=>line.startsWith('const EMBEDDED_OSM ='));
const osm=JSON.parse(embedded.slice(embedded.indexOf('{'),embedded.lastIndexOf('}')+1));
const lifts=osm.elements.filter(el=>el.type==='way'&&el.geometry&&el.tags?.aerialway&&
  !['pylon','station','goods'].includes(el.tags.aerialway));
assert.equal(world.lifts.length,lifts.length,'Every lift on the original map is playable');
const lines=osm.elements.filter(el=>el.type==='way'&&el.geometry&&el.tags?.['piste:type']==='downhill'&&
  !(el.geometry.length>3&&el.geometry[0].lat===el.geometry.at(-1).lat&&el.geometry[0].lon===el.geometry.at(-1).lon&&
    (el.tags.area==='yes'||!el.tags.name||el.tags.landuse)));
assert.equal(world.runs.length,lines.length,'Every downhill centerline is available to the game');
for(const run of world.runs){
  const sim=newSession(world);
  sim.dropRun(run);
  const guide=guideRun(run);
  assert.equal(guide.update(sim.p).status,'follow',`Guided drop-in for ${run.name}`);
  for(let d=Math.min(26,.12*run.path.length);d<run.path.length;d+=12){
    guide.update({...run.path.at(d),speed:9});
  }
  assert.equal(guide.update({...run.path.at(run.path.length),speed:4}).status,'complete',
    `Finish guide for ${run.name}`);
}
console.log('Full lift rides passed for',world.lifts.length,'lifts.',results);
console.log('Guided drop-ins and finishes passed for',world.runs.length,'runs.');
