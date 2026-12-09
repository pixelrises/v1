// GLSL ES 3.00 sources. One forward-lit scene shader (hemisphere ambient, moon,
// shadow-mapped flashlight, 8 point lights, procedural material detail, fog), plus sky, post, dust.
const NOISE = `
float hash13(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x), mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x), mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

const SWAY = `
vec4 worldPos(int mat, vec3 pos, float w){
  vec4 p = uModel*vec4(pos,1.0);
  if(mat==3){ float ph=p.x*0.31+p.z*0.27;
    p.x += (sin(uTime*1.1+ph)*0.10 + sin(uTime*2.7+ph*2.3)*0.03)*w;
    p.z += cos(uTime*0.9+ph*1.3)*0.08*w; }
  return p;
}`;

export const SCENE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol;
uniform mat4 uViewProj, uModel; uniform float uTime;
out vec3 vW; out vec3 vN; out vec4 vC; out vec3 vL; flat out int vMat;
${SWAY}
void main(){
  int mat=int(aNrm.w*127.0+0.5);
  vec4 w=worldPos(mat,aPos,aCol.a);
  vW=w.xyz; vN=mat3(uModel)*aNrm.xyz; vC=aCol; vMat=mat; vL=aPos;
  gl_Position=uViewProj*w;
}`;

export const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol;
uniform mat4 uViewProj, uModel; uniform float uTime;
${SWAY}
void main(){ gl_Position=uViewProj*worldPos(int(aNrm.w*127.0+0.5),aPos,aCol.a); }`;
export const SHADOW_FS = `#version 300 es
precision mediump float; void main(){}`;

export const SCENE_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec3 vN; in vec4 vC; in vec3 vL; flat in int vMat;
uniform vec3 uCam; uniform float uTime;
uniform vec3 uFogCol; uniform float uFogDen;
uniform vec3 uAmbSky, uAmbGnd, uMoonDir, uMoonCol;
uniform vec4 uSpotPos; uniform vec3 uSpotDir, uSpotCol; uniform vec2 uSpotCone;
uniform mat4 uShadowMat; uniform sampler2DShadow uShadow; uniform float uShadowOn;
uniform vec4 uPL[8]; uniform vec3 uPLC[8]; uniform int uPLN;
uniform float uPower, uGamma, uDetail; uniform vec4 uTint; uniform float uLocalDetail;
out vec4 o;
${NOISE}
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=uCam-vW; float dist=length(V); V/=dist;
  vec3 alb=pow(vC.rgb,vec3(2.2))*uTint.rgb;
  vec3 P=mix(vW,vL,uLocalDetail);
  float emi=vC.a*4.0, spec=0.04, shin=12.0, wrap=0.0;
  float n1=uDetail>0.5? vnoise(P*3.1):0.5;
  int m=vMat;
  if(m==1){ float a=vnoise(P*0.55), b=uDetail>0.5?vnoise(P*6.0):0.5; alb*=0.62+0.55*a; alb*=0.8+0.4*b; alb=mix(alb,alb*vec3(0.75,0.9,0.7),smoothstep(0.55,0.8,a)); }
  else if(m==2){ float s=vnoise(vec3(P.x*7.0,P.y*0.9,P.z*7.0)); alb*=0.55+0.8*s; }
  else if(m==3){ alb*=0.7+0.6*n1; emi=0.0; wrap=0.45; }
  else if(m==4){ float bl=vnoise(P*0.8), st=vnoise(vec3(P.x*2.5,P.y*0.35,P.z*2.5)); alb*=0.72+0.3*bl+0.18*n1; alb*=mix(1.0,0.6,smoothstep(0.55,0.9,st)*0.8); spec=0.06; }
  else if(m==5){ alb*=0.85+0.25*vnoise(vec3(P.x*1.5,P.y*9.0,P.z*1.5)); spec=0.55; shin=48.0; }
  else if(m==6){ float r=vnoise(vec3(P.x*4.5,P.y*1.1,P.z*4.5))*0.5+vnoise(P*9.0)*0.28+n1*0.22; float rk=smoothstep(0.5,0.68,r); alb=mix(alb,vec3(0.1,0.045,0.02)*(0.6+0.8*n1),rk*0.78); spec=mix(0.4,0.03,rk); shin=30.0; }
  else if(m==7){ float sp=hash13(floor(P*22.0)); float cr=abs(vnoise(P*0.9)-0.5); alb*=0.75+0.35*sp; alb*=mix(0.35,1.0,smoothstep(0.0,0.035,cr)); spec=0.22; shin=24.0; }
  else if(m==8){ float v=vnoise(P*5.0); alb*=0.6+0.7*v; alb+=vec3(0.02,0.0,0.0)*smoothstep(0.6,0.9,vnoise(P*11.0)); spec=0.7; shin=60.0; }
  else if(m==9){ emi*=uPower; alb=mix(alb*0.5,alb,uPower); }
  else if(m==10){ vec3 wn=vec3(vnoise(vec3(vW.xz*1.6,uTime*0.5))-0.5,0.0,vnoise(vec3(vW.zx*1.9,uTime*0.4+7.0))-0.5); N=normalize(N+wn*0.35); spec=1.6; shin=90.0; }
  else if(m==11){ emi*=0.75+0.25*sin(uTime*2.2+vW.x); }
  else if(m==12){ float sl=0.75+0.25*sin(vW.y*220.0+uTime*9.0); float fl=0.9+0.1*sin(uTime*37.0+vW.x*3.0); emi*=uPower*sl*fl; alb*=0.15+0.85*uPower; spec=0.3; shin=50.0; }
  else if(m==13){ float g=vnoise(vec3(P.x*1.2,P.y*14.0,P.z*1.2)); alb*=0.65+0.6*g; }
  else if(m==14){ spec=1.2; shin=120.0; }
  else if(m==15){ alb*=0.75+0.4*vnoise(P*9.0); spec=0.35; shin=30.0; }
  else { alb*=0.86+0.26*n1; }
  emi+=uTint.a;

  vec3 lit=mix(uAmbGnd,uAmbSky,N.y*0.5+0.5);
  vec3 sp=vec3(0.0);
  float ml=max((dot(N,uMoonDir)+wrap)/(1.0+wrap),0.0);
  lit+=uMoonCol*ml;
  vec3 Hm=normalize(uMoonDir+V); sp+=uMoonCol*pow(max(dot(N,Hm),0.0),shin)*spec*0.6;
  // flashlight
  if(uSpotPos.w>0.001){
    vec3 L=uSpotPos.xyz-vW; float d=length(L); L/=d;
    float cd=dot(-L,uSpotDir);
    float cone=smoothstep(uSpotCone.y,uSpotCone.x,cd); cone=cone*cone*0.82+smoothstep(0.5,0.93,cd)*0.18;
    if(cone>0.0){
      float ring=0.9+0.1*smoothstep(0.0,0.5,abs(fract((1.0-cd)*38.0)-0.5));
      float att=uSpotPos.w*cone*ring/(1.0+0.05*d+0.011*d*d)*smoothstep(46.0,30.0,d);
      att=1.3*att/(1.0+0.95*att); // shoulder: close surfaces stop burning out, distant ones keep their reach
      float sh=1.0;
      if(uShadowOn>0.5){
        vec4 sc=uShadowMat*vec4(vW+N*0.03,1.0); vec3 pc=sc.xyz/sc.w;
        if(pc.x>0.0&&pc.x<1.0&&pc.y>0.0&&pc.y<1.0&&pc.z<1.0){
          float t=1.0/1024.0; sh=0.0;
          sh+=texture(uShadow,pc+vec3(-t,-t,0.0)); sh+=texture(uShadow,pc+vec3(t,-t,0.0));
          sh+=texture(uShadow,pc+vec3(-t,t,0.0)); sh+=texture(uShadow,pc+vec3(t,t,0.0)); sh*=0.25;
        }
      }
      float nl=max((dot(N,L)+wrap)/(1.0+wrap),0.0);
      lit+=uSpotCol*att*sh*nl;
      vec3 H=normalize(L+V); sp+=uSpotCol*att*sh*pow(max(dot(N,H),0.0),shin)*spec*0.4;
    }
    // faint spill so the hand-held light reads up close
    lit+=uSpotCol*uSpotPos.w*0.03/(1.0+0.6*d*d);
  }
  for(int i=0;i<8;i++){ if(i>=uPLN) break;
    vec3 L=uPL[i].xyz-vW; float d=length(L); float a=clamp(1.0-d/uPL[i].w,0.0,1.0); if(a<=0.0) continue; a*=a; L/=d;
    float nl=max((dot(N,L)+wrap)/(1.0+wrap),0.0);
    lit+=uPLC[i]*a*nl;
    vec3 H=normalize(L+V); sp+=uPLC[i]*a*pow(max(dot(N,H),0.0),shin)*spec;
  }
  vec3 col=alb*lit+sp+alb*emi+vec3(emi)*0.08;
  // fog (slowly drifting density) with flashlight in-scatter
  float den=uFogDen*(0.8+0.4*vnoise(vec3(vW.xz*0.035,uTime*0.04)));
  float f=1.0-exp(-pow(dist*den,1.5));
  vec3 fc=uFogCol+uSpotCol*uSpotPos.w*0.04*pow(max(dot(-V,uSpotDir),0.0),10.0);
  col=mix(col,fc,clamp(f,0.0,1.0));
  col=(col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);
  o=vec4(pow(clamp(col,0.0,1.0),vec3(uGamma)),1.0);
}`;

export const FS_VS = `#version 300 es
out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.0-1.0,1.0,1.0); }`;

export const SKY_FS = `#version 300 es
precision highp float; in vec2 vUv; uniform mat4 uInvVP; uniform vec3 uCam, uFogCol, uMoonDir; uniform float uTime, uGamma, uSkyVis; uniform vec4 uSpotPos; uniform vec3 uSpotDir, uSpotCol; out vec4 o;
${NOISE}
void main(){
  vec4 w=uInvVP*vec4(vUv*2.0-1.0,1.0,1.0); vec3 d=normalize(w.xyz/w.w-uCam);
  float up=max(d.y,0.0);
  vec3 zen=vec3(0.012,0.022,0.035);
  vec3 col=mix(uFogCol,zen,smoothstep(0.0,0.55,up));
  vec2 cuv=d.xz/(up+0.25);
  float cl=vnoise(vec3(cuv*1.3+uTime*0.006,1.0))*0.6+vnoise(vec3(cuv*3.1-uTime*0.009,4.0))*0.4;
  float md=max(dot(d,uMoonDir),0.0);
  float thin=smoothstep(0.62,0.35,cl);
  col+=vec3(0.75,0.85,1.0)*(pow(md,900.0)*2.5*thin+pow(md,40.0)*0.10+pow(md,6.0)*0.035);
  col+=vec3(0.05,0.065,0.08)*smoothstep(0.45,0.8,cl)*smoothstep(0.02,0.4,up)*(0.5+md);
  vec3 g=floor(d*220.0); float st=step(0.9975,hash13(g))*thin*smoothstep(0.12,0.4,up);
  col+=vec3(0.7,0.8,1.0)*st*(0.4+0.6*hash13(g+3.0));
  col=mix(uFogCol,col,uSkyVis);
  col+=uSpotCol*uSpotPos.w*0.04*pow(max(dot(d,uSpotDir),0.0),10.0)*smoothstep(0.5,0.0,d.y);
  col=(col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);
  o=vec4(pow(clamp(col,0.0,1.0),vec3(uGamma)),1.0);
}`;

export const POST_FS = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uScene; uniform vec2 uRes;
uniform float uTime, uInterf, uDamage, uFade, uGrain, uBloom, uHealth, uFlash;
out vec4 o;
${NOISE}
void main(){
  vec2 uv=vUv;
  float row=floor(uv.y*110.0);
  float band=step(1.0-uInterf*0.22, hash12(vec2(row,floor(uTime*20.0))));
  uv.x+=band*(hash12(vec2(row,uTime))-0.5)*0.09*uInterf;
  uv.x+=sin(uv.y*640.0+uTime*37.0)*0.0012*uInterf;
  uv.y+=step(0.997-uInterf*0.01,hash12(vec2(floor(uTime*9.0),3.0)))*0.04*uInterf;
  vec2 d=uv-0.5;
  float ca=0.0012+0.007*uInterf+0.005*uDamage;
  vec3 c=vec3(texture(uScene,uv+d*ca).r,texture(uScene,uv).g,texture(uScene,uv-d*ca).b);
  if(uBloom>0.0){ vec3 b=textureLod(uScene,uv,2.5).rgb*0.5+textureLod(uScene,uv,4.0).rgb*0.6+textureLod(uScene,uv,5.5).rgb*0.5;
    c+=max(b-0.22,0.0)*uBloom; }
  float lum=dot(c,vec3(0.3,0.59,0.11));
  // grade: cool shadows, warm highlights; desaturate when hurt
  c=mix(vec3(lum),c,mix(0.35,1.06,uHealth));
  c*=mix(vec3(0.92,1.0,1.08),vec3(1.06,1.0,0.92),smoothstep(0.05,0.6,lum));
  float g=hash12(uv*uRes+fract(uTime)*91.7)-0.5;
  c+=g*uGrain*(1.0+3.0*uInterf);
  c=mix(c,vec3(hash12(uv*uRes*0.5+uTime*13.0))*0.5,uInterf*uInterf*0.12);
  float r2=dot(d,d);
  c*=1.0-r2*1.15;
  c=mix(c,vec3(0.42,0.01,0.0)*(0.4+lum*2.0),clamp(uDamage,0.0,1.0)*smoothstep(0.05,0.45,r2)*0.9);
  c+=uFlash;
  o=vec4(c*uFade,1.0);
}`;

export const DUST_VS = `#version 300 es
precision highp float; layout(location=0) in vec4 aSeed;
uniform mat4 uViewProj; uniform vec3 uCam; uniform float uTime; uniform vec4 uSpotPos; uniform vec3 uSpotDir; uniform vec2 uSpotCone; uniform float uH;
out float vA;
void main(){
  vec3 box=vec3(14.0,7.0,14.0);
  vec3 p=aSeed.xyz*box+vec3(sin(uTime*0.21+aSeed.w*40.0)*0.6,-uTime*0.035*(0.5+aSeed.w),cos(uTime*0.17+aSeed.w*31.0)*0.6)+vec3(uTime*0.12,0.0,uTime*0.05);
  p=uCam+mod(p-uCam,box)-box*0.5;
  vec3 L=p-uSpotPos.xyz; float d=length(L); float cd=dot(L/d,uSpotDir);
  float a=smoothstep(uSpotCone.y,uSpotCone.x,cd)*uSpotPos.w/(1.0+0.05*d*d);
  vA=a*0.8+0.004;
  vec4 cp=uViewProj*vec4(p,1.0); gl_Position=cp; gl_PointSize=clamp(uH*(0.008+0.008*aSeed.w)/max(cp.w,0.3),1.0,4.0);
}`;
export const DUST_FS = `#version 300 es
precision mediump float; in float vA; uniform vec3 uSpotCol; out vec4 o;
void main(){ vec2 d=gl_PointCoord-0.5; float a=smoothstep(0.5,0.1,length(d))*vA; o=vec4(uSpotCol*a,1.0); }`;
