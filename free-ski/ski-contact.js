import * as T from './vendor/three.module.min.js';
import {clamp} from './world.js';
import {mountainLight,sunVector} from './mountain-light.js';

const contactPoints=[-.72,0,.74];
const edgeWidth=.053;

export function skiGroundContact(ground){
  const point=new T.Vector3();
  function gap(ski,x,z){
    ski.localToWorld(point.set(x,-.0285,z));
    const height=ground(point.x,point.z);
    return height===null?null:point.y-height;
  }

  function sample(skis){
    return skis.map(ski=>contactPoints.map(z=>{
      const inside=gap(ski,-edgeWidth,z),outside=gap(ski,edgeWidth,z);
      return inside===null||outside===null?null:Math.min(inside,outside);
    }));
  }

  function plant(ski){
    // Match pitch to the snow while preserving the edge angle from the skier's pose.
    let pitch=0;
    for(let pass=0;pass<2;pass++){
      const tail=gap(ski,0,contactPoints[0]),tip=gap(ski,0,contactPoints[2]);
      if(tail===null||tip===null)return;
      const adjustment=Math.atan2(tip-tail,1.46);
      if(Math.abs(adjustment)<.008)break;
      const next=clamp(pitch+adjustment,-.45,.45);
      ski.rotateX(next-pitch);
      pitch=next;
    }
    let lowest=Infinity;
    for(const z of contactPoints){
      const inside=gap(ski,-edgeWidth,z),outside=gap(ski,edgeWidth,z);
      if(inside===null||outside===null)return;
      lowest=Math.min(lowest,inside,outside);
    }
    const vertical=ski.parent.matrixWorld.elements[5];
    ski.position.y+=clamp((.012-lowest)/Math.max(.6,vertical),-.25,.25);
  }

  return {plant,sample};
}

export function addContactShadow(scene,ground){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,2,32,32,32);
  gradient.addColorStop(0,'rgba(31,54,88,.54)');
  gradient.addColorStop(.36,'rgba(31,54,88,.38)');
  gradient.addColorStop(1,'rgba(31,54,88,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  const geometry=new T.CircleGeometry(1,16).rotateX(-Math.PI/2);
  const local=geometry.attributes.position.array.slice(),position=geometry.attributes.position;
  const material=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const shadow=new T.Mesh(geometry,material),cast=new T.Mesh(geometry.clone(),material.clone());
  shadow.frustumCulled=false;
  cast.frustumCulled=false;
  scene.add(shadow,cast);
  let sunX,sunY,sunZ;
  function setLight(name){[sunX,sunY,sunZ]=sunVector(mountainLight[name]);}
  setLight('day');
  function project(mesh,cx,cz,yaw,width,length,opacity){
    const centre=ground(cx,cz);
    mesh.visible=centre!==null;
    if(!mesh.visible)return;
    mesh.position.set(cx,centre,cz);
    mesh.material.opacity=opacity;
    const p=mesh.geometry.attributes.position;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    for(let i=0;i<p.count;i++){
      const across=local[i*3]*width,along=local[i*3+2]*length;
      const x=across*c+along*s,z=along*c-across*s;
      const y=ground(cx+x,cz+z)??centre;
      p.setXYZ(i,x,y-centre+.040,z);
    }
    p.needsUpdate=true;
  }
  function update(skier){
    const opacity=(1-clamp(skier.air/.8,0,1))*(1-skier.seat);
    if(skier.mode==='lift'||opacity<.04){shadow.visible=cast.visible=false;return;}
    project(shadow,skier.x,skier.z,skier.yaw,.47,1.12,opacity*.79);
    const reach=.62/Math.max(.24,sunY);
    const angle=Math.atan2(sunX,sunZ);
    project(cast,skier.x-sunX*reach,skier.z-sunZ*reach,angle,.62,.82+reach*.50,opacity*.64);
  }
  return {update,setLight};
}
