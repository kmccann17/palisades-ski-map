import * as T from './vendor/three.module.min.js';
import {clamp} from './world.js';
import {openStationViews} from './station-view.js';
import {latMetres,lonMetres,toLngLat,toLocal} from './geo.js';
import {mountainLight} from './mountain-light.js';
import {addSnowDetail} from './snow-detail.js';

export function createMapboxView(map,scene,chaseCamera,world,town){
  const sdk=window.mapboxgl,canvas=map.getCanvas();
  openStationViews(map,town,world.lifts);
  let renderer;
  const modelCamera=new T.PerspectiveCamera();
  const localToMercator=new T.Matrix4();
  const direction=new T.Vector3();
  let actualPose, frameObserver, beforeDraw, following=true;
  const ground=(x,z)=>map.queryTerrainElevation(toLngLat(x,z),{exaggerated:false});
  const snow=addSnowDetail(map,scene,mountainLight.day.azimuth,world);
  function setLight(name){
    const {azimuth,altitude,sky,sun,mapFill,mapKey}=mountainLight[name];
    snow.setLight(name,azimuth);
    map.setLights([
      {id:'ski-sky',type:'ambient',properties:{color:sky,intensity:mapFill}},
      {id:'ski-sun',type:'directional',properties:{color:sun,intensity:mapKey,
        direction:[azimuth,90-altitude],'cast-shadows':true,'shadow-intensity':name==='night'?.18:.52}}
    ]);
  }
  setLight('day');
  map.addLayer({
    id:'three-skiers',type:'custom',renderingMode:'3d',
    onAdd(_,gl){
      renderer=new T.WebGLRenderer({canvas:map.getCanvas(),context:gl});
      renderer.autoClear=false;
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=T.PCFSoftShadowMap;
      renderer.toneMapping=T.ACESFilmicToneMapping;
      renderer.toneMappingExposure=1.02;
    },
    render(gl,matrix){
      if(!actualPose&&following)return;
      const pose=following?actualPose:cameraPose();
      const {position,heading,pitch}=pose;
      const {x,y,z,lngLat}=position;
      const center=sdk.MercatorCoordinate.fromLngLat(lngLat);
      const east=1/(360*lonMetres);
      const south=1/(360*latMetres*Math.cos(lngLat[1]*Math.PI/180));
      const up=center.meterInMercatorCoordinateUnits();
      // Convert our east/up/south metre frame to Mercator east/south/up around the camera.
      localToMercator.set(east,0,0,center.x-east*x, 0,0,south,center.y-south*z, 0,up,0,0, 0,0,0,1);
      modelCamera.position.set(x,y,z);
      const bearing=heading*Math.PI/180, tilt=pitch*Math.PI/180;
      direction.set(Math.sin(bearing)*Math.sin(tilt),-Math.cos(tilt),-Math.cos(bearing)*Math.sin(tilt));
      modelCamera.lookAt(direction.add(modelCamera.position));
      modelCamera.updateMatrixWorld();
      modelCamera.projectionMatrix.fromArray(matrix).multiply(localToMercator).multiply(modelCamera.matrixWorld);
      modelCamera.projectionMatrixInverse.copy(modelCamera.projectionMatrix).invert();
      const exaggeration=map.getTerrain()?.exaggeration;
      beforeDraw?.(pose.position,following,Number.isFinite(exaggeration)?exaggeration:1);
      renderer.resetState();
      renderer.setViewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      renderer.shadowMap.enabled=following;
      renderer.render(scene,modelCamera);
      if(following)frameObserver?.(pose,point=>point.project(modelCamera));
    },
    onRemove(){renderer?.dispose();}
  });

  const routeSource='guided-run';
  function setRoute(run){
    const data={type:'FeatureCollection',features:run?[{
      type:'Feature',properties:{name:run.name},
      geometry:{type:'LineString',coordinates:run.points.map(([x,z])=>toLngLat(x,z))}
    }]:[]};
    const source=map.getSource(routeSource);
    if(source){source.setData(data);return;}
    if(!run)return;
    map.addSource(routeSource,{type:'geojson',data});
    const route={type:'line',source:routeSource,slot:'top',layout:{'line-cap':'round','line-join':'round'}};
    map.addLayer({...route,id:'guided-run-outline',paint:{'line-color':'#153c42','line-width':8,'line-opacity':.85}});
    map.addLayer({...route,id:'guided-run-line',paint:{
      'line-color':'#69f1dc','line-width':4.5,'line-emissive-strength':.75
    }});
  }

  const chasePadding=()=>({top:Math.round(canvas.clientHeight*.43),bottom:0,left:0,right:0});
  function resize(){
    map.resize();
    if(following)map.setPadding(chasePadding());
  }

  function chaseView(skier){
    const {x,y,z}=chaseCamera.position;
    const lngLat=toLngLat(x,z);
    chaseCamera.getWorldDirection(direction);
    const heading=Math.atan2(direction.x,-direction.z)*180/Math.PI;
    // Keep the optical axis pointed into the slope close to the skier. Otherwise
    // FreeCamera can recenter on a distant ridge and clip the skier at its near plane.
    const forward=Math.hypot(direction.x,direction.z);
    const clearance=Math.max(0,skier.y-(ground(skier.x,skier.z)??skier.y));
    const reach=Math.hypot(skier.x-x,skier.z-z)+2.4+skier.seat*(3+clearance*1.9);
    const targetHeight=ground(x+direction.x/forward*reach,z+direction.z/forward*reach);
    const aimHeight=targetHeight===null?skier.y-skier.air:targetHeight;
    const groundPitch=Math.atan2(reach,Math.max(.25,y-aimHeight+.42))*180/Math.PI;
    const chasePitch=Math.atan2(forward,-direction.y)*180/Math.PI;
    const skiPitch=Math.min(chasePitch,groundPitch);
    const pitch=clamp(skiPitch+(groundPitch-skiPitch)*skier.seat,1,85);
    // A fixed terrain anchor keeps Mapbox from recentering on a distant ridge at a steep roll.
    const center=toLngLat(x+direction.x/forward*reach,z+direction.z/forward*reach);
    const centerMercator=sdk.MercatorCoordinate.fromLngLat(center);
    const positionMercator=sdk.MercatorCoordinate.fromLngLat(lngLat);
    const horizontal=Math.hypot(centerMercator.x-positionMercator.x,centerMercator.y-positionMercator.y);
    const radians=pitch*Math.PI/180;
    const distance=horizontal/Math.sin(radians);
    const expectedY=aimHeight+distance*Math.cos(radians)/centerMercator.meterInMercatorCoordinateUnits();
    // GL JS uses a 512 px world tile and a vertical field of view with tan(fov / 2) = 1/3.
    const zoom=Math.log2(canvas.clientHeight*1.5/(512*distance));
    const padding=chasePadding();
    const frameBlend=Math.max(skier.seat,skier.boardingView,skier.exitView);
    if(frameBlend>0){
      // The terrain anchor can sit far below the chair. Offset the optical center to keep the rider in frame.
      const ahead=((skier.x-x)*direction.x+(skier.z-z)*direction.z)/forward;
      const rise=skier.y+.85-expectedY;
      const depth=ahead*Math.sin(radians)-rise*Math.cos(radians);
      const screenY=3*(rise*Math.sin(radians)+ahead*Math.cos(radians))/Math.max(1,depth);
      const offset=.43+(clamp(screenY+.22,-.82,.82)-.43)*frameBlend;
      padding.top=Math.max(0,Math.round(canvas.clientHeight*offset));
      padding.bottom=Math.max(0,Math.round(-canvas.clientHeight*offset));
    }
    return {view:{center,pitch,bearing:heading,zoom,padding},expectedY};
  }

  function update(skier){
    following=true;
    const {x,z}=chaseCamera.position;
    const {view,expectedY}=chaseView(skier);
    map.jumpTo(view);
    snow.update(skier);snow.zoom(view.zoom);
    actualPose=cameraPose({x,y:expectedY,z});
  }

  function cameraPose(expected){
    const actual=map.getFreeCameraOptions().position;
    const ll=actual.toLngLat(),[actualX,actualZ]=toLocal(ll);
    const y=actual.toAltitude();
    return {
      position:{x:actualX,y,z:actualZ,lngLat:[ll.lng,ll.lat]},
      heading:map.getBearing(),pitch:map.getPitch(),zoom:map.getZoom(),
      positionError:expected?Math.hypot(actualX-expected.x,y-expected.y,actualZ-expected.z):0
    };
  }

  function move(view){
    following=false;
    snow.zoom(view.zoom);
    map.jumpTo(view);
  }

  function view(){
    return {center:map.getCenter().toArray(),pitch:map.getPitch(),bearing:map.getBearing(),
      zoom:map.getZoom(),padding:map.getPadding()};
  }

  return {
    resize,update,ground,move,view,setRoute,setLight,bearing:()=>map.getBearing(),
    chaseView:skier=>chaseView(skier).view,
    terrainReady(skier){return map.isSourceLoaded('dem')&&ground(skier.x,skier.z)!==null;},
    setFrameObserver(observer){frameObserver=observer;},
    beforeDraw(callback){beforeDraw=callback;}
  };
}
