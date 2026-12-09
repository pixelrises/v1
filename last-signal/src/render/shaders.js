// Shaders GLSL ES 3.00 : forward lighting (lune, lampe torche avec ombres, 8 lumières ponctuelles), brouillard, post-process.
export const MAIN_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol;
layout(location=3) in float aMat; layout(location=4) in vec2 aUV; layout(location=5) in float aExp;
uniform mat4 uVP; uniform mat4 uModel; uniform mat3 uNM; uniform float uSky;
out vec3 vW; out vec3 vN; out vec3 vC; out float vM; out vec2 vUV; out float vE;
void main(){
  vec4 w = uModel*vec4(aPos,1.0); vW=w.xyz; vN=normalize(uNM*aNrm); vC=aCol; vM=aMat; vUV=aUV; vE=aExp;
  gl_Position = uVP*w; if(uSky>0.5) gl_Position.z = gl_Position.w*0.99995;
}`;

export const MAIN_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec3 vN; in vec3 vC; in float vM; in vec2 vUV; in float vE;
out vec4 oCol;
uniform vec3 uCam; uniform float uTime; uniform float uExposure;
uniform vec3 uFogCol; uniform float uFogDen; uniform float uFogH;
uniform vec3 uAmbS; uniform vec3 uAmbG; uniform vec3 uAmbIn; uniform vec3 uMoonDir; uniform vec3 uMoonCol;
uniform vec3 uFlPos; uniform vec3 uFlDir; uniform vec3 uFlCol; uniform vec3 uFlCone; uniform float uFlOn;
uniform mat4 uShadowVP; uniform sampler2DShadow uShadow; uniform float uShadowOn;
uniform vec4 uPL[8]; uniform vec3 uPC[8];
uniform sampler2D uAtlas; uniform float uEmit; uniform vec3 uTint; uniform float uSky; uniform float uWet;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 skyCol(vec3 d){
  float h = clamp(d.y,0.0,1.0);
  vec3 col = mix(uFogCol*1.15, vec3(0.012,0.022,0.05), pow(h,0.55));
  vec2 su = vec2(atan(d.z,d.x), asin(clamp(d.y,-1.0,1.0)))*vec2(90.0,90.0);
  float st = h21(floor(su)); float tw = 0.6+0.4*sin(uTime*2.0+st*40.0);
  vec2 sf=fract(su)-0.5; col += vec3(0.8,0.85,1.0)*step(0.9965,st)*tw*smoothstep(0.05,0.35,h)*smoothstep(0.45,0.05,length(sf));
  float md = dot(d,uMoonDir);
  col += vec3(0.75,0.82,1.0)*smoothstep(0.9990,0.9994,md)*2.2 + vec3(0.12,0.17,0.3)*pow(max(md,0.0),60.0);
  float cl = vn(vec2(atan(d.z,d.x)*3.0+uTime*0.01, d.y*9.0))*vn(vec2(atan(d.z,d.x)*7.0, d.y*20.0+uTime*0.02));
  col += vec3(0.02,0.03,0.05)*smoothstep(0.25,0.6,cl)*smoothstep(0.02,0.2,h)*(1.0-md*0.3);
  return col;
}
void main(){
  int m = int(vM+0.5);
  if(uSky>0.5){ vec3 d=normalize(vW-uCam); oCol=vec4(1.0-exp(-skyCol(d)*1.4*uExposure),1.0); return; }
  vec3 N = normalize(vN); vec3 V = uCam - vW; float dist = length(V); V/=dist;
  vec3 col = vC*uTint; float spec=0.0, shin=16.0; vec3 emis=vec3(0.0);
  vec3 ab = abs(N); vec2 pp = ab.y>0.65 ? vW.xz : (ab.x>ab.z ? vec2(vW.z,vW.y) : vec2(vW.x,vW.y));
  float n1 = vn(pp*2.3), n2 = vn(pp*9.0+3.7);
  if(m==0){ col*=0.72+0.5*n1*n2*1.6; col*=0.92+0.16*vn(pp*30.0); spec=0.04; }
  else if(m==1){ float l=vn(pp*5.0); col*=0.55+0.9*n1; col=mix(col,col*vec3(1.5,1.2,0.8),step(0.72,n2)*0.5); col*=0.85+0.3*l; col*=0.8+0.4*vn(pp*17.0); float steep=1.0-smoothstep(0.55,0.85,ab.y); col=mix(col,vec3(dot(col,vec3(0.33)))*vec3(0.9,0.95,1.05)*0.85,steep*0.6); spec=0.02; }
  else if(m==2){ float nd=0.5*vn(vec2(atan(vW.z,vW.x)*11.0+vW.y*3.0, vW.y*9.0))+0.5*vn(pp*13.0); float cl=vn(pp*2.2+vW.y*0.6); col*=(0.5+0.75*nd)*(0.75+0.5*cl); col+=vec3(0.012,0.02,0.008)*smoothstep(0.65,0.95,nd); spec=0.04; }
  else if(m==3){ float s=vn(vec2(vW.x*7.0+vW.z*7.0, vW.y*0.7)); col*=0.55+0.9*s*vn(vec2(vW.x*20.0+vW.z*20.0,vW.y*1.5)); spec=0.03; }
  else if(m==4){ float s=vn(vec2(pp.x*40.0,pp.y*2.0)); col*=0.7+0.5*s; float rust=smoothstep(0.55,0.8,vn(pp*1.7+9.0)); col=mix(col,col*vec3(1.6,0.8,0.5),rust*0.6); spec=0.6*(1.0-rust*0.7); shin=36.0; }
  else if(m==5){ emis=col*1.7; col*=0.0; }
  else if(m==6){ float vein=smoothstep(0.66,0.72,vn(pp*34.0+1.7)); col*=(0.38+0.4*n2)*(1.0-0.3*vein); col=mix(col,col*vec3(1.2,0.75,0.75),vein*0.4); spec=0.18; shin=14.0; }
  else if(m==7){ float pl=floor(pp.x*3.0); col*=0.7+0.5*h21(vec2(pl,2.0))*vn(vec2(pp.x*3.0*1.0,pp.y*14.0)); spec=0.05; }
  else if(m==8){ col*=0.7+0.7*n2; float cr=smoothstep(0.03,0.0,abs(vn(pp*0.8)-0.5)); col*=1.0-cr*0.7; spec=0.12; shin=20.0; }
  else if(m==10){ col*=0.9; spec=1.0; shin=70.0; }
  else if(m==11){ vec4 t=texture(uAtlas,vUV); vec3 g=max(col-vec3(1.0),vec3(0.0)); col=min(col,vec3(1.0)); emis=t.rgb*t.a*g*1.6; col=mix(col*0.1,t.rgb*col,t.a); spec=0.1; }
  else if(m==12){ float b=pow(max(sin(uTime*2.4),0.0),8.0); emis=col*(0.25+2.6*b); col*=0.1; }
  else if(m==13){ float sc=0.88+0.12*sin(vW.y*220.0+uTime*3.0); emis=col*(1.5*sc)*(0.92+0.08*sin(uTime*11.0)); col*=0.05; }
  else if(m==14){ float fl=0.85+0.15*sin(uTime*97.0)*step(0.985,h21(vec2(floor(uTime*8.0),floor(vW.x*0.3)))); emis=col*1.8*fl; col*=0.1; }
  else if(m==15){ col*=0.8+0.4*vn(pp*60.0); spec=0.0; }
  else if(m==16){ float gr=vn(vec2(pp.x*5.0, pp.y*0.6)); col*=0.82+0.22*vn(pp*40.0)-0.25*smoothstep(0.55,0.9,gr)*(1.0-clamp(vW.y*0.5,0.0,1.0)); spec=0.32; shin=30.0; }
  if(uWet>0.5){ col*=0.7; spec=max(spec,0.5); shin=40.0; }
  vec3 lin = pow(col, vec3(2.2));
  float ex = vE;
  vec3 diff = mix(uAmbG,uAmbS,N.y*0.5+0.5)*ex + uAmbIn*(1.0-ex);
  diff += uMoonCol*max(dot(N,uMoonDir),0.0)*ex;
  float sp = 0.0;
  // lampe torche (cône + ombres)
  if(uFlOn>0.001){
    vec3 L = uFlPos - vW; float d = length(L); L/=d;
    float cd = dot(-L,uFlDir); float spot = smoothstep(uFlCone.x,uFlCone.y,cd);
    float att = pow(clamp(1.0-d/uFlCone.z,0.0,1.0),1.6)/(1.0+0.06*d*d);
    float ndl = max(dot(N,L),0.0);
    float sh = 1.0;
    if(uShadowOn>0.5){
      vec4 sc = uShadowVP*vec4(vW+N*0.04,1.0); vec3 p = sc.xyz/sc.w*0.5+0.5;
      if(p.x>0.0&&p.x<1.0&&p.y>0.0&&p.y<1.0&&p.z<1.0){
        float b=0.0015; vec2 o=vec2(1.0/1024.0);
        sh = (texture(uShadow,vec3(p.xy,p.z-b))+texture(uShadow,vec3(p.xy+vec2(o.x,0),p.z-b))+texture(uShadow,vec3(p.xy-vec2(o.x,0),p.z-b))+texture(uShadow,vec3(p.xy+vec2(0,o.y),p.z-b))+texture(uShadow,vec3(p.xy-vec2(0,o.y),p.z-b)))*0.2;
      }
    }
    float k = spot*att*uFlOn*sh;
    diff += uFlCol*ndl*k*11.0;
    vec3 Hh = normalize(L+V); sp += pow(max(dot(N,Hh),0.0),shin)*k*3.0;
    // halo dans le brouillard
    float fogA = 1.0-exp(-pow(dist*uFogDen,2.0)); emis += uFlCol*spot*att*uFlOn*0.035*fogA;
  }
  for(int i=0;i<8;i++){
    float r = uPL[i].w; if(r<=0.0) continue;
    vec3 L = uPL[i].xyz - vW; float d = length(L); if(d>r) continue; L/=d;
    float att = pow(1.0-d/r,2.0); float ndl = max(dot(N,L)*0.8+0.2*(1.0-ex)*0.0,0.0)+0.08*att;
    diff += uPC[i]*ndl*att; vec3 Hh=normalize(L+V); sp += pow(max(dot(N,Hh),0.0),shin)*att*max(uPC[i].r,max(uPC[i].g,uPC[i].b))*0.5;
  }
  vec3 c = lin*diff + vec3(sp*spec) + emis;
  c += lin*uEmit*0.9 + vec3(0.9,0.85,0.6)*uEmit*0.06;
  float fd = uFogDen*(1.0+uFogH*exp(-max(vW.y,0.0)*0.12));
  float f = 1.0-exp(-pow(dist*fd,2.0));
  c = mix(c,uFogCol,clamp(f,0.0,1.0));
  c = 1.0-exp(-c*1.35*uExposure);
  oCol = vec4(c,1.0);
}`;

export const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; uniform mat4 uModel;
void main(){ gl_Position = uVP*uModel*vec4(aPos,1.0); }`;
export const DEPTH_FS = `#version 300 es
precision lowp float; out vec4 o; void main(){ o=vec4(1.0); }`;

export const PART_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in float aSize; layout(location=2) in vec4 aCol;
uniform mat4 uVP; uniform float uPx; out vec4 vCol;
void main(){ vec4 p=uVP*vec4(aPos,1.0); gl_Position=p; gl_PointSize=clamp(aSize*uPx/max(p.w,0.1),1.0,180.0); vCol=aCol; }`;
export const PART_FS = `#version 300 es
precision mediump float; in vec4 vCol; out vec4 o;
void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d)*2.0; float a=pow(max(1.0-r*r,0.0),2.0); o=vec4(vCol.rgb*a*vCol.a,a*vCol.a*0.0); }`;

export const POST_VS = `#version 300 es
out vec2 vUV; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUV=p; gl_Position=vec4(p*2.0-1.0,0.0,1.0); }`;
export const POST_FS = `#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uScene; uniform vec2 uRes; uniform float uTime;
uniform float uVig; uniform float uGrain; uniform float uAberr; uniform float uHurt; uniform float uDmg; uniform float uStatic; uniform float uFade; uniform float uFear; uniform float uBright;
float h(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p+19.19); return fract(p.x*p.y); }
void main(){
  vec2 uv=vUV; vec2 c=uv-0.5;
  uv += c*sin(uTime*7.0+length(c)*9.0)*0.004*uFear;
  uv.x += (h(vec2(floor(uv.y*90.0),floor(uTime*20.0)))-0.5)*0.02*uStatic*step(0.82,h(vec2(floor(uv.y*40.0),floor(uTime*12.0))));
  float ab = uAberr*(0.0015+0.006*dot(c,c)*4.0);
  vec3 col = vec3(texture(uScene,uv+c*ab).r, texture(uScene,uv).g, texture(uScene,uv-c*ab).b);
  float l = dot(col,vec3(0.299,0.587,0.114)); col = mix(col, vec3(l)*vec3(1.0,0.92,0.9), uHurt*0.75);
  float vg = smoothstep(0.85,0.2,length(c*vec2(uRes.x/uRes.y,1.0)*1.05)); col *= mix(1.0,vg,uVig);
  col += vec3(0.45,0.0,0.02)*uDmg*(1.0-vg*0.6);
  float g = h(uv*uRes+fract(uTime)*100.0)-0.5; col += g*uGrain;
  col += (h(uv*uRes*0.7+uTime)-0.5)*uStatic*0.35*(0.5+0.5*h(vec2(floor(uv.y*60.0),uTime)));
  col = pow(max(col*uBright,0.0), vec3(1.0/2.2)); col *= (1.0-uFade);
  o = vec4(col,1.0);
}`;
