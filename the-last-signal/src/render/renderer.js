// WebGL2 forward renderer: shadowed moonlight + shadowed flashlight + point lights, fog, sky,
// volumetric beam, dust, glows and an HDR post chain (bloom, ACES, grading, grain).
import * as SH from './shaders.js';
import { mat4, frustumPlanes, aabbInFrustum, norm, cross, add, scale } from '../core/math.js';
import { TEX_SIZE } from './textures.js';
import { LAYER_COUNT } from './geometry.js';

export const QUALITY = {
  low: { scale: 0.7, moonShadow: 0, moonRes: 1024, flashRes: 512, bloom: false, detail: 0, drawDist: 70, dust: 0 },
  medium: { scale: 0.85, moonShadow: 1, moonRes: 1536, flashRes: 1024, bloom: true, detail: 0, drawDist: 95, dust: 300 },
  high: { scale: 1.0, moonShadow: 1, moonRes: 2048, flashRes: 1024, bloom: true, detail: 1, drawDist: 120, dust: 700 },
};

function compile(gl, type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    const numbered = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
    throw new Error(`Shader compile error: ${log}\n${numbered.slice(0, 4000)}`);
  }
  return s;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program link error: ' + gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const name = info.name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.floatRT = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.progs = {
      world: program(gl, SH.WORLD_VS, SH.WORLD_FS),
      depth: program(gl, SH.DEPTH_VS, SH.DEPTH_FS),
      sky: program(gl, SH.FULLSCREEN_VS, SH.SKY_FS),
      beam: program(gl, SH.BEAM_VS, SH.BEAM_FS),
      glow: program(gl, SH.GLOW_VS, SH.GLOW_FS),
      dust: program(gl, SH.DUST_VS, SH.DUST_FS),
      bright: program(gl, SH.FULLSCREEN_VS, SH.BRIGHT_FS),
      blur: program(gl, SH.FULLSCREEN_VS, SH.BLUR_FS),
      post: program(gl, SH.FULLSCREEN_VS, SH.POST_FS),
    };
    this.emptyVAO = gl.createVertexArray();
    this.staticChunks = [];
    this.stats = { draws: 0, tris: 0, chunks: 0 };
    this.setQuality('high');
    this._initGlow(); this._initBeam(); this._initDust();
    this.identity = mat4.create();
  }

  setQuality(name) {
    this.qualityName = QUALITY[name] ? name : 'high';
    this.q = QUALITY[this.qualityName];
    this._shadowRes = null; this._size = null;
  }

  uploadTextures(layers) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(TEX_SIZE) + 1, gl.RGBA8, TEX_SIZE, TEX_SIZE, LAYER_COUNT);
    layers.forEach((data, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, TEX_SIZE, TEX_SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, data));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    this.texArray = tex;
  }

  createMesh(geo) {
    const gl = this.gl;
    const packed = geo.pack ? geo.pack() : geo;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, packed.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 28, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 28, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 28, 20);
    const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, packed.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vbo, ibo, count: packed.count };
  }

  // chunks: [{ opaque: Geo|null, cutout: Geo|null, min, max }]
  // Level culling: the other layer is only drawn near a portal (stairwells) where both can be seen.
  setPortals(boxes, undergroundY) { this.portals = boxes; this.undergroundY = undergroundY; }
  _updateLayerCull(camPos) {
    if (!this.portals) { this.layerCull = null; return; }
    const layer = camPos[1] < this.undergroundY + 0.5 ? 1 : 0;
    let both = false;
    for (const b of this.portals) {
      const dx = Math.max(b.minX - camPos[0], 0, camPos[0] - b.maxX), dz = Math.max(b.minZ - camPos[2], 0, camPos[2] - b.maxZ);
      if (Math.hypot(dx, dz) < 12) { both = true; break; }
    }
    // interiors: windows only show nearby surroundings (fog hides the rest), so draw less of the world
    let indoorDist = Infinity;
    if (layer === 0) for (const r of this.interiors || []) if (camPos[0] > r.minX && camPos[0] < r.maxX && camPos[2] > r.minZ && camPos[2] < r.maxZ) indoorDist = Math.min(indoorDist, r.dist);
    this.layerCull = { layer, both, indoorDist };
  }
  setInteriors(rects) { this.interiors = rects; }
  setStaticChunks(chunks) {
    this.staticChunks = chunks.map((c) => ({
      min: c.min, max: c.max, layer: c.layer || 0,
      opaque: c.opaque && c.opaque.idx.length ? this.createMesh(c.opaque) : null,
      cutout: c.cutout && c.cutout.idx.length ? this.createMesh(c.cutout) : null,
      tris: ((c.opaque?.idx.length || 0) + (c.cutout?.idx.length || 0)) / 3,
    }));
  }

  _initGlow() {
    const gl = this.gl;
    this.glowVAO = gl.createVertexArray(); gl.bindVertexArray(this.glowVAO);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);
  }
  _initBeam() {
    // cone along +Y (local), apex at origin, radius = y (unit slope), 24 segments, open
    const gl = this.gl; const seg = 24; const pos = []; const idx = [];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6;
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pos.push(Math.cos(a) * t, t, Math.sin(a) * t); }
    }
    for (let j = 0; j < 6; j++) for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, b + 1, a, b + 1, a + 1);
    }
    this.beamVAO = gl.createVertexArray(); gl.bindVertexArray(this.beamVAO);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null); this.beamCount = idx.length;
  }
  _initDust() {
    const gl = this.gl; const n = 700; const d = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) d[i] = Math.random();
    this.dustVAO = gl.createVertexArray(); gl.bindVertexArray(this.dustVAO);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindVertexArray(null);
  }

  _makeTarget(w, h, float, depth) {
    const gl = this.gl;
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (depth) {
      const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, w, h };
  }
  _makeShadow(size) {
    const gl = this.gl;
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    // A color attachment is not required in WebGL2 for depth-only rendering.
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, size };
  }

  _ensureTargets() {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, Math.floor(this.canvas.clientWidth * dpr)), ch = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    const w = Math.max(1, Math.floor(cw * this.q.scale * this.renderScaleMul())), h = Math.max(1, Math.floor(ch * this.q.scale * this.renderScaleMul()));
    const key = `${w}x${h}`;
    if (this._size !== key) {
      this._size = key;
      this.sceneRT = this._makeTarget(w, h, this.floatRT, true);
      const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
      this.bloomA = this._makeTarget(bw, bh, this.floatRT, false);
      this.bloomB = this._makeTarget(bw, bh, this.floatRT, false);
    }
    const sk = `${this.q.moonRes}/${this.q.flashRes}`;
    if (this._shadowRes !== sk) {
      this._shadowRes = sk;
      this.moonSM = this._makeShadow(this.q.moonRes);
      this.flashSM = this._makeShadow(this.q.flashRes);
    }
  }
  renderScaleMul() { return this.userScale || 1; }

  _drawStatic(prog, planes, camPos, maxDist, cutoutPass) {
    const gl = this.gl;
    const lc = this.layerCull; // { layer, both } computed once per frame from the camera
    for (const c of this.staticChunks) {
      if (lc && !lc.both && c.layer !== lc.layer) continue;
      if (planes && !aabbInFrustum(planes, c.min, c.max)) continue;
      if (camPos) {
        const cx = Math.max(c.min[0], Math.min(camPos[0], c.max[0])), cz = Math.max(c.min[2], Math.min(camPos[2], c.max[2]));
        if (Math.hypot(cx - camPos[0], cz - camPos[2]) > maxDist) continue;
      }
      const m = cutoutPass ? c.cutout : c.opaque;
      if (!m) continue;
      gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      this.stats.draws++; this.stats.tris += m.count / 3; this.stats.chunks++;
    }
  }
  _drawDynamic(prog, list, cutoutPass, shadowPass, planes) {
    const gl = this.gl;
    for (const o of list) {
      if (!o.visible || !o.mesh) continue;
      if (!!o.cutout !== cutoutPass) continue;
      if (shadowPass && o.castShadow === false) continue;
      if (!shadowPass && o.viewmodel) continue;
      if (planes && o.bsphere) {
        const c = o.bsphere; let out = false;
        for (const p of planes) if (p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -c[3]) { out = true; break; }
        if (out) continue;
      }
      gl.uniformMatrix4fv(prog.u.uModel, false, o.model);
      if (!shadowPass) {
        gl.uniform3fv(prog.u.uTint, o.tint || [1, 1, 1]);
        gl.uniform1f(prog.u.uEmissive, o.emissive ?? 1);
      }
      gl.bindVertexArray(o.mesh.vao); gl.drawElements(gl.TRIANGLES, o.mesh.count, gl.UNSIGNED_INT, 0);
      this.stats.draws++; this.stats.tris += o.mesh.count / 3;
    }
  }

  _shadowPass(sm, vp, scene, opts) {
    const gl = this.gl; const prog = this.progs.depth;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sm.fb);
    gl.viewport(0, 0, sm.size, sm.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog.p);
    gl.uniformMatrix4fv(prog.u.uVP, false, vp);
    gl.uniform1f(prog.u.uTime, scene.time); gl.uniform1f(prog.u.uWind, scene.wind);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArray); gl.uniform1i(prog.u.uTex, 0);
    const planes = frustumPlanes(vp);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(opts.offset, opts.offset * 2);
    gl.uniformMatrix4fv(prog.u.uModel, false, this.identity);
    gl.uniform1f(prog.u.uAlphaTest, 0); gl.enable(gl.CULL_FACE);
    this._drawStatic(prog, planes, null, 0, false);
    this._drawDynamic(prog, scene.dynamic, false, true, planes);
    gl.uniformMatrix4fv(prog.u.uModel, false, this.identity);
    gl.uniform1f(prog.u.uAlphaTest, 1); gl.disable(gl.CULL_FACE);
    if (opts.cutouts) this._drawStatic(prog, planes, null, 0, true);
    this._drawDynamic(prog, scene.dynamic, true, true, planes);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  render(scene, cam) {
    const gl = this.gl; const q = this.q;
    this._ensureTargets();
    this.stats.draws = 0; this.stats.tris = 0; this.stats.chunks = 0;
    this._updateLayerCull(cam.pos);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

    // --- Moon shadow: ortho box around the camera, texel-snapped to avoid shimmering
    const moonVP = mat4.create();
    if (q.moonShadow) {
      const size = 70, texel = (size * 2) / q.moonRes;
      const md = scene.moonDir;
      const view = mat4.create();
      mat4.lookAt(view, [0, 0, 0], [-md[0], -md[1], -md[2]], [0, 1, 0]);
      const c = mat4.transformPoint(view, cam.pos);
      c[0] = Math.floor(c[0] / texel) * texel; c[1] = Math.floor(c[1] / texel) * texel;
      const proj = mat4.create(); mat4.ortho(proj, c[0] - size, c[0] + size, c[1] - size, c[1] + size, -c[2] - 150, -c[2] + 150);
      mat4.multiply(moonVP, proj, view);
      this._shadowPass(this.moonSM, moonVP, scene, { offset: 2.0, cutouts: true });
    }
    // --- Flashlight shadow
    const fl = scene.flashlight;
    const flashVP = mat4.create();
    if (fl.on) {
      const view = mat4.create(); const target = add(fl.pos, fl.dir);
      mat4.lookAt(view, fl.pos, target, Math.abs(fl.dir[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]);
      const proj = mat4.create(); mat4.perspective(proj, Math.acos(fl.coneOuter) * 2.1, 1, 0.15, fl.range);
      mat4.multiply(flashVP, proj, view);
      this._shadowPass(this.flashSM, flashVP, scene, { offset: 1.5, cutouts: q.detail > 0 || true });
    }

    // --- Main scene
    const rt = this.sceneRT;
    gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb);
    gl.viewport(0, 0, rt.w, rt.h);
    gl.clearColor(scene.fogColor[0], scene.fogColor[1], scene.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const proj = mat4.create(); mat4.perspective(proj, cam.fov, rt.w / rt.h, 0.05, 400);
    const view = cam.view;
    const vp = mat4.create(); mat4.multiply(vp, proj, view);
    const planes = frustumPlanes(vp);

    const w = this.progs.world; gl.useProgram(w.p);
    gl.uniformMatrix4fv(w.u.uVP, false, vp);
    gl.uniform1f(w.u.uTime, scene.time); gl.uniform1f(w.u.uWind, scene.wind);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArray); gl.uniform1i(w.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.moonSM.tex); gl.uniform1i(w.u.uMoonShadow, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.flashSM.tex); gl.uniform1i(w.u.uFlashShadow, 2);
    gl.uniformMatrix4fv(w.u.uMoonVP, false, moonVP);
    gl.uniform3fv(w.u.uMoonDir, scene.moonDir); gl.uniform3fv(w.u.uMoonColor, scene.moonColor);
    gl.uniform1f(w.u.uMoonShadowOn, q.moonShadow ? 1 : 0);
    gl.uniformMatrix4fv(w.u.uFlashVP, false, flashVP);
    gl.uniform3fv(w.u.uFlashPos, fl.pos); gl.uniform3fv(w.u.uFlashDir, fl.dir);
    gl.uniform3fv(w.u.uFlashColor, fl.on ? scale(fl.color, fl.intensity) : [0, 0, 0]);
    gl.uniform2f(w.u.uFlashCone, fl.coneOuter, fl.coneInner); gl.uniform1f(w.u.uFlashRange, fl.range);
    gl.uniform1f(w.u.uFlashShadowOn, fl.on ? 1 : 0);
    // nearest point lights
    const lights = scene.lights.filter((l) => l.on !== false && l.intensity > 0)
      .map((l) => ({ l, d: Math.hypot(l.pos[0] - cam.pos[0], l.pos[1] - cam.pos[1], l.pos[2] - cam.pos[2]) - l.radius }))
      .sort((a, b) => a.d - b.d).slice(0, SH.MAX_LIGHTS);
    const lp = new Float32Array(SH.MAX_LIGHTS * 4), lc = new Float32Array(SH.MAX_LIGHTS * 4);
    lights.forEach(({ l }, i) => { lp.set([l.pos[0], l.pos[1], l.pos[2], l.radius], i * 4); lc.set([l.color[0] * l.intensity, l.color[1] * l.intensity, l.color[2] * l.intensity, 0], i * 4); });
    gl.uniform4fv(w.u.uLightPos, lp); gl.uniform4fv(w.u.uLightCol, lc); gl.uniform1i(w.u.uLightCount, lights.length);
    gl.uniform3fv(w.u.uAmbSky, scene.ambSky); gl.uniform3fv(w.u.uAmbGround, scene.ambGround);
    gl.uniform3fv(w.u.uCamPos, cam.pos); gl.uniform3fv(w.u.uFogColor, scene.fogColor);
    gl.uniform3fv(w.u.uFog, scene.fog); gl.uniform1i(w.u.uDetail, q.detail);
    gl.uniform3fv(w.u.uTint, [1, 1, 1]); gl.uniform1f(w.u.uEmissive, 1);
    gl.uniformMatrix4fv(w.u.uModel, false, this.identity);

    const maxDist = Math.min(q.drawDist, this.layerCull?.indoorDist ?? Infinity);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    this._drawStatic(w, planes, cam.pos, maxDist, false);
    this._drawDynamic(w, scene.dynamic, false, false, planes);
    gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(w.u.uModel, false, this.identity);
    gl.uniform3fv(w.u.uTint, [1, 1, 1]); gl.uniform1f(w.u.uEmissive, 1);
    this._drawStatic(w, planes, cam.pos, Math.min(maxDist, 80), true);
    this._drawDynamic(w, scene.dynamic, true, false, planes);

    // Sky (depth = far, drawn after opaque with LEQUAL)
    const invVP = mat4.create(); mat4.invert(invVP, vp);
    const sky = this.progs.sky; gl.useProgram(sky.p);
    gl.uniformMatrix4fv(sky.u.uInvVP, false, invVP); gl.uniform3fv(sky.u.uMoonDir, scene.moonDir);
    gl.uniform3fv(sky.u.uFogColor, scene.fogColor); gl.uniform1f(sky.u.uTime, scene.time); gl.uniform1f(sky.u.uSkyBright, scene.skyBright ?? 1);
    gl.depthMask(false); gl.bindVertexArray(this.emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Additive effects
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const camRight = [view[0], view[4], view[8]], camUp = [view[1], view[5], view[9]];
    // glows
    const g = this.progs.glow; gl.useProgram(g.p); gl.uniformMatrix4fv(g.u.uVP, false, vp);
    gl.uniform3fv(g.u.uCamRight, camRight); gl.uniform3fv(g.u.uCamUp, camUp); gl.bindVertexArray(this.glowVAO);
    for (const gw of scene.glows) {
      if (!gw.on || gw.intensity <= 0) continue;
      const d = Math.hypot(gw.pos[0] - cam.pos[0], gw.pos[1] - cam.pos[1], gw.pos[2] - cam.pos[2]);
      const fogT = Math.exp(-scene.fog[0] * d * (gw.fogScale ?? 0.5));
      gl.uniform3fv(g.u.uCenter, gw.pos); gl.uniform1f(g.u.uSize, gw.size);
      gl.uniform3fv(g.u.uColor, scale(gw.color, gw.intensity * fogT));
      gl.drawArrays(gl.TRIANGLES, 0, 6); this.stats.draws++;
    }
    // flashlight beam
    if (fl.on && fl.beam > 0) {
      const b = this.progs.beam; gl.useProgram(b.p);
      const len = fl.range * 0.55, rad = Math.tan(Math.acos(fl.coneOuter)) * len * 0.8;
      // model: apex at pos, +Y along dir
      const ydir = fl.dir; let xdir = norm(cross(ydir, [0, 1, 0])); if (!isFinite(xdir[0])) xdir = [1, 0, 0];
      const zdir = cross(xdir, ydir);
      const m = new Float32Array([xdir[0] * rad, xdir[1] * rad, xdir[2] * rad, 0, ydir[0] * len, ydir[1] * len, ydir[2] * len, 0, zdir[0] * rad, zdir[1] * rad, zdir[2] * rad, 0, fl.pos[0], fl.pos[1], fl.pos[2], 1]);
      gl.uniformMatrix4fv(b.u.uVP, false, vp); gl.uniformMatrix4fv(b.u.uModel, false, m);
      gl.uniform3fv(b.u.uCamPos, cam.pos); gl.uniform3fv(b.u.uColor, fl.color); gl.uniform1f(b.u.uIntensity, fl.beam * fl.intensity * 0.02);
      gl.uniform1f(b.u.uTime, scene.time);
      gl.bindVertexArray(this.beamVAO); gl.drawElements(gl.TRIANGLES, this.beamCount, gl.UNSIGNED_SHORT, 0); this.stats.draws++;
    }
    // dust motes lit by the flashlight
    if (q.dust > 0 && fl.on) {
      const d = this.progs.dust; gl.useProgram(d.p);
      gl.uniformMatrix4fv(d.u.uVP, false, vp); gl.uniform3fv(d.u.uCamPos, cam.pos); gl.uniform1f(d.u.uTime, scene.time);
      gl.uniform1f(d.u.uBox, 10); gl.uniform3fv(d.u.uFlashPos, fl.pos); gl.uniform3fv(d.u.uFlashDir, fl.dir);
      gl.uniform2f(d.u.uFlashCone, fl.coneOuter, fl.coneInner); gl.uniform1f(d.u.uFlashOn, fl.intensity * 0.25);
      gl.uniform1f(d.u.uPointScale, rt.h * 0.006);
      gl.bindVertexArray(this.dustVAO); gl.drawArrays(gl.POINTS, 0, q.dust); this.stats.draws++;
    }
    gl.disable(gl.BLEND); gl.depthMask(true);

    // Viewmodel (own depth range, drawn last on top)
    const vm = scene.dynamic.filter((o) => o.viewmodel && o.visible);
    if (vm.length) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const vproj = mat4.create(); mat4.perspective(vproj, 1.0, rt.w / rt.h, 0.01, 10);
      const vvp = mat4.create(); mat4.multiply(vvp, vproj, view);
      gl.useProgram(w.p); gl.uniformMatrix4fv(w.u.uVP, false, vvp); gl.enable(gl.CULL_FACE);
      for (const o of vm) {
        gl.uniformMatrix4fv(w.u.uModel, false, o.model); gl.uniform3fv(w.u.uTint, o.tint || [1, 1, 1]); gl.uniform1f(w.u.uEmissive, o.emissive ?? 1);
        gl.bindVertexArray(o.mesh.vao); gl.drawElements(gl.TRIANGLES, o.mesh.count, gl.UNSIGNED_INT, 0); this.stats.draws++;
      }
      gl.disable(gl.CULL_FACE);
    }

    // --- Bloom
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.emptyVAO);
    if (q.bloom) {
      const br = this.progs.bright; gl.useProgram(br.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb); gl.viewport(0, 0, this.bloomA.w, this.bloomA.h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rt.tex); gl.uniform1i(br.u.uSrc, 0);
      gl.uniform2f(br.u.uTexel, 1 / rt.w, 1 / rt.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const bl = this.progs.blur; gl.useProgram(bl.p); gl.uniform1i(bl.u.uSrc, 0);
      for (let i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fb); gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
        gl.uniform2f(bl.u.uDir, (1 + i) / this.bloomA.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb); gl.bindTexture(gl.TEXTURE_2D, this.bloomB.tex);
        gl.uniform2f(bl.u.uDir, 0, (1 + i) / this.bloomA.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    // --- Post to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const p = this.progs.post; gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rt.tex); gl.uniform1i(p.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex); gl.uniform1i(p.u.uBloom, 1);
    const pp = scene.post;
    gl.uniform1f(p.u.uBloomOn, q.bloom ? 1 : 0); gl.uniform1f(p.u.uExposure, pp.exposure);
    gl.uniform1f(p.u.uTime, scene.time); gl.uniform1f(p.u.uFear, pp.fear); gl.uniform1f(p.u.uDamage, pp.damage);
    gl.uniform1f(p.u.uFade, pp.fade); gl.uniform1f(p.u.uGamma, pp.gamma); gl.uniform1f(p.u.uGrain, pp.grain);
    gl.uniform1f(p.u.uHealth, pp.health); gl.uniform2f(p.u.uRes, this.canvas.width, this.canvas.height); gl.uniform1f(p.u.uStatic, pp.static || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
  }
}
