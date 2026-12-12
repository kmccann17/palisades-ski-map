import * as T from './vendor/three.module.min.js';
import {mountainLight,sunVector} from './mountain-light.js';
import {lerp} from './world.js';

const size=512, step=2, cells=60;

function noise(x,z,period){
  const ix=Math.floor(x),iz=Math.floor(z);
  const fx=x-ix,fz=z-iz;
  const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  function sample(x,z){
    const n=Math.imul(x%period,374761393)+Math.imul(z%period,668265263);
    return ((Math.imul(n^(n>>>13),1274126177)>>>0)&65535)/65535;
  }
  return lerp(lerp(sample(ix,iz),sample(ix+1,iz),u),lerp(sample(ix,iz+1),sample(ix+1,iz+1),u),v);
}

function snowTexture(){
  const tile=document.createElement('canvas');
  tile.width=tile.height=size;
  const ctx=tile.getContext('2d'),pixels=ctx.createImageData(size,size);
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const x=col/size,z=row/size;
    const drift=noise(x*12,z*12,12)-.5;
    const breakUp=noise(x*29,z*29,29);
    const ripple=Math.sin((72*x+55*z+drift*3.8+breakUp*1.1)*Math.PI*2);
    const crosswind=Math.sin((118*x-27*z+drift*5.0+breakUp*1.3)*Math.PI*2);
    const ridges=lerp(ripple,crosswind,noise(x*17,z*17,17));
    const crust=noise(x*148,z*148,148)-.5;
    const shade=drift*.20+ridges*(.032+breakUp*.067)+crust*.12;
    const index=(row*size+col)*4;
    if(shade>0){
      pixels.data[index]=248;pixels.data[index+1]=251;pixels.data[index+2]=255;
      pixels.data[index+3]=Math.min(91,shade*520);
    }else{
      pixels.data[index]=78;pixels.data[index+1]=109;pixels.data[index+2]=149;
      pixels.data[index+3]=Math.min(91,-shade*430);
    }
  }
  ctx.putImageData(pixels,0,0);
  return tile;
}

export function addSnowDetail(map,scene,azimuth,world){
  map.addLayer({id:'ski-terrain-relief',type:'hillshade',source:'hs',slot:'middle',minzoom:12.5,paint:{
    'hillshade-exaggeration':.56,
    'hillshade-illumination-anchor':'map',
    'hillshade-illumination-direction':azimuth,
    'hillshade-shadow-color':'rgba(53,80,125,0.50)',
    'hillshade-highlight-color':'rgba(255,247,224,0.12)',
    'hillshade-accent-color':'rgba(62,85,116,0.17)'
  }},'lot-bank');
  const texture=new T.CanvasTexture(snowTexture());
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;texture.colorSpace=T.SRGBColorSpace;
  const geometry=new T.PlaneGeometry(cells*step,cells*step,cells,cells).rotateX(-Math.PI/2);
  const position=geometry.attributes.position;
  position.setUsage(T.DynamicDrawUsage);
  const center=new T.Vector2();
  const sun=new T.Vector3(...sunVector(mountainLight.day));
  const heading=new T.Vector2(0,1);
  const uniforms={heading:{value:heading},lamp:{value:0},sun:{value:sun},highlight:{value:new T.Color(mountainLight.day.sun)},pattern:{value:texture},center:{value:center},light:{value:1}};
  const material=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      varying vec2 snowPosition;
      varying vec3 slopeNormal;
      void main(){
        slopeNormal=normal;
        snowPosition=(modelMatrix*vec4(position,1.0)).xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform sampler2D pattern;
      varying vec3 slopeNormal;
      uniform vec2 center;
      uniform float light;
      uniform vec3 sun,highlight;
      uniform vec2 heading;
      uniform float lamp;
      varying vec2 snowPosition;
      void main(){
        float fade=1.0-smoothstep(26.0,49.0,distance(snowPosition,center));
        vec4 snow=texture2D(pattern,snowPosition/56.0);
        vec4 drifts=texture2D(pattern,snowPosition/127.0+0.31);
        // Relight wind-packed snow in world space. Mip filtering suppresses
        // the fine layer when a pixel covers several ripples.
        vec2 uv=snowPosition/12.;
        vec4 grain=texture2D(pattern,uv);
        vec2 offset=vec2(1./512.,0.);
        float dx=texture2D(pattern,uv+offset).a-texture2D(pattern,uv-offset).a;
        float dz=texture2D(pattern,uv+offset.yx).a-texture2D(pattern,uv-offset.yx).a;
        vec3 slope=normalize(slopeNormal);
        vec3 crystal=normalize(slope+vec3(dx,0.,dz)*1.6);
        float exposure=max(dot(slope,sun),0.);
        float relief=dot(crystal,sun)-dot(slope,sun);
        vec3 ice=mix(vec3(.115,.20,.32),highlight,smoothstep(-.13,.13,relief));
        float weight=clamp(abs(relief)*1.9+grain.a*.33,0.,.62);
        vec3 base=mix(snow.rgb,drifts.rgb,.25);
        base*=mix(vec3(.68,.80,.98),highlight,smoothstep(0.,.55,exposure));
        // Subpixel facets fade before they can shimmer during a turn.
        float fine=1.-smoothstep(.025,.13,length(fwidth(snowPosition)));
        float glint=smoothstep(.22,.34,grain.a)*fine*exposure;
        base+=highlight*glint*.26;
        gl_FragColor=vec4(mix(base,ice,weight),fade*light*min(.55,snow.a*.66+drifts.a*.33+weight*.36));
        // Project the helmet beam onto the terrain patch. Use the same
        // falloff as the spot light hitting nearby trees and lift equipment.
        if(lamp>0.){
          vec2 local=snowPosition-center;
          float forward=dot(local,heading);
          float side=dot(local,vec2(-heading.y,heading.x));
          float width=1.15+.30*max(forward,0.);
          float cone=exp(-1.8*side*side/(width*width));
          float falloff=smoothstep(-.6,3.5,forward)*(1.-smoothstep(6.,26.,forward));
          float beam=lamp*cone*falloff*(.82+.18*relief);
          vec3 lit=vec3(.69,.79,.88)*(.85+.3*grain.r);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,lit,beam);
          gl_FragColor.a+=beam*.53;
        }
        #include <colorspace_fragment>
      }`
  });
  const detail=new T.Mesh(geometry,material);
  detail.frustumCulled=false;detail.renderOrder=-2;detail.visible=false;scene.add(detail);
  // A transparent receiver on the same elevation mesh lets Three.js
  // casters darken the Mapbox ground without replacing its imagery.
  const receiver=new T.Mesh(geometry,new T.ShadowMaterial({
    color:0x243961,opacity:.39,depthWrite:false,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }));
  receiver.receiveShadow=true;
  receiver.frustumCulled=false;
  receiver.visible=false;
  receiver.renderOrder=-1;
  scene.add(receiver);
  let centreX=Infinity,centreZ=Infinity,brightness=1;
  let night=false;
  function update({x,z,yaw,seat,fall}){
    heading.set(Math.sin(yaw),Math.cos(yaw));
    uniforms.lamp.value=night?(1-seat)*(1-fall):0;
    center.set(x,z);
    const nextX=Math.round(x/12)*12,nextZ=Math.round(z/12)*12;
    if(nextX===centreX&&nextZ===centreZ)return;
    centreX=nextX;centreZ=nextZ;
    detail.position.set(centreX,world.height(centreX,centreZ),centreZ);
    // The same grid generates the game's Mapbox DEM. Using it here also avoids
    // sampling a lower-resolution tile while the close terrain is still streaming in.
    for(let i=0;i<position.count;i++){
      const px=centreX+Math.round(position.getX(i)),pz=centreZ+Math.round(position.getZ(i));
      position.setY(i,world.height(px,pz)-detail.position.y+.16);
    }
    position.needsUpdate=true;
    geometry.computeVertexNormals();
    receiver.position.copy(detail.position);
  }
  return {
    update,
    zoom(zoom){detail.visible=Number.isFinite(centreX)&&zoom>18.5;receiver.visible=detail.visible;uniforms.light.value=brightness*Math.min(1,Math.max(0,(zoom-18.5)/2.5));},
    setLight(name,direction){
      night=name==='night';
      receiver.material.opacity={day:.39,dawn:.32,dusk:.30,night:.19}[name];
      sun.set(...sunVector(mountainLight[name]));
      uniforms.highlight.value.set(mountainLight[name].sun);
      brightness={day:1,dawn:.84,dusk:.74,night:.36}[name];
      map.setPaintProperty('ski-terrain-relief','hillshade-illumination-direction',direction);
    }
  };
}
