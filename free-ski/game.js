import * as T from './vendor/three.module.min.js';
import {loadWorld,angleDiff,chairAt,clamp,lerp} from './world.js';
import {newSession,onLift,skiMph} from './simulation.js';
import {chaseCamera} from './chase-camera.js';
import {addContactShadow,skiGroundContact} from './ski-contact.js';
import {scenery,liftsScene} from './scenery.js';
import {makeSkier} from './skier.js';
import {snowEffects,mountainSound} from './effects.js';
import {trailMaps} from './maps.js';
import {guideRun} from './run-guidance.js';
import {toLocal} from './geo.js';

const fmt=n=>Math.round(n).toLocaleString('en-US'), ft=m=>fmt(m*3.28084)+' ft';
const directions=['N','NE','E','SE','S','SW','W','NW'];
const skiStep=1/60;
const interpolated=['x','y','z','vx','vz','speed','skiSpeed','edge','lean','tuck','brake','slip','instability','grip','fall','air','seat','boardingView','loadingReady','exitView','exitPush','liftClock','time'];
const nameKey=name=>name.toLocaleLowerCase().replace(/[^a-z0-9]/g,'');

function matchDestination(world,{kind,name,ends}){
  if((kind!=='lift'&&kind!=='run')||typeof name!=='string'||!Array.isArray(ends)||ends.length!==2)return null;
  if(ends.some(point=>!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)))return null;
  const [a,b]=ends.map(([lng,lat])=>toLocal({lng,lat}));
  const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const items=kind==='lift'?world.lifts:world.runs;
  let match=null,best=85;
  for(const item of items){
    const first=item.points[0],last=item.points.at(-1);
    const gap=Math.min(distance(a,first)+distance(b,last),distance(b,first)+distance(a,last));
    const score=gap+(nameKey(item.name)===nameKey(name)?0:35);
    if(score<best){best=score;match=item;}
  }
  return match;
}

export async function mountGame(integration){
  let root=document;
  if(integration){
    const response=await fetch(new URL('index.html',import.meta.url));
    if(!response.ok)throw new Error('Could not load the ski controls.');
    const hud=new DOMParser().parseFromString(await response.text(),'text/html').getElementById('game');
    root=document.getElementById('skiHud').attachShadow({mode:'open'});
    const css=document.createElement('link');
    css.rel='stylesheet';css.href=new URL('style.css',import.meta.url).href;
    hud.querySelector('#view').remove();
    root.append(css,hud);
  }
  const el=id=>root.getElementById(id);
  try{await main(el,integration);}
  catch(error){
    el('loading').textContent='Mountain could not start. '+error.message;
    console.error(error);
  }
}

async function main(el,integration){
  const world=await loadWorld(),sim=newSession(world),p=sim.p;
  // ?at=lng,lat,yaw&col=rrggbb: the map's "Take control" hands over a skier it was following
  const handoff=new URLSearchParams(location.search),at=(handoff.get('at')||'').split(',').map(Number);
  if(at.length===3&&at.every(Number.isFinite)){const [x,z]=toLocal({lng:at[0],lat:at[1]});if(Number.isFinite(world.height(x,z)))sim.place(x,z,at[2]);}
  const jacket=/^[0-9a-f]{6}$/i.test(handoff.get('col')||'')?'#'+handoff.get('col'):undefined;
  const mapbox=Boolean(integration);
  const inspect=mapbox&&new URLSearchParams(location.search).has('inspect');
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(53,1,.12,64000);
  const view=integration?.map.getCanvas()??el('view');
  let renderer,mapView;
  if(mapbox){
    const {createMapboxView}=await import('./mapbox-view.js');
    mapView=createMapboxView(integration.map,scene,cam,world,integration.town);
  }else{
    renderer=new T.WebGLRenderer({canvas:view,antialias:true,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
  }
  const chase=chaseCamera(cam,world,{distanceScale:mapbox?1.42:1});
  const landscape=scenery(scene,world,{mapbox}),liftScenery=liftsScene(scene,world),sound=mountainSound();
  const skier=makeSkier(jacket);scene.add(skier.root);
  const headlamp=new T.SpotLight(0xe4f2ff,0,27,.36,.7,1.6);
  headlamp.visible=false;
  scene.add(headlamp,headlamp.target);
  let nightSkiing=false;
  const snow=snowEffects(scene,world,mapView?.ground,skier.skis);
  const gate=new T.Group(),gatePoles=[];
  gate.visible=false;scene.add(gate);
  const post=new T.CylinderGeometry(.075,.105,1.45,8);
  const flag=new T.BoxGeometry(.72,.35,.08);
  const gateColor=new T.MeshStandardMaterial({color:'#4ddfcd',emissive:'#197e75',emissiveIntensity:.8});
  for(const side of [-1,1]){
    const pole=new T.Group(),stem=new T.Mesh(post,gateColor),banner=new T.Mesh(flag,gateColor);
    pole.position.x=side*2.15;
    stem.position.y=.72;banner.position.set(side*.28,1.27,0);
    pole.add(stem,banner);gate.add(pole);gatePoles.push(pole);
  }
  const skiContact=mapView&&skiGroundContact(mapView.ground);
  const skierShadow=mapView&&addContactShadow(scene,mapView.ground);
  const maps=trailMaps(world,p,el('radar'),el('atlas')),keys=new Set(),touch=new Set();
  const panel=el('panel'),station=el('station'),runPicker=el('runPicker');
  [...world.lifts].sort((a,b)=>a.name.localeCompare(b.name)).forEach(l=>station.add(new Option(l.name,l.name)));
  const availableRuns=world.runs.filter(run=>run.name).sort((a,b)=>a.name.localeCompare(b.name));
  availableRuns.forEach((run,i)=>runPicker.add(new Option(run.name+' · '+run.difficulty,i)));
  const selection=()=>world.lifts.find(l=>l.name===station.value);
  const chooseLift=()=>{station.value=(p.lift||p.nearest?.lift||sim.selected).name;maps.full(selection(),guide?.run);};
  let paused=false,jump=false,clock=performance.now(),acc=0,hudTime=0,snap=true;
  let zoom=0,zoomTarget=0,closeView,wideView,browsing=false;
  let guide=null,arrowAngle=null,moving=false,hudPinned=false;
  const cameraDirection=new T.Vector3();
  const guidance=el('guidance'),guideName=el('guideName'),guideArrow=el('guideArrow');
  const guideCue=el('guideCue'),guideDistance=el('guideDistance');
  const skiStatus=el('skiStatus');
  const legStatus=el('legStatus'),legEnergy=el('legEnergy');
  const exploring=()=>zoom>0||zoomTarget>0;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let terrainWait=mapView?clock:null,queuedStart=false;
  let landPitch=0,landRoll=0,groundOffset=0;
  let lookYaw=0,lookPitch=0,drag=null;
  const previous={...p}, display={};
  const torso=new T.Vector3(0,.9,0),helmet=new T.Vector3(0,1.69,0);
  const sightTargets=[new T.Vector3(),new T.Vector3()];
  function protectPickup(camera,following){
    const active=following&&p.lift&&Math.max(display.boardingView,display.exitView)>.45;
    if(active){
      skier.root.updateMatrixWorld();
      skier.root.localToWorld(sightTargets[0].copy(torso));
      skier.root.localToWorld(sightTargets[1].copy(helmet));
    }
    liftScenery.revealPickup(active?p.lift:null,camera,sightTargets);
  }
  function prepareScene(camera,following,exaggeration){
    landscape.updateView(camera,exaggeration);
    protectPickup(camera,following);
  }
  mapView?.beforeDraw(prepareScene);
  if(inspect){
    const point=new T.Vector3();
    mapView.setFrameObserver((camera,project)=>{
      const visiblePoints=display.fall>.02
        ?skier.sightPoints.map(joint=>joint.getWorldPosition(new T.Vector3()))
        :[torso,helmet].map(local=>skier.root.localToWorld(local.clone()));
      const framing=visiblePoints.map(local=>project(point.copy(local)).toArray());
      for(const ski of skier.skis)framing.push(project(ski.localToWorld(point.set(0,0,.8))).toArray());
      let pickup;
      if(p.lift&&display.boardingView>.82&&(display.mode==='waiting'||display.mode==='loading')){
        const chair=p.lift.surface?null:chairAt(p.lift,display.liftClock,p.chairIndex);
        const gap=chair?Math.hypot(chair.x-display.x,chair.z-display.z):0;
        const nearSeat=chair&&gap<5.4;
        pickup={
          blocked:visiblePoints.some(target=>liftScenery.blocksView(p.lift,camera.position,target)),
          seat:nearSeat?project(point.set(chair.x,chair.y-(p.lift.cabin?2.65:2.43),chair.z)).toArray():null,
          gap
        };
      }
      window.dispatchEvent(new CustomEvent('ski-frame',{detail:{
        skier:{...display,grounded:p.grounded,nearest:p.nearest.distance,vertical:p.vertical},
        camera,skiGaps:skiContact.sample(skier.skis),framing,pickup
      }}));
    });
  }
  view.addEventListener('pointerdown',e=>{
    if(drag||paused||exploring()||e.button!==0||(!e.isPrimary&&e.pointerType==='touch'))return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    lookYaw-=(e.clientX-drag.x)*.007;
    lookPitch=clamp(lookPitch+(e.clientY-drag.y)*.009,-.8,1.2);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  view.onpointercancel=view.onlostpointercapture=view.onpointerup=()=>{drag=null;};
  function resize(){
    const w=innerWidth,h=innerHeight;
    if(mapView)mapView.resize();else renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.updateProjectionMatrix();
    if(panel.open)maps.full(selection(),guide?.run);
  }
  addEventListener('resize',resize);resize();
  function clear(){keys.clear();touch.clear();jump=false;queuedStart=false;}
  function openTrailMap(){
    if(mapView)setZoom(1);
    else openPanel('map');
  }
  function setZoom(target){
    if(paused)return;
    const next=clamp(target,0,1);
    if(next===zoomTarget)return;
    if(!exploring()){
      closeView=mapView.view();
      wideView=integration.nearbyView(p,closeView.bearing);
      clear();drag=null;
      el('game').dataset.exploring='true';
      gate.visible=false;
      integration.setExploring(true,p);
    }else if(browsing){
      integration.stopBrowsing();
      wideView=mapView.view();
      browsing=false;
      integration.setBrowsing(false);
    }
    zoomTarget=next;
  }
  function zoomFrame(dt){
    if(zoom===zoomTarget)return;
    const step=(zoomTarget-zoom)*(1-Math.exp(-dt*7));
    zoom=reducedMotion.matches||Math.abs(zoomTarget-zoom)<.002?zoomTarget:zoom+step;
    const level=lerp(closeView.zoom,wideView.zoom,zoom);
    // Translate in proportion to the view's scale so the skier stays near frame as it pulls back.
    const scale=Math.expm1((closeView.zoom-level)*Math.LN2);
    const span=Math.expm1((closeView.zoom-wideView.zoom)*Math.LN2);
    const travel=Math.abs(span)<1e-6?zoom:scale/span;
    const turn=zoom*zoom*(3-2*zoom);
    const bearingDelta=((wideView.bearing-closeView.bearing+540)%360)-180;
    const padding=Object.fromEntries(Object.entries(closeView.padding).map(([side,value])=>
      [side,lerp(value,wideView.padding[side],turn)]));
    mapView.move({
      center:closeView.center.map((value,i)=>lerp(value,wideView.center[i],travel)),
      zoom:level,padding,pitch:lerp(closeView.pitch,wideView.pitch,turn),
      bearing:closeView.bearing+bearingDelta*turn
    });
    integration.showMarker(level);
    if(zoom===1){
      browsing=true;
      integration.setBrowsing(true,p);
    }else if(zoom===0){
      delete el('game').dataset.exploring;
      integration.setExploring(false);
      terrainWait=performance.now();acc=0;hudTime=0;
      mapView.update(display);
    }
  }
  function selectGuide(run){
    guide=run?guideRun(run):null;
    arrowAngle=null;
    guidance.hidden=!guide;gate.visible=false;
    if(run)guideName.textContent=run.name||'Selected run';
    mapView?.setRoute(run);
    hudTime=0;
  }
  function travel(destination,feature){
    const valid=feature.kind==='lift'?['base','summit'].includes(destination):['run','guide'].includes(destination);
    const item=browsing&&valid&&matchDestination(world,feature);
    if(!item)return false;
    if(feature.kind==='run')selectGuide(item);
    if(destination==='guide'){
      setZoom(0);
      return true;
    }
    if(destination==='base')sim.base(item);
    else if(destination==='summit')sim.summit(item,true);
    else sim.dropRun(item);
    guide?.reset();
    snap=true;acc=0;
    renderPlayer(0);
    closeView=mapView.chaseView(display);
    integration.setExploring(true,p);
    setZoom(0);
    return true;
  }
  function openPanel(page,title){
    clear();paused=true;drag=null;
    el('mapPage').hidden=page!=='map';el('helpPage').hidden=page==='map';el('panelTitle').textContent=title||'Controls';
    if(!panel.open)panel.showModal();
    if(page==='map')chooseLift();
  }
  function closePanel(){panel.close();paused=false;clear();clock=performance.now();acc=0;}
  panel.addEventListener('cancel',e=>{e.preventDefault();closePanel();});
  el('closePanel').onclick=el('resume').onclick=closePanel;
  el('help').onclick=()=>openPanel('help','Controls');
  el('pause').onclick=()=>openPanel('help','Paused');
  el('mini').onclick=el('mountain').onclick=openTrailMap;
  if(integration){
    integration.connect({
      zoomBy:amount=>setZoom(zoomTarget+amount),
      returnToSkier:()=>setZoom(0),
      setLight(name){nightSkiing=name==="night";mapView.setLight(name);landscape.setLight(name);snow.setLight(name);skierShadow.setLight(name);},
      showScenery(kind,on){landscape.show(kind,on);integration.map.triggerRepaint();},
      nearbyTrails(){
        const nearest=availableRuns.map(run=>({name:run.name,distance:run.path.project(p.x,p.z).distance}))
          .sort((a,b)=>a.distance-b.distance).map(run=>run.name);
        return [...new Set(nearest)].slice(0,4);
      },
      preview(feature){
        const run=feature&&matchDestination(world,feature);
        mapView.setRoute(run??guide?.run);
        return Boolean(run);
      },
      travel
    });
    integration.map.getContainer().addEventListener('wheel',event=>{
      if(paused||event.deltaY===0)return;
      event.preventDefault();
      const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?view.clientHeight:1);
      setZoom(zoomTarget+clamp(pixels/630,-.4,.4));
    },{passive:false});
    let pinch=null;
    function pinchDistance(event){
      const [a,b]=event.touches;
      return b?Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY):null;
    }
    view.addEventListener('touchstart',event=>{pinch=pinchDistance(event);if(pinch!==null)drag=null;},{passive:true});
    view.addEventListener('touchmove',event=>{
      const distance=pinchDistance(event);
      if(distance===null||pinch===null)return;
      event.preventDefault();
      setZoom(zoomTarget+Math.log2(pinch/distance)*.63);
      pinch=distance;
    },{passive:false});
    view.addEventListener('touchend',()=>{pinch=null;});
    view.addEventListener('touchcancel',()=>{pinch=null;});
  }
  station.onchange=()=>maps.full(selection(),guide?.run);
  el('goBase').onclick=()=>{sim.base(selection());closePanel();snap=true;hudTime=0;};
  el('goTop').onclick=()=>{sim.summit(selection(),true);closePanel();snap=true;hudTime=0;};
  el('sound').onclick=async()=>{const on=await sound.toggle();el('sound').setAttribute('aria-pressed',String(on));el('sound').setAttribute('aria-label',on?'Mute mountain audio':'Enable mountain audio');};
  function start(){
    if(p.mode!=='ready')return;
    if(terrainWait!==null){queuedStart=true;return;}
    p.mode='ski';p.vx=Math.sin(p.yaw)*1.25;p.vz=Math.cos(p.yaw)*1.25;hudTime=0;
  }
  function interact(){
    if(p.mode==='ready')start();
    else if(p.mode==='ski')sim.board();
    else sim.liftAction();
    hudTime=0;
  }
  el('action').onclick=el('liftPrompt').onclick=interact;
  el('stopGuide').onclick=()=>selectGuide(null);
  const hudToggle=el('hudToggle');
  function toggleHud(){
    hudPinned=!hudPinned;
    hudToggle.setAttribute('aria-pressed',String(hudPinned));
    hudToggle.title=hudPinned?'Unpin ski instruments (I)':'Keep ski instruments visible (I)';
    hudTime=0;
  }
  hudToggle.onclick=event=>{
    toggleHud();
    if(event.detail>0)hudToggle.blur();
  };
  el('guideRun').onclick=()=>{
    selectGuide(availableRuns[runPicker.value]);
    closePanel();
  };
  el('dropRun').onclick=()=>{
    const run=availableRuns[runPicker.value];
    if(!run)return;
    selectGuide(run);sim.dropRun(run);closePanel();snap=true;
  };
  for(const btn of el('game').querySelectorAll('[data-hold]')){
    const control=btn.dataset.hold;
    btn.onpointerdown=e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);start();if(control==='jump')jump=true;else touch.add(control);};
    btn.onlostpointercapture=btn.onpointercancel=btn.onpointerup=()=>touch.delete(control);
  }
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    const code=e.code;
    if(exploring()){
      if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
      if(code==='Escape'||(code==='KeyM'&&!e.repeat)){e.preventDefault();setZoom(0);}
      return;
    }
    if(paused){if(code==='KeyM' && !el('mapPage').hidden && e.target!==station){e.preventDefault();closePanel();}return;}
    if(code==='Space'&&e.composedPath()[0]===hudToggle)return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code))e.preventDefault();
    if(code==='Escape'){if(integration?.leave)integration.leave();else openPanel('help','Paused');return;}
    if(code==='KeyP'){openPanel('help','Paused');return;}
    if(code==='KeyM'){if(!e.repeat){e.preventDefault();openTrailMap();}return;}
    if(code==='KeyH'){openPanel('help');return;}
    if(e.repeat)return;
    if(code==='KeyE'){interact();return;}
    if(code==='KeyI'){toggleHud();return;}
    if(code==='KeyR'){sim.reset();guide?.reset();snap=true;return;}
    if(code==='KeyN'&&guide){selectGuide(null);return;}
    if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code)){
      start();keys.add(code);if(code==='Space'&&p.mode==='ski')jump=true;
    }
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  addEventListener('blur',()=>{clear();if(p.mode!=='ready'&&!paused&&!exploring())openPanel('help','Paused');});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();if(p.mode!=='ready'&&!paused&&!exploring())openPanel('help','Paused');}});
  const active=(ctl,...codes)=>touch.has(ctl)||codes.some(k=>keys.has(k));
  function input(){return {turn:Number(active('right','KeyD','ArrowRight'))-Number(active('left','KeyA','ArrowLeft')),tuck:active('tuck','KeyW','ArrowUp'),brake:active('brake','KeyS','ArrowDown'),jump};}

  // Nearby skiers follow the resort's real downhill trail geometry.
  const colors=['#267ebb','#dbad42','#429289','#ab5765'];
  const others=colors.map(c=>{const s=makeSkier(c,'#2b3c48','#f0db76');scene.add(s.root);return s;});
  let routes=[],originX=Infinity,originZ=Infinity;
  function locals(){
    if(Math.hypot(p.x-originX,p.z-originZ)>300){
      originX=p.x;originZ=p.z;
      routes=world.runs.filter(r=>r.path.length>140).map(r=>({r,d:Math.min(...r.points.map(([x,z])=>Math.hypot(x-p.x,z-p.z)))})).sort((a,b)=>a.d-b.d).slice(0,others.length);
    }
    others.forEach((s,i)=>{
      const route=routes[i]?.r;if(!route){s.root.visible=false;return;}
      const q=route.path.at((p.time*(4.7+i*.7)+45+i*41)%route.path.length);
      s.root.visible=Math.hypot(q.x-p.x,q.z-p.z)<185;
      if(!s.root.visible)return;
      const lean=Math.sin(p.time*.65+i),x=q.x+Math.cos(q.yaw)*lean*1.8,z=q.z-Math.sin(q.yaw)*lean*1.8;
      const surface=mapView?.ground(x,z)??world.height(x,z);
      s.root.position.set(x,surface,z);s.root.rotation.set(0,q.yaw+lean*.15,0,'YXZ');
      s.root.rotateX(-Math.atan2(world.height(x+Math.sin(q.yaw)*2,z+Math.cos(q.yaw)*2)-world.height(x-Math.sin(q.yaw)*2,z-Math.cos(q.yaw)*2),4));
      s.pose({lean,tuck:.38},skiContact?.plant);
    });
  }
  function renderPlayer(dt){
    // Both the skier and camera use the same pose between simulation ticks.
    if(snap)Object.assign(previous,p);
    const fraction=snap?1:clamp(acc/skiStep,0,1);
    for(const field of interpolated)display[field]=lerp(previous[field],p[field],fraction);
    display.yaw=previous.yaw+angleDiff(previous.yaw,p.yaw)*fraction;
    display.mode=p.mode;
    display.backward=p.backward;
    display.fallSide=p.fallSide;
    display.fatigue=p.fatigue;
    const station=display.exitView>display.boardingView?p.lift?.unloading:p.lift?.boarding;
    display.stationYaw=station?.mark.yaw??display.yaw;
    const {x,y,z,yaw,tuck,time}=display;
    const seat=display.seat,dx=Math.sin(yaw),dz=Math.cos(yaw);
    const gx=(world.height(x+2,z)-world.height(x-2,z))/4,gz=(world.height(x,z+2)-world.height(x,z-2))/4;
    const mix=snap?1:1-Math.exp(-dt*12);
    const groundInfluence=(1-seat)*(1-clamp(display.air/.6,0,1)*.68);
    landPitch=lerp(landPitch,-Math.atan(gx*dx+gz*dz)*groundInfluence,mix);
    landRoll=lerp(landRoll,Math.atan(gx*dz-gz*dx)*groundInfluence,mix);
    const surface=mapView?.ground(x,z);
    const offset=surface==null?groundOffset:(surface-world.height(x,z))*(1-seat);
    groundOffset=lerp(groundOffset,offset,mix);
    display.y=y+groundOffset;
    skier.root.position.set(x,display.y+.035,z);skier.root.rotation.set(landPitch,yaw,landRoll,'YXZ');
    const plant=seat<.02&&display.air<.02&&display.fall<.02?skiContact?.plant:undefined;
    skier.pose({...display,seat:p.lift?.cabin?0:seat,pulse:Math.sin(time*5)*tuck},plant);
    headlamp.visible=nightSkiing&&seat<.05&&display.fall<.1;
    if(headlamp.visible){
      const ahead=9;
      // Keep the light in front of the helmet as the torso leans and tucks.
      skier.sightPoints[1].localToWorld(headlamp.position.set(0,.21,.30));
      const tx=x+dx*ahead,tz=z+dz*ahead;
      headlamp.target.position.set(tx,mapView.ground(tx,tz)??world.height(tx,tz),tz);
      headlamp.intensity=47;
    }
    skierShadow?.update(display);
    if(snap){lookYaw=0;lookPitch=0;}
    if(!drag){lookYaw*=Math.exp(-dt*4);lookPitch*=Math.exp(-dt*4);}
    chase.update(display,dt,lookYaw,lookPitch,snap);
    snap=false;
    landscape.update(display);locals();liftScenery.update(p,display.liftClock,p.lift);snow(dt,{...display,grounded:p.grounded});
  }

  function drawGuidance(riding){
    guidance.hidden=!guide||riding;
    gate.visible=false;
    if(guidance.hidden)return null;
    const cue=guide.update(p);
    if(cue.status==='complete'){
      const finish=guide.run.path.at(guide.run.path.length);
      const near=world.nearestBase(finish.x,finish.z);
      const {x,z,yaw}=near.lift.boarding.entry;
      const rise=world.height(x,z)-world.height(finish.x,finish.z);
      const distance=Math.hypot(x-p.x,z-p.z);
      if(near.distance<180&&rise<16&&distance>9&&distance<200){
        Object.assign(cue,{status:'lift',target:{x,z,yaw},distance,label:near.lift.name});
      }
    }
    guidance.dataset.status=cue.status;
    if(!cue.target){
      guideCue.textContent='Run complete';
      guideDistance.textContent='';
      return cue;
    }
    const {x,z,yaw}=cue.target;
    if(cue.distance<110&&cue.distance>2.8){
      const height=mapView?.ground(x,z)??world.height(x,z);
      gate.position.set(x,height,z);gate.rotation.y=yaw;
      for(const pole of gatePoles){
        const px=x+Math.cos(yaw)*pole.position.x,pz=z-Math.sin(yaw)*pole.position.x;
        pole.position.y=(mapView?.ground(px,pz)??world.height(px,pz))-height;
      }
      gate.visible=true;
    }
    const targetHeading=Math.atan2(x-p.x,z-p.z);
    cam.getWorldDirection(cameraDirection);
    const viewHeading=mapView?Math.PI-mapView.bearing()*Math.PI/180:Math.atan2(cameraDirection.x,cameraDirection.z);
    const relative=angleDiff(targetHeading,viewHeading);
    arrowAngle=arrowAngle===null?relative:arrowAngle+angleDiff(arrowAngle,relative);
    guideArrow.style.transform=`rotate(${arrowAngle}rad)`;
    const turn=angleDiff(targetHeading,p.yaw);
    const direction=Math.abs(turn)>2.05?'Turn back':turn<-.33?'Bear left':turn>.33?'Bear right':'Follow the gates';
    guideCue.textContent=cue.status==='start'?'Reach trail start':cue.status==='rejoin'?'Rejoin the trail':cue.status==='lift'?cue.label:direction;
    guideDistance.textContent=cue.status==='follow'?`${ft(cue.remaining)} remaining`:`${ft(cue.distance)} away`;
    return cue;
  }
  function updateHudLayout(){
    moving=p.mode==='ski'&&(skiMph(p.skiSpeed)??0)>(moving?8:12);
    const compact=(moving||p.mode==='fallen'||p.mode==='recovering')&&!hudPinned;
    el('game').toggleAttribute('data-moving',compact);
    if(mapView)document.documentElement.toggleAttribute('data-ski-moving',compact);
    return compact;
  }
  function hud(){
    const location=world.closest(p.x,p.z),lift=p.lift||p.nearest.lift;
    const current=location.distance<45?location.run:null, riding=onLift(p.mode);
    const pickup=riding&&(p.mode==='approach'||p.mode==='waiting'||p.mode==='loading'||p.boardingView>.24);
    el('game').toggleAttribute('data-boarding',pickup||riding&&p.exitView>.46);
    el('game').toggleAttribute('data-ski-off',p.mode==='unloading'&&p.exitDistance>=4);
    el('area').textContent=riding?(p.mode==='lift'?'RIDING UP':p.mode==='unloading'?'TOP STATION':'LOADING STATION'):p.z>850?'ALPINE MEADOWS':'OLYMPIC VALLEY';
    el('difficulty').className=current?.difficulty||'';
    el('location').textContent=riding?lift.name:current?.name||(current?'Ski trail':'Open terrain');
    el('speed').textContent=riding?'—':skiMph(p.skiSpeed)??'—';el('elev').textContent=ft(p.y);el('vertical').textContent=ft(p.vertical);
    const a=el('action');a.hidden=false;
    if(p.mode==='ready')a.textContent='Drop in';
    else if(p.mode==='waiting'||p.mode==='approach')a.textContent='Leave lift line';
    else if(p.mode==='lift')a.textContent='Toggle faster ride';
    else if(riding)a.hidden=true;
    else if(p.mode==='ski'&&p.nearest.distance<=30&&p.grounded)a.textContent='Board '+p.nearest.lift.name+'  [E]';
    else a.hidden=true;
    const recovering=p.mode==='fallen'||p.mode==='recovering';
    const status=recovering?p.notice:p.mode==='ski'&&p.instability>.32?'Losing grip · ease off, then brake':'';
    if(skiStatus.textContent!==status)skiStatus.textContent=status;
    el('message').textContent=terrainWait!==null?'Loading terrain…':p.noticeTime>0&&!recovering?p.notice:p.mode==='waiting'?(lift.surface?'Conveyor starting':(lift.cabin?'Next cabin in ':'Next chair in ')+Math.max(1,Math.ceil(p.boardStart-p.time))+' s'):p.mode==='lift'?(p.exitView>.35?'Preparing to unload':'Hold W to speed up the ride'):p.mode==='approach'?'Gliding into the loading lane':p.mode==='loading'?'Boarding '+lift.name:p.mode==='unloading'?(p.exitDistance>=4?'Turn or brake to take over':p.exitRun?'Skiing off toward '+p.exitRun.name:'Skiing off the lift'):'';
    el('mapfoot').textContent=riding?'↑  '+lift.name:Math.round(p.nearest.distance)+' m to lift base';
    const deg=((180-chase.heading*180/Math.PI)%360+360)%360;el('bearing').textContent=directions[Math.round(deg/45)%8]+' '+Math.round(deg)%360+'°';
    const tape=el('tape');tape.replaceChildren();
    const first=Math.floor(deg/15)-4;
    for(let n=first;n<first+10;n++){const v=((n*15)%360+360)%360,tag=document.createElement('span');tag.style.left=(50+(n*15-deg)*.84)+'%';tag.textContent=v%45===0?directions[v/45]:'·';tape.append(tag);}
    const liftPrompt=el('liftPrompt');
    liftPrompt.hidden=p.mode!=='ski'||p.nearest.distance>38||!p.grounded;
    liftPrompt.textContent=p.nearest.distance<=29&&p.speed<=8?'Board '+lift.name+'  [E]':'Slow down for '+lift.name;
    liftPrompt.disabled=p.nearest.distance>29||p.speed>8;
    const cue=drawGuidance(riding);
    const compact=updateHudLayout();
    legStatus.hidden=p.fatigue<(compact?.55:.14);
    legEnergy.value=Math.round(100*(1-p.fatigue));
    if(!compact){
      liftPrompt.hidden=true;
      maps.mini(cue?{run:guide.run,target:cue.target}:null);
    }
  }
  function frame(now){
    const dt=clamp((now-clock)/1000,0,.1);clock=now;
    if(!paused&&exploring())zoomFrame(dt);
    else if(!paused){
      if(terrainWait!==null&&now-terrainWait>=180&&
        (mapView.terrainReady(p)||now-terrainWait>2400)){
        terrainWait=null;hudTime=0;snap=true;
        if(queuedStart){queuedStart=false;start();}
      }
      const controls=input();
      if(terrainWait===null)acc+=dt;
      while(acc>=skiStep){
        for(const field of interpolated)previous[field]=p[field];
        previous.yaw=p.yaw;
        const oldMode=p.mode;
        if(sim.step(skiStep,controls,landscape.obstacle)){
          snap=true;guide?.reset();
          acc=skiStep;
        }
        if(oldMode==='unloading'&&p.mode==='ski')guide?.reset();
        if(oldMode!==p.mode)hudTime=0;
        jump=false;controls.jump=false;acc-=skiStep;
      }
      renderPlayer(dt);hudTime-=dt;if(hudTime<=0){hud();hudTime=.13;}
      if(mapView)mapView.update(display);else {prepareScene(cam.position,true);renderer.render(scene,cam);}
    }
    sound.update(p,paused||exploring());requestAnimationFrame(frame);
  }
  if(mapView){
    addEventListener('pagehide',event=>{if(!event.persisted)integration.map.remove();});
  }
  el('loading').hidden=true;document.body.dataset.ready='true';requestAnimationFrame(frame);
}
