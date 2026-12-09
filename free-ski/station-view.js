import {toLocal} from './geo.js';

// Open the near view along station lanes and the space the side camera passes through.
export function openStationViews(map,town,lifts){
  const source=map.getSource('town');
  if(!town||!source||!map.getLayer('bldg')||!map.getLayer('bldg-roof'))return;
  const stations=lifts.flatMap(lift=>[lift.boarding.mark,lift.unloading.mark]).map(({x,z,yaw})=>{
    return {x,z,sin:Math.sin(yaw),cos:Math.cos(yaw)};
  });
  const features=town.features.map(feature=>{
    if(feature.properties.k!=='b')return feature;
    const {type,coordinates}=feature.geometry;
    const footprints=type==='Polygon'?[coordinates[0]]:type==='MultiPolygon'?coordinates.map(p=>p[0]):[];
    const hits=footprints.some(ring=>{
      const points=ring.map(([lng,lat])=>toLocal({lng,lat}));
      const [referenceX,referenceZ]=points[0];
      return stations.some(({x,z,sin,cos})=>{
        if(Math.hypot(referenceX-x,referenceZ-z)>180)return false;
        let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
        for(const [px,pz] of points){
          const dx=px-x,dz=pz-z;
          const across=dx*cos-dz*sin,along=dx*sin+dz*cos;
          left=Math.min(left,across);right=Math.max(right,across);
          back=Math.min(back,along);front=Math.max(front,along);
        }
        return right>-2.3&&left<16&&front>-13&&back<24;
      });
    });
    return hits?{...feature,properties:{...feature.properties,loadingClearance:true}}:feature;
  });
  source.setData({...town,features});
  const marked=['boolean',['get','loadingClearance'],false];
  const cutawayStart=17.1,cutawayEnd=19;
  const layers=map.getStyle().layers;
  for(const [id,stationId] of [['bldg','boarding-walls'],['bldg-roof','boarding-roofs']]){
    const layer=layers.find(candidate=>candidate.id===id);
    map.setFilter(id,['all',layer.filter,['!',marked]]);
    map.addLayer({...layer,id:stationId,maxzoom:cutawayEnd,filter:['all',layer.filter,marked],
      paint:{...layer.paint,'fill-extrusion-opacity':['interpolate',['linear'],['zoom'],
        cutawayStart,layer.paint['fill-extrusion-opacity']??1,cutawayEnd,0]}
    },id);
  }
  // A draped footprint follows the snow on steep sites. Even a very short extrusion
  // can become a retaining wall when Mapbox keeps the top of a sloping building flat.
  map.addLayer({
    id:'boarding-footprints',type:'fill',source:'town',slot:'middle',minzoom:cutawayStart,
    filter:['all',['==',['get','k'],'b'],marked],
    paint:{'fill-color':'#9bb4b5','fill-opacity':['interpolate',['linear'],['zoom'],cutawayStart,0,cutawayEnd,.19]}
  },'bldg');
}
