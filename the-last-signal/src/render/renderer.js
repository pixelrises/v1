// WebGL2 forward renderer: flashlight shadow pass -> scene (offscreen, scaled) -> post-process.
import { mat4 } from '../core/math.js';
import * as S from './shaders.js';

function compile(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const name = info.name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

export const QUALITY = {
  low: { scale: 0.6, shadows: false, shadowRes: 512, detail: 0, bloom: 0, dust: false, drawDist: 85, maxDpr: 1 },
  medium: { scale: 0.8, shadows: true, shadowRes: 1024, detail: 1, bloom: 0.55, dust: true, drawDist: 110, maxDpr: 1.25 },
  high: { scale: 1.0, shadows: true, shadowRes: 2048, detail: 1, bloom: 0.7, dust: true, drawDist: 135, maxDpr: 1.5 },
};

const IDENT = mat4.create();
const NO_TINT = [1, 1, 1, 0];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 indisponible');
    this.gl = gl;
    this.scene = compile(gl, S.SCENE_VS, S.SCENE_FS);
    this.shadow = compile(gl, S.SHADOW_VS, S.SHADOW_FS);
    this.sky = compile(gl, S.FS_VS, S.SKY_FS);
    this.post = compile(gl, S.FS_VS, S.POST_FS);
    this.dust = compile(gl, S.DUST_VS, S.DUST_FS);
    this.emptyVao = gl.createVertexArray();
    this.quality = QUALITY.medium; this.qualityName = 'medium';
    this.view = mat4.create(); this.proj = mat4.create(); this.vp = mat4.create(); this.invVp = mat4.create();
    this.lightView = mat4.create(); this.lightProj = mat4.create(); this.lightVp = mat4.create(); this.shadowMat = mat4.create();
    this.planes = new Float32Array(24);
    this.plPos = new Float32Array(32); this.plCol = new Float32Array(24);
    this.stats = { draws: 0, tris: 0 };
    this.fbo = null; this.shadowFbo = null;
    this._initDust();
    this.setQuality('medium');
  }

  setQuality(name) {
    this.qualityName = QUALITY[name] ? name : 'medium';
    this.quality = QUALITY[this.qualityName];
    this._initShadow(); this.w = 0; // force target rebuild
  }

  _initDust() {
    const gl = this.gl, n = 500, d = new Float32Array(n * 4);
    for (let i = 0; i < d.length; i++) d[i] = Math.random();
    this.dustVao = gl.createVertexArray(); gl.bindVertexArray(this.dustVao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.dustCount = n;
  }

  _initShadow() {
    const gl = this.gl, r = this.quality.shadowRes;
    if (this.shadowTex) { gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo); }
    this.shadowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, r, r, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize() {
    const gl = this.gl, c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr);
    const cw = Math.max(2, Math.floor(c.clientWidth * dpr)), ch = Math.max(2, Math.floor(c.clientHeight * dpr));
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const w = Math.max(2, Math.floor(cw * this.quality.scale)), h = Math.max(2, Math.floor(ch * this.quality.scale));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo); gl.deleteTexture(this.colorTex); gl.deleteRenderbuffer(this.depthRb); }
    this.colorTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.depthRb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depthRb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.colorTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depthRb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  createMesh(geo) {
    const gl = this.gl, pk = geo.pack ? geo.pack() : geo;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, pk.buffer, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 20, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    gl.bindVertexArray(null);
    return { vao, count: pk.count, center: pk.center, radius: pk.radius, min: pk.min, max: pk.max };
  }

  _frustum(m) {
    const p = this.planes;
    const set = (i, a, b, c, d) => { const l = Math.hypot(a, b, c); p[i * 4] = a / l; p[i * 4 + 1] = b / l; p[i * 4 + 2] = c / l; p[i * 4 + 3] = d / l; };
    set(0, m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]); set(1, m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]);
    set(2, m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]); set(3, m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]);
    set(4, m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]); set(5, m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);
  }
  _visible(c, r) {
    const p = this.planes;
    for (let i = 0; i < 6; i++) if (p[i * 4] * c[0] + p[i * 4 + 1] * c[1] + p[i * 4 + 2] * c[2] + p[i * 4 + 3] < -r) return false;
    return true;
  }

  // frame = { camera{pos,yaw,pitch,roll,fov}, statics[], dynamics[], lights[], spot{pos,dir,intensity,color}, env{...}, fx{...} }
  render(frame) {
    const gl = this.gl, q = this.quality, { camera, env, fx, spot } = frame;
    this.resize();
    const st = this.stats; st.draws = 0; st.tris = 0;
    const cam = camera.pos, time = frame.time;
    mat4.view(this.view, cam[0], cam[1], cam[2], camera.yaw, camera.pitch, camera.roll || 0);
    mat4.perspective(this.proj, camera.fov, this.w / this.h, 0.08, 300);
    mat4.multiply(this.vp, this.proj, this.view); mat4.invert(this.invVp, this.vp);
    const drawDist = env.drawDist ? Math.min(env.drawDist, q.drawDist) : q.drawDist;

    // visible static set
    this._frustum(this.vp);
    const vis = [];
    for (const m of frame.statics) {
      if (m.hidden || !m.count) continue;
      const dx = m.center[0] - cam[0], dy = m.center[1] - cam[1], dz = m.center[2] - cam[2], d = Math.hypot(dx, dy, dz);
      m._d = d;
      if (d - m.radius > drawDist) continue;
      if (this._visible(m.center, m.radius)) vis.push(m);
    }
    const dyn = frame.dynamics.filter((o) => o.visible !== false && o.mesh && o.mesh.count);

    // ---- shadow pass (flashlight) ----
    const shadowOn = q.shadows && spot.intensity > 0.01;
    const sd = spot.dir, sp = spot.pos;
    if (shadowOn) {
      mat4.lookAt(this.lightView, sp, [sp[0] + sd[0], sp[1] + sd[1], sp[2] + sd[2]], Math.abs(sd[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]);
      mat4.perspective(this.lightProj, 1.25, 1, 0.25, 48);
      mat4.multiply(this.lightVp, this.lightProj, this.lightView);
      const b = this.shadowMat; mat4.identity(b); mat4.translate(b, 0.5, 0.5, 0.5); mat4.scale(b, 0.5, 0.5, 0.5); mat4.multiply(b, b, this.lightVp);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo); gl.viewport(0, 0, q.shadowRes, q.shadowRes);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2.0, 4.0);
      const pr = this.shadow; gl.useProgram(pr.p); gl.uniformMatrix4fv(pr.u.uViewProj, false, this.lightVp); gl.uniform1f(pr.u.uTime, time);
      this._frustum(this.lightVp);
      gl.uniformMatrix4fv(pr.u.uModel, false, IDENT);
      for (const m of frame.statics) {
        if (m.hidden || !m.count || m.noShadow) continue;
        const d = Math.hypot(m.center[0] - sp[0], m.center[1] - sp[1], m.center[2] - sp[2]);
        if (d - m.radius > 46 || !this._visible(m.center, m.radius)) continue;
        gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count);
      }
      for (const o of dyn) { if (o.noShadow) continue; gl.uniformMatrix4fv(pr.u.uModel, false, o.matrix); gl.bindVertexArray(o.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, o.mesh.count); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      this._frustum(this.vp);
    }

    // ---- scene pass ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h);
    gl.depthMask(true); gl.clearColor(env.fogColor[0], env.fogColor[1], env.fogColor[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const gamma = 1 / (2.2 * (env.brightness || 1));
    // sky
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.emptyVao);
    let pr = this.sky; gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uInvVP, false, this.invVp); gl.uniform3fv(pr.u.uCam, cam); gl.uniform3fv(pr.u.uFogCol, env.fogColor);
    gl.uniform3fv(pr.u.uMoonDir, env.moonDir); gl.uniform1f(pr.u.uTime, time); gl.uniform1f(pr.u.uGamma, gamma); gl.uniform1f(pr.u.uSkyVis, env.skyVis);
    gl.uniform4f(pr.u.uSpotPos, spot.pos[0], spot.pos[1], spot.pos[2], spot.intensity); gl.uniform3fv(pr.u.uSpotDir, spot.dir); gl.uniform3fv(pr.u.uSpotCol, spot.color);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // geometry
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    pr = this.scene; gl.useProgram(pr.p); const u = pr.u;
    gl.uniformMatrix4fv(u.uViewProj, false, this.vp); gl.uniform3fv(u.uCam, cam); gl.uniform1f(u.uTime, time);
    gl.uniform3fv(u.uFogCol, env.fogColor); gl.uniform1f(u.uFogDen, env.fogDensity);
    gl.uniform3fv(u.uAmbSky, env.ambSky); gl.uniform3fv(u.uAmbGnd, env.ambGnd); gl.uniform3fv(u.uMoonDir, env.moonDir); gl.uniform3fv(u.uMoonCol, env.moonColor);
    gl.uniform4f(u.uSpotPos, sp[0], sp[1], sp[2], spot.intensity); gl.uniform3fv(u.uSpotDir, sd); gl.uniform3fv(u.uSpotCol, spot.color);
    gl.uniform2f(u.uSpotCone, Math.cos(spot.inner || 0.2), Math.cos(spot.outer || 0.46));
    gl.uniformMatrix4fv(u.uShadowMat, false, this.shadowMat); gl.uniform1f(u.uShadowOn, shadowOn ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(u.uShadow, 0);
    gl.uniform1f(u.uPower, env.power); gl.uniform1f(u.uGamma, gamma); gl.uniform1f(u.uDetail, q.detail);
    // nearest point lights
    const ls = frame.lights; for (const l of ls) { l._k = Math.hypot(l.pos[0] - cam[0], l.pos[1] - cam[1], l.pos[2] - cam[2]) - l.range * 0.8 - (l.priority || 0); }
    ls.sort((a, b) => a._k - b._k);
    const nl = Math.min(8, ls.length);
    for (let i = 0; i < nl; i++) { const l = ls[i]; this.plPos.set([l.pos[0], l.pos[1], l.pos[2], l.range], i * 4); this.plCol.set([l.color[0] * l.intensity, l.color[1] * l.intensity, l.color[2] * l.intensity], i * 3); }
    gl.uniform4fv(u.uPL, this.plPos); gl.uniform3fv(u.uPLC, this.plCol); gl.uniform1i(u.uPLN, nl);
    gl.uniformMatrix4fv(u.uModel, false, IDENT); gl.uniform4fv(u.uTint, NO_TINT); gl.uniform1f(u.uLocalDetail, 0);
    vis.sort((a, b) => a._d - b._d);
    for (const m of vis) { gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count); st.draws++; st.tris += m.count / 3; }
    gl.uniform1f(u.uLocalDetail, 1);
    for (const o of dyn) {
      gl.uniformMatrix4fv(u.uModel, false, o.matrix); gl.uniform4fv(u.uTint, o.tint || NO_TINT);
      gl.bindVertexArray(o.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, o.mesh.count); st.draws++; st.tris += o.mesh.count / 3;
    }
    // dust motes
    if (q.dust && env.dust > 0) {
      pr = this.dust; gl.useProgram(pr.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.uniformMatrix4fv(pr.u.uViewProj, false, this.vp); gl.uniform3fv(pr.u.uCam, cam); gl.uniform1f(pr.u.uTime, time);
      gl.uniform4f(pr.u.uSpotPos, sp[0], sp[1], sp[2], spot.intensity * env.dust); gl.uniform3fv(pr.u.uSpotDir, sd); gl.uniform3fv(pr.u.uSpotCol, spot.color);
      gl.uniform2f(pr.u.uSpotCone, Math.cos(spot.inner || 0.2), Math.cos(spot.outer || 0.46)); gl.uniform1f(pr.u.uH, this.h);
      gl.bindVertexArray(this.dustVao); gl.drawArrays(gl.POINTS, 0, this.dustCount);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }

    // ---- post ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    pr = this.post; gl.useProgram(pr.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
    if (q.bloom > 0) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, q.bloom > 0 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.uniform1i(pr.u.uScene, 0); gl.uniform2f(pr.u.uRes, this.w, this.h); gl.uniform1f(pr.u.uTime, time);
    gl.uniform1f(pr.u.uInterf, fx.interference); gl.uniform1f(pr.u.uDamage, fx.damage); gl.uniform1f(pr.u.uFade, fx.fade);
    gl.uniform1f(pr.u.uGrain, fx.grain); gl.uniform1f(pr.u.uBloom, q.bloom); gl.uniform1f(pr.u.uHealth, fx.health); gl.uniform1f(pr.u.uFlash, fx.flash || 0);
    gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}
