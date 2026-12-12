function boxBlur(src,W,H,r){ // separable running-sum blur
  const tmp=new Float32Array(W*H), out=new Float32Array(W*H), n=2*r+1;
  for (let y=0;y<H;y++){ let s=0; const o=y*W;
    for (let x=-r;x<=r;x++) s+=src[o+Math.min(W-1,Math.max(0,x))];
    for (let x=0;x<W;x++){ tmp[o+x]=s/n; s+=src[o+Math.min(W-1,x+r+1)]-src[o+Math.max(0,x-r)]; } }
  for (let x=0;x<W;x++){ let s=0;
    for (let y=-r;y<=r;y++) s+=tmp[Math.min(H-1,Math.max(0,y))*W+x];
    for (let y=0;y<H;y++){ out[y*W+x]=s/n; s+=tmp[Math.min(H-1,y+r+1)*W+x]-tmp[Math.max(0,y-r)*W+x]; } }
  return out;
}

export function slopes({W,H,e,px}){
  const sl=new Float32Array(W*H), no=new Float32Array(W*H), ao=new Float32Array(W*H);
  const blur=boxBlur(e,W,H,Math.max(3,Math.round(70/px)));
  for (let y=0;y<H;y++) for (let x=0;x<W;x++){
    const k=y*W+x, xl=x>0?x-1:x, xr=x<W-1?x+1:x, yu=y>0?y-1:y, yd=y<H-1?y+1:y;
    const dE=(e[y*W+xr]-e[y*W+xl])/((xr-xl)*px), dN=-(e[yd*W+x]-e[yu*W+x])/((yd-yu)*px);
    const inv=1/Math.hypot(dE,dN,1), nx=-dE*inv, ny=-dN*inv, nz=inv, h=Math.hypot(nx,ny)||1;
    sl[k]=Math.acos(nz)*180/Math.PI; no[k]=(ny/h)*Math.min(1,h*4);
    ao[k]=Math.min(1.08,Math.max(0.5,1+(e[k]-blur[k])/40));
  }
  return {sl,no,ao:boxBlur(ao,W,H,2)};
}
export async function cast({W,H,e,px,march:steps,angle,altitude,name},pause){
  const az=angle[0]*Math.PI/180, al=angle[1]*Math.PI/180;
  const sv=[Math.sin(az)*Math.cos(al), Math.cos(az)*Math.cos(al), Math.sin(al)];
  const dx=Math.sin(az), dy=-Math.cos(az), rise=Math.tan(al)*px, norm=Math.sin(altitude), march=steps*(name==='day'?1:1.8);
  const lit=new Float32Array(W*H), every=15;
  for (let y=0;y<H;y++){
    for (let x=0;x<W;x++){
      const k=y*W+x, xl=x>0?x-1:x, xr=x<W-1?x+1:x, yu=y>0?y-1:y, yd=y<H-1?y+1:y;
      const dE=(e[y*W+xr]-e[y*W+xl])/((xr-xl)*px), dN=-(e[yd*W+x]-e[yu*W+x])/((yd-yu)*px);
      const inv=1/Math.hypot(dE,dN,1), nx=-dE*inv, ny=-dN*inv, nz=inv;
      const diff=Math.max(0,nx*sv[0]+ny*sv[1]+nz*sv[2]);
      let vis=1;
      if (diff>0){ // march toward the sun; penumbra widens with distance for soft edges
        const h0=e[k]+2;
        for (let s=1.5;s<march;s+=1.5){
          const sx=(x+dx*s+0.5)|0, sy=(y+dy*s+0.5)|0;
          if (sx<0||sy<0||sx>=W||sy>=H) break;
          const clear=h0+rise*s-e[sy*W+sx];
          if (clear>600) break;
          const c=clear/(3+s*px*0.03);
          if (c<vis){ vis=Math.max(0,c); if (vis<=0) break; }
        }
      }
      lit[k]=diff*vis/norm;
    }
    if(pause && (y&every)===every)await pause();
  }
  return boxBlur(lit,W,H,1);
}
