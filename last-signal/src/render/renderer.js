// Moteur de rendu WebGL2 : passes ombre (lampe), scène (FBO), particules, post-process.
import { M4, clamp } from '../core/math.js';
import { MAIN_VS, MAIN_FS, DEPTH_VS, DEPTH_FS, PART_VS, PART_FS, POST_VS, POST_FS } from './shaders.js';
import { STRIDE } from './builder.js';

function compile(gl, type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
  return s;
}
function program(gl, vs, fs) {
  const p = gl.createProgram(); gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const name = info.name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

export class GPUMesh {
  constructor(gl, data) {
    this.gl = gl; this.count = data.indices.length; this.tris = this.count / 3;
    this.center = data.center; this.radius = data.radius; this.min = data.min; this.max = data.max;
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
    this.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
    const S = STRIDE * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, S, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, S, 36);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, S, 40);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, S, 48);
    gl.bindVertexArray(null);
  }
}

export const QUALITY = { low: { scale: 0.55, shadow: false, particles: 80 }, medium: { scale: 0.75, shadow: true, particles: 160 }, high: { scale: 1.0, shadow: true, particles: 260 } };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 indisponible');
    this.main = program(gl, MAIN_VS, MAIN_FS); this.depth = program(gl, DEPTH_VS, DEPTH_FS); this.part = program(gl, PART_VS, PART_FS); this.post = program(gl, POST_VS, POST_FS);
    this.vp = M4.create(); this.view = M4.create(); this.proj = M4.create(); this.id = M4.create(); this.nm = new Float32Array(9); this.nmId = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    this.lvp = M4.create(); this.lview = M4.create(); this.lproj = M4.create(); this.shadowVP = M4.create(); this.tmpM = M4.create();
    this.planes = new Float32Array(24); this.quality = 'medium'; this.scale = 0.75; this.stats = { draws: 0, tris: 0, chunks: 0, frameMs: 0 };
    // texture atlas par défaut (1 px)
    this.atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    // ombre
    this.SH = 1024; this.shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.SH, this.SH);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // particules
    this.pBuf = gl.createBuffer(); this.pVao = gl.createVertexArray(); gl.bindVertexArray(this.pVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 1024 * 32, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 32, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null); this.emptyVao = gl.createVertexArray();
    this.fbo = null; this.w = 0; this.h = 0; this.setQuality('medium');
    this.lostCtx = false; canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lostCtx = true; });
  }
  setQuality(q) { this.quality = q; this.scale = this.scaleCap = QUALITY[q].scale; this.shadows = QUALITY[q].shadow; this.maxParticles = QUALITY[q].particles; if (this.cw) this.resize(this.cw, this.ch); }
  // Résolution dynamique : ajuste l'échelle de rendu interne (pas de 0,05) sans toucher à la taille du canevas.
  setScale(sc) { sc = Math.max(0.4, Math.min(this.scaleCap, sc)); if (Math.abs(sc - this.scale) < 0.01) return false; this.scale = sc; if (this.cw) this.resize(this.cw, this.ch); return true; }
  resize(cw, ch) {
    const gl = this.gl; this.cw = cw; this.ch = ch; this.canvas.width = cw; this.canvas.height = ch;
    let fw = cw * this.scale, fh = ch * this.scale; const cap = this.quality === 'high' ? 2.6e6 : 1.5e6; if (fw * fh > cap) { const k = Math.sqrt(cap / (fw * fh)); fw *= k; fh *= k; } // budget de pixels (écrans 2K/4K)
    const w = Math.max(64, Math.round(fw)), h = Math.max(64, Math.round(fh)); if (w === this.w && h === this.h && this.fbo) return;
    this.w = w; this.h = h;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo); gl.deleteTexture(this.colTex); gl.deleteRenderbuffer(this.depRb); }
    this.colTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.colTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.depRb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depRb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.colTex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depRb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  setAtlas(canvas) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  mesh(data) { return new GPUMesh(this.gl, data); }
  _frustum(vp) { // plans de Gribb-Hartmann (colonne-major)
    const p = this.planes, m = vp; let k = 0;
    const set = (a, b, c, d) => { const l = Math.hypot(a, b, c) || 1; p[k++] = a / l; p[k++] = b / l; p[k++] = c / l; p[k++] = d / l; };
    set(m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]); set(m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]);
    set(m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]); set(m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]);
    set(m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]); set(m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);
  }
  _vis(c, r) { const p = this.planes; for (let i = 0; i < 24; i += 4) if (p[i] * c[0] + p[i + 1] * c[1] + p[i + 2] * c[2] + p[i + 3] < -r) return false; return true; }
  _draw(prog, mesh, model, uni) {
    const gl = this.gl; gl.uniformMatrix4fv(prog.u.uModel, false, model || this.id);
    if (prog === this.main) { if (model) { M4.normal3(this.nm, model); gl.uniformMatrix3fv(prog.u.uNM, false, this.nm); } else gl.uniformMatrix3fv(prog.u.uNM, false, this.nmId); }
    gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0); this.stats.draws++; this.stats.tris += mesh.tris;
  }
  // scene : { cam, chunks, dyn, lights, flash, env, particles, post, time }
  render(s) {
    const gl = this.gl; if (this.lostCtx || !this.fbo) return; const t0 = performance.now();
    this.stats.draws = 0; this.stats.tris = 0; this.stats.chunks = 0;
    const cam = s.cam, asp = this.w / this.h;
    M4.perspective(this.proj, cam.fov, asp, 0.08, 220); M4.lookDir(this.view, cam.x, cam.y, cam.z, cam.fx, cam.fy, cam.fz); M4.mul(this.vp, this.proj, this.view);
    const F = s.flash, doShadow = this.shadows && F && F.on > 0.02;
    // --- passe d'ombre de la lampe
    if (doShadow) {
      M4.perspective(this.lproj, F.outerAngle * 2.15, 1, 0.3, F.range); M4.lookDir(this.lview, F.x, F.y, F.z, F.dx, F.dy, F.dz); M4.mul(this.lvp, this.lproj, this.lview);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo); gl.viewport(0, 0, this.SH, this.SH); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 4);
      gl.useProgram(this.depth.p); gl.uniformMatrix4fv(this.depth.u.uVP, false, this.lvp); this._frustum(this.lvp);
      for (const c of s.chunks) { if (!this._vis(c.center, c.radius)) continue; this._draw(this.depth, c.mesh, null); }
      for (const d of s.dyn) if (d.shadow !== false && this._vis([d.model[12], d.model[13], d.model[14]], d.radius || 3)) this._draw(this.depth, d.mesh, d.model);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.cullFace(gl.BACK);
      M4.mul(this.shadowVP, this.bias(), this.lvp);
    }
    // --- scène
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h);
    const e = s.env; gl.clearColor(e.fog[0], e.fog[1], e.fog[2], 1); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    const cullD = 2.3 / Math.max(e.fogDen, 0.005); // au-delà, le brouillard (≥ 99 %) masque tout : on n'envoie pas la géométrie
    const P = this.main, u = P.u; gl.useProgram(P.p);
    gl.uniformMatrix4fv(u.uVP, false, this.vp); gl.uniform3f(u.uCam, cam.x, cam.y, cam.z); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uExposure, e.exposure);
    gl.uniform3fv(u.uFogCol, e.fog); gl.uniform1f(u.uFogDen, e.fogDen); gl.uniform1f(u.uFogH, e.fogH);
    gl.uniform3fv(u.uAmbS, e.ambS); gl.uniform3fv(u.uAmbG, e.ambG); gl.uniform3fv(u.uAmbIn, e.ambIn); gl.uniform3fv(u.uMoonDir, e.moonDir); gl.uniform3fv(u.uMoonCol, e.moonCol);
    gl.uniform1f(u.uFlOn, F ? F.on : 0);
    if (F) { gl.uniform3f(u.uFlPos, F.x, F.y, F.z); gl.uniform3f(u.uFlDir, F.dx, F.dy, F.dz); gl.uniform3fv(u.uFlCol, F.col); gl.uniform3f(u.uFlCone, Math.cos(F.outerAngle), Math.cos(F.innerAngle), F.range); }
    gl.uniform1f(u.uShadowOn, doShadow ? 1 : 0); gl.uniformMatrix4fv(u.uShadowVP, false, this.shadowVP);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.uniform1i(u.uAtlas, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.uniform1i(u.uShadow, 1);
    const pl = this._pl || (this._pl = new Float32Array(32)), pc = this._pc || (this._pc = new Float32Array(24)); pl.fill(0); pc.fill(0);
    for (let i = 0; i < Math.min(8, s.lights.length); i++) { const l = s.lights[i]; pl[i * 4] = l.x; pl[i * 4 + 1] = l.y; pl[i * 4 + 2] = l.z; pl[i * 4 + 3] = l.rad; pc[i * 3] = l.r; pc[i * 3 + 1] = l.g; pc[i * 3 + 2] = l.b; }
    gl.uniform4fv(u.uPL, pl); gl.uniform3fv(u.uPC, pc);
    gl.uniform1f(u.uEmit, 0); gl.uniform3f(u.uTint, 1, 1, 1); gl.uniform1f(u.uWet, 0);
    // ciel
    if (s.sky) { gl.uniform1f(u.uSky, 1); gl.disable(gl.CULL_FACE); M4.trs(this.tmpM, cam.x, cam.y, cam.z, 0, 0, 0, 1, 1, 1); this._draw(P, s.sky, this.tmpM); gl.enable(gl.CULL_FACE); gl.uniform1f(u.uSky, 0); }
    this._frustum(this.vp);
    for (const c of s.chunks) {
      const dx = c.center[0] - cam.x, dz = c.center[2] - cam.z; if (Math.hypot(dx, dz) - c.radius > e.drawDist) continue;
      if (!this._vis(c.center, c.radius)) continue; if (Math.hypot(c.center[0] - cam.x, c.center[2] - cam.z) - c.radius > cullD) continue; this.stats.chunks++; this._draw(P, c.mesh, null);
    }
    for (const d of s.dyn) {
      if (d.radius && !this._vis([d.model[12], d.model[13], d.model[14]], d.radius)) continue;
      gl.uniform1f(u.uEmit, d.emit || 0); if (d.tint) gl.uniform3fv(u.uTint, d.tint); else gl.uniform3f(u.uTint, 1, 1, 1); if (d.cull === false) gl.disable(gl.CULL_FACE);
      this._draw(P, d.mesh, d.model); if (d.cull === false) gl.enable(gl.CULL_FACE);
    }
    gl.uniform1f(u.uEmit, 0); gl.uniform3f(u.uTint, 1, 1, 1);
    // particules additives
    if (s.particles && s.particles.count) {
      gl.useProgram(this.part.p); gl.uniformMatrix4fv(this.part.u.uVP, false, this.vp); gl.uniform1f(this.part.u.uPx, this.h / (2 * Math.tan(cam.fov / 2)));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.bindVertexArray(this.pVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.particles.data, 0, s.particles.count * 8); gl.drawArrays(gl.POINTS, 0, s.particles.count);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    // --- post
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cw, this.ch); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    const Q = this.post, q = Q.u, po = s.post; gl.useProgram(Q.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.colTex); gl.uniform1i(q.uScene, 0); gl.uniform2f(q.uRes, this.cw, this.ch); gl.uniform1f(q.uTime, s.time);
    gl.uniform1f(q.uVig, po.vig); gl.uniform1f(q.uGrain, po.grain); gl.uniform1f(q.uAberr, po.aberr); gl.uniform1f(q.uHurt, po.hurt); gl.uniform1f(q.uDmg, po.dmg); gl.uniform1f(q.uStatic, po.static); gl.uniform1f(q.uFade, po.fade); gl.uniform1f(q.uFear, po.fear); gl.uniform1f(q.uBright, po.bright);
    gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.stats.frameMs = performance.now() - t0;
  }
  bias() { if (!this._bias) { this._bias = new Float32Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.5, 1]); } return this._bias; }
}
export { clamp };
