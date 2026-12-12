// A compact, asymmetrical mound. The lip is downhill (+Y) of the centre.
// Both the height and its derivative taper to zero at the snow surface.
export function bumpPoint(radius,angle){
  const r=radius,s=Math.sin(angle),c=Math.cos(angle);
  const profile=(1-r*r)**2;
  return [r*c*(1-.12*r*s),r*s+.24*profile,profile*(1+.09*r*c)];
}

export function bumpGeometry(T){
  const g=new T.BufferGeometry(),pos=[],idx=[];
  const steps=14,rings=7;
  function sample(r,theta){
    const [x,y,h]=bumpPoint(r,theta);
    pos.push(x,y,h);
  }
  sample(0,0);
  for(let j=1;j<=rings;j++)for(let i=0;i<steps;i++){
    sample(j/rings,i*2*Math.PI/steps);
    const a=1+(j-1)*steps+i,b=1+(j-1)*steps+(i+1)%steps;
    if(j===1)idx.push(0,a,b);
    else idx.push(a-steps,a,b,b,b-steps,a-steps);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Adjacent rows share the turn rhythm, with alternating banks and gentle
// changes in pitch. Individual centres never jitter a whole lane sideways.
export function bumpRow(u,v,phase){
  return [u+1.15*Math.sin(v*.16+phase)+.47*Math.sin(v*.32+u*.14),
          v+.74*Math.sin(u*.28+phase)+.46*Math.sin(v*.24+phase)];
}

// Offset each spine and shear the top. Both rock and snow use this transform
// so the cap stays attached even on a tilted spire.
export const fractureVertex=`
  vec2 origin=instanceMatrix[3].xy;
  vec2 phase=mod(origin*.173,6.283185);
  float spine=sin(transformed.x*5.7+phase.x);
  float seam=sin(transformed.z*9.+phase.y+transformed.x*1.6);
  float rise=smoothstep(-.45,.83,transformed.z);
  transformed.x+=rise*.19*sin(phase.y);
  transformed.y*=1.+.19*spine+.09*seam;
  transformed.z+=rise*(.12*spine+.18*transformed.x*cos(phase.x));
`;

// Project strata in metres so bedding continues from one buttress to the next.
export const graniteFragment=`
  vec3 stoneP=vStone;
  float bedding=stoneP.z+.24*stoneP.x-.13*stoneP.y+.17*sin(stoneP.x*.91+stoneP.y);
  float split=stoneP.x*.61+stoneP.y*.77+.12*stoneP.z+.15*sin(bedding*2.1);
  float layers=sin(bedding*3.1)+.36*sin(bedding*12.7);
  float fissure=1.-smoothstep(.025,.115,abs(sin(split*1.9)));
  float nearDetail=1.-smoothstep(.12,1.6,length(fwidth(stoneP)));
  float mineral=sin(stoneP.x*19.+stoneP.z*8.)*sin(stoneP.y*13.-stoneP.z*17.);
  float dry=1.-smoothstep(.37,.77,diffuseColor.g);
  diffuseColor.rgb*=1.+dry*(.072*layers-.35*fissure+.085*mineral)*nearDetail;
  diffuseColor.rgb+=dry*vec3(.029,.018,.006)*smoothstep(.48,1.,sin(split*.62));
`;

// Modulate the existing mountain color instead of painting opaque white
// domes over terrain shadows. A flat shoulder contributes no contrast.
export function bumpMaterial(T,height,sun){
  return new T.ShaderMaterial({
    uniforms:{height,sunDir:{value:sun}},
    blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.SrcColorFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,depthWrite:false,
    vertexShader:`
      uniform float height;
      varying vec3 slopeN,faceN;
      varying float mound;
      void main(){
        mat3 basis=mat3(instanceMatrix);
        vec3 n=vec3(normal.xy*height,normal.z);
        n/=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
        faceN=normalize(basis*n);
        slopeN=normalize(basis[2]);
        mound=position.z;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position.xy,position.z*height,1.);
      }`,
    fragmentShader:`
      uniform vec3 sunDir;
      varying vec3 slopeN,faceN;
      varying float mound;
      void main(){
        vec3 L=normalize(sunDir),N=normalize(faceN);
        float slope=dot(slopeN,L),lit=dot(N,L);
        float contrast=.46*(lit-slope)+.22*(max(lit,0.)-max(slope,0.));
        float lip=smoothstep(.08,.94,mound);
        float edge=smoothstep(.04,.29,mound);
        vec3 shade=vec3(contrast)+mix(vec3(-.11,-.077,-.04),vec3(.052),lip);
        gl_FragColor=vec4(.5*(1.+shade*edge),1.);
      }`
  });
}
