/* Connect the playable skier to the original map and its trail cards. */
const freeSkiGame=(()=>{
  const play=new URLSearchParams(location.search).get('play')==='1';
  if(play)document.documentElement.dataset.skiGame='';
  let map,game,marker,browsing=false,fillTrailChoices;
  const nextBrowse=new Set();
  const lat0=39.175,lon0=-120.252,latMetres=111319.49;
  const lonMetres=latMetres*Math.cos(lat0*Math.PI/180);
  const coordinate=(x,z)=>[lon0+x/lonMetres,lat0-z/latMetres];
  const previewLayers=['fs-winter-far','fs-winter-near'];
  const allowEffects=()=>!play||browsing;
  const panelWidth=()=>play&&innerWidth>760&&!document.getElementById('app').classList.contains('collapsed')?272:0;

  function setExploring(on,skier){
    document.documentElement.toggleAttribute('data-ski-exploring',on);
    if(on)marker.setLngLat(coordinate(skier.x,skier.z)).addTo(map);
    else marker.remove();
  }

  function showMarker(zoom){
    const visible=zoom<18;
    marker.getElement().hidden=!visible;
    if(visible)marker.getElement().style.opacity=String(Math.min(1,(18-zoom)/1.4));
  }

  function setBrowsing(on){
    browsing=on;
    document.documentElement.toggleAttribute('data-ski-browsing',on);
    if(on){
      fillTrailChoices?.(game?.nearbyTrails()??[]);
      map.dragPan.enable();
      map.dragRotate.enable();
      for(const resume of nextBrowse)resume();
      nextBrowse.clear();
    }else{
      map.dragPan.disable();
      map.dragRotate.disable();
    }
    map.triggerRepaint();
  }

  return {
    play,get browsing(){return browsing;},allowEffects,panelWidth,
    setLight(name){game?.setLight(name);},
    setTrailChoices(draw){
      if(!play)return;
      fillTrailChoices=draw;
      document.getElementById('fsTrails').hidden=false;
    },
    clearPreview(){game?.preview(null);},
    whenBrowsing(){
      if(allowEffects())return Promise.resolve();
      return new Promise(resolve=>nextBrowse.add(resolve));
    },
    get terrain(){
      return {
        type:'raster-dem',
        tiles:[new URL('../assets/dem/',location.href).href+'{z}/{x}/{y}.png'],
        tileSize:512,encoding:'terrarium',minzoom:10,maxzoom:14,
        bounds:[...coordinate(-8000,8000),...coordinate(8000,-8000)],
        attribution:'Terrain © Mapzen and USGS contributors'
      };
    },
    stageSnow(map){
      if(!play)return;
      // Use the game’s winter imagery while the original snow layers bake.
      for(const [index,[name,radius]] of [['far',28000],['near',4800]].entries()){
        const id=previewLayers[index];
        map.addSource(id,{
          type:'image',url:`../assets/winter-${name}.jpg`,
          coordinates:[coordinate(-radius,-radius),coordinate(radius,-radius),coordinate(radius,radius),coordinate(-radius,radius)]
        });
        map.addLayer({id,type:'raster',source:id,slot:'bottom',paint:{'raster-fade-duration':0,'raster-emissive-strength':1}});
      }
    },
    previewSnow(show){
      for(const id of previewLayers){
        if(map?.getLayer(id))map.setLayoutProperty(id,'visibility',show?'visible':'none');
      }
    },
    finishSnow(){
      for(const id of previewLayers){
        if(!map?.getLayer(id))continue;
        map.removeLayer(id);
        map.removeSource(id);
      }
    },
    async ready(instance){
      map=instance;
      document.getElementById('freeSkiZoomIn').onclick=()=>play?game?.zoomBy(-.2):map.zoomIn({duration:260});
      document.getElementById('freeSkiZoomOut').onclick=()=>play?game?.zoomBy(.2):map.zoomOut({duration:260});
      if(!play)return;
      const sceneryControls=document.querySelectorAll('[data-fx="forest"], [data-fx="rocks"]');
      for(const control of sceneryControls){
        control.closest('label').querySelector('small').textContent='Shared with the ski view';
        control.addEventListener('change',()=>game?.showScenery(control.dataset.fx,control.checked));
      }
      const mapOverlays={
        'run-areas':['fill-opacity'],'run-glow':['line-opacity'],'run-case':['line-opacity'],
        'run-line':['line-opacity'],'run-stripe':['line-opacity'],'run-arrows':['icon-opacity'],
        'run-hit':[],'run-names':['text-opacity'],'lift-shadow':['line-opacity'],
        'lift-line':['line-opacity'],'lift-ends':['circle-opacity','circle-stroke-opacity'],
        'lift-hit':[],'lift-names':['text-opacity']
      };
      for(const [layer,properties] of Object.entries(mapOverlays)){
        const {minzoom=0}=map.getLayer(layer);
        map.setLayerZoomRange(layer,minzoom,19.5);
        for(const property of properties){
          const opacity=map.getPaintProperty(layer,property)??1;
          map.setPaintProperty(layer,property,['interpolate',['linear'],['zoom'],17.5,opacity,19.5,0]);
        }
      }
      const element=document.createElement('button');
      element.className='fs-player';element.type='button';element.hidden=true;
      element.title='Return to your skier';
      element.setAttribute('aria-label','Return to your skier');
      element.onclick=()=>game?.returnToSkier();
      marker=new mapboxgl.Marker({element,anchor:'center'});
      document.getElementById('fsReturn').onclick=()=>game?.returnToSkier();
      document.getElementById('fsChooseTrail').onclick=()=>{
        const app=document.getElementById('app');
        const mobile=innerWidth<=760;
        if(mobile?!app.classList.contains('mopen'):app.classList.contains('collapsed'))toggleSide();
        if(!mobile)document.getElementById('q').focus();
      };
      const {mountGame}=await import('../game.js');
      await mountGame({
        map,setExploring,setBrowsing,showMarker,town:data.town,
        nearbyView(skier,bearing){
          const left=panelWidth();
          document.querySelectorAll('#areas button.on').forEach(button=>button.classList.remove('on'));
          const scale=Math.min(1,(innerWidth-left)/850,innerHeight/620);
          const lead=90;
          return {
            center:coordinate(skier.x+Math.sin(skier.yaw)*lead,skier.z+Math.cos(skier.yaw)*lead),
            zoom:14.95+Math.log2(scale),pitch:55,bearing,padding:{top:0,bottom:0,right:0,left}
          };
        },
        stopBrowsing(){
          stopOrbit();
          window.stopMapSkierFollow?.();
          map.stop();
          clearSel();
        },
        connect(controls){
          game=controls;
          for(const control of sceneryControls)game.showScenery(control.dataset.fx,control.checked);
          document.documentElement.dataset.skiReady='';
        }
      });
    },
    selection(source,feature){
      if(!play||feature.geometry.type!=='LineString')return;
      if(matchMedia('(max-width:760px)').matches&&document.getElementById('app').classList.contains('mopen'))toggleSide();
      const info=document.getElementById('infoBody'),items=document.createElement('div');
      items.className='fs-actions';
      const points=feature.geometry.coordinates;
      const payload={kind:source==='lifts'?'lift':'run',name:feature.properties.name||'',ends:[points[0],points.at(-1)]};
      const destinations=source==='lifts'?[['base','Visit lift base'],['summit','Drop at summit']]:[['run','Ski this trail'],['guide','Guide from here']];
      const travelStatus=document.createElement('p');
      const available=payload.kind==='run'?game?.preview(payload):true;
      for(const [destination,label] of destinations){
        const button=document.createElement('button');button.type='button';button.textContent=label;
        button.disabled=!available;
        button.onclick=()=>{
          if(!game?.travel(destination,payload))travelStatus.textContent='This trail or lift is unavailable in Free Ski.';
        };
        items.append(button);
      }
      if(!available)travelStatus.textContent='Select a playable trail to start skiing.';
      travelStatus.setAttribute('role','status');travelStatus.className='fs-travel-status';
      info.append(items,travelStatus);
      if(available)items.querySelector('button')?.focus({preventScroll:true});
    }
  };
})();
