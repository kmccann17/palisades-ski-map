import * as T from './vendor/three.module.min.js';
import {angleDiff,clamp,lerp} from './world.js';

export function chaseCamera(camera,world,{distanceScale=1}={}) {
  const anchor=new T.Vector3(), aim=new T.Vector3();
  let heading=0,headingRate=0,orbitYaw=0,orbitPitch=0,aimHeight=0,back=5.4,ahead=5.6;
  function update(skier,dt,lookYaw,lookPitch,snap) {
    const {x,y,z,yaw,vx,vz,speed,air,lean,brake,seat,boardingView,exitView,stationYaw,backward,fall}=skier;
    const travelWeight=(1-seat)*clamp((speed-1.5)/9,0,.84)*(1-.42*brake)*(1-.9*(fall??0));
    const travelYaw=Math.atan2(vx,vz)+(backward?Math.PI:0);
    const lead=-lean*.115;
    const normalHeading=yaw+travelWeight*(angleDiff(yaw,travelYaw)+lead);
    // Use the open station side, then return to the same damped downhill chase.
    const stationView=Math.max(boardingView,exitView);
    const stationHeading=stationYaw-(exitView>boardingView?1.24:1.86);
    const desiredHeading=normalHeading+angleDiff(normalHeading,stationHeading)*stationView;
    if(snap){
      heading=desiredHeading;headingRate=0;
    }else{
      // Critically damped heading. A rapid edge change eases the existing camera motion to a stop.
      const response=7.5-2.1*seat;
      const error=angleDiff(desiredHeading,heading);
      const offset=(headingRate+response*error)*dt;
      const decay=Math.exp(-response*dt);
      const limit=2.1;
      heading+=clamp((error+offset)*decay-error,-limit*dt,limit*dt);
      headingRate=clamp((headingRate-response*offset)*decay,-limit,limit);
    }
    const follow=snap?1:1-Math.exp(-dt*15);
    const elevation=snap?1:1-Math.exp(-dt*7.5);
    orbitYaw=lerp(orbitYaw,lookYaw*(1-.9*stationView),follow);
    orbitPitch=lerp(orbitPitch,lookPitch*(1-.8*stationView),follow);
    anchor.x=lerp(anchor.x,x+vx*.04,follow);
    anchor.z=lerp(anchor.z,z+vz*.04,follow);
    anchor.y=lerp(anchor.y,y-air*.64,elevation);
    back=lerp(back,lerp(lerp(5.5+speed*.08,8.1,seat),8.4,stationView),elevation);
    ahead=lerp(ahead,lerp(lerp(5.6+speed*.14,7.5,seat),2,stationView),elevation);

    const orbit=heading+orbitYaw, fx=Math.sin(orbit), fz=Math.cos(orbit);
    const cameraX=anchor.x-fx*back*distanceScale, cameraZ=anchor.z-fz*back*distanceScale;
    const ground=world.height(cameraX,cameraZ);
    const cameraHeight=Math.max(anchor.y+lerp(lerp(2.62,3.1,seat),3.35,stationView)+orbitPitch,ground+1.42);
    camera.position.set(cameraX,Math.max(ground+.85,lerp(camera.position.y,cameraHeight,elevation)),cameraZ);

    const alongStation=exitView*1.6-(1-seat)*boardingView*.9;
    const aimX=anchor.x+fx*ahead+Math.sin(stationYaw)*alongStation;
    const aimZ=anchor.z+fz*ahead+Math.cos(stationYaw)*alongStation;
    const slope=(1-seat)*clamp(world.height(aimX,aimZ)-(y-air),-4.5,3.8)*.52;
    aimHeight=lerp(aimHeight,anchor.y+lerp(.92,.52,seat)+slope-orbitPitch*.54,elevation);
    aim.set(aimX,aimHeight,aimZ);
    camera.lookAt(aim);
    const fov=lerp(camera.fov,53+clamp(speed*.32,0,8),elevation);
    if(Math.abs(camera.fov-fov)>.002){camera.fov=fov;camera.updateProjectionMatrix();}
  }
  return {update,get heading(){return heading;}};
}
