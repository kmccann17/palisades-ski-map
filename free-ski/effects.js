import * as T from './vendor/three.module.min.js';
export function snowEffects(scene,world,ground){
  const count=320,trailCount=1200,positions=new Float32Array(count*3),velocities=new Float32Array(count*3),life=new Float32Array(count);
  positions.fill(-30000);
  const pg=new T.BufferGeometry(), attr=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);pg.setAttribute('position',attr);
  const dust=document.createElement('canvas');dust.width=dust.height=32;const c=dust.getContext('2d'),g=c.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,'rgba(255,255,255,.92)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,32,32);
  const snow=new T.Points(pg,new T.PointsMaterial({color:'#f3fcff',size:.28,map:new T.CanvasTexture(dust),transparent:true,depthWrite:false}));snow.frustumCulled=false;scene.add(snow);
  const lines=new Float32Array(trailCount*36);lines.fill(-30000);
  const tg=new T.BufferGeometry(),ta=new T.BufferAttribute(lines,3).setUsage(T.DynamicDrawUsage);tg.setAttribute('position',ta);
  const trace=new T.Mesh(tg,new T.MeshBasicMaterial({color:'#7292ae',side:T.DoubleSide,transparent:true,opacity:.28,depthWrite:false}));trace.frustumCulled=false;scene.add(trace);
  let particle=0,trail=0,last=null;
  function trackPoint(ski,across){
    const x=ski.x+Math.cos(ski.yaw)*across,z=ski.z-Math.sin(ski.yaw)*across;
    return [x,(ground?.(x,z)??world.height(x,z))+.029,z];
  }
  function update(dt,p){
    const active=(p.mode==='ski'||p.mode==='fallen') && p.grounded && p.speed>1.2;
    if(active){
      const rate=p.slip*44+p.speed*.36;
      for(let j=0,n=Math.floor(rate*dt+Math.random());j<n;j++){
        const i=particle++%count,k=i*3,side=p.lean===0?(Math.random()-.5):Math.sign(p.lean);
        positions.set([p.x-Math.sin(p.yaw)*.65,p.y+.09,p.z-Math.cos(p.yaw)*.65],k);
        const strength=(.5+Math.random()*2.3)*side;
        velocities.set([Math.cos(p.yaw)*strength-p.vx*.1,.7+Math.random()*2,-Math.sin(p.yaw)*strength-p.vz*.1],k);life[i]=.35+Math.random()*.42;
      }
      if(!last || Math.hypot(last.x-p.x,last.z-p.z)>.47){
        if(last && p.mode==='ski' && Math.hypot(last.x-p.x,last.z-p.z)<8){
          const start=trail++%trailCount*36;
          let offset=start;
          const halfWidth=.023+p.slip*.037;
          for(const side of [-.16,.16]){
            const a=trackPoint(last,side-halfWidth),b=trackPoint(last,side+halfWidth);
            const c=trackPoint(p,side-halfWidth),d=trackPoint(p,side+halfWidth);
            lines.set([...a,...b,...c,...b,...d,...c],offset);
            offset+=18;
          }
          ta.addUpdateRange(start,36);
          ta.needsUpdate=true;
        }
        last=p.mode==='ski'?{x:p.x,z:p.z,yaw:p.yaw}:null;
      }
    }else last=null;
    for(let i=0;i<count;i++)if(life[i]>0){
      const k=i*3;life[i]-=dt;
      if(life[i]<=0)positions[k+1]=-30000;
      else {velocities[k+1]-=4*dt;for(let j=0;j<3;j++)positions[k+j]+=velocities[k+j]*dt;}
    }
    attr.needsUpdate=true;
  }
  return update;
}

export function mountainSound(){
  let context,volume,filter,on=false;
  return {async toggle(){
    if(!context){
      context=new AudioContext();const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate),values=buffer.getChannelData(0);
      let sm=0;for(let i=0;i<values.length;i++){sm=(sm+(Math.random()*2-1)*.12)/1.1;values[i]=sm*3;}
      const src=context.createBufferSource();src.buffer=buffer;src.loop=true;
      filter=context.createBiquadFilter();filter.type='lowpass';volume=context.createGain();volume.gain.value=0;
      src.connect(filter).connect(volume).connect(context.destination);src.start();
    }
    await context.resume();on=!on;return on;
  },update(p,paused){if(!context)return;const t=context.currentTime;
    volume.gain.setTargetAtTime(on&&!paused?.032+Math.min(p.speed,34)*.0025+p.slip*.042:0,t,.12);
    filter.frequency.setTargetAtTime(310+Math.min(p.speed,34)*60+p.slip*1300,t,.12);
  }};
}
