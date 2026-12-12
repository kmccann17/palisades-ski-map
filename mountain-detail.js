// Local Terrarium tiles have samples at integer pixel positions. Keep the
// native grid for placement and make a separate, cheaper shadow grid.
export function decodeTerrain(rgba){
  const native=new Float32Array(512*512), shadow=new Float32Array(256*256);
  for(let i=0;i<native.length;i++){
    const j=i*4;
    native[i]=rgba[j]*256+rgba[j+1]+rgba[j+2]/256-32768;
  }
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const j=y*1024+x*2;
    shadow[y*256+x]=(native[j]+native[j+1]+native[j+512]+native[j+513])*.25;
  }
  return {native,shadow};
}

export function nativeHeight(grid,tiles,z,tx,ty,u,v){
  const x=u*512,y=v*512,i=Math.floor(x),j=Math.floor(y),k=j*512+i;
  const a=grid[k],p=x-i,q=y-j;
  if(i<511&&j<511)
    return (a*(1-p)+grid[k+1]*p)*(1-q)+(grid[k+512]*(1-p)+grid[k+513]*p)*q;
  // Across tile boundaries interpolate with the neighbour's first row/column.
  const east=i===511?tiles.get(z+'/'+(tx+1)+'/'+ty):grid;
  const south=j===511?tiles.get(z+'/'+tx+'/'+(ty+1)):grid;
  const corner=i===511&&j===511?tiles.get(z+'/'+(tx+1)+'/'+(ty+1)):i===511?east:south;
  const b=east?.[j*512+((i+1)%512)]??a;
  const c=south?.[((j+1)%512)*512+i]??a;
  const d=corner?.[((j+1)%512)*512+((i+1)%512)]??(i===511?c:b);
  return (a*(1-p)+b*p)*(1-q)+(c*(1-p)+d*p)*q;
}

// Preserve the full patch footprint while concentrating triangles in the middle.
export function patchOffset(t){
  const x=2*t-1;
  return .25*x*(1+x*x);
}

// Wind-exposed stands become shorter, wider and more irregular towards treeline.
export function crownProfile(elevation,stand,variation){
  const t=Math.max(0,Math.min(1,(elevation-2350)/500));
  const exposure=t*t*(3-2*t)*(1-.45*stand);
  const sapling=variation<.16;
  return {
    height:(1-.38*exposure)*(sapling?.48+variation*1.9:1),
    width:(1+.29*exposure)*(sapling?.83:1),
    warmth:.86+.21*stand+.06*variation
  };
}
