// GLSL ES 3.00 shader sources.
export const MAX_LIGHTS = 12;

const COMMON_VS = /* glsl */`
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aColor;
layout(location=3) in vec2 aUV;
uniform mat4 uVP;
uniform mat4 uModel;
uniform float uTime;
uniform float uWind;
int matOf(){ return int(aColor.a * 255.0 + 0.5); }
vec3 windOffset(vec3 wp, int layer, vec2 uv){
  float w = 0.0;
  if (layer == 17 || layer == 18) w = (1.0 - uv.y) * 0.12;
  else if (layer == 19 || layer == 20) w = uv.y * 0.18;
  if (w == 0.0) return vec3(0.0);
  float ph = uTime * 1.3 + wp.x * 0.21 + wp.z * 0.17;
  float g = sin(ph) * 0.6 + sin(ph * 2.3 + 1.7) * 0.3 + sin(uTime * 0.35 + wp.x * 0.05) * 0.6;
  return vec3(g, sin(ph * 1.7) * 0.25, g * 0.6) * w * uWind;
}
`;

export const WORLD_VS = /* glsl */`#version 300 es
precision highp float;
${COMMON_VS}
out vec3 vWorld;
out vec3 vNormal;
out vec3 vColor;
flat out int vMat;
out vec2 vUV;
void main(){
  int mat = matOf();
  vec4 wp = uModel * vec4(aPos, 1.0);
  wp.xyz += windOffset(wp.xyz, mat & 63, aUV);
  vWorld = wp.xyz;
  vNormal = mat3(uModel) * aNormal.xyz;
  vColor = aColor.rgb;
  vMat = mat;
  vUV = aUV;
  gl_Position = uVP * wp;
}`;

export const WORLD_FS = /* glsl */`#version 300 es
precision highp float;
precision highp sampler2DArray;
precision highp sampler2DShadow;
#define MAX_LIGHTS ${MAX_LIGHTS}
in vec3 vWorld; in vec3 vNormal; in vec3 vColor; flat in int vMat; in vec2 vUV;
uniform sampler2DArray uTex;
uniform sampler2DShadow uMoonShadow; uniform mat4 uMoonVP; uniform vec3 uMoonDir; uniform vec3 uMoonColor; uniform float uMoonShadowOn;
uniform sampler2DShadow uFlashShadow; uniform mat4 uFlashVP; uniform vec3 uFlashPos; uniform vec3 uFlashDir;
uniform vec3 uFlashColor; uniform vec2 uFlashCone; uniform float uFlashRange; uniform float uFlashShadowOn;
uniform vec4 uLightPos[MAX_LIGHTS]; uniform vec4 uLightCol[MAX_LIGHTS]; uniform int uLightCount;
uniform vec3 uAmbSky; uniform vec3 uAmbGround; uniform vec3 uCamPos;
uniform vec3 uFogColor; uniform vec3 uFog; // density, ground fog amount, ground fog height
uniform float uAlphaTest; uniform vec3 uTint; uniform float uEmissive; uniform float uTime; uniform int uDetail;
out vec4 outColor;

vec4 tri(float layer, vec3 p, vec3 n, float sc){
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
  vec4 c = vec4(0.0);
  if (w.x > 0.02) c += texture(uTex, vec3(p.zy * sc, layer)) * w.x;
  if (w.y > 0.02) c += texture(uTex, vec3(p.xz * sc, layer)) * w.y;
  if (w.z > 0.02) c += texture(uTex, vec3(p.xy * sc, layer)) * w.z;
  return c;
}
vec4 triDetail(float layer, vec3 p, vec3 n, float sc){
  vec4 a = tri(layer, p, n, sc);
  if (uDetail == 0) return a;
  vec4 b = tri(layer, p, n, sc * 0.21);
  return vec4(a.rgb * (0.55 + b.rgb * 0.9), a.a);
}
vec3 toLin(vec3 c){ return c * c * (c * 0.3 + 0.7); }

float shadowPCF(sampler2DShadow sm, vec3 uvz, float texel){
  float s = 0.0;
  s += texture(sm, uvz + vec3(-texel, -texel, 0.0));
  s += texture(sm, uvz + vec3( texel, -texel, 0.0));
  s += texture(sm, uvz + vec3(-texel,  texel, 0.0));
  s += texture(sm, uvz + vec3( texel,  texel, 0.0));
  return s * 0.25;
}

void main(){
  int mat = vMat;
  int layer = mat & 63;
  bool uvMode = (mat & 64) != 0;
  bool emissive = (mat & 128) != 0;
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec4 alb;
  vec3 tint = vColor * uTint;
  if (layer == 63) {
    // Terrain splat: r = rock, g = moss, b = mud
    vec4 g = triDetail(0.0, vWorld, N, 0.35);
    vec4 r = tri(1.0, vWorld, N, 0.18);
    vec4 m = tri(13.0, vWorld, N, 0.3);
    vec4 w = tri(15.0, vWorld, N, 0.4);
    float rk = smoothstep(0.25, 0.75, vColor.r + (r.r - 0.5) * 0.4);
    alb = g;
    alb = mix(alb, m, vColor.g * smoothstep(0.3, 0.7, m.g + 0.2));
    alb = mix(alb, w, vColor.b);
    alb = mix(alb, r, rk);
    tint = vec3(1.0);
  } else if (uvMode || layer >= 16) {
    alb = texture(uTex, vec3(vUV, float(layer)));
    if (layer >= 17 && layer <= 22) { if (alb.a < 0.5) discard; alb.a = 0.15; }
  } else {
    float sc = layer == 2 ? 0.9 : (layer == 9 || layer == 10 ? 1.4 : 0.5);
    alb = triDetail(float(layer), vWorld, N, sc);
  }
  vec3 albedo = toLin(alb.rgb) * tint;
  if (emissive) {
    outColor = vec4(albedo * uEmissive * 6.0, 1.0);
    return;
  }
  float specMask = alb.a;
  float shin = mix(6.0, 80.0, specMask);
  float specK = specMask * 0.55;
  vec3 V = normalize(uCamPos - vWorld);
  bool foliage = layer >= 17 && layer <= 20 || layer == 11;

  vec3 light = mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5);

  // Moonlight
  float ndlM = dot(N, uMoonDir);
  if (foliage) ndlM = abs(ndlM) * 0.8 + 0.2;
  ndlM = max(ndlM, 0.0);
  if (ndlM > 0.0) {
    float sh = 1.0;
    if (uMoonShadowOn > 0.5) {
      vec4 sp = uMoonVP * vec4(vWorld + N * 0.08, 1.0);
      vec3 uvz = sp.xyz / sp.w * 0.5 + 0.5;
      if (uvz.x > 0.0 && uvz.x < 1.0 && uvz.y > 0.0 && uvz.y < 1.0 && uvz.z < 1.0)
        sh = shadowPCF(uMoonShadow, uvz - vec3(0.0, 0.0, 0.0015), 1.0 / 2048.0);
    }
    vec3 H = normalize(uMoonDir + V);
    light += uMoonColor * ndlM * sh * (1.0 + specK * pow(max(dot(N, H), 0.0), shin));
  }

  // Flashlight (spot + shadow + cookie)
  if (uFlashColor.r > 0.0) {
    vec3 L = uFlashPos - vWorld;
    float d = length(L); L /= d;
    float cosA = dot(-L, uFlashDir);
    if (cosA > uFlashCone.x && d < uFlashRange) {
      float spot = smoothstep(uFlashCone.x, uFlashCone.y, cosA);
      float ang = acos(clamp(cosA, -1.0, 1.0));
      // subtle reflector rings + hot centre (kept faint: strong rings read as a target on flat walls)
      float cookie = 0.95 + 0.05 * sin(ang * 70.0) * smoothstep(0.42, 0.12, ang) + 0.3 * smoothstep(0.08, 0.0, ang);
      float att = 1.0 / (1.0 + d * d * 0.06) * smoothstep(uFlashRange, uFlashRange * 0.45, d);
      float ndl = dot(N, L);
      if (foliage) ndl = abs(ndl) * 0.85 + 0.15;
      ndl = max(ndl, 0.0);
      float sh = 1.0;
      if (uFlashShadowOn > 0.5) {
        vec4 sp = uFlashVP * vec4(vWorld + N * 0.03, 1.0);
        vec3 uvz = sp.xyz / sp.w * 0.5 + 0.5;
        sh = shadowPCF(uFlashShadow, uvz - vec3(0.0, 0.0, 0.0008), 1.0 / 1024.0);
      }
      vec3 H = normalize(L + V);
      float sp2 = specK * 2.2 * pow(max(dot(N, H), 0.0), shin);
      light += uFlashColor * spot * cookie * att * sh * (ndl + sp2 * ndl);
    }
  }

  // Point lights
  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= uLightCount) break;
    vec3 L = uLightPos[i].xyz - vWorld;
    float r = uLightPos[i].w;
    float d2 = dot(L, L);
    if (d2 > r * r) continue;
    float d = sqrt(d2); L /= d;
    float f = 1.0 - d2 / (r * r); f *= f;
    float ndl = dot(N, L);
    if (foliage) ndl = abs(ndl);
    ndl = max(ndl, 0.0);
    vec3 H = normalize(L + V);
    light += uLightCol[i].rgb * f / (1.0 + d2 * 0.25) * (ndl + specK * pow(max(dot(N, H), 0.0), shin) * ndl);
  }

  vec3 col = albedo * light;

  // Fog: exponential distance fog + low ground fog
  float dist = length(uCamPos - vWorld);
  float fogF = 1.0 - exp(-uFog.x * dist);
  float gnd = exp(-max(vWorld.y - uFog.z, 0.0) * 0.35) * uFog.y;
  fogF = clamp(fogF + gnd * (1.0 - exp(-dist * 0.05)), 0.0, 1.0);
  col = mix(col, uFogColor, fogF);
  outColor = vec4(col, 1.0);
}`;

export const DEPTH_VS = /* glsl */`#version 300 es
precision highp float;
${COMMON_VS}
out vec2 vUV; flat out int vLayer;
void main(){
  int mat = matOf();
  vec4 wp = uModel * vec4(aPos, 1.0);
  wp.xyz += windOffset(wp.xyz, mat & 63, aUV);
  vUV = aUV; vLayer = mat & 63;
  gl_Position = uVP * wp;
}`;

export const DEPTH_FS = /* glsl */`#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 vUV; flat in int vLayer;
uniform sampler2DArray uTex;
uniform float uAlphaTest;
out vec4 o;
void main(){
  if (uAlphaTest > 0.5 && vLayer >= 17 && vLayer <= 22) {
    if (texture(uTex, vec3(vUV, float(vLayer))).a < 0.5) discard;
  }
  o = vec4(1.0);
}`;

export const FULLSCREEN_VS = /* glsl */`#version 300 es
precision highp float;
out vec2 vUV;
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUV = p;
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}`;

export const SKY_FS = /* glsl */`#version 300 es
precision highp float;
in vec2 vUV;
uniform mat4 uInvVP; uniform vec3 uMoonDir; uniform vec3 uFogColor; uniform float uTime; uniform float uSkyBright;
out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }
void main(){
  vec4 p = uInvVP * vec4(vUV * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(p.xyz / p.w);
  float y = dir.y;
  vec3 zen = vec3(0.004, 0.006, 0.012) * uSkyBright;
  vec3 hor = uFogColor * 1.15;
  vec3 col = mix(hor, zen, smoothstep(-0.02, 0.45, y));
  // stars
  if (y > 0.05) {
    vec2 sp = dir.xz / (y + 0.25) * 140.0;
    float s = h(floor(sp));
    float tw = 0.6 + 0.4 * sin(uTime * 2.0 + s * 50.0);
    col += vec3(0.6, 0.7, 0.9) * step(0.9975, s) * tw * smoothstep(0.05, 0.3, y) * 0.35;
  }
  // moon + halo
  float md = dot(dir, uMoonDir);
  col += vec3(0.75, 0.8, 0.9) * smoothstep(0.9993, 0.9996, md) * 1.6;
  col += vec3(0.12, 0.14, 0.18) * pow(max(md, 0.0), 60.0) * 0.6;
  // clouds
  if (y > 0.0) {
    vec2 cp = dir.xz / (y + 0.12) * 1.6 + vec2(uTime * 0.008, uTime * 0.003);
    float c = smoothstep(0.42, 0.85, fbm(cp));
    vec3 cc = vec3(0.025, 0.03, 0.04) * uSkyBright + vec3(0.1, 0.11, 0.13) * pow(max(md, 0.0), 8.0) * 0.4;
    col = mix(col, cc, c * smoothstep(0.0, 0.2, y) * 0.9);
  }
  col = mix(col, uFogColor, smoothstep(0.12, -0.05, y));
  o = vec4(col, 1.0);
}`;

export const BEAM_VS = /* glsl */`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uVP; uniform mat4 uModel;
out vec3 vLocal; out vec3 vWorld;
void main(){
  vLocal = aPos;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorld = wp.xyz;
  gl_Position = uVP * wp;
}`;

export const BEAM_FS = /* glsl */`#version 300 es
precision highp float;
in vec3 vLocal; in vec3 vWorld;
uniform vec3 uCamPos; uniform vec3 uColor; uniform float uIntensity; uniform float uTime;
out vec4 o;
void main(){
  // vLocal.y in [0,1] along beam; radial distance normalized in xz
  float t = clamp(vLocal.y, 0.0, 1.0);
  float r = length(vLocal.xz) / max(t, 0.001);
  float edge = 1.0 - smoothstep(0.35, 1.0, r);
  float fall = pow(1.0 - t, 2.2) * smoothstep(0.0, 0.05, t);
  float flick = 0.95 + 0.05 * sin(uTime * 13.0 + vWorld.x);
  float near = smoothstep(0.2, 1.5, length(uCamPos - vWorld));
  o = vec4(uColor * edge * fall * uIntensity * flick * near, 1.0);
}`;

export const GLOW_VS = /* glsl */`#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
uniform mat4 uVP; uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uCenter; uniform float uSize;
out vec2 vC;
void main(){
  vC = aCorner;
  vec3 wp = uCenter + (uCamRight * aCorner.x + uCamUp * aCorner.y) * uSize;
  gl_Position = uVP * vec4(wp, 1.0);
}`;

export const GLOW_FS = /* glsl */`#version 300 es
precision highp float;
in vec2 vC; uniform vec3 uColor; out vec4 o;
void main(){
  float d = length(vC);
  float g = exp(-d * d * 5.0) * 0.9 + exp(-d * 18.0) * 1.5;
  g *= 1.0 - smoothstep(0.85, 1.0, d);
  o = vec4(uColor * g, 1.0);
}`;

export const DUST_VS = /* glsl */`#version 300 es
precision highp float;
layout(location=0) in vec3 aSeed;
uniform mat4 uVP; uniform vec3 uCamPos; uniform float uTime; uniform float uBox;
uniform vec3 uFlashPos; uniform vec3 uFlashDir; uniform vec2 uFlashCone; uniform float uFlashOn; uniform float uPointScale;
out float vI;
void main(){
  vec3 p = aSeed * uBox;
  p += vec3(sin(uTime * 0.13 + aSeed.y * 40.0), sin(uTime * 0.09 + aSeed.z * 30.0) * 0.5 - uTime * 0.03, cos(uTime * 0.11 + aSeed.x * 50.0)) * 0.6;
  p = mod(p - uCamPos + uBox * 0.5, uBox) + uCamPos - uBox * 0.5;
  vec3 L = p - uFlashPos; float d = length(L);
  float c = dot(L / d, uFlashDir);
  float lit = smoothstep(uFlashCone.x, uFlashCone.y, c) * uFlashOn / (1.0 + d * d * 0.15);
  vI = lit;
  vec4 cp = uVP * vec4(p, 1.0);
  gl_Position = cp;
  gl_PointSize = clamp(uPointScale / cp.w, 1.0, 6.0);
}`;

export const DUST_FS = /* glsl */`#version 300 es
precision highp float;
in float vI; out vec4 o;
void main(){
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float a = 1.0 - smoothstep(0.3, 1.0, length(c));
  o = vec4(vec3(1.0, 0.94, 0.85) * vI * a * 0.9, 1.0);
}`;

export const BRIGHT_FS = /* glsl */`#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uSrc; uniform vec2 uTexel; out vec4 o;
void main(){
  vec3 c = vec3(0.0);
  c += texture(uSrc, vUV + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture(uSrc, vUV + uTexel * vec2( 1.0, -1.0)).rgb;
  c += texture(uSrc, vUV + uTexel * vec2(-1.0,  1.0)).rgb;
  c += texture(uSrc, vUV + uTexel * vec2( 1.0,  1.0)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(0.55, 1.6, l), 1.0);
}`;

export const BLUR_FS = /* glsl */`#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uSrc; uniform vec2 uDir; out vec4 o;
void main(){
  vec3 c = texture(uSrc, vUV).rgb * 0.227;
  c += texture(uSrc, vUV + uDir * 1.385).rgb * 0.316;
  c += texture(uSrc, vUV - uDir * 1.385).rgb * 0.316;
  c += texture(uSrc, vUV + uDir * 3.231).rgb * 0.070;
  c += texture(uSrc, vUV - uDir * 3.231).rgb * 0.070;
  o = vec4(c, 1.0);
}`;

export const POST_FS = /* glsl */`#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene; uniform sampler2D uBloom; uniform float uBloomOn;
uniform float uExposure; uniform float uTime; uniform float uFear; uniform float uDamage; uniform float uFade;
uniform float uGamma; uniform float uGrain; uniform float uHealth; uniform vec2 uRes; uniform float uStatic;
out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec2 uv = vUV;
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  float ca = 0.0006 + uFear * 0.004 + uDamage * 0.01;
  vec3 col;
  col.r = texture(uScene, uv + c * ca).r;
  col.g = texture(uScene, uv).g;
  col.b = texture(uScene, uv - c * ca).b;
  if (uBloomOn > 0.5) col += texture(uBloom, uv).rgb * 0.8;
  col *= uExposure;
  col = aces(col);
  // grade: cool shadows, slight warm highlights
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, col * vec3(0.92, 1.0, 1.08), (1.0 - l) * 0.35);
  float hp = clamp(uHealth, 0.0, 1.0);
  float sat = mix(1.0, 0.25, (1.0 - hp) * 0.8);
  col = mix(vec3(l), col, sat);
  col = pow(max(col, 0.0), vec3(1.0 / (2.2 * uGamma)));
  // vignette, fear pulse, damage
  float vig = smoothstep(0.85, 0.2, r2 * (1.6 + uFear * 1.2));
  col *= mix(0.55, 1.0, vig);
  float pulse = 0.5 + 0.5 * sin(uTime * 7.0);
  col = mix(col, vec3(0.25, 0.0, 0.0), smoothstep(0.15, 0.6, r2) * (uDamage * 0.85 + (1.0 - hp) * 0.35 * pulse));
  // signal interference
  if (uStatic > 0.0) {
    float line = step(0.5, fract(uv.y * uRes.y * 0.25 + uTime * 30.0)) * 0.05;
    float n = h(uv * uRes + uTime * 61.0);
    col = mix(col, vec3(n) * 0.6, uStatic * 0.5) - line * uStatic;
  }
  col += (h(uv * uRes + fract(uTime) * 100.0) - 0.5) * uGrain;
  col *= 1.0 - uFade;
  o = vec4(col, 1.0);
}`;
