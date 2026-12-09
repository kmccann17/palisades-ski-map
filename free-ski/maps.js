import {clamp} from './world.js';
export function trailMaps(world,p,radar,atlas) {
  const width=960, radius=4800,metres=radius*2/width;
  const map=document.createElement('canvas');map.width=map.height=width;
  const ctx=map.getContext('2d'),image=ctx.createImageData(width,width),bands=new Int16Array(width*width);
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
    const k=j*width+i,x=i*metres-radius,z=j*metres-radius,h=world.height(x,z);
    bands[k]=Math.floor(h/26);
    const contour=(i && bands[k-1]!==bands[k])||(j && bands[k-width]!==bands[k]);
    const relief=clamp((world.height(x-12,z-12)-world.height(x+12,z+12))*1.5,-38,38);
    const c=contour?-16:0;image.data.set([175+relief+c,198+relief+c,182+relief+c,255],4*k);
  }
  ctx.putImageData(image,0,0);
  const convert=n=>(n+radius)/metres;
  function line(points,color,w){ctx.beginPath();points.forEach(([x,z],i)=>i?ctx.lineTo(convert(x),convert(z)):ctx.moveTo(convert(x),convert(z)));ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();}
  for(const run of world.runs)line(run.points,'#f5f9eb',1.5);
  for(const lift of world.lifts){line(lift.points,'#365851',1.2);ctx.fillStyle='#375a54';ctx.fillRect(convert(lift.bottom[0])-1.6,convert(lift.bottom[1])-1.6,3.2,3.2);}
  function draw(canvas,center,span,selected,guide){
    const dpr=Math.min(window.devicePixelRatio||1,2),w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);
    const scale=w/span, sx=x=>(x-center.x)*scale+w/2,sz=z=>(z-center.z)*scale+h/2;
    c.fillStyle='#b6cbba';c.fillRect(0,0,w,h);c.drawImage(map,sx(-radius),sz(-radius),2*radius*scale,2*radius*scale);
    function path(points,color,width){
      c.strokeStyle=color;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.beginPath();
      points.forEach(([x,z],i)=>i?c.lineTo(sx(x),sz(z)):c.moveTo(sx(x),sz(z)));
      c.stroke();
    }
    function pin(x,z,stroke,fill){
      const bx=sx(x),bz=sz(z);
      c.strokeStyle=stroke;c.fillStyle=fill;c.lineWidth=2;
      if(canvas===radar&&(bx<6||bx>w-6||bz<6||bz>h-6)){
        const dx=bx-w/2,dz=bz-h/2,ratio=Math.min((w/2-9)/Math.max(.01,Math.abs(dx)),(h/2-9)/Math.max(.01,Math.abs(dz)));
        c.save();c.translate(w/2+dx*ratio,h/2+dz*ratio);c.rotate(Math.atan2(dz,dx));
        c.beginPath();c.moveTo(6,0);c.lineTo(-4,-4);c.lineTo(-4,4);c.closePath();c.fill();c.stroke();c.restore();
      }else{
        c.beginPath();c.arc(bx,bz,4,0,Math.PI*2);c.fill();c.stroke();
      }
    }
    if(selected){
      path(selected.points,'#cb4d25',3);
      pin(...selected.bottom,'#ad421e','#fff8d8');
    }
    if(guide){
      path(guide.run.points,'#153c42',6);
      path(guide.run.points,'#69f1dc',3);
      if(guide.target)pin(guide.target.x,guide.target.z,'#153c42','#d9fff4');
    }
    c.save();c.translate(sx(p.x),sz(p.z));c.rotate(-p.yaw+Math.PI);
    c.beginPath();c.moveTo(0,-8);c.lineTo(5.5,6);c.lineTo(0,3.5);c.lineTo(-5.5,6);c.closePath();c.lineWidth=2;c.strokeStyle='#183a37';c.fillStyle='#e1ff6a';c.fill();c.stroke();c.restore();
    c.fillStyle='#193c39';c.font='bold 10px monospace';c.fillText('N',w-15,13);
  }
  return {mini(guide){draw(radar,p,guide?520:1150,guide?null:p.nearest?.lift,guide);},full(selected,run){
    const span=Math.max(7300,7300*atlas.clientWidth/Math.max(1,atlas.clientHeight));draw(atlas,{x:0,z:0},span,selected,run?{run}:null);
  }};
}
