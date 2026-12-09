import * as T from './vendor/three.module.min.js';
import {lerp} from './world.js';

const size=512, step=3, cells=40;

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
  map.addLayer({id:'ski-terrain-relief',type:'hillshade',source:'dem',slot:'middle',minzoom:12.5,paint:{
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
  const uniforms={pattern:{value:texture},center:{value:center},light:{value:1}};
  const material=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      varying vec2 snowPosition;
      void main(){
        snowPosition=(modelMatrix*vec4(position,1.0)).xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform sampler2D pattern;
      uniform vec2 center;
      uniform float light;
      varying vec2 snowPosition;
      void main(){
        float fade=1.0-smoothstep(26.0,49.0,distance(snowPosition,center));
        vec4 snow=texture2D(pattern,snowPosition/56.0);
        vec4 drifts=texture2D(pattern,snowPosition/127.0+0.31);
        gl_FragColor=vec4(mix(snow.rgb,drifts.rgb,0.25),fade*light*(snow.a*0.85+drifts.a*0.45));
        #include <colorspace_fragment>
      }`
  });
  const detail=new T.Mesh(geometry,material);
  detail.frustumCulled=false;detail.renderOrder=-2;detail.visible=false;scene.add(detail);
  let centreX=Infinity,centreZ=Infinity,brightness=1;
  function update({x,z}){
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
  }
  return {
    update,
    zoom(zoom){detail.visible=Number.isFinite(centreX)&&zoom>18.5;uniforms.light.value=brightness*Math.min(1,Math.max(0,(zoom-18.5)/2.5));},
    setLight(name){brightness=name==='night'?.36:1;}
  };
}
