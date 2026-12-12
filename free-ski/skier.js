import * as T from './vendor/three.module.min.js';

const cube = new T.BoxGeometry(1,1,1);
const round = new T.SphereGeometry(1,18,12);
const pill = new T.CapsuleGeometry(1,1,3,10);
// Camber and sidecut, with the flat running surface at the contact solver's
// reference height. Tip and tail rocker begin outside the sampled contact span.
function skiShape(bottom,top){
  const g=new T.BoxGeometry(1,1,1,1,1,36),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i)*1.85+.075;
    const tip=Math.max(0,(z-.75)/.25),tail=Math.max(0,(-z-.735)/.115);
    const lift=.119*tip*tip+.034*tail*tail;
    const width=(.093+.032*z*z)*(1-.49*tip**6-.2*tail**4);
    p.setXYZ(i,p.getX(i)*width,(p.getY(i)>0?top:bottom)+lift,z);
  }
  g.computeVertexNormals();
  return g;
}
const skiBase=skiShape(-.0285,.008),skiDeck=skiShape(.008,.021);
const thighRest = new T.Vector3(0,-.381,.135);
const shinRest = new T.Vector3(0,-.359,-.108);
const thighLength = thighRest.length();
const shinLength = shinRest.length();
thighRest.normalize();
shinRest.normalize();
const materials = new Map();
function finish(color,metalness=0) {
  const key=color+':'+metalness;
  if(!materials.has(key)) materials.set(key,new T.MeshStandardMaterial({color,roughness:metalness?.27:.84,metalness}));
  return materials.get(key);
}
function part(parent,geometry,color,x,y,z,w,h,d,metal=0) {
  const m=new T.Mesh(geometry,finish(color,metal));
  m.position.set(x,y,z); m.scale.set(w,h,d); m.castShadow=true; m.receiveShadow=true;
  parent.add(m); return m;
}
function group(parent,x=0,y=0,z=0) {
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
}
const box=(p,c,x,y,z,w,h,d)=>part(p,cube,c,x,y,z,w,h,d);
const oval=(p,c,x,y,z,w,h,d)=>part(p,round,c,x,y,z,w,h,d);
function limb(p,c,a,b,width) {
  const from=new T.Vector3(...a),to=new T.Vector3(...b),v=to.clone().sub(from);
  const m=part(p,pill,c,0,0,0,width,v.length()/3,width);
  m.position.copy(from.add(to).multiplyScalar(.5)); m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  return m;
}
// Elliptical fabric panels taper at the waist, widen through the shoulders, and meet the collar.
function shell(parent,color,rings){
  const points=rings.map(([y,r])=>new T.Vector2(r,y));
  const geo=new T.LatheGeometry(points,20);
  return part(parent,geo,color,0,0,0,1,1,.72);
}
export function makeSkier(jacket='#e96331',pants='#223e48',accent='#e7fa58') {
  const root=new T.Group(), rig=group(root), chassis=group(rig), body=group(chassis,0,.88,0);
  const chest=group(body,0,.03,0);
  const jacketTrim=new T.Color(jacket).multiplyScalar(.67).getHex();
  const legPanel=new T.Color(pants).lerp(new T.Color('#84989e'),.20).getHex();
  oval(body,pants,0,.005,-.013,.216,.159,.154);
  shell(chest,jacket,[[-.055,.16],[-.036,.21],[.045,.218],[.18,.217],[.37,.265],[.445,.259],[.498,.209],[.522,.122],[.524,.003]]);
  shell(chest,jacketTrim,[[-.056,.16],[-.051,.210],[-.027,.214]]);
  box(chest,'#333c37',0,.233,.169,.013,.43,.012);
  oval(chest,jacket,0,.50,-.062,.206,.118,.145);
  oval(chest,'#27383a',0,.558,-.053,.123,.078,.095);
  oval(chest,'#25373d',0,.225,-.164,.164,.209,.093);
  oval(chest,'#3c5560',0,.246,-.203,.148,.183,.088);
  oval(chest,'#29424a',0,.183,-.248,.106,.085,.044);
  box(chest,'#e2b071',0,.231,-.290,.123,.011,.012);
  box(chest,accent,0,.289,-.288,.115,.018,.012);
  for(const s of [-1,1]) {
    const strap=box(chest,'#263837',s*.164,.32,-.16,.035,.39,.056);strap.rotation.z=s*-.14;
    box(chest,'#b9c6c8',s*.16,.24,-.197,.038,.033,.022);
    const seam=box(chest,jacketTrim,s*.176,.158,-.095,.014,.188,.015);seam.rotation.z=-s*.10;
  }
  const head=group(chest,0,.60,.04);
  oval(head,'#202f38',0,0,.007,.113,.10,.11);
  oval(head,'#ca916c',0,.115,.025,.134,.167,.125);
  oval(head,'#edf3f1',0,.19,0,.165,.154,.156);
  oval(head,'#28373c',0,.133,.005,.169,.043,.157);
  part(head,round,'#dfa35a',0,.142,.124,.141,.062,.049,.38);
  box(head,'#778e9a',0,.226,-.151,.085,.022,.018);
  for(const s of [-1,1]) {
    oval(head,'#26383b',s*.128,.084,-.015,.042,.065,.068);
    box(head,'#768277',s*.069,.317,.004,.023,.011,.08);
  }
  const legs=[],arms=[];
  for(const s of [-1,1]){
    const hip=group(chassis,s*.130,.90,-.045), knee=group(hip,0,-.381,.135), ankle=group(knee,0,-.359,-.108);
    limb(hip,pants,[0,.040,-.017],[0,-.414,.145],.132);
    limb(knee,pants,[0,.045,.018],[0,-.405,-.116],.111);
    oval(knee,legPanel,0,-.022,.029,.106,.107,.102);
    oval(hip,legPanel,s*.081,-.17,.041,.040,.145,.085);
    box(ankle,'#35454c',0,-.047,.023,.14,.17,.278);
    oval(ankle,'#475a5b',0,-.08,.107,.075,.055,.103);
    box(ankle,'#aeb4a2',0,.025,.012,.143,.044,.159);
    box(ankle,'#202f38',0,-.133,.05,.155,.037,.313);
    for(const h of [-.045,.014])box(ankle,'#a2aaa3',0,h,.113,.127,.018,.048);
    const ski=group(rig,s*.163,.052,0);
    part(ski,skiBase,'#16343c',0,0,0,1,1,1);
    part(ski,skiDeck,accent,0,0,0,1,1,1);
    box(ski,'#173d40',0,.027,.63,.105,.011,.17);
    box(ski,'#173d40',0,.027,-.63,.105,.011,.12);
    for(const z of [-.16,.17])box(ski,'#43515a',0,.064,z,.093,.066,.09);
    const arm=group(chest,s*.24,.46,.013), hand=[s*.125,-.38,.17];
    limb(arm,jacket,[-s*.026,.04,0],[s*.088,-.273,-.035],.090);
    limb(arm,jacket,[s*.083,-.228,-.05],hand,.075);
    limb(arm,'#4f5350',[s*.114,-.354,.134],hand,.069);
    const band=box(arm,jacketTrim,s*.074,-.159,-.014,.114,.040,.129);band.rotation.z=s*.23;
    oval(arm,'#223238',...hand,.065,.08,.066);
    limb(arm,'#525d59',hand,[s*.21,-1.23,-.22],.012);
    oval(arm,'#252e32',s*.203,-1.17,-.195,.047,.009,.047);
    legs.push({hip,knee,ankle,ski,s});arms.push({arm,s});
  }
  const ankleOffset=new T.Vector3(0,.151,-.025);
  const foot=new T.Vector3(),axis=new T.Vector3(),kneeDirection=new T.Vector3(),shinDirection=new T.Vector3();
  const inverseJoint=new T.Quaternion();
  function pose({lean=0,edge=lean,tuck=0,brake=0,air=0,seat=0,loadingReady=0,exitPush=0,pulse=0,
    fall=0,fallSide=1,grip=1,instability=0,fatigue=0,time=0},plant) {
    const load=Math.abs(lean);
    const chatterLoad=Math.min(1,instability+(1-grip)*.65);
    const chatter=Math.sin(time*62)*chatterLoad*(.055+fatigue*.022);
    const crouch=tuck*.16+brake*.055+Math.min(air,1)*.07+load*.061+loadingReady*.105+fall*.22+fatigue*(1-seat)*.038;
    rig.rotation.set(fall*.21,0,-fallSide*fall*1.32,'YXZ');
    rig.position.y=fall*.24;
    body.position.set(-lean*.123,.89-crouch-seat*.10-exitPush*.045,-.04-tuck*.07+brake*.11+exitPush*.08);
    body.rotation.z=lean*.16+chatter*.45;
    chest.rotation.set(.26+tuck*.44+brake*.14-seat*.19+exitPush*.18,edge*.19,-lean*.08,'YXZ');
    head.rotation.set(-.08-tuck*.30,-edge*.11+loadingReady*.34,-lean*.085,'YXZ');
    for(const {hip,knee,ankle,ski,s} of legs){
      const outside=s*lean;
      ski.rotation.set(fall*s*.15,-s*(brake*.16+fall*.24),edge*.08+lean*.31+chatter,'YXZ');
      ski.position.set(s*(.151+brake*.035+fall*.12),.052+load*.016+seat*.258,seat*.41-outside*.121+s*fall*.13);
      plant?.(ski);
      hip.position.set(s*.130+body.position.x,body.position.y+outside*.052,body.position.z);
      // Bend the inside leg while the outside leg lengthens. Both boots follow their bindings in 3D.
      foot.copy(ankleOffset).applyQuaternion(ski.quaternion).add(ski.position).sub(hip.position);
      const reach=Math.min(foot.length(),thighLength+shinLength-.0001);
      axis.copy(foot).normalize();
      const along=(thighLength**2-shinLength**2+reach**2)/(2*reach);
      const bend=Math.sqrt(Math.max(0,thighLength**2-along**2));
      kneeDirection.set(0,0,1).addScaledVector(axis,-axis.z).normalize();
      kneeDirection.multiplyScalar(bend).addScaledVector(axis,along);
      shinDirection.copy(axis).multiplyScalar(reach).sub(kneeDirection).normalize();
      hip.quaternion.setFromUnitVectors(thighRest,kneeDirection.normalize());
      inverseJoint.copy(hip.quaternion).invert();
      knee.quaternion.setFromUnitVectors(shinRest,shinDirection);
      ankle.quaternion.copy(knee.quaternion).invert().multiply(ski.quaternion);
      knee.quaternion.premultiply(inverseJoint);
    }
    for(const {arm,s} of arms){
      arm.rotation.x=-.42*seat+(-tuck*.78+s*edge*.20+pulse*.06-loadingReady*.15)*(1-seat)-fall*.53;
      arm.rotation.z=s*(.09+brake*.18+load*.09+fall*.58);
    }
  }
  return {root,pose,skis:legs.map(({ski})=>ski),sightPoints:[chest,head]};
}
