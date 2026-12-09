import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {angleDiff,loadWorld,makePath} from '../world.js';
import {newSession,skiMph} from '../simulation.js';
import {guideRun} from '../run-guidance.js';

const fetchAsset=globalThis.fetch;
globalThis.fetch=async (url,options)=>url.protocol==='file:'?new Response(await readFile(url)):fetchAsset(url,options);
const world=await loadWorld();
const run=world.runs.find(run=>run.name==='Shirley Bowl');
const lift=world.lifts.find(lift=>lift.name==='Shirley Lake Express');
const tick=1/60;

function replay(frameRate){
  const sim=newSession(world),p=sim.p,modes=[];
  sim.dropRun(run);
  p.mode='ski';p.vx=Math.sin(p.yaw)*1.25;p.vz=Math.cos(p.yaw)*1.25;
  let ticks=0,progress=26,peak=0,stopDistance=0,boarded=false,finished=false;
  for(let frame=1;frame<=frameRate*140&&!finished;frame++){
    const due=Math.floor(frame*60/frameRate+1e-7);
    while(ticks<due&&!finished){
      ticks++;
      if(p.mode==='ski'&&!boarded){
        const nearest=run.path.project(p.x,p.z,progress-15,progress+50);
        progress=Math.max(progress,nearest.along);
      }
      const target=progress>run.path.length-23?{x:lift.bottom[0],z:lift.bottom[1]}:run.path.at(progress+Math.max(10,p.speed*.8));
      const error=angleDiff(p.yaw,Math.atan2(target.x-p.x,target.z-p.z));
      const nearby=p.nearest.distance<25;
      const previous={...p};
      if(!boarded&&nearby&&p.speed<=7)boarded=sim.board();
      const braking=nearby&&p.speed>6||Math.abs(error)>1&&p.speed>5;
      sim.step(tick,{turn:-Math.sign(error)*Math.min(1,Math.abs(error)*3),
        tuck:p.mode==='lift'||(!nearby&&Math.abs(error)<.5),brake:braking});
      const distance=Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z);
      assert.ok(distance<.65,`Unexpected ${distance} m step in ${p.mode}`);
      assert.ok(Number.isFinite(p.x+p.y+p.z)&&skiMph(p.skiSpeed)!==null,`Invalid telemetry in ${p.mode}`);
      if(previous.mode!==p.mode)modes.push(p.mode);
      if(!boarded){
        peak=Math.max(peak,p.skiSpeed);
        if(braking)stopDistance+=distance;
      }
      finished=previous.mode==='unloading'&&p.mode==='ski';
    }
  }
  assert.ok(finished,'Complete a real unload');
  assert.deepEqual(modes,['approach','waiting','loading','lift','unloading','ski']);
  assert.ok(p.speed>2.5,'Glide away from the upper station');
  return {time:p.time,x:p.x,z:p.z,peak,stopDistance};
}

const baseline=replay(60);
assert.deepEqual(replay(30),baseline);
assert.deepEqual(replay(120),baseline);
for(const invalid of [NaN,undefined,Infinity,null,-1])assert.equal(skiMph(invalid),null);
assert.equal(skiMph(10),22);
function slopeTrial(degrees,seconds,input){
  const slope=degrees*Math.PI/180,points=[[0,0],[0,1200]];
  const chair={name:'Test chair',top:points[0],bottom:points[1]};
  const testWorld={runs:[{name:'Test run',points,path:makePath(points)}],lifts:[chair],
    height:(_,z)=>1500-Math.tan(slope)*z,nearestBase:()=>({lift:chair,distance:200})};
  const sim=newSession(testWorld),p=sim.p;
  Object.assign(p,{mode:'ski',yaw:0,vz:10*Math.cos(slope),skiSpeed:10});
  let stopped;
  for(let frame=1;frame<=seconds/tick;frame++){
    sim.step(tick,input);
    if(stopped===undefined&&p.speed===0)stopped=frame*tick;
  }
  return {stopped,speed:p.skiSpeed,yaw:p.yaw};
}

const straight=slopeTrial(30,2.3,{});
const turn=slopeTrial(30,2.3,{turn:1});
assert.ok(Math.abs(turn.yaw)>Math.PI/2&&turn.speed<10&&turn.speed<straight.speed*.75,
  'A completed turn across the slope sheds speed without the brake');
for(const slope of [22,30,38]){
  const stop=slopeTrial(slope,5,{brake:true}),skid=slopeTrial(slope,5,{brake:true,turn:1});
  assert.ok(stop.stopped<3&&stop.speed<.01,'Brake settles and holds on the slope');
  assert.ok(skid.stopped<stop.stopped&&skid.speed<.01,'Steering across the slope strengthens the stop');
}
console.log('Speed control passed for completed turns and stops on 22°, 30°, and 38° slopes.');

const guide=guideRun(run);
const at=d=>({...run.path.at(d),speed:11});
assert.equal(guide.update(at(27)).status,'follow');
assert.equal(guide.update({x:at(37).x+50,z:at(37).z,speed:10}).status,'rejoin');
for(let d=55;d<run.path.length;d+=14)guide.update(at(d));
assert.equal(guide.update(at(run.path.length)).status,'complete');
console.log('Shirley lap, finite MPH and route guidance passed at 30, 60 and 120 Hz.',baseline);
