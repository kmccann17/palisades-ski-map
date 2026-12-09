const origin=[-120.252,39.175];
export const latMetres=111319.49;
export const lonMetres=latMetres*Math.cos(origin[1]*Math.PI/180);
export const toLngLat=(x,z)=>[origin[0]+x/lonMetres,origin[1]-z/latMetres];
export const toLocal=({lng,lat})=>[(lng-origin[0])*lonMetres,(origin[1]-lat)*latMetres];
