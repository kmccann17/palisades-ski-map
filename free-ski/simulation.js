import {angleDiff,chairAt,clamp,exitGlide,lerp,startPoint} from './world.js';

const ease=(rate,dt)=>1-Math.exp(-rate*dt);
const smooth=t=>t*t*(3-2*t);
const gravity=9.81;

export const onLift=mode=>mode==='approach'||mode==='waiting'||mode==='loading'||mode==='lift'||mode==='unloading';
export const skiMph=speed=>Number.isFinite(speed)&&speed>=0?Math.round(speed*2.236936):null;

function glide(from,to,duration,elapsed){
  const t=clamp(elapsed/duration,0,1),blend=smooth(t);
  const start=t*(1-t)**2*duration,end=(t-1)*t*t*duration;
  return {
    x:lerp(from.x,to.x,blend)+start*from.vx+end*to.vx,
    z:lerp(from.z,to.z,blend)+start*from.vz+end*to.vz
  };
}

export function newSession(world) {
  const p={x:0,y:0,z:0,yaw:0,vx:0,vz:0,vy:0,speed:0,skiSpeed:0,edge:0,lean:0,tuck:0,brake:0,slip:0,
    instability:0,grip:1,backward:false,fall:0,fallSide:1,fatigue:0,
    air:0,seat:0,boardingView:0,loadingReady:0,exitView:0,exitPush:0,exitDistance:0,grounded:true,mode:'ready',lift:null,liftClock:0,vertical:0,time:0,nearest:null,notice:'',noticeTime:0};
  let checkpoint,selected=world.lifts.find(l=>l.name==='Shirley Lake Express')||world.lifts[0],cooldown=0,ride;
  let rideRate=1,fallTime=0,recoveryGrace=0;
  function settle(x,z,yaw,mode) {
    Object.assign(p,{x,z,y:world.height(x,z),yaw,vx:0,vz:0,vy:0,speed:0,skiSpeed:0,edge:0,lean:0,tuck:0,slip:0,air:0,seat:0,
      instability:0,grip:1,backward:false,fall:0,
      brake:0,boardingView:0,loadingReady:0,exitView:0,exitPush:0,exitDistance:0,exitRun:null,grounded:true,lift:null,mode});
    p.nearest=world.nearestBase(x,z);cooldown=.45;ride=null;rideRate=1;fallTime=0;recoveryGrace=0;
  }
  function summit(lift=selected,ready=false) {
    selected=lift;const spot=startPoint(world,lift);
    checkpoint={...spot};settle(spot.x,spot.z,spot.yaw,ready?'ready':'ski');
  }
  function base(lift=selected) {
    selected=lift;
    const {x,z,yaw}=lift.boarding.entry;
    settle(x,z,yaw,'ski');checkpoint={x,z,yaw};
  }
  function dropRun(run) {
    const spot=run.path.at(Math.min(26,run.path.length*.12));
    checkpoint=spot;
    settle(spot.x,spot.z,spot.yaw,'ready');
  }
  function notice(msg){p.notice=msg;p.noticeTime=2.5;}
  function board() {
    if(p.mode!=='ski')return false;
    let near=world.nearestBase(p.x,p.z);
    const [baseX,baseZ]=selected.bottom;
    const intended=Math.hypot(baseX-p.x,baseZ-p.z);
    if(intended<7)near={lift:selected,distance:intended};
    if(near.distance>29||!p.grounded){notice('Get closer to a lift base');return false;}
    if(p.speed>8){notice('Slow down to board');return false;}
    const lift=near.lift,spot=lift.boarding.mark;
    const distance=Math.hypot(spot.x-p.x,spot.z-p.z);
    const duration=clamp(distance/4.6+.55,.65,6.7);
    ride={from:{...p},to:{...spot,vx:0,vz:0},elapsed:0,duration};
    selected=lift;p.lift=lift;p.mode='approach';p.backward=false;p.instability=0;p.grip=1;
    return true;
  }
  function liftAction(){
    if(p.mode==='approach'||p.mode==='waiting'){
      ride=null;p.mode='ski';notice('Left the lift line');
    }else if(p.mode==='lift'){
      ride.fast=!ride.fast;
      notice(ride.fast?'Faster ride':'Normal ride');
    }
  }
  function reset(){
    settle(checkpoint.x,checkpoint.z,checkpoint.yaw,'ski');notice('Back on your skis');
  }

  function moveTo(target,dt,yaw,seat){
    p.vx=(target.x-p.x)/dt;p.vy=(target.y-p.y)/dt;p.vz=(target.z-p.z)/dt;
    p.x=target.x;p.y=target.y;p.z=target.z;
    p.yaw+=angleDiff(p.yaw,yaw)*ease(5.5,dt);
    p.speed=Math.hypot(p.vx,p.vz);p.skiSpeed=Math.hypot(p.speed,p.vy);
    p.seat=seat;p.grounded=seat===0;p.air=0;
    p.edge*=Math.exp(-dt*7);p.lean*=Math.exp(-dt*7);p.brake*=Math.exp(-dt*9);
    p.tuck*=Math.exp(-dt*7);p.slip*=Math.exp(-dt*9);
    p.nearest=world.nearestBase(p.x,p.z);
  }

  function beginSkiOff(lift,ground){
    ride.glide=exitGlide(p,lift.unloading.goal);
    ride.distance=0;
    ride.speed=p.speed;
    ride.groundOffset=p.y-ground;
    p.exitDistance=0;p.exitRun=lift.unloading.run;
    p.mode='unloading';
  }

  function releaseSkier(){
    checkpoint={x:p.x,z:p.z,yaw:p.yaw};
    p.mode='ski';ride=null;rideRate=1;cooldown=.18;
    notice(p.exitRun?'Onto '+p.exitRun.name:'Top station');
  }

  function skiOff(dt,input){
    if(ride.distance>=4&&(input.turn||input.brake||input.jump)){
      releaseSkier();
      return;
    }
    const path=ride.glide;
    ride.speed=Math.min(3.55,ride.speed+1.2*dt);
    ride.distance+=ride.speed*dt;
    p.exitDistance=ride.distance;
    const target=path.at(ride.distance),pastEnd=Math.max(0,ride.distance-path.length);
    target.x+=Math.sin(target.yaw)*pastEnd;
    target.z+=Math.cos(target.yaw)*pastEnd;
    const height=world.height(target.x,target.z);
    const stepOff=1-smooth(clamp(ride.distance/1.25,0,1));
    moveTo({...target,y:height+ride.groundOffset*stepOff},dt,target.yaw,0);
    p.exitPush=.75*(1-smooth(clamp(ride.distance/4,0,1)));
    p.exitView=lerp(p.exitView,1-smooth(clamp((ride.distance-1.2)/9,0,1)),ease(3.8,dt));
    if(pastEnd>0)releaseSkier();
  }

  function moveConveyor(lift,dt,fast){
    const speed=fast||ride.fast?3:1.65;
    const easing=1-Math.exp(-ride.elapsed*4);
    ride.distance=Math.min(lift.path.length,ride.distance+speed*easing*dt);
    const target=lift.path.at(ride.distance),ground=world.height(target.x,target.z);
    moveTo({...target,y:ground+.08*easing},dt,target.yaw,0);
    p.loadingReady=0;
    if(p.mode==='loading'&&ride.elapsed>=.7)p.mode='lift';
    if(p.mode==='lift'){
      const leaving=clamp((ride.distance-lift.boarding.pickup-3)/9,0,1);
      p.boardingView=lerp(p.boardingView,1-smooth(leaving),ease(4.5,dt));
      p.exitView=lerp(p.exitView,1-smooth(clamp((lift.path.length-ride.distance-2)/9,0,1)),ease(2.6,dt));
    }
    if(ride.distance>=lift.path.length)beginSkiOff(lift,ground);
  }

  function stepLift(dt,input){
    const lift=p.lift;
    ride.elapsed+=dt;
    if(p.mode==='approach'){
      const target=glide(ride.from,ride.to,ride.duration,ride.elapsed);
      const remaining=1-clamp(ride.elapsed/ride.duration,0,1);
      const travelYaw=Math.atan2(target.x-p.x,target.z-p.z);
      const heading=remaining>.25&&Math.hypot(target.x-p.x,target.z-p.z)>.005?travelYaw:ride.to.yaw;
      moveTo({...target,y:world.height(target.x,target.z)},dt,heading,0);
      if(remaining>0)return;
      if(lift.surface){
        p.mode='waiting';ride.distance=lift.boarding.pickup;ride.elapsed=0;p.boardStart=p.time+.4;
        return;
      }
      const {interval,pickTime}=lift.boarding;
      const next=Math.ceil((p.liftClock+.65-pickTime)/interval);
      const count=lift.seats*2;
      ride.chairIndex=(( -next%count)+count)%count;
      p.chairIndex=ride.chairIndex;
      ride.pickupClock=next*interval+pickTime;
      p.boardStart=p.time+Math.max(0,ride.pickupClock-p.liftClock);
      p.mode='waiting';
      return;
    }

    if(p.mode==='waiting'){
      moveTo(p,dt,ride.to.yaw,0);
      const untilPickup=lift.surface?p.boardStart-p.time:ride.pickupClock-p.liftClock;
      p.loadingReady=smooth(clamp(1-untilPickup/.65,0,1));
      if(untilPickup<=0){p.mode='loading';ride.elapsed=0;}
      return;
    }

    if(p.mode==='unloading'&&ride.glide){skiOff(dt,input);return;}

    if(lift.surface){moveConveyor(lift,dt,input.tuck);return;}
    const chair=chairAt(lift,p.liftClock,ride.chairIndex),ground=world.height(chair.x,chair.z);
    const mountHeight=lift.cabin?2.72:3.30;
    const seatY=Math.max(ground+.02,chair.y-mountHeight);
    if(p.mode==='loading'){
      const t=clamp(ride.elapsed/.7,0,1),blend=smooth(t);
      moveTo({x:chair.x,z:chair.z,y:lerp(ground,seatY,blend)},dt,chair.yaw,blend);
      p.loadingReady=1-blend;
      if(t===1)p.mode='lift';
      return;
    }

    const remaining=lift.path.length-chair.travel;
    if(p.mode==='unloading'){
      // Match the chair until the skis reach the snow, then carry its speed onto the exit lane.
      const progress=smooth(clamp((5.8-remaining)/(5.8-1.45),0,1));
      moveTo({x:chair.x,z:chair.z,y:lerp(seatY,ground,progress)},dt,chair.yaw,1-progress);
      p.exitPush=progress*.75;
      p.exitView=lerp(p.exitView,1,ease(2.8,dt));
      if(chair.travel>=lift.unloading.travel)beginSkiOff(lift,ground);
      return;
    }

    moveTo({x:chair.x,y:seatY,z:chair.z},dt,chair.yaw,1);
    p.boardingView=lerp(p.boardingView,1-smooth(clamp((chair.travel-8)/15,0,1)),ease(4.5,dt));
    p.exitView=lerp(p.exitView,1-smooth(clamp((remaining-5.8)/16,0,1)),ease(2.6,dt));
    const fastZone=Math.min(smooth(clamp((chair.travel-15)/24,0,1)),smooth(clamp((remaining-10)/65,0,1)));
    const rate=input.tuck||ride.fast?1+2.9*fastZone:1;
    rideRate=lerp(rideRate,rate,ease(2.9,dt));
    if(remaining<=5.8){
      p.mode='unloading';p.exitRun=lift.unloading.run;p.exitDistance=0;
    }
  }

  function fall(side,message) {
    p.mode='fallen';
    p.fallSide=Math.sign(side)||1;
    p.instability=0;p.grip=1;
    p.fatigue=clamp(p.fatigue+.035,0,1);
    fallTime=0;
    notice(message);
  }

  function stepFall(dt,downX,downZ) {
    fallTime+=dt;
    p.edge*=Math.exp(-dt*9);p.tuck*=Math.exp(-dt*9);p.brake*=Math.exp(-dt*9);
    p.fatigue=Math.max(0,p.fatigue-.012*dt);
    if(p.mode==='recovering'){
      p.fall=1-smooth(clamp(fallTime/.92,0,1));
      p.vx=0;p.vz=0;p.vy=0;
      if(p.fall===0){
        p.mode='ski';recoveryGrace=.85;p.backward=false;
        notice('Back on your skis');
      }
      return;
    }
    p.fall=smooth(clamp(fallTime/.31,0,1));
    p.vx+=downX*dt;p.vz+=downZ*dt;
    const speed=Math.hypot(p.vx,p.vz);
    const remaining=Math.max(0,speed-(9.2+.38*speed)*dt);
    const fraction=speed>0?remaining/speed:0;
    p.vx*=fraction;p.vz*=fraction;
    p.slip=lerp(p.slip,clamp(speed/6,0,1),ease(10,dt));
    if(remaining<.14&&fallTime>.55){
      p.mode='recovering';fallTime=0;p.vx=0;p.vz=0;p.vy=0;
      notice('Getting back up');
    }
  }

  function stepEdges(dt,{turn,tuck,brake},gx,gz,downX,downZ) {
    const edgeInput=Number.isFinite(turn)?clamp(turn,-1,1):0;
    p.edge=lerp(p.edge,edgeInput,ease(edgeInput===0?11:9,dt));
    p.tuck=lerp(p.tuck,tuck?1:0,ease(6,dt));
    p.brake=lerp(p.brake,brake?1:0,ease(brake?9:7,dt));
    const skiX=Math.sin(p.yaw),skiZ=Math.cos(p.yaw);
    p.vx+=downX*dt;p.vz+=downZ*dt;
    let planar=Math.hypot(p.vx,p.vz);
    const forward=p.vx*skiX+p.vz*skiZ;
    if(Math.abs(forward)>.22)p.backward=forward<0;
    // A pole push helps at walking pace on mild terrain. It cannot power through a steep rise.
    if(tuck&&!brake&&planar<2.7&&forward>-.22&&gx*skiX+gz*skiZ<.13&&p.brake<.2){
      const push=2.65*clamp((2.7-planar)/1.1,0,1)*dt;
      p.vx+=skiX*push;p.vz+=skiZ*push;
      planar=Math.hypot(p.vx,p.vz);
    }

    const engagement=clamp((planar-.28)/2.4,0,1);
    const load=Math.abs(p.edge)*engagement;
    const curvature=Math.min(1.58,(8.2+.46*planar)/Math.max(2.7,planar));
    const requested=-p.edge*engagement*curvature*(1-.24*p.tuck)*(1-.32*p.brake);
    const normal=1/Math.hypot(1,gx,gz);
    const capacity=(world.surveyed?17:16.6)*normal*(1-.19*p.fatigue)+1.8*p.brake;
    // Some edge pressure is already holding the skis across the fall line.
    const sideAcceleration=planar>.01?(downX*p.vz-downZ*p.vx)/planar:0;
    const demand=requested*planar;
    const acrossSlope=-sideAcceleration*load*.68;
    const use=Math.abs(demand+acrossSlope)/capacity;
    const lateral=clamp(demand+acrossSlope,-capacity,capacity)-acrossSlope;
    p.grip=lerp(p.grip,1/Math.max(1,use),ease(12,dt));
    const overloaded=clamp((use-1.02)*2.7,0,2.4)*clamp((planar-6)/4,0,1);
    p.instability=clamp(p.instability+(overloaded>.09?overloaded:-1.45)*dt,0,1);

    const heading=Math.atan2(p.vx,p.vz)+lateral/Math.max(planar,.1)*dt;
    const alongSurface=Math.hypot(p.vx,p.vz,gx*p.vx+gz*p.vz);
    const sx=Math.sin(heading),sz=Math.cos(heading),rise=gx*sx+gz*sz;
    const skidding=clamp((use-.84)*1.45,0,1)*load;
    const brushed=load*clamp((Math.abs(lateral)-4)/14,0,1)*(1-.25*p.tuck);
    const glideDrag=.23+alongSurface**2*(.0092-.0042*p.tuck);
    const turnDrag=(brushed+.55*skidding)*(1.45+.07*alongSurface);
    const brakeDrag=p.brake*(8.7+.16*alongSurface+2.6*load);
    const remaining=Math.max(0,alongSurface-(glideDrag+turnDrag+brakeDrag)*dt);
    const v=remaining/Math.hypot(1,rise);
    p.vx=sx*v;p.vz=sz*v;
    p.vy=v*rise;
    const skiYaw=heading+(p.backward?Math.PI:0)-p.edge*(.09+p.brake*.24+brushed*.16+skidding*.24);
    const align=clamp((v-.25)/2.1,0,1);
    p.yaw+=angleDiff(p.yaw,skiYaw)*ease(12,dt)*align-p.edge*(1-align)*1.05*dt;
    const slip=clamp(brushed*.6+p.brake*.75+skidding*.72,0,1);
    p.slip=lerp(p.slip,slip,ease(11,dt));
    const turnEffort=clamp((Math.abs(lateral)-3.6)/11,0,1);
    const tuckEffort=p.tuck*clamp((planar-4)/8,0,1);
    const brakeEffort=p.brake*clamp(planar/8,0,1);
    const exertion=.042*turnEffort**1.2+.022*tuckEffort**2+.014*brakeEffort;
    const rest=.024*(1-Math.max(turnEffort,tuckEffort,brakeEffort));
    p.fatigue=clamp(p.fatigue+(exertion-rest)*dt,0,1);
    if(p.instability>=1&&recoveryGrace===0)fall(p.edge,'Lost an edge');
    return -lateral;
  }

  function clearsCrest(ground,dt) {
    const speed=Math.hypot(p.vx,p.vz);
    if(speed<8)return false;
    // Confirm lift-off at the skis as well as a gap ahead. This avoids launches
    // from a slope change a few metres away or a single elevation-grid seam.
    const gap=time=>ground+p.vy*time-.5*gravity*time**2-world.height(p.x+p.vx*time,p.z+p.vz*time);
    return gap(dt)>.0001&&gap(.12)>.035&&gap(.36)>.22;
  }

  function step(dt,input,obstacle) {
    p.time+=dt;p.liftClock+=dt*rideRate;
    cooldown=Math.max(0,cooldown-dt);p.noticeTime=Math.max(0,p.noticeTime-dt);
    if(onLift(p.mode)){
      p.fatigue=Math.max(0,p.fatigue-.047*dt);
      if(p.mode==='approach'||p.mode==='waiting'||p.mode==='loading')p.boardingView=lerp(p.boardingView,1,ease(1.9,dt));
      stepLift(dt,input);return;
    }
    p.boardingView=lerp(p.boardingView,0,ease(2.8,dt));
    p.exitView=lerp(p.exitView,0,ease(2.8,dt));
    p.exitPush=lerp(p.exitPush,0,ease(5,dt));
    p.loadingReady=lerp(p.loadingReady,0,ease(6,dt));
    if(p.mode==='ready')return;
    if(Math.max(p.boardingView,p.exitView)<.005)p.lift=null;

    const grounded=p.grounded;
    const {x:oldX,y:oldY,z:oldZ}=p;
    const speedBefore=Math.hypot(p.vx,p.vz);
    const oldGround=world.height(p.x,p.z);
    // Estimate the turn grade over a few survey cells. Keep exact surface
    // samples for ski contact so narrow ridges and takeoffs remain intact.
    const radius=world.surveyed?6:3;
    const gx=(world.height(p.x+radius,p.z)-world.height(p.x-radius,p.z))/(2*radius);
    const gz=(world.height(p.x,p.z+radius)-world.height(p.x,p.z-radius))/(2*radius);
    if(!Number.isFinite(oldGround+gx+gz+speedBefore)){
      reset();p.skiSpeed=null;notice('Returned to your drop-in');return true;
    }

    recoveryGrace=Math.max(0,recoveryGrace-dt);
    const scale=gravity/(1+gx*gx+gz*gz),downX=-gx*scale,downZ=-gz*scale;
    let lateralLoad=0;
    if(p.mode==='fallen'||p.mode==='recovering'){
      stepFall(dt,downX,downZ);
    }else if(grounded){
      lateralLoad=stepEdges(dt,input,gx,gz,downX,downZ);
      if(p.mode==='ski'&&cooldown===0&&(input.jump||clearsCrest(oldGround,dt))){
        if(input.jump)p.vy+=4.65;
        p.grounded=false;cooldown=.22;
      }
    }else{
      const turn=Number.isFinite(input.turn)?clamp(input.turn,-1,1):0;
      p.edge=lerp(p.edge,turn,ease(5,dt));
      p.yaw-=p.edge*.35*dt;
      p.instability=Math.max(0,p.instability-dt*.55);
      p.slip*=Math.exp(-dt*10);
    }

    const nx=p.x+p.vx*dt,nz=p.z+p.vz*dt,h=world.height(nx,nz);
    if(!Number.isFinite(nx+nz+h)||Math.max(Math.abs(nx),Math.abs(nz))>4650){
      reset();notice('Returned to your drop-in');return true;
    }
    if(p.grounded)p.y=h;
    else {
      p.y+=(p.vy-.5*gravity*dt)*dt;
      p.vy-=gravity*dt;
      if(p.y<=h){
        const speed=Math.hypot(p.vx,p.vz);
        const impact=Math.max(0,(h-oldGround)/dt-p.vy)/Math.hypot(1,gx,gz);
        const alignment=speed>.1?Math.abs((p.vx*Math.sin(p.yaw)+p.vz*Math.cos(p.yaw))/speed):1;
        p.y=h;p.grounded=true;cooldown=.24;
        if(p.mode==='ski'){
          const hardLanding=impact>7.8-1.55*p.fatigue;
          const catchingEdge=impact>4.1-.9*p.fatigue&&speed>8&&alignment<.58;
          if(hardLanding||catchingEdge)fall(p.edge||p.lean,'Hard landing');
          p.fatigue=clamp(p.fatigue+clamp((impact-3)*.018,0,.11),0,1);
        }
      }
    }
    const hittingObstacle=p.y-h<1.35&&p.mode!=='recovering'&&speedBefore>.15&&
      (cooldown===0||p.mode==='fallen');
    const hit=hittingObstacle&&obstacle?.(nx,nz);
    if(hit){
      // Back out along the approach so the skier comes to rest on this side of the obstacle.
      const dx=oldX-hit.x,dz=oldZ-hit.z,d=Math.hypot(dx,dz);
      const margin=Math.max(0,hit.r+.32-d);
      p.x=oldX+margin*(d>.01?dx/d:-Math.sin(p.yaw));
      p.z=oldZ+margin*(d>.01?dz/d:-Math.cos(p.yaw));
      p.vx=0;p.vz=0;cooldown=.32;
      if(p.mode==='ski'&&speedBefore>=7.8)fall(p.edge||p.lean,'Hit an obstacle');
      else if(p.mode==='ski')notice('Brushed an obstacle');
    }else{p.x=nx;p.z=nz;}
    const surface=world.height(p.x,p.z);
    if(p.grounded)p.y=surface;
    p.air=Math.max(0,p.y-surface);p.speed=Math.hypot(p.vx,p.vz);
    const traveled=hit?p.speed:Math.hypot(p.x-oldX,p.z-oldZ,grounded&&p.grounded?p.y-oldY:0)/dt;
    p.skiSpeed=Number.isFinite(traveled)?lerp(Number.isFinite(p.skiSpeed)?p.skiSpeed:traveled,traveled,ease(8,dt)):null;
    const load=grounded&&p.grounded&&p.mode==='ski'?clamp(lateralLoad/12,-1,1):0;
    p.lean=lerp(p.lean,load,ease(8,dt));
    p.vertical+=Math.max(0,oldGround-surface);
    p.nearest=world.nearestBase(p.x,p.z);
  }
  function place(x,z,yaw){ // take over a skier from the 3D map: stand where they were, facing their way
    checkpoint={x,z,yaw};settle(x,z,yaw,'ready');
    const near=world.nearestBase(x,z);if(near?.lift)selected=near.lift;
  }
  summit(selected,true);
  return {p,step,board,liftAction,reset,base,summit,dropRun,place,notice,get selected(){return selected;}};
}
