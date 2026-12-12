import {loadMountain} from './resort-snow.js';
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export async function loadWorld() {
  async function read(name) {
    const res = await fetch(new URL('./assets/' + name, import.meta.url));
    if (!res.ok) throw new Error('Could not load ' + name);
    return res;
  }
  const [data, terrain, skyline, cover, mountain] = await Promise.all([
    read('resort.json').then(r => r.json()),
    read('terrain.bin').then(r => r.arrayBuffer()),
    read('skyline.bin').then(r => r.arrayBuffer()),
    read('canopy.bin').then(r => r.arrayBuffer()),loadMountain()
  ]);
  const near = new Uint16Array(terrain), far = new Uint16Array(skyline);
  function sample(grid, n, step, x, z) {
    const u = clamp(x / step + (n - 1) / 2, 0, n - 1.001);
    const v = clamp(z / step + (n - 1) / 2, 0, n - 1.001);
    const ix = Math.floor(u), iz = Math.floor(v), k = iz * n + ix;
    // Use the same diagonal as groundPatch so the ski bases touch the drawn triangles.
    const fx=u-ix,fz=v-iz,a=grid[k],b=grid[k+1],c=grid[k+n],d=grid[k+n+1];
    return .25*(fx+fz<=1 ? a+(b-a)*fx+(c-a)*fz : d+(c-d)*(1-fx)+(b-d)*(1-fz));
  }
  const vegetation=new Uint8Array(cover);
  const canopy=(x,z)=>vegetation[clamp(Math.round(z/16+300),0,600)*601+clamp(Math.round(x/16+300),0,600)]/255;
  const height = (x,z) => {
    const base=sample(near,601,16,x,z);
    return mountain?mountain.height(x,z,base):base;
  };
  const distant = (x,z) => sample(far, 351, 160, x, z);
  const cells = new Map();
  function index(segment, width = 45) {
    const {a,b} = segment;
    for (let x = Math.floor((Math.min(a[0],b[0])-width)/80); x <= Math.floor((Math.max(a[0],b[0])+width)/80); x++)
      for (let z = Math.floor((Math.min(a[1],b[1])-width)/80); z <= Math.floor((Math.max(a[1],b[1])+width)/80); z++) {
        const key = x + ',' + z;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(segment);
      }
  }
  function closest(x,z) {
    let run = null, distance = Infinity, liftDistance = Infinity;
    for (const s of cells.get(Math.floor(x/80)+','+Math.floor(z/80)) || []) {
      const dx = s.b[0]-s.a[0], dz = s.b[1]-s.a[1];
      const t = clamp(((x-s.a[0])*dx+(z-s.a[1])*dz)/(dx*dx+dz*dz||1),0,1);
      const d = Math.hypot(s.a[0]+dx*t-x,s.a[1]+dz*t-z);
      if (s.lift) liftDistance = Math.min(liftDistance,d);
      else if (d < distance) { run = s.run; distance = d; }
    }
    return {run,distance,liftDistance};
  }
  for (const run of data.runs) {
    run.path = makePath(run.points);
    for (let i=1;i<run.points.length;i++) index({a:run.points[i-1], b:run.points[i],run});
  }
  for (const lift of data.lifts) {
    lift.path = makePath(lift.points);
    lift.bottom = lift.points[0]; lift.top = lift.points.at(-1);
    lift.towers = [];
    lift.cabin=['gondola','cable_car'].includes(lift.kind);
    lift.surface=lift.kind==='magic_carpet';
    const intervals = Math.max(1,Math.ceil(lift.path.length/82));
    for (let i=0;i<=intervals;i++) {
      const d = i*lift.path.length/intervals, p = lift.path.at(d);
      lift.towers.push({...p,d,y:height(p.x,p.z)+(i===0||i===intervals?(lift.cabin?3.15:3.7):13.5)});
    }
    for (let i=1;i<lift.points.length;i++) index({a:lift.points[i-1],b:lift.points[i],lift});
    lift.seats = Math.max(3,Math.round(lift.path.length/48));
    setupLiftTiming(lift);
  }
  function nearestBase(x,z) {
    let lift, distance = Infinity;
    for (const l of data.lifts) {
      const d = Math.hypot(x-l.bottom[0],z-l.bottom[1]);
      if (d < distance) { distance=d; lift=l; }
    }
    return {lift,distance};
  }
  const world={...data,height,distant,closest,nearestBase,canopy,surveyed:!!mountain};
  for(const lift of world.lifts)lift.unloading=liftExit(world,lift);
  return world;
}

export function makePath(points) {
  const lengths=[0];
  for(let i=1;i<points.length;i++) lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const length=lengths.at(-1);
  function segmentAt(d) {
    let lo=0,hi=points.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(lengths[mid]<=d)lo=mid;else hi=mid;}
    return lo;
  }
  function at(d) {
    d=clamp(d,0,length);
    const i=segmentAt(d),a=points[i],b=points[i+1];
    const t=(d-lengths[i])/(lengths[i+1]-lengths[i]||1);
    return {x:lerp(a[0],b[0],t),z:lerp(a[1],b[1],t),yaw:Math.atan2(b[0]-a[0],b[1]-a[1])};
  }
  function project(x,z,start=0,end=length) {
    const from=clamp(start,0,length),to=clamp(end,from,length);
    const first=segmentAt(from),last=segmentAt(to);
    let nearest;
    for(let i=first;i<=last;i++){
      const [ax,az]=points[i],[bx,bz]=points[i+1];
      const dx=bx-ax,dz=bz-az,segment=lengths[i+1]-lengths[i];
      const fraction=((x-ax)*dx+(z-az)*dz)/(segment*segment||1);
      const along=clamp(lengths[i]+segment*fraction,Math.max(from,lengths[i]),Math.min(to,lengths[i+1]));
      const t=(along-lengths[i])/(segment||1);
      const px=lerp(ax,bx,t),pz=lerp(az,bz,t),distance=Math.hypot(px-x,pz-z);
      if(!nearest||distance<nearest.distance)nearest={x:px,z:pz,along,distance};
    }
    return nearest;
  }
  return {length,at,project};
}

const cableSide=2.2;
const turnaround=Math.PI*cableSide;
export const chairSpeed=5.6;
export const liftCycle=lift=>2*(lift.path.length+turnaround);

export function carrier(lift,phase){
  const path=lift.path,len=path.length,cycle=liftCycle(lift);
  const travel=((phase%cycle)+cycle)%cycle;
  const returning=travel>=len+turnaround;
  const turning=returning?travel>=2*len+turnaround:travel>=len;
  const d=returning?Math.max(0,2*len+turnaround-travel):Math.min(len,travel);
  const center=path.at(d),a=path.at(d-10),b=path.at(d+10);
  const yaw=Math.atan2(b.x-a.x,b.z-a.z),fx=Math.sin(yaw),fz=Math.cos(yaw);
  const turn=turning?(returning?travel-2*len-turnaround:travel-len)/cableSide:0;
  const side=(returning?-1:1)*cableSide*Math.cos(turn);
  const forward=(returning?-1:1)*cableSide*Math.sin(turn);
  const n=lift.towers.length-1,f=clamp(d/len*n,0,n);
  const i=Math.min(n-1,Math.floor(f)),t=f-i;
  const y0=lift.towers[i].y,y1=lift.towers[i+1].y;
  const m0=i===0?0:(y1-lift.towers[i-1].y)/2;
  const m1=i===n-1?0:(lift.towers[i+2].y-y0)/2;
  const ease=t*t*(3-2*t), sag=4*t*(1-t);
  const y=lerp(y0,y1,ease)+m0*t*(1-t)**2-m1*t*t*(1-t)-2.2*sag*sag;
  return {x:center.x+fz*side+fx*forward,z:center.z-fx*side+fz*forward,y,
    yaw:yaw+(returning?Math.PI:0)-turn};
}

function setupLiftTiming(lift){
  const cycle=liftCycle(lift),end=lift.path.length;
  const pickup=Math.min(lift.surface?1.9:4.6,end*.15);
  const mark=lift.surface?lift.path.at(pickup):carrier(lift,pickup);
  const entry={x:mark.x-Math.sin(mark.yaw)*7,z:mark.z-Math.cos(mark.yaw)*7,yaw:mark.yaw};
  if(lift.surface){lift.boarding={mark,entry,pickup};return;}
  const sampleCount=Math.ceil(cycle/.5),step=cycle/sampleCount;
  const times=new Float64Array(sampleCount+1);
  const ramp=(near,far,distance)=>{
    const t=clamp((distance-near)/(far-near),0,1);
    return t*t*(3-2*t);
  };
  for(let i=1;i<=sampleCount;i++){
    const d=(i-.5)*step;
    const lower=Math.min(d,cycle-d),upper=Math.abs(d-end-turnaround/2);
    const cruise=Math.min(ramp(pickup+2,pickup+23,lower),ramp(9,27,upper));
    times[i]=times[i-1]+step/lerp(lift.cabin?.85:1.08,chairSpeed,cruise);
  }
  const at=pickup/step,index=Math.floor(at),pickTime=lerp(times[index],times[index+1],at-index);
  lift.boarding={mark,entry,pickup,pickTime,interval:times[sampleCount]/(lift.seats*2),times,step};
}

export function chairAt(lift,clock,index=0){
  const {times,step,interval}=lift.boarding;
  const duration=times.at(-1);
  const elapsed=((clock+index*interval)%duration+duration)%duration;
  let lo=0,hi=times.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(times[mid]<=elapsed)lo=mid;else hi=mid;
  }
  const travel=(lo+(elapsed-times[lo])/(times[hi]-times[lo]))*step;
  return {...carrier(lift,travel),travel};
}

const preferredRuns={'Siberia Express':'Siberia Bowl','Shirley Lake Express':'Shirley Bowl','KT-22 Express':'The Saddle'};

export function exitGlide(from,to){
  const span=Math.hypot(to.x-from.x,to.z-from.z);
  const reach=clamp(span*.31,2.1,7.2);
  const a=[from.x,from.z],b=[from.x+Math.sin(from.yaw)*reach,from.z+Math.cos(from.yaw)*reach];
  const c=[to.x-Math.sin(to.yaw)*reach,to.z-Math.cos(to.yaw)*reach],d=[to.x,to.z];
  const points=Array.from({length:65},(_,i)=>{
    const t=i/64,u=1-t;
    return [0,1].map(j=>u**3*a[j]+3*u*u*t*b[j]+3*u*t*t*c[j]+t**3*d[j]);
  });
  return {...makePath(points),points};
}

function liftExit(world,lift){
  const travel=lift.path.length-(lift.surface?0:1.45);
  const mark=lift.surface?lift.path.at(travel):carrier(lift,travel);
  const platform=world.height(mark.x,mark.z);
  const preferred=preferredRuns[lift.name];
  const climb=path=>Math.max(0,...path.points.map(([x,z])=>world.height(x,z)-platform));
  let best=Infinity,goal,run,path;
  for(const trail of world.runs){
    if(!trail.name||trail.path.length<40)continue;
    const nearest=trail.path.project(mark.x,mark.z);
    if(nearest.distance>41)continue;
    for(let d=nearest.along;d<=nearest.along+30&&d<trail.path.length-12;d+=5){
      const spot=trail.path.at(d),distance=Math.hypot(spot.x-mark.x,spot.z-mark.z);
      const rise=world.height(spot.x,spot.z)-platform;
      if(distance<7||distance>41||rise>1.65||rise<-Math.max(3.5,distance*.36))continue;
      const approachYaw=Math.atan2(spot.x-mark.x,spot.z-mark.z);
      const entryTurn=Math.abs(angleDiff(approachYaw,spot.yaw));
      const lane=exitGlide(mark,spot);
      const score=distance+climb(lane)*5.5+Math.max(0,rise)*2+entryTurn*2-(trail.name===preferred?26:0);
      if(score>=best)continue;
      best=score;goal=spot;run=trail;path=lane;
    }
  }
  if(!goal){
    for(const offset of [.35,0,-.35,.7,-.7]){
      const yaw=mark.yaw+offset;
      const spot={x:mark.x+Math.sin(yaw)*8,z:mark.z+Math.cos(yaw)*8,yaw};
      const lane=exitGlide(mark,spot);
      const drop=platform-world.height(spot.x,spot.z);
      const score=climb(lane)+Math.max(0,drop-3)*2+Math.abs(offset)*.5;
      if(score>=best)continue;
      best=score;goal=spot;path=lane;
    }
  }
  return {travel,mark,goal,run,path};
}

export function startPoint(world,lift) {
  const runs=world.runs.filter(r=>r.path.length>90);
  const desired=preferredRuns;
  const sorted=runs.map(r=>({r,d:Math.hypot(r.points[0][0]-lift.top[0],r.points[0][1]-lift.top[1])}))
    .sort((a,b)=>(a.d-(a.r.name===desired[lift.name]?45:0))-(b.d-(b.r.name===desired[lift.name]?45:0)));
  const route=sorted[0];
  if(route.d<140) return {...route.r.path.at(Math.min(28,route.r.path.length*.12)),run:route.r};
  const [x,z]=lift.top;
  return {x,z,yaw:Math.atan2(world.height(x-5,z)-world.height(x+5,z),world.height(x,z-5)-world.height(x,z+5)),run:null};
}
