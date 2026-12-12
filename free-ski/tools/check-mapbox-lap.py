"""Run the real Mapbox game through a lift lap and descents on varied terrain.

Serve the repository root on port 8080 first. Requires Playwright for Python and its Chromium.
"""
import json
import os
import sys
from playwright.sync_api import sync_playwright

RUN = r"""
async ({name,difficulty,lap,gentle}) => {
  const {loadWorld,angleDiff,startPoint}=await import('/free-ski/world.js');
  const world=await loadWorld(),lift=world.lifts.find(l=>l.name==='Shirley Lake Express');
  const run=lap?startPoint(world,lift).run:world.runs.find(r=>r.name===name&&r.difficulty===difficulty);
  const trail=run.path;
  const angles=[],cameraErrors=[],gaps=[],pitchSteps=[],frameTimes=[],yaw60=[],pitch60=[];
  const held=new Set();
  const outliers={};
  let last, progress=25, clipped=0, known=0, grounded=0, maximumSpeed=0, changes=0, previousTurn=0, falls=0;
  const liftModes=new Set(['approach','waiting','loading','lift','unloading']);
  const liftFrames={count:0,clipped:0,transitionPitch:0,transitionYaw:0,transitionDistance:0};
  const skiOff={count:0,clipped:0,yawDegrees:0,pitchDegrees:0,frameMetres:0,speedAtHandoff:0,distanceFromRun:null};
  let firstSkiFrame;
  const pickupFrames={count:0,blocked:0,seatClipped:0,maxBlockedSeconds:0};
  let blockedSince;
  let boarded=false, rode=false, unloaded=false, originTime, bottomTime, lastArrival, initialY, initialVertical, maxGrade=0;
  function hold(code,on) {
    if(on===held.has(code))return;
    if(on)held.add(code);else held.delete(code);
    window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}));
  }
  function tap(code){hold(code,true);hold(code,false);}
  function clear(){for(const code of held)hold(code,false);}
  function round(v){return Math.round(v*1000)/1000;}
  function percentile(data,fraction){
    data.sort((a,b)=>a-b);return round(data[Math.floor((data.length-1)*fraction)]);
  }
  await new Promise((resolve,reject)=>{
    const stop=setTimeout(()=>{clear();window.removeEventListener('ski-frame',scan);reject(new Error('Lap timed out '+JSON.stringify({progress,boarded,rode,last:last?.skier})));},170000);
    function finish(error){
      clear();clearTimeout(stop);window.removeEventListener('ski-frame',scan);
      if(error)reject(error);else resolve();
    }
    function scan(e){
      const next=e.detail, p=next.skier, camera=next.camera;
      const now=performance.now();
      if(!Number.isFinite(p.skiSpeed)||!Number.isFinite(p.x+p.y+p.z)){
        finish(new Error('Invalid skier telemetry'));return;
      }
      if(p.mode==='fallen'&&last?.skier.mode!=='fallen')falls++;
      if(next.pickup){
        pickupFrames.count++;
        if(next.pickup.blocked){
          pickupFrames.blocked++;
          blockedSince??=p.time;
          pickupFrames.maxBlockedSeconds=Math.max(pickupFrames.maxBlockedSeconds,p.time-blockedSince);
        }else blockedSince=undefined;
        if(next.pickup.seat&&next.pickup.seat.slice(0,2).some(v=>Math.abs(v)>1))pickupFrames.seatClipped++;
      }else blockedSince=undefined;
      const inLift=liftModes.has(p.mode),wasLift=liftModes.has(last?.skier.mode);
      if(inLift){
        boarded=true;
        if(p.mode==='lift')rode=true;
        hold('KeyA',false);hold('KeyD',false);hold('KeyS',false);
        hold('KeyW',p.mode==='lift');
        liftFrames.count++;
        if(next.framing.flat().some(v=>Math.abs(v)>1))liftFrames.clipped++;
      }
      if(last&&(inLift||wasLift)&&p.mode!==last.skier.mode){
        liftFrames.transitionPitch=Math.max(liftFrames.transitionPitch,Math.abs(camera.pitch-last.camera.pitch));
        liftFrames.transitionYaw=Math.max(liftFrames.transitionYaw,Math.abs(angleDiff(last.camera.heading*Math.PI/180,camera.heading*Math.PI/180))*180/Math.PI);
        const a=camera.position,b=last.camera.position;
        liftFrames.transitionDistance=Math.max(liftFrames.transitionDistance,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
      }
      if(p.mode==='ski'){
        if(rode){
          if(firstSkiFrame===undefined){
            firstSkiFrame=p.time;
            skiOff.speedAtHandoff=p.speed;
            skiOff.distanceFromRun=trail.project(p.x,p.z).distance;
          }
          if(p.time-firstSkiFrame>=1.1){unloaded=true;finish();return;}
        }
      }
      if(p.mode==='unloading'||firstSkiFrame!==undefined){
        skiOff.count++;
        if(next.framing.flat().some(v=>Math.abs(v)>1))skiOff.clipped++;
        if(last){
          const a=camera.position,b=last.camera.position;
          skiOff.yawDegrees=Math.max(skiOff.yawDegrees,Math.abs(angleDiff(last.camera.heading*Math.PI/180,camera.heading*Math.PI/180))*180/Math.PI);
          skiOff.pitchDegrees=Math.max(skiOff.pitchDegrees,Math.abs(camera.pitch-last.camera.pitch));
          skiOff.frameMetres=Math.max(skiOff.frameMetres,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
        }
      }
      if(p.mode==='ski'&&!rode){
        if(originTime===undefined){originTime=p.time;initialY=p.y;initialVertical=p.vertical;}
        maximumSpeed=Math.max(maximumSpeed,p.skiSpeed);
        if(p.speed>2){
          const gx=(world.height(p.x+3,p.z)-world.height(p.x-3,p.z))/6;
          const gz=(world.height(p.x,p.z+3)-world.height(p.x,p.z-3))/6;
          maxGrade=Math.max(maxGrade,Math.atan(Math.hypot(gx,gz))*180/Math.PI);
          grounded+=p.grounded?1:0;
          if(p.grounded&&next.skiGaps.flat().every(v=>v!==null)){
            known++;
            const currentGaps=next.skiGaps.flat().map(Math.abs);
            const largest=Math.max(...currentGaps);
            if(largest>(outliers.gap?.value??0)&&largest>.1)outliers.gap={value:largest,position:[p.x,p.y,p.z],time:p.time-originTime,speed:p.speed};
            gaps.push(...currentGaps);
          }
          cameraErrors.push(camera.positionError);
          if(camera.positionError>(outliers.camera?.value??0)&&camera.positionError>.3){
            outliers.camera={value:camera.positionError,p:[p.x,p.y,p.z],time:p.time-originTime,speed:p.speed,camera};
          }
          if(next.framing.flat().some(v=>Math.abs(v)>1))clipped++;
          if(last?.skier.mode==='ski'&&lastArrival&&p.time>last.skier.time){
            const delta=angleDiff(last.camera.heading*Math.PI/180,camera.heading*Math.PI/180);
            const yawStep=Math.abs(delta)*180/Math.PI;
            const pitchStep=Math.abs(last.camera.pitch-camera.pitch);
            // Compare rotation over 1/60 s while retaining the actual frame-to-frame measurements.
            const interval=Math.min(1,(1/60)/(p.time-last.skier.time));
            yaw60.push(yawStep*interval);pitch60.push(pitchStep*interval);
            angles.push(yawStep);
            if(pitchStep>(outliers.pitch?.value??0)&&pitchStep>2)outliers.pitch={value:pitchStep,time:p.time-originTime,from:last.camera,to:camera};
            pitchSteps.push(pitchStep);
            frameTimes.push(now-lastArrival);
          }
          const edge=Math.abs(p.edge)>.4?Math.sign(p.edge):0;
          if(edge!==0&&edge!==previousTurn){if(previousTurn!==0)changes++;previousTurn=edge;}
        }
        if(!lap&&(progress>trail.length-16||p.time-originTime>27)){
          if(p.vertical-initialVertical<(gentle?12:45)){finish(new Error('Descent did not gain enough vertical'));return;}
          bottomTime=p.time;last=next;finish();return;
        }
        if(lap&&p.nearest<24&&!boarded&&p.speed<=7.5){bottomTime=p.time;clear();tap('KeyE');}
        else{
          let closest=Infinity,along=progress;
          for(let d=Math.max(0,progress-3);d<Math.min(trail.length,progress+44);d++){
            const q=trail.at(d),distance=Math.hypot(q.x-p.x,q.z-p.z);
            if(distance<closest){closest=distance;along=d;}
          }
          progress=Math.max(progress,along);
          const target=!lap||progress<trail.length-18?trail.at(progress+Math.max(10,p.speed*.92)):{x:lift.bottom[0],z:lift.bottom[1]};
          const offset=angleDiff(p.yaw,Math.atan2(target.x-p.x,target.z-p.z));
          const turnIndex=Math.floor((p.time-originTime-3)/.48);
          const linkedTurns=[-1,1,-1,1];
          const forcedTurn=linkedTurns[turnIndex];
          // Exercise quick edge changes while the skier is moving, then follow the bowl to the lift.
          hold('KeyA',forcedTurn===undefined?offset>.085:forcedTurn<0);
          hold('KeyD',forcedTurn===undefined?offset<-.085:forcedTurn>0);
          const speedCheck=!lap&&!gentle&&p.speed>13.5;
          hold('KeyW',forcedTurn===undefined&&!speedCheck&&Math.abs(offset)<.9&&(!lap||p.nearest>26));
          hold('KeyS',forcedTurn===undefined&&(speedCheck||(lap&&p.nearest<26&&p.speed>6)||Math.abs(offset)>1&&p.speed>5));
        }
      }
      last=next;
      lastArrival=now;
    }
    window.addEventListener('ski-frame',scan);
    document.querySelector('#skiHud').shadowRoot.querySelector('#action').click();
  });
  return {name,boarded,rode,unloaded,descentSeconds:round(bottomTime-originTime),verticalMetres:round(last.skier.vertical-initialVertical),
    peakMph:round(maximumSpeed*2.23694),maxSlopeDeg:round(maxGrade),falls,
    linkedEdgeChanges:changes,groundedFrames:grounded,terrainSamples:known,framedFrames:cameraErrors.length,clippedFrames:clipped,
    skiGapP95Cm:percentile(gaps,.95)*100,skiGapMaxCm:round(Math.max(...gaps)*100),
    cameraOffsetP95M:percentile(cameraErrors,.95),maxCameraOffsetM:round(Math.max(...cameraErrors)),
    yawStepP95Deg:percentile(angles,.95),pitchStepP95Deg:percentile(pitchSteps,.95),
    maxYawStepDeg:round(Math.max(...angles)),maxPitchStepDeg:round(Math.max(...pitchSteps)),
    maxYawPer60HzDeg:round(Math.max(...yaw60)),maxPitchPer60HzDeg:round(Math.max(...pitch60)),
    medianFrameMs:percentile(frameTimes,.5),startMetres:round(initialY),outliers,liftFrames,pickupFrames,skiOff};
}
"""

RECOVERY = r"""
async () => {
  const hud=document.querySelector('#skiHud').shadowRoot;
  const controls=new Set();
  function hold(code,on){
    if(controls.has(code)===on)return;
    if(on)controls.add(code);else controls.delete(code);
    window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}));
  }
  const result={modes:[],warning:false,reason:'',maxFall:0,maxStep:0,maxCameraError:0,clipped:0};
  let turning=false,previous,positionAtFall;
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(new Error('Did not complete a wipeout and recovery')),27000);
    function finish(error){
      clearTimeout(timer);window.removeEventListener('ski-frame',scan);
      for(const code of controls)hold(code,false);
      if(error)reject(error);else resolve();
    }
    function scan({detail:{skier:p,camera,framing}}){
      if(p.mode==='ready')return;
      if(!turning&&p.speed>=16)turning=true;
      hold('KeyW',!turning);
      hold('KeyD',turning&&p.mode==='ski'&&!result.modes.includes('fallen'));
      const status=hud.querySelector('#skiStatus').textContent;
      result.warning||=status.includes('Losing grip');
      if(status==='Lost an edge'||status==='Hit an obstacle')result.reason=status;
      if(previous&&p.mode!==previous.mode)result.modes.push(p.mode);
      if(p.mode==='fallen'||p.mode==='recovering'){
        positionAtFall??=p;
        result.maxFall=Math.max(result.maxFall,p.fall);
        result.maxCameraError=Math.max(result.maxCameraError,camera.positionError);
        result.clipped+=framing.flat().some(value=>Math.abs(value)>1)?1:0;
        if(previous)result.maxStep=Math.max(result.maxStep,
          Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z));
      }
      if(p.mode==='ski'&&previous?.mode==='recovering'){
        result.recoveryDistance=Math.hypot(p.x-positionAtFall.x,p.z-positionAtFall.z);
        result.recoverySeconds=p.time-positionAtFall.time;
        result.speed=p.skiSpeed;
        finish();
      }
      previous=p;
    }
    window.addEventListener('ski-frame',scan);
    hud.querySelector('#action').click();
  });
  return result;
}
"""


def verify_zoom(page):
    start = page.evaluate("""() => {
      window.testMap = map;
      window.testCanvas = map.getCanvas();
      window.skiAreaCenter = map.getCenter();
      return map.getZoom();
    }""")
    page.mouse.move(640, 350)
    page.mouse.wheel(0, 240)
    page.wait_for_function("map.getZoom() < 21 && map.getZoom() > 17")
    page.mouse.wheel(0, 245)
    page.mouse.wheel(0, 240)
    page.locator("html[data-ski-browsing]").wait_for()
    assert 14.5 < page.evaluate("map.getZoom()") < 15.3
    assert page.evaluate("map.getCenter().distanceTo(skiAreaCenter)") < 170
    page.get_by_role("button", name="Full resort").click()
    page.wait_for_function("map.getZoom() < 13.1 && !map.isMoving()")
    page.mouse.move(640, 350)
    page.mouse.wheel(0, -240)
    page.wait_for_function("map.getZoom() > 15 && map.getZoom() < 19")
    page.mouse.wheel(0, -245)
    page.mouse.wheel(0, -240)
    page.locator("html[data-ski-exploring]").wait_for(state="detached")
    assert abs(page.evaluate("map.getZoom()") - start) < 0.1
    assert page.evaluate("testMap === map && testCanvas === map.getCanvas()")
    assert page.locator("canvas.mapboxgl-canvas").count() == 1
    assert page.locator("iframe").count() == 0
    print("Nearby zoom, optional full resort, and shared Mapbox canvas verified", flush=True)


def drop_in(page, trail):
    page.keyboard.press("m")
    page.locator("#q").fill(trail)
    page.locator("#results button").filter(has_text=trail).first.click()
    page.get_by_role("button", name="Ski this trail").click()
    page.locator("html[data-ski-exploring]").wait_for(state="detached")
    page.locator("#action:visible").wait_for()


def main():
    with sync_playwright() as playwright:
        args = ["--use-angle=metal", "--ignore-gpu-blocklist"] if os.uname().sysname == "Darwin" else ["--enable-webgl"]
        browser = playwright.chromium.launch(headless=True, args=args)
        scenarios = [
            {"name": "Shirley Bowl", "lap": True},
            {"name": "Bailey's", "difficulty": "easy", "gentle": True},
            {"name": "Headwall Face", "difficulty": "advanced"},
            {"name": "Main Chute", "difficulty": "expert"},
            {"name": "Scott Chute", "difficulty": "expert"},
        ]
        failures = []
        for scenario in scenarios:
            if len(sys.argv) > 1 and scenario["name"] not in sys.argv[1:]:
                continue
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            page.set_default_timeout(40000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            try:
                page.goto("http://127.0.0.1:8080/?play=1&inspect=1")
                page.locator("#action:visible").wait_for()
                if scenario.get("lap"):
                    verify_zoom(page)
                    page.keyboard.press("m")
                    page.locator("#fsTrailList").get_by_role("button", name="Shirley Bowl", exact=False).click()
                    page.get_by_role("button", name="Ski this trail").click()
                    page.locator("html[data-ski-exploring]").wait_for(state="detached")
                    page.locator("#action:visible").wait_for()
                else:
                    drop_in(page, scenario["name"])
                report = page.evaluate(RUN, scenario)
                print(json.dumps(report), flush=True)
                assert not errors, errors
                if scenario.get("lap"):
                    assert report["boarded"] and report["rode"] and report["unloaded"], "Lift ride"
                    lift = report["liftFrames"]
                    assert lift["clipped"] <= lift["count"] * .015, "Lift framing"
                    assert lift["transitionPitch"] < 5, "Lift transition pitch"
                    assert lift["transitionYaw"] < 10, "Lift transition yaw"
                    assert lift["transitionDistance"] < 3, "Lift transition displacement"
                    pickup = report["pickupFrames"]
                    assert pickup["count"] > 10 and pickup["seatClipped"] == 0, "Chair in pickup frame"
                    assert pickup["maxBlockedSeconds"] < .16, "Clear view of rider through pickup"
                    ski_off = report["skiOff"]
                    assert ski_off["count"] > 20 and ski_off["clipped"] == 0, "Framing through ski-off"
                    assert ski_off["speedAtHandoff"] > 2.8 and ski_off["distanceFromRun"] < 1.25, "Moving handoff onto Shirley Bowl"
                    assert ski_off["yawDegrees"] < 8 and ski_off["pitchDegrees"] < 5, "Continuous ski-off orientation"
                    assert ski_off["frameMetres"] < 1.5, "Continuous ski-off camera position"
                elif not scenario.get("gentle"):
                    assert report["maxSlopeDeg"] > 25, "Steep terrain coverage"
                assert report["falls"] == 0, "Controlled descent"
                assert report["linkedEdgeChanges"] >= 3, "Linked turns"
                assert report["terrainSamples"] >= report["groundedFrames"] * .97, "Elevation coverage"
                assert report["skiGapP95Cm"] < 8, "Ski contact"
                assert report["skiGapMaxCm"] < 15, "Maximum ski gap"
                assert report["clippedFrames"] == 0, "Chase framing"
                assert report["cameraOffsetP95M"] < .20, "Chase position"
                assert report["maxCameraOffsetM"] < .35, "Chase position jump"
                assert report["maxYawPer60HzDeg"] < 3 and report["maxPitchPer60HzDeg"] < 3, "Chase rotation"
                if scenario["name"] == "Scott Chute":
                    drop_in(page, scenario["name"])
                    recovery = page.evaluate(RECOVERY)
                    print("Scott Chute wipeout", json.dumps(recovery), flush=True)
                    assert recovery["modes"] == ["fallen", "recovering", "ski"], "Fall and get-up sequence"
                    assert recovery["warning"] and recovery["reason"] == "Lost an edge", "Grip warning"
                    assert recovery["maxFall"] > .95 and recovery["clipped"] == 0, "Fall pose in frame"
                    assert 1 < recovery["recoverySeconds"] < 5 and recovery["speed"] < 1, "Quick return to skiing"
                    assert recovery["recoveryDistance"] < 30 and recovery["maxStep"] < 2, "Continuous slide and recovery"
                    assert recovery["maxCameraError"] < .35 and not errors, "Stable camera and runtime"
            except Exception as error:
                failures.append(f"{scenario['name']}: {error}")
            finally:
                page.close()
        browser.close()
        assert not failures, "\n".join(failures)


if __name__ == "__main__":
    main()
