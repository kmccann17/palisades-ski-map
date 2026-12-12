import * as T from './vendor/three.module.min.js';

// Two particle populations share one draw call. Small crystals fall quickly,
// while the fine powder expands, loses momentum and drifts downwind.
export function snowEffects(scene,world,ground,skis){
  const count=480,segments=1300;
  const positions=new Float32Array(count*3),velocity=new Float32Array(count*3);
  const time=new Float32Array(count),duration=new Float32Array(count),size=new Float32Array(count);
  const particles=new T.BufferGeometry();
  const dynamic=(key,array,n)=>{
    const attr=new T.BufferAttribute(array,n).setUsage(T.DynamicDrawUsage);
    particles.setAttribute(key,attr);
    return attr;
  };
  const pos=dynamic('position',positions,3),age=dynamic('age',time,1),radius=dynamic('radius',size,1);
  const tint=new T.Color('#eef8ff'),viewport=new T.Vector2();
  const points=new T.Points(particles,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{tint:{value:tint},screen:{value:viewport}},
    vertexShader:`
      attribute float age,radius;
      uniform vec2 screen;
      varying float alpha;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        float fine=step(.10,radius);
        float spread=radius*(1.+age*mix(.5,2.8,fine));
        gl_PointSize=clamp(screen.y*abs(projectionMatrix[1][1])*spread/max(1.,-eye.z),1.,110.);
        alpha=step(.001,radius)*(1.-smoothstep(.02,1.,age))*mix(.67,.145,fine);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying float alpha;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float edge=max(0.,1.-dot(p,p));
        gl_FragColor=vec4(tint,alpha*edge*edge);
        #include <colorspace_fragment>
      }`
  }));
  points.onBeforeRender=renderer=>renderer.getDrawingBufferSize(viewport);
  points.frustumCulled=false;points.renderOrder=3;scene.add(points);

  // Each ski leaves a compressed trough and a small raised lip. Reuse the
  // last edge positions so successive strips meet even through a skid.
  const stride=72,coords=new Float32Array(segments*stride),colors=new Float32Array(coords.length);
  const surface=new T.BufferGeometry();
  const track=new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage);
  surface.setAttribute('position',track);
  surface.setAttribute('color',new T.BufferAttribute(colors,3));
  const groove=new T.Color('#55769a'),lip=new T.Color('#ffffff');
  for(let i=0;i<coords.length;i+=3)((i%36)<18?groove:lip).toArray(colors,i);
  const trace=new T.Mesh(surface,new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.29,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }));
  surface.setDrawRange(0,0);trace.frustumCulled=false;trace.renderOrder=1;scene.add(trace);
  let next=0,segment=0,last=null;
  const tails=[new T.Vector3(),new T.Vector3()];
  function stamp(p){
    const width=.038+.072*p.slip;
    const edges=tails.map(({x,z},i)=>{
      const sign=i?1:-1;
      const y=(ground?.(x,z)??world.height(x,z))+.038;
      return [-width,width,width+.031].map(d=>[x+sign*Math.cos(p.yaw)*d,y,z-sign*Math.sin(p.yaw)*d]);
    });
    if(last&&Math.hypot(last.x-p.x,last.z-p.z)<6){
      const start=(segment++%segments)*stride;
      let offset=start;
      for(let i=0;i<2;i++)for(let j=0;j<2;j++){
        const a=last.edges[i],b=edges[i];
        for(const v of [a[j],a[j+1],b[j],a[j+1],b[j+1],b[j]]){coords.set(v,offset);offset+=3;}
      }
      track.addUpdateRange(start,stride);track.needsUpdate=true;
      surface.setDrawRange(0,Math.min(segment,segments)*stride/3);
    }
    last={x:p.x,z:p.z,edges};
  }
  function update(dt,p){
    const active=p.grounded&&p.speed>1.2&&(p.mode==='ski'||p.mode==='fallen');
    if(active){
      skis.forEach((ski,i)=>ski.localToWorld(tails[i].set(0,0,-.68)));
      const force=Math.min(1,p.speed/16)*(.18+.82*p.slip);
      const rate=force*220+Math.min(25,p.speed);
      for(let j=0,n=Math.floor(rate*dt+Math.random());j<n;j++){
        const i=next++%count,k=i*3,fine=Math.random()<.37;
        const side=Math.random()<.5?-1:1;
        const origin=tails[side>0?1:0];
        const lateral=(side-Math.sign(p.lean)*.72)*(.4+Math.random()*force*3.8);
        positions.set([origin.x,origin.y+.03,origin.z],k);
        velocity.set([Math.cos(p.yaw)*lateral+p.vx*.22,.35+Math.random()*(1+force*3.2),-Math.sin(p.yaw)*lateral+p.vz*.22],k);
        time[i]=0;duration[i]=(fine?.64:.32)+Math.random()*.33;
        size[i]=fine?.105+Math.random()*.092:.018+Math.random()*.048;
      }
      if(p.mode==='ski'&&(!last||Math.hypot(last.x-p.x,last.z-p.z)>.31))stamp(p);
    }
    if(!active||p.mode!=='ski')last=null;
    for(let i=0;i<count;i++)if(size[i]){
      const k=i*3,fine=size[i]>.10;
      time[i]+=dt/duration[i];
      if(time[i]>=1){size[i]=0;continue;}
      const drag=Math.exp(-(fine?3.2:.6)*dt);
      velocity[k]=velocity[k]*drag+(fine?.8*dt:0);
      velocity[k+1]=velocity[k+1]*drag-(fine?2.8:9.81)*dt;
      velocity[k+2]*=drag;
      for(let j=0;j<3;j++)positions[k+j]+=velocity[k+j]*dt;
    }
    pos.needsUpdate=age.needsUpdate=radius.needsUpdate=true;
  }
  update.setLight=name=>{
    tint.set({day:'#eef8ff',dawn:'#ffe1cf',dusk:'#dfc4d2',night:'#8298bc'}[name]);
    trace.material.color.copy(tint);
  };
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
