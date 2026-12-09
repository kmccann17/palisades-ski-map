import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {angleDiff,loadWorld,makePath} from '../world.js';
import {newSession,skiMph} from '../simulation.js';

const fetchAsset=globalThis.fetch;
globalThis.fetch=(url,options)=>url.protocol==='file:'
  ?readFile(url).then(bytes=>new Response(bytes))
  :fetchAsset(url,options);
const resort=await loadWorld();
const tick=1/60;
const runNames=["Bailey's",'Shirley Bowl','Scott Chute'];
const runs=runNames.map(name=>{
  const run=resort.runs.find(run=>run.name===name);
  assert.ok(run,name);
  return run;
});

function place(sim,world,{x,z,yaw},speed,fatigue=0){
  Object.assign(sim.p,{x,z,y:world.height(x,z),yaw,mode:'ski',vx:Math.sin(yaw)*speed,
    vz:Math.cos(yaw)*speed,skiSpeed:speed,fatigue});
}

function testRun(run,plan,fatigue){
  const sim=newSession(resort),p=sim.p;
  const start=run.path.at(55);
  place(sim,resort,start,16,fatigue);
  const result={warning:null,fall:null,stand:null,maxRisk:0,maxDistance:0,progress:0};
  let fallPosition;
  for(let i=0;i<360;i++){
    const time=i*tick,previous=p.mode;
    sim.step(tick,plan(time,p,result.warning));
    assert.notEqual(skiMph(p.skiSpeed),null,'Speed stays finite throughout recovery');
    result.maxRisk=Math.max(result.maxRisk,p.instability);
    const nearest=run.path.project(p.x,p.z);
    result.maxDistance=Math.max(result.maxDistance,nearest.distance);
    result.progress=Math.max(result.progress,nearest.along-55);
    if(p.instability>.32)result.warning??=time;
    if(p.mode==='fallen'&&result.fall===null){
      result.fall=time;fallPosition={x:p.x,z:p.z};
    }
    if(previous==='recovering'&&p.mode==='ski'){
      result.stand=time;
      assert.equal(p.speed,0,'Get up at the end of the slide');
      assert.ok(Math.hypot(p.x-fallPosition.x,p.z-fallPosition.z)<25,'Recover without a position reset');
    }
  }
  assert.equal(p.mode,'ski',run.name+' ends skiable');
  return result;
}

const lateTurn=()=>({turn:1});
const correctedTurn=(time,p,warning)=>warning===null?{turn:1}:{brake:time-warning<1.8};
const linkedTurns=(time,p)=>({
  turn:time%2.7<1.35?1:-1,
  brake:time<1.05||p.speed>13
});
const [easy,bowl,chute]=runs.map(run=>testRun(run,lateTurn));
assert.equal(easy.warning,null,'A hard turn on the gentle pitch remains forgiving');
for(const trial of [bowl,chute]){
  assert.ok(trial.warning<trial.fall&&trial.fall-trial.warning>.5,'There is time to react to lost grip');
  assert.ok(trial.stand-trial.fall<4,'Falls allow a quick recovery');
}
assert.ok(chute.fall<bowl.fall-.7,'Steep terrain allows less time to correct the same turn');
for(const run of runs){
  assert.equal(testRun(run,correctedTurn).fall,null,'Releasing and braking recovers grip on '+run.name);
  const controlled=testRun(run,linkedTurns);
  assert.equal(controlled.fall,null,'Early braking and linked turns stay upright on '+run.name);
  assert.ok(controlled.maxDistance<18&&controlled.progress>16,'Controlled turns keep close to '+run.name);
}
console.log('Bailey’s, Shirley Bowl, and Scott Chute passed. A held turn fell after',
  bowl.fall.toFixed(2),'s on Shirley Bowl and',chute.fall.toFixed(2),'s on Scott Chute.');

function testTerrain(height){
  const points=[[0,0],[0,1400]],path=makePath(points);
  const lift={name:'Test lift',top:points[0],bottom:points[1]};
  return {height,lifts:[lift],runs:[{name:'Test run',points,path}],nearestBase:()=>({lift,distance:300})};
}

const roller=testTerrain((x,z)=>1600+(z>0&&z<48?1.7*(1-Math.cos(Math.PI*z/24)):0));
function roll(entrySpeed){
  const sim=newSession(roller),p=sim.p;
  for(let i=0;i<30;i++)sim.step(tick,{});
  place(sim,roller,{x:0,z:0,yaw:0},entrySpeed);
  let furthest=0,air=0,rolledBackward=false,airborne=false,landed=false;
  for(let i=0;i<420;i++){
    sim.step(tick,{});
    furthest=Math.max(furthest,p.z);
    air=Math.max(air,p.air);
    airborne||=!p.grounded;
    landed||=airborne&&p.grounded;
    if(p.backward){
      rolledBackward=true;
      assert.ok(Math.abs(angleDiff(0,p.yaw))<.1,'Skis keep facing uphill during rollback');
    }
  }
  assert.equal(p.mode,'ski');
  return {furthest,air,rolledBackward,landed};
}
const slow=roll(4),coast=roll(12),fast=roll(32);
assert.ok(slow.furthest<24&&slow.rolledBackward,'Low entry speed stalls before the crest and reverses');
assert.ok(coast.furthest>24&&coast.air===0,'Moderate entry speed carries skis over the crest on snow');
assert.ok(fast.furthest>48&&fast.air>.15&&fast.landed,'High entry speed clears the crest and lands');

const uphill=testTerrain((x,z)=>1600+.35*z);
const uphillSim=newSession(uphill);
place(uphillSim,uphill,{x:0,z:0,yaw:0},4);
for(let i=0;i<180;i++)uphillSim.step(tick,{tuck:true});
assert.ok(uphillSim.p.z<0&&uphillSim.p.backward,'A pole push cannot keep climbing a steep slope');

const flat=testTerrain(()=>1600),collision=newSession(flat);
place(collision,flat,{x:0,z:0,yaw:0},16);
const obstacle={x:0,z:16,r:1};
let hit=false;
for(let i=0;i<240;i++){
  collision.step(tick,{},(x,z)=>Math.hypot(x-obstacle.x,z-obstacle.z)<obstacle.r+.22?obstacle:null);
  hit||=collision.p.mode==='fallen';
  assert.ok(collision.p.z<obstacle.z,'Fall stays on the approach side of the obstacle');
}
assert.ok(hit&&collision.p.mode==='ski','A fast impact causes a fall with automatic recovery');
console.log('Uphill rollback, grounded crests, natural airtime, and high-speed obstacle recovery passed.');

const training=testTerrain((x,z)=>2200-.38*z),trainingSim=newSession(training),p=trainingSim.p;
place(trainingSim,training,{x:0,z:0,yaw:0},12);
for(let i=0;i<45*60;i++){
  trainingSim.step(tick,{turn:((i+40)%132<66?1:-1)*.8});
  assert.equal(p.mode,'ski','Linked turns remain available as legs tire');
}
assert.ok(p.fatigue>.55,'Repeated hard turns tire the legs');
const tired=testRun(runs[2],lateTurn,p.fatigue);
assert.ok(tired.fall<chute.fall-.25,'Tired legs have less edge reserve.');
const afterEffort=p.fatigue;
for(let i=0;i<12*60;i++)trainingSim.step(tick,{});
assert.ok(p.fatigue<afterEffort-.2,'Easy gliding gives the legs a break');

const liftSim=newSession(resort),chair=resort.lifts.find(lift=>lift.name==='Shirley Lake Express');
liftSim.p.fatigue=1;
liftSim.base(chair);
assert.ok(liftSim.board());
let aboard;
for(let i=0;i<60*36;i++){
  liftSim.step(tick,{});
  if(liftSim.p.mode==='lift')aboard??=i;
  if(aboard!==undefined&&i-aboard===900)break;
}
assert.ok(aboard!==undefined&&liftSim.p.mode==='lift'&&liftSim.p.fatigue<.3,'A chair ride restores leg energy');
console.log('Fatigue from repeated hard turns, lower tired grip, and recovery while gliding or riding passed.');
