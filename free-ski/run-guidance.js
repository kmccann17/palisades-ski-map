import {clamp} from './world.js';

export function guideRun(run){
  const path=run.path,start=path.at(0),finish=path.at(path.length);
  const finishMargin=Math.min(14,path.length/4),gateSpacing=28;
  let progress=null,gateAlong=null,onTrail=false,complete=false;

  function update({x,z,speed}){
    if(complete)return {status:'complete',remaining:0};

    // Stay on the same section through bends and crossings. Search the whole line if the skier leaves it.
    let closest=progress===null?path.project(x,z):path.project(x,z,progress-40,progress+75);
    if(progress!==null&&closest.distance>48)closest=path.project(x,z);
    const remaining=path.length-closest.along;
    if(progress===null&&(closest.distance>90||remaining<finishMargin)){
      return {status:'start',target:start,distance:Math.hypot(start.x-x,start.z-z),remaining:path.length};
    }

    if(progress===null)progress=closest.along;
    onTrail=closest.distance<=(onTrail?24:16);
    if(onTrail)progress=closest.along;
    if(onTrail&&remaining<=finishMargin&&Math.hypot(finish.x-x,finish.z-z)<=finishMargin){
      complete=true;
      return {status:'complete',remaining:0};
    }

    if(onTrail&&(gateAlong===null||closest.along>=gateAlong-4||gateAlong-closest.along>gateSpacing*2)){
      const lookAhead=clamp(speed*.35,6,12);
      gateAlong=Math.min(path.length,Math.ceil((closest.along+lookAhead)/gateSpacing)*gateSpacing);
    }
    const target=path.at(onTrail?gateAlong:closest.along+5);
    return {status:onTrail?'follow':'rejoin',target,distance:Math.hypot(target.x-x,target.z-z),remaining};
  }

  return {run,update,reset(){progress=null;gateAlong=null;onTrail=false;complete=false;}};
}
