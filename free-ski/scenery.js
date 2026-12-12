import {crownProfile} from '../mountain-detail.js';
import * as T from './vendor/three.module.min.js';
import {chairAt,liftCycle,carrier,clamp} from './world.js';
import {mountainLight,sunVector} from './mountain-light.js';

function random(seed) { return () => { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }; }
const dummy=new T.Object3D();
function hash(x,z) { const n=Math.sin(x*127.1+z*311.7)*43758.5453; return n-Math.floor(n); }
function noise(x,z) {
  const i=Math.floor(x),j=Math.floor(z);let u=x-i,v=z-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;
}
function skyTexture(){
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=512;
  const ctx=canvas.getContext('2d'), img=ctx.createImageData(canvas.width,canvas.height);
  for(let y=0;y<canvas.height;y++) for(let x=0;x<canvas.width;x++){
    const a=x/canvas.width*Math.PI*2,v=y/canvas.height;
    const up=Math.max(0, .50-v)*2, base=Math.pow(up,.42), u=Math.cos(a)*3.3,w=Math.sin(a)*3.3;
    const n=noise(u*2+v*18,w*2-v*13)*.54+noise(u*5+v*56,w*5-v*37)*.29+noise(u*16+v*165,w*16-v*117)*.17;
    const cloud=clamp((n-.48)*2.6,0,1)*clamp((.515-v)*19,0,1)*clamp((v-.16)*6,0,1)*.76;
    const shade=[196-146*base,222-89*base,233-56*base];
    const k=(y*canvas.width+x)*4;
    for(let c=0;c<3;c++)img.data[k+c]=shade[c]+(249-shade[c])*cloud;
    img.data[k+3]=255;
  }
  ctx.putImageData(img,0,0);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.mapping=T.EquirectangularReflectionMapping;
  return tex;
}
function snowGrain(rng){
  const w=256, arr=new Uint8Array(w*w*4);
  for(let i=0;i<w*w;i++){
    const x=i%w,y=Math.floor(i/w),r=234+rng()*16-3*Math.cos(x*.16+2*Math.sin(y*.049));
    arr.set([r,r,Math.min(255,r+2),255],i*4);
  }
  const tex=new T.DataTexture(arr,w,w);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;tex.colorSpace=T.SRGBColorSpace;return tex;
}
function groundPatch(height,x0,z0,step,n,far,material){
  const coords=[],colors=[],uv=[],indices=[],c=new T.Color(),snow=new T.Color('#f3f8fc'),shade=new T.Color('#abc4d1'),rock=new T.Color('#667a80'),forest=new T.Color('#58747a');
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=x0+i*step,z=z0+j*step,y=height(x,z);
    const radius=far?28000:4800;coords.push(x,y-(far?6:0),z);uv.push(.5+x/(2*radius),.5-z/(2*radius));
    const slope=Math.hypot(height(x+step,z)-height(x-step,z),height(x,z+step)-height(x,z-step))/(2*step);
    const pattern=noise(x/135,z/135),grain=noise(x/40,z/40);
    c.copy(snow).lerp(shade,clamp(.12+pattern*.34+grain*.12,0,.75));
    c.lerp(rock,clamp((slope-.58+grain*.17)*2.6,0,.92));
    if(far)c.lerp(forest,clamp((2350-y)/900+(pattern-.4)*.45,0,.34));
    colors.push(c.r,c.g,c.b);
    if(i<n && j<n){
      if(far && Math.abs(x+step*.5)<4490 && Math.abs(z+step*.5)<4490)continue;
      const a=j*(n+1)+i,b=a+1,d=a+n+1;indices.push(a,d,b,b,d,d+1);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);mesh.receiveShadow=!far;return mesh;
}
function firGeometry(rng){
  const verts=[],cols=[],green=new T.Color('#284d48'),tips=new T.Color('#b7d0d3'),snow=new T.Color('#e1ebee'),trunk=new T.Color('#595344');
  function tri(a,b,c,color){verts.push(...a,...b,...c);for(let i=0;i<3;i++)cols.push(color.r,color.g,color.b);}
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5,b=(i+1)*2*Math.PI/5;
    const p=[Math.cos(a)*.026,0,Math.sin(a)*.026],q=[Math.cos(b)*.026,0,Math.sin(b)*.026];
    tri(p,[0,.76,0],q,trunk);
  }
  for(let j=0;j<9;j++){
    const y=.14+j*.092, radius=(1-y)*.235+.012;
    const branches=j>6?5:7;
    for(let k=0;k<branches;k++){
      const a=(k/branches)*Math.PI*2+j*2.38, r=radius*(.76+rng()*.36);
      const point=(angle,len,h)=>[Math.cos(angle)*len,h,Math.sin(angle)*len];
      const left=point(a-.53,r*.48,y+.026),right=point(a+.53,r*.48,y+.026),tip=point(a,r,y-.042),crest=point(a,r*.49,y+.09),peak=[0,y+Math.min(.19,(1-y)),0];
      tri(left,crest,tip,tips);tri(crest,right,tip,green);tri(left,peak,crest,snow);tri(crest,peak,right,tips);tri(tip,right,[0,y+.005,0],green);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.computeVertexNormals();return g;
}
// Use the same instance matrices for both meshes so zoom can only change detail.
function sceneryBatch(scene,geometries,materials,items){
  if(!items.length)return;
  const [detail,distant]=geometries.map((geo,i)=>new T.InstancedMesh(geo,materials[i],items.length));
  for(let i=0;i<items.length;i++){
    const [x,y,z,s,w,rot]=items[i];dummy.position.set(x,y,z);dummy.scale.set(s*w,s,s*w);dummy.rotation.set(0,rot,0);dummy.updateMatrix();detail.setMatrixAt(i,dummy.matrix);
  }
  detail.castShadow=true;
  distant.instanceMatrix=detail.instanceMatrix;
  detail.computeBoundingSphere();distant.computeBoundingSphere();
  scene.add(detail,distant);
  const bounds=detail.boundingSphere.clone().union(distant.boundingSphere);
  return {detail,distant,bounds,heights:Float32Array.from(items,item=>item[1])};
}

const detailStart=240,detailEnd=440,farStart=5600,farEnd=8100;
function sceneryMaterial(detail){
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.defines={...material.defines,CLOSE_SCENERY:detail?1:0};
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying float sceneryDistance;
    `).replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 base=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
      sceneryDistance=distance(base,cameraPosition);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying float sceneryDistance;
    `).replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
      float pixel=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
      float reduced=smoothstep(${detailStart}.0,${detailEnd}.0,sceneryDistance);
      #if CLOSE_SCENERY == 1
        if(pixel<reduced) discard;
      #else
        float fadeOut=smoothstep(${farStart}.0,${farEnd}.0,sceneryDistance);
        if(pixel>=reduced || pixel<fadeOut) discard;
      #endif
    `);
  };
  return material;
}

function distantFir(){
  const positions=[],colors=[];
  const trunk=new T.Color('#574e40'),fir=new T.Color('#2b5048'),snow=new T.Color('#88a8a7');
  for(let side=0;side<3;side++){
    const angle=side*Math.PI/3,c=Math.cos(angle),s=Math.sin(angle);
    function vertex(x,y,color){positions.push(x*c,y,x*s);colors.push(color.r,color.g,color.b);}
    for(const [x,y] of [[-.026,0],[.026,0],[-.026,.21],[.026,0],[.026,.21],[-.026,.21]])vertex(x,y,trunk);
    for(const [width,base,tip] of [[.21,.14,.59],[.15,.38,.79],[.106,.61,.97]]){
      vertex(-width,base,fir);vertex(width,base,fir);vertex(0,tip,snow);
    }
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  shape.computeVertexNormals();
  return shape;
}

function rockGeometry(detail){
  const shape=new T.IcosahedronGeometry(1,detail?2:0);
  const points=shape.attributes.position;
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
    // Weathered slabs, with a broken joint on one side and a tilted cap.
    const seam=Math.exp(-65*(x+.19*y-.17)**2);
    const ledge=.07*Math.sin(y*11+x*2.2);
    const ridge=Math.min(y,.76+.16*x-.12*seam);
    points.setXYZ(i,x*(.97-.16*y)+z*.09+.14*y,ridge+ledge*.54,
      z*(.92+.11*x-.21*seam+ledge));
  }
  shape.computeVertexNormals();
  const colors=[],normal=shape.attributes.normal;
  const shade=new T.Color(),snow=new T.Color('#d5e3eb'),stone=new T.Color('#645d56');
  for(let i=0;i<points.count;i++){
    const snowCover=clamp((points.getY(i)-.15)*.50+normal.getY(i)*.68,0,1);
    const grain=.83+.12*Math.sin(points.getY(i)*15+points.getX(i)*3)+.13*points.getY(i);
    shade.copy(stone).multiplyScalar(grain).lerp(snow,snowCover*snowCover);
    colors.push(shade.r,shade.g,shade.b);
  }
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return shape;
}
export function scenery(scene,world,{mapbox=false}={}){
  const rng=random(92141);
  if(!mapbox)scene.background=skyTexture();
  scene.fog=new T.FogExp2('#bfdae7',.000096);
  const hemi=new T.HemisphereLight('#cadfff','#9faeae',.94);scene.add(hemi);
  const sun=new T.DirectionalLight('#fff0d4',2.65);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:.2,far:160});sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.0006;sun.shadow.normalBias=.025;scene.add(sun,sun.target);
  const sunOffset=new T.Vector3();
  function setLight(name){
    const light=mountainLight[name];
    scene.fog.color.set({day:'#ccddee',dawn:'#ead1cb',dusk:'#e4b5aa',night:'#182947'}[name]);
    scene.fog.density={day:.00014,dawn:.00019,dusk:.00021,night:.00024}[name];
    hemi.groundColor.set({day:'#c3d1db',dawn:'#ae9bab',dusk:'#928198',night:'#394864'}[name]);
    hemi.color.set(light.sky);hemi.intensity=light.fill;
    sun.color.set(light.sun);sun.intensity=light.key;
    sunOffset.set(...sunVector(light)).multiplyScalar(86);
  }
  setLight('day');
  if(!mapbox){
    const tiles=new T.TextureLoader();
    function winter(name){const t=tiles.load(new URL('./assets/winter-'+name+'.jpg',import.meta.url).href);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1,map:winter('near')});
    const grain=snowGrain(rng);
    material.onBeforeCompile=shader=>{
      shader.uniforms.powderGrain={value:grain};
      shader.fragmentShader='uniform sampler2D powderGrain;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb *= mix(vec3(1.),texture2D(powderGrain, vMapUv * 1380.).rgb, .48);');
    };
    for(let z=-4800;z<4800;z+=800)for(let x=-4800;x<4800;x+=800)scene.add(groundPatch(world.height,x,z,16,50,false,material));
    scene.add(groundPatch(world.distant,-28000,-28000,320,175,true,new T.MeshLambertMaterial({vertexColors:true,map:winter('far')})));
  }else{
    // Advance the same seed past the snow texture so collision positions match the standalone game.
    for(let i=0;i<256*256;i++)rng();
  }
  const firModels=[firGeometry(rng),distantFir()],rockModels=[rockGeometry(true),rockGeometry(false)];
  const materials=[sceneryMaterial(true),sceneryMaterial(false)];
  const obstacles=new Map();
  function stationLane(x,z,lifts){
    return lifts.some(lift=>{
      if(Math.hypot(x-lift.bottom[0],z-lift.bottom[1])<22)return true;
      const mark=lift.unloading.mark;
      const distance=Math.hypot(x-mark.x,z-mark.z);
      return distance<13||distance<46&&lift.unloading.path.project(x,z).distance<3;
    });
  }
  function register(x,z,r){
    const key=Math.floor(x/16)+','+Math.floor(z/16);
    if(!obstacles.has(key))obstacles.set(key,[]);obstacles.get(key).push({x,z,r});
  }
  const batches={forest:[],rocks:[]};
  const enabled={forest:true,rocks:true};
  let terrainScale=1;
  const sections=[];
  for(let cz=-4800;cz<4800;cz+=600)for(let cx=-4800;cx<4800;cx+=600){
    const trees=[],stones=[];
    const covers=(x,z)=>x>cx-46&&x<cx+646&&z>cz-46&&z<cz+646;
    const nearbyLifts=world.lifts.filter(lift=>covers(...lift.bottom)||covers(lift.unloading.mark.x,lift.unloading.mark.z));
    for(let i=0;i<290;i++){
      const x=cx+rng()*600,z=cz+rng()*600,h=world.height(x,z);
      const grove=noise(x/210,z/210)*.78+noise(x/68,z/68)*.22;
      const slope=Math.hypot(world.height(x+8,z)-world.height(x-8,z),world.height(x,z+8)-world.height(x,z-8))/16;
      const route=world.closest(x,z), clearance=route.distance;
      if(slope>.53 && grove>.52 && clearance>16 && rng()<.19){
        const size=1.6+rng()*4.8,rotation=rng()*6;
        if(stationLane(x,z,nearbyLifts))continue;
        stones.push([x,h-size*.57,z,size,1.6,rotation]);register(x,z,size*.76);
      }else if(clearance>17 && route.liftDistance>11 && world.canopy(x,z)*.82+grove*.25>.29+clamp((h-2490)/1200,0,.19) && slope<.8){
        const profile=crownProfile(h,grove,hash(x,z));
        const size=(4+rng()*9)*profile.height,width=(.82+rng()*.35)*profile.width,rotation=rng()*6;
        if(stationLane(x,z,nearbyLifts))continue;
        trees.push([x,h-.23,z,size,width,rotation]);register(x,z,.75+size*.084);
      }
    }
    sections.push({cx,cz,trees,stones,nearbyLifts});
  }
  // Keep the established ski-view placements and fill the mapped forest canopy around them.
  // A separate seed makes these groves independent of the original scatter and of the camera.
  const groveRandom=random(71621),spacing=15;
  for(const {cx,cz,trees,stones,nearbyLifts} of sections){
    for(let dz=0;dz<600;dz+=spacing)for(let dx=0;dx<600;dx+=spacing){
      const x=cx+dx+spacing*(.1+.8*groveRandom()),z=cz+dz+spacing*(.1+.8*groveRandom());
      const canopy=world.canopy(x,z);
      if(canopy<.30)continue;
      const density=T.MathUtils.smoothstep(canopy,.29,.78)*(.59+.54*noise(x/66,z/66));
      if(groveRandom()>density)continue;
      const route=world.closest(x,z);
      if(route.distance<25||route.liftDistance<14||stationLane(x,z,nearbyLifts)||obstacle(x,z,3.4))continue;
      const slope=Math.hypot(world.height(x+8,z)-world.height(x-8,z),world.height(x,z+8)-world.height(x,z-8))/16;
      if(slope>.78)continue;
      const profile=crownProfile(world.height(x,z),canopy,hash(x,z));
      const height=(6+canopy*5+groveRandom()*6)*profile.height,width=(.72+groveRandom()*.34)*profile.width;
      trees.push([x,world.height(x,z)-.26,z,height,width,groveRandom()*Math.PI*2]);
      register(x,z,.75+height*.084);
    }
    const forest=sceneryBatch(scene,firModels,materials,trees);
    const rocks=sceneryBatch(scene,rockModels,materials,stones);
    if(forest)batches.forest.push(forest);
    if(rocks)batches.rocks.push(rocks);
  }
  function obstacle(x,z,margin=.22){
    const i=Math.floor(x/16),j=Math.floor(z/16);
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
      for(const o of obstacles.get((i+dx)+','+(j+dz))||[]) if(Math.hypot(x-o.x,z-o.z)<o.r+margin)return o;
    return null;
  }
  function updateView(camera,exaggeration=1){
    const elevationChanged=exaggeration!==terrainScale;
    terrainScale=exaggeration;
    for(const kind of ['forest','rocks'])for(const {detail,distant,bounds,heights} of batches[kind]){
      if(elevationChanged){
        const matrices=detail.instanceMatrix;
        for(let i=0;i<heights.length;i++)matrices.array[i*16+13]=heights[i]*terrainScale;
        matrices.needsUpdate=true;
        detail.computeBoundingSphere();distant.computeBoundingSphere();
        bounds.copy(detail.boundingSphere).union(distant.boundingSphere);
      }
      const distance=Math.hypot(bounds.center.x-camera.x,bounds.center.y-camera.y,bounds.center.z-camera.z);
      // The GPU blends each instance. Cull a batch only when all its objects reach zero coverage.
      detail.visible=enabled[kind]&&distance-bounds.radius<detailEnd;
      distant.visible=enabled[kind]&&distance+bounds.radius>detailStart&&distance-bounds.radius<farEnd;
    }
  }
  return {
    obstacle,setLight,updateView,
    show(kind,on){enabled[kind]=on;},
    update(p){sun.target.position.set(p.x,p.y,p.z);sun.position.copy(sun.target.position).add(sunOffset);}
  };
}
const iron=new T.MeshStandardMaterial({color:'#40545a',roughness:.66}),lime=new T.MeshStandardMaterial({color:'#c1d34c'}),bench=new T.MeshStandardMaterial({color:'#29464c'}),steel=new T.MeshStandardMaterial({color:'#a6b4b7',metalness:.48,roughness:.5});
const roofSnow=new T.MeshStandardMaterial({color:'#deebf5'}),roofTrim=new T.MeshStandardMaterial({color:'#68818b'});
const box=new T.BoxGeometry(1,1,1);
function strut(p,mat,x,y,z,w,h,d){
  const m=new T.Mesh(box,mat);m.position.set(x,y,z);m.scale.set(w,h,d);p.add(m);return m;
}
// A carrier is a rigid body. Bake its parts once so each visible chair costs one draw call.
function bakeParts(group){
  const pos=[],norm=[],colors=[];
  group.updateMatrixWorld(true);
  const inverse=group.matrixWorld.clone().invert(),matrix=new T.Matrix4(),normal=new T.Matrix3(),v=new T.Vector3();
  group.traverse(m=>{
    if(!m.isMesh)return;
    matrix.multiplyMatrices(inverse,m.matrixWorld);normal.getNormalMatrix(matrix);
    const geo=m.geometry,idx=geo.index;
    for(let k=0;k<(idx?idx.count:geo.attributes.position.count);k++){
      const i=idx?idx.getX(k):k;
      v.fromBufferAttribute(geo.attributes.position,i).applyMatrix4(matrix);pos.push(v.x,v.y,v.z);
      v.fromBufferAttribute(geo.attributes.normal,i).applyMatrix3(normal).normalize();norm.push(v.x,v.y,v.z);
      colors.push(m.material.color.r,m.material.color.g,m.material.color.b);
    }
  });
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const merged=new T.Mesh(geo,rigidMat);
  merged.castShadow=true;
  group.clear();group.add(merged);return group;
}
const rigidMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:.12}), chairModels=[];
const cabinGlass=new T.MeshStandardMaterial({color:'#638e9d',roughness:.24,transparent:true,opacity:.25,depthWrite:false,side:T.DoubleSide});
const windows=new T.BufferGeometry();
windows.setAttribute('position',new T.Float32BufferAttribute([
  -1.05,-2.31,-.79, 1.05,-2.31,-.79, 1.05,-1.08,-.79, -1.05,-1.08,-.79,
  -1.05,-2.31,.76, -1.05,-1.08,.76, 1.05,-2.31,.76, 1.05,-1.08,.76
],3));
windows.setIndex([0,1,2,0,2,3,0,3,5,0,5,4,1,6,7,1,7,2]);windows.computeVertexNormals();

function terminalCanopy(group,x,y,z,width,depth){
  strut(group,bench,x,y,z,width,.64,depth);
  strut(group,lime,x,y-.35,z,width+.04,.10,depth+.04);
  for(const side of [-1,1]){
    const cap=strut(group,roofSnow,x+side*width*.254,y+.42,z,width*.525,.16,depth+.20);
    cap.rotation.z=-side*.08;
    strut(group,roofTrim,x+side*width*.5,y+.28,z,.095,.23,depth+.18);
  }
  for(const side of [-1,1])strut(group,iron,x,y-.43,z+side*depth*.39,width*.89,.09,.13);
}
function chair(cabin){
  const key=Number(cabin);if(chairModels[key])return chairModels[key].clone();
  const g=new T.Group(),frame=new T.Group();
  strut(frame,steel,0,-.7,0,.095,1.4,.1);
  // Grip housing, hanger collar and pivot, baked into the existing carrier.
  strut(frame,iron,0,-.03,0,.19,.16,.47);
  strut(frame,steel,0,-.16,0,.23,.10,.15);
  strut(frame,iron,0,-1.38,0,.21,.18,.19);
  if(cabin){
    strut(g,bench,0,-2.78,0,2.3,.12,1.7);
    strut(g,iron,0,-.94,0,2.3,.16,1.7);
    for(const x of [-1.08,1.08])for(const z of [-.79,.79])strut(frame,steel,x,-1.85,z,.10,1.70,.10);
    strut(g,bench,0,-2.53,-.8,2.2,.40,.08);
    for(const x of [-1.08,1.08]){
      strut(g,bench,x,-2.53,0,.08,.40,1.59);
      strut(frame,steel,x,-1.47,0,.075,.08,1.55);
    }
  }else{
    strut(frame,steel,0,-1.44,0,2.16,.09,.09);
    for(const x of [-1.04,1.04])strut(frame,steel,x,-2.02,0,.071,1.22,.08);
    strut(g,iron,0,-2.625,0,2.17,.066,.64);
    strut(g,steel,0,-2.08,-.37,2.15,.064,.07);
    for(const x of [-.798,-.266,.266,.798]){
      strut(g,bench,x,-2.55,0,.51,.098,.65);
      const pad=strut(g,bench,x,-2.28,-.29,.51,.55,.102);
      pad.rotation.x=-.10;
      strut(g,iron,x,-2.56,.321,.505,.055,.026);
      strut(g,roofTrim,x,-2.32,-.353,.045,.45,.036);
    }
    for(const side of [-1,1]){
      strut(frame,iron,side*1.04,-2.03,0,.098,.15,.14);
      strut(frame,lime,side*.94,-1.44,0,.13,.095,.096);
    }
  }
  bakeParts(g);
  g.add(bakeParts(frame));
  if(cabin)g.add(new T.Mesh(windows,cabinGlass));
  else{
    const bar=new T.Group();bar.name='safety-bar';bar.position.set(0,-2.02,-.14);
    for(const x of [-1.02,1.02])strut(bar,steel,x,-.09,.25,.046,.046,.50);
    strut(bar,steel,0,-.18,.49,2.12,.046,.046);
    for(const x of [-.53,.53]){
      strut(bar,steel,x,-.55,.49,.035,.74,.035);
      strut(bar,iron,x,-.92,.49,.68,.044,.09);
    }
    g.add(bakeParts(bar));
  }
  chairModels[key]=g;
  return g.clone();
}

const loadPaint=new T.MeshBasicMaterial({color:'#88d9cf',side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2});
function paintLane(group,height,sample,from,to,line){
  const positions=[];
  function stripe(left,right,back,front){
    for(const [u,v] of [[left,back],[right,back],[left,front],[right,back],[right,front],[left,front]]){
      const mark=sample(v);
      const x=mark.x+u*Math.cos(mark.yaw),z=mark.z-u*Math.sin(mark.yaw);
      positions.push(x,height(x,z)+.085,z);
    }
  }
  for(let d=from;d<to;d+=.85){
    stripe(-1.26,-1.17,d,Math.min(d+.52,to));
    stripe(1.17,1.26,d,Math.min(d+.52,to));
  }
  if(line)stripe(-1.28,1.28,-.07,.07);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  group.add(new T.Mesh(geometry,loadPaint));
}

function paintLoadingLane(group,mark,height){
  const sin=Math.sin(mark.yaw),cos=Math.cos(mark.yaw);
  paintLane(group,height,d=>({x:mark.x+d*sin,z:mark.z+d*cos,yaw:mark.yaw}),-6,0,true);
}

function paintExitLane(group,path,height){
  paintLane(group,height,d=>path.at(d),0,Math.min(path.length,8.5),false);
}

const conveyorMat=new T.MeshLambertMaterial({color:'#395357',side:T.DoubleSide});
function paintConveyor(group,lift,height){
  const positions=[],edge=[],path=lift.path,n=Math.ceil(path.length/2);
  function append(array,spot,across,offset){
    const x=spot.x+Math.cos(spot.yaw)*across,z=spot.z-Math.sin(spot.yaw)*across;
    array.push(x,height(x,z)+offset,z);
  }
  for(let i=0;i<n;i++){
    const a=path.at(i*path.length/n),b=path.at((i+1)*path.length/n);
    for(const [spot,side] of [[a,-1],[a,1],[b,-1],[a,1],[b,1],[b,-1]])append(positions,spot,side*.8,.075);
    for(const side of [-1,1])for(const point of [a,b])append(edge,point,side*.8,.09);
  }
  const geo=new T.BufferGeometry(),outline=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.computeVertexNormals();
  outline.setAttribute('position',new T.Float32BufferAttribute(edge,3));
  group.add(new T.Mesh(geo,conveyorMat),new T.LineSegments(outline,new T.LineBasicMaterial({color:'#9ce4d9'})));
}

export function liftsScene(scene,world){
  const cableMat=new T.LineBasicMaterial({color:'#344b54'}), entries=[];
  for(const lift of world.lifts){
    const g=new T.Group();scene.add(g);
    if(lift.surface){
      paintConveyor(g,lift,world.height);
      paintLoadingLane(g,lift.boarding.mark,world.height);
      paintExitLane(g,lift.unloading.path,world.height);
      entries.push({lift,g,chairs:[]});
      continue;
    }
    let loadingTerminal,upperTerminal;
    for(const [i,t] of lift.towers.entries()){
      const upper=i===lift.towers.length-1,base=world.height(t.x,t.z);
      const tower=new T.Group();tower.position.set(t.x,base,t.z);tower.rotation.y=t.yaw;
      const postZ=upper?-3.45:0;
      const postBase=world.height(t.x+Math.sin(t.yaw)*postZ,t.z+Math.cos(t.yaw)*postZ)-base;
      const beamHeight=t.y-base;
      strut(tower,iron,0,(beamHeight+postBase)/2,postZ,.58,beamHeight-postBase,.65);
      strut(tower,steel,0,beamHeight,0,5.6,.40,.65);
      if(i===0){
        // A short terminal canopy behind the marked pickup leaves the uphill loading lane open.
        strut(tower,iron,-1.7,(t.y-base)/2,-2.2,.26,t.y-base,.28);
        terminalCanopy(tower,-.3,beamHeight+.54,-.8,4.8,3.4);
      }else if(upper){
        // Keep the return machinery across from the uphill chair's ski-off lane.
        strut(tower,steel,0,beamHeight,postZ/2,.64,.40,-postZ+.65);
        terminalCanopy(tower,-1.7,beamHeight+.52,1.15,3.8,3.3);
      }
      if(i===0)loadingTerminal=bakeParts(tower);
      else if(upper)upperTerminal=bakeParts(tower);
      else g.add(tower);
    }
    bakeParts(g);
    g.add(loadingTerminal,upperTerminal);
    paintLoadingLane(g,lift.boarding.mark,world.height);
    paintExitLane(g,lift.unloading.path,world.height);
    const cycle=liftCycle(lift);
    const points=[],segments=Math.ceil(cycle/4);
    for(let i=0;i<=segments;i++){
      const p=carrier(lift,i*cycle/segments);
      points.push(new T.Vector3(p.x,p.y,p.z));
    }
    g.add(new T.Line(new T.BufferGeometry().setFromPoints(points),cableMat));
    entries.push({lift,g,chairs:[],cabin:lift.cabin});
  }
  const label=document.createElement('canvas');label.width=512;label.height=96;
  const ctx=label.getContext('2d'),texture=new T.CanvasTexture(label);texture.colorSpace=T.SRGBColorSpace;
  const sign=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
  sign.scale.set(5.4,1.02,1);scene.add(sign);let lastLabel='';
  const pooled=[[],[]];
  function update(p,time,active){
    const closest=p.nearest;
    sign.visible=p.mode==='ski'&&closest.distance<140;
    if(sign.visible){
      const l=closest.lift,{x,z,yaw}=l.boarding.entry;
      const signX=x-Math.cos(yaw)*5,signZ=z+Math.sin(yaw)*5;
      sign.position.set(signX,world.height(signX,signZ)+2.6,signZ);
      sign.material.opacity=clamp((closest.distance-5)/12,0,1);
      if(lastLabel!==l.name){
        ctx.clearRect(0,0,512,96);ctx.fillStyle='#173c3c';ctx.fillRect(0,0,512,96);ctx.fillStyle='#d7ff71';ctx.fillRect(0,0,8,96);
        ctx.textAlign='center';ctx.fillStyle='#eaf7e7';ctx.font='bold 34px sans-serif';ctx.fillText(l.name,258,44,480);
        ctx.font='bold 21px monospace';ctx.fillStyle='#d7ff71';ctx.fillText('LIFT ENTRANCE',258,77);texture.needsUpdate=true;lastLabel=l.name;
      }
    }
    for(const e of entries){
      const {lift,g}=e, mid=lift.towers[Math.floor(lift.towers.length/2)];
      const close=Math.hypot(p.x-mid.x,p.z-mid.z)<lift.path.length*.58+330 || lift===active;
      g.visible=Math.hypot(p.x-mid.x,p.z-mid.z)<lift.path.length*.6+2000;
      if(lift.surface)continue;
      const pool=pooled[Number(e.cabin)];
      if(!close){while(e.chairs.length){const c=e.chairs.pop();c.removeFromParent();pool.push(c);}continue;}
      const count=lift.seats*2;
      while(e.chairs.length<count){const c=pool.pop()||chair(e.cabin);g.add(c);e.chairs.push(c);}
      for(let i=0;i<count;i++){
        const c=e.chairs[i],v=chairAt(lift,time,i);
        c.visible=Math.hypot(v.x-p.x,v.z-p.z)<440;
        if(c.visible){
          c.position.set(v.x,v.y,v.z);c.rotation.y=v.yaw;
          if(!e.cabin){
            const terminalDistance=Math.min(v.travel,liftCycle(lift)-v.travel,Math.abs(v.travel-lift.path.length));
            const t=clamp((terminalDistance-9)/13,0,1);
            c.getObjectByName('safety-bar').rotation.x=-1.75*(1-t*t*(3-2*t));
          }
        }
      }
    }
  };
  const raycaster=new T.Raycaster(),from=new T.Vector3(),ray=new T.Vector3(),cutaways=new Map();
  function viewBlockers(lift,camera,target){
    const entry=entries.find(entry=>entry.lift===lift);
    from.set(camera.x,camera.y,camera.z);
    ray.subVectors(target,from);
    raycaster.far=ray.length()-.04;
    raycaster.set(from,ray.normalize());
    return raycaster.intersectObject(entry.g).map(hit=>hit.object).filter(object=>{
      if(!object.isMesh||object.material===cabinGlass)return false;
      for(let node=object;node;node=node.parent)if(!node.visible)return false;
      return true;
    });
  }
  function blocksView(lift,camera,target){
    return viewBlockers(lift,camera,target).some(mesh=>!mesh.material.transparent||mesh.material.opacity>.5);
  }
  function revealPickup(lift,camera,targets){
    const now=performance.now();
    if(lift){
      entries.find(entry=>entry.lift===lift).g.updateMatrixWorld();
      for(const target of targets)for(const mesh of viewBlockers(lift,camera,target)){
        if(!cutaways.has(mesh)){
          const original=mesh.material;
          mesh.material=original.clone();mesh.material.transparent=true;mesh.material.depthWrite=false;
          cutaways.set(mesh,{original,last:now,hold:0});
        }
        cutaways.get(mesh).hold=now+150;
      }
    }
    for(const [mesh,fade] of cutaways){
      const visible=now>fade.hold||!lift;
      const goal=visible?1:.28,dt=Math.min(50,Math.max(12,now-fade.last));
      mesh.material.opacity+=(goal-mesh.material.opacity)*(1-Math.exp(-dt/(visible?125:38)));
      fade.last=now;
      if(visible&&mesh.material.opacity>.993){
        mesh.material.dispose();mesh.material=fade.original;cutaways.delete(mesh);
      }
    }
  }
  return {update,blocksView,revealPickup};
}
