export const mountainLight={
  day:{azimuth:158,altitude:26,sky:'#cadfff',sun:'#fff6ea',fill:.94,key:2.65,mapFill:.42,mapKey:.75},
  dawn:{azimuth:102,altitude:14,sky:'#b8c2ee',sun:'#ffd1a2',fill:.79,key:2.1,mapFill:.36,mapKey:.63},
  dusk:{azimuth:239,altitude:13,sky:'#acb5e4',sun:'#ffba8d',fill:.70,key:1.95,mapFill:.32,mapKey:.59},
  night:{azimuth:210,altitude:32,sky:'#849bc7',sun:'#b1c5ea',fill:.62,key:.65,mapFill:.26,mapKey:.20}
};

export function sunVector({azimuth,altitude}){
  const angle=azimuth*Math.PI/180,elevation=altitude*Math.PI/180;
  return [Math.sin(angle)*Math.cos(elevation),Math.sin(elevation),-Math.cos(angle)*Math.cos(elevation)];
}
