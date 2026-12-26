// Draws the duel with plain WebGL 2: shadows, a mirror for the wet floor, light in the air, bloom and a film look. The scene itself comes from stage.js.
import { recipes, sources, Lamps } from './shaders.js';

// ---------- a little geometry. Matrices are 16 numbers, column by column; Unreal's axes (left-handed, Z up), degrees as in Unreal
const rad = Math.PI / 180;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** The three axes of a thing turned by Unreal's pitch, yaw and roll. */
export function axes([p, y, r]) {
  p *= rad; y *= rad; r *= rad; const sp = Math.sin(p), cp = Math.cos(p), sy = Math.sin(y), cy = Math.cos(y), sr = Math.sin(r), cr = Math.cos(r);
  return [[cp * cy, cp * sy, sp], [sr * sp * cy - cr * sy, sr * sp * sy + cr * cy, -sr * cp], [-(cr * sp * cy + sr * sy), cy * sr - cr * sp * sy, cr * cp]];
}
export const pose = (at, turn = [0, 0, 0], scale = [1, 1, 1]) => frame(at, axes(turn), typeof scale === 'number' ? [scale, scale, scale] : scale);
export const frame = (at, [x, y, z], s) => new Float32Array([x[0] * s[0], x[1] * s[0], x[2] * s[0], 0, y[0] * s[1], y[1] * s[1], y[2] * s[1], 0, z[0] * s[2], z[1] * s[2], z[2] * s[2], 0, at[0], at[1], at[2], 1]);
export function times(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; }
export const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const flipped = m => dot(cross([m[0], m[1], m[2]], [m[4], m[5], m[6]]), [m[8], m[9], m[10]]) < 0;

const Units = { tRock: 0, tRockN: 1, tNoise: 2, tCloth: 3, tMaskA: 4, tMaskB: 5, tSoft: 6, tMirror: 7, tShadow: 8, tSolid: 9, tAir: 10, tPic: 11, tBloom: 12, tRays: 13, tNebula: 14, tClouds: 15, tMoon: 3 };
const ShadowSize = 1024, Rows = 12;                       // numbers per instance
/** How good it may look on this machine; the game steps down by itself when it gets slow. */
export const Levels = [{ pixels: .36e6, soft: 0, mirror: .28, air: .4 }, { pixels: .55e6, soft: 0, mirror: .35, air: .4 }, { pixels: .95e6, soft: 0, mirror: .4, air: .5 }, { pixels: 1.5e6, soft: 2, mirror: .5, air: .5 }, { pixels: 2.2e6, soft: 4, mirror: .5, air: .5 }, { pixels: 3.8e6, soft: 4, mirror: .5, air: .5 }];

export class Gfx {
  constructor(canvas) {
    this.canvas = canvas; const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', desynchronized: false });
    if (!gl) throw new Error('This browser cannot show 3D graphics (WebGL 2).');
    const full = gl.getExtension('EXT_color_buffer_float'), half = full || gl.getExtension('EXT_color_buffer_half_float'); if (!half) throw new Error('This graphics card cannot draw bright light (float targets).');
    this.hdr = full ? gl.R11F_G11F_B10F : gl.RGBA16F; this.parallel = gl.getExtension('KHR_parallel_shader_compile'); const an = gl.getExtension('EXT_texture_filter_anisotropic'); this.sharp = t => an && gl.texParameterf(t, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    this.samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || []; this.programs = {}; this.parts = {}; this.level = 3; this.targets = {}; this.empty = gl.createVertexArray();
  }

  /** Fetches and prepares everything; tell(0…1) hears how far it is. */
  async load(base, tell) {
    const gl = this.gl, files = ['world.bin', 'rock', 'rock_n', 'noise', 'cloth', 'floor_a', 'floor_b', 'floor_soft'], sizes = [6.3, .31, .55, .18, .14, .35, .12, .05], got = files.map(() => 0), all = sizes.reduce((a, b) => a + b), say = () => tell(got.reduce((a, g, i) => a + g * sizes[i], 0) / all * .8);
    for (const [name, r] of Object.entries(recipes)) this.compile(name, r); // the graphics driver works on these while the files arrive
    const world = (async () => { const r = await fetch(base + 'world.bin'); if (!r.ok) throw new Error('world.bin: ' + r.status); const size = +r.headers.get('content-length') || 6.3e6, read = r.body.getReader(), bits = []; let n = 0; for (;;) { const { done, value } = await read.read(); if (done) break; bits.push(value); n += value.length; got[0] = Math.min(1, n / size); say(); } const o = new Uint8Array(n); n = 0; for (const b of bits) { o.set(b, n); n += b.length; } got[0] = 1; return o.buffer; })();
    const pictures = files.slice(1).map(async (f, i) => { const p = await picture(base + f + '.webp'); got[i + 1] = 1; say(); return p; });
    this.unpack(await world); const [rock, rockN, noise, cloth, a, b, soft] = await Promise.all(pictures);
    this.tex = { tRock: this.texture(rock, { srgb: true, sharp: true }), tRockN: this.texture(rockN, { sharp: true }), tNoise: this.texture(noise), tCloth: this.texture(cloth, { sharp: true }), tMaskA: this.texture(a, { clamp: true }), tMaskB: this.texture(b, { clamp: true }), tSoft: this.texture(soft, { clamp: true }) };
    const names = Object.keys(recipes); for (let left = names.slice(), n = names.length; left.length;) { left = left.filter(k => !this.ready(k)); tell(.8 + .17 * (1 - left.length / n)); if (left.length) await new Promise(r => setTimeout(r, 15)); }
    this.block = gl.createBuffer(); this.scene = new Float32Array(184); this.blocks = [0, 1, 2].map(() => { const u = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, u); gl.bufferData(gl.UNIFORM_BUFFER, 184 * 4, gl.DYNAMIC_DRAW); return u; });
    this.pools = { puff: this.pool(1100), line: this.pool(9000), ink: this.pool(4000), many: this.pool(400) };
    const sh = this.tex.tShadow = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, sh); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, ShadowSize, ShadowSize); for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.shadowFrame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFrame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sh, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    // The sky is painted once
    const paint = (name, w, h, form, set) => { const t = this.target(w, h, form, { mips: name === 'moonPaint' }); gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame); gl.viewport(0, 0, w, h); this.use(name, set); this.full(); if (name === 'moonPaint') { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); } return t.tex; };
    gl.activeTexture(gl.TEXTURE9); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); for (const u of [0, 1, 2]) gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.blocks[u]);
    this.tex.tNebula = paint('skyPaint', 2048, 1024, gl.RGBA16F, { Layer: 0 }); this.tex.tClouds = paint('skyPaint', 2048, 1024, gl.RGBA16F, { Layer: 1 }); this.moonTex = paint('moonPaint', 512, 512, gl.RGBA8, {}); tell(1);
  }

  compile(name, recipe) { const gl = this.gl, p = gl.createProgram(), [v, f] = sources(recipe); const s = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, text]) => { const s = gl.createShader(t); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p); this.programs[name] = { p, s }; }
  ready(name) {
    const gl = this.gl, q = this.programs[name]; if (q.u) return true; if (this.parallel && !gl.getProgramParameter(q.p, this.parallel.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw new Error(name + ': ' + q.s.map(s => gl.getShaderInfoLog(s)).join(' ') + gl.getProgramInfoLog(q.p));
    q.u = {}; gl.useProgram(q.p); for (let i = 0, n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(q.p, i), at = gl.getUniformLocation(q.p, a.name); if (!at) continue; if (a.name in Units) gl.uniform1i(at, Units[a.name]); else q.u[a.name] = { at, type: a.type }; }
    const b = gl.getUniformBlockIndex(q.p, 'Scene'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(q.p, b, 0); return true;
  }
  use(name, set) {
    const gl = this.gl, q = this.programs[name]; if (this.now !== q) { gl.useProgram(q.p); this.now = q; }
    for (const k in set) { const u = q.u[k]; if (!u) continue; const v = set[k]; switch (u.type) { case gl.FLOAT: gl.uniform1f(u.at, v); break; case gl.FLOAT_VEC2: gl.uniform2f(u.at, v[0], v[1]); break; case gl.FLOAT_VEC3: gl.uniform3f(u.at, v[0], v[1], v[2]); break; case gl.FLOAT_VEC4: gl.uniform4f(u.at, v[0], v[1], v[2], v[3]); break; default: gl.uniformMatrix4fv(u.at, false, v); } }
  }

  unpack(file) {
    const gl = this.gl, n = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))), base = 4 + n, buffer = gl.createBuffer(), all = new Uint8Array(file, base); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
    for (const [name, p] of Object.entries(head.parts)) this.parts[name] = { fit: [...p.mid, p.half], pieces: p.pieces.map(q => {
      const vao = gl.createVertexArray(), dressed = name === 'Wizard' || name === 'Arm' || name === 'Staff', s = q.size; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); const at = (i, n, type, off) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, true, s, q.at + off); };
      at(0, 4, gl.SHORT, 0); at(1, 4, gl.BYTE, 8); if (s > 12) at(2, 4, gl.UNSIGNED_BYTE, 12); if (dressed) at(4, 2, gl.SHORT, 16); else if (s > 16) at(3, 4, gl.UNSIGNED_BYTE, 16);
      const ids = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ids); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(file, base + q.index, q.count * 2), gl.STATIC_DRAW); return { slot: q.slot, vao, count: q.count }; }) };
    gl.bindVertexArray(null); gl.vertexAttrib4f(2, 1, 1, 1, 1); gl.vertexAttrib4f(3, 1, 1, 1, 1); gl.vertexAttrib4f(4, 0, 0, 0, 0);
  }
  pool(most) { const gl = this.gl, buffer = gl.createBuffer(), data = new Float32Array(most * Rows), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, Rows * 4, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { buffer, data, vao, most, n: 0 }; }
  /** Gives a piece of the world file a list of transforms to be drawn with. */
  crowd(part) { const gl = this.gl; for (const p of this.parts[part].pieces) { gl.bindVertexArray(p.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pools.many.buffer); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribDivisor(5 + i, 1); } } gl.bindVertexArray(null); }

  texture(pic, { srgb, clamp, sharp } = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pic); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT); if (sharp) this.sharp(gl.TEXTURE_2D); return t;
  }
  target(w, h, form, { mips, depth } = {}) {
    const gl = this.gl, tex = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, form, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); return { tex, frame: f, w, h };
  }

  /** Makes the pictures that are drawn into fit the window and the level of quality. */
  resize(width, height, level = this.level) {
    const gl = this.gl, L = Levels[level]; if (this.w === width && this.h === height && this.level === level && this.targets.pic) return; this.w = width; this.h = height; this.level = level;
    for (const t of Object.values(this.targets).flat()) { if (t.tex) gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.frame); for (const b of t.buffers || []) gl.deleteRenderbuffer(b); }
    const most = gl.getParameter(gl.MAX_TEXTURE_SIZE), out = Math.min(1, most / width, Math.sqrt(5.2e6 / (width * height))); this.canvas.width = Math.round(width * out); this.canvas.height = Math.round(height * out);
    const k = Math.min(1, Math.sqrt(L.pixels / (width * height))), W = this.W = Math.max(64, Math.round(width * k)), H = this.H = Math.max(64, Math.round(height * k)), T = this.targets = {}, part = (f, n) => Math.max(8, Math.round(n * f));
    const buffer = (form, w, h, n) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); if (n) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, form, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, form, w, h); return b; }, n = Math.min(L.soft, Math.max(0, ...this.samples));
    T.solid = this.target(W, H, gl.RGBA16F); const d = buffer(gl.DEPTH_COMPONENT24, W, H, n), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); T.draw = { frame: f, buffers: [d], w: W, h: H };
    if (n) { const c = buffer(gl.RGBA16F, W, H, n); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); T.draw.buffers.push(c); T.draw.many = true; } else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.solid.tex, 0);
    const mw = part(L.mirror, W), mh = part(L.mirror, H), md = buffer(gl.DEPTH_COMPONENT24, mw, mh, 0); T.mirror0 = this.target(mw, mh, gl.RGBA16F, { depth: md }); T.mirror0.buffers = [md]; T.mirror = this.target(mw, mh, this.hdr, { mips: true, depth: md });
    T.air = this.target(part(L.air, W), part(L.air, H), gl.RGBA16F); T.pic = this.target(W, H, this.hdr); T.rays = this.target(part(.25, W), part(.25, H), this.hdr); T.down = []; T.up = []; for (let i = 0, w = W, h = H; i < 7; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); T.down.push(this.target(w, h, this.hdr)); if (i < 6) T.up.push(this.target(w, h, this.hdr)); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (ok !== gl.FRAMEBUFFER_COMPLETE) throw new Error('No picture to draw into: ' + ok);
  }

  bind(name, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + Units[name]); gl.bindTexture(gl.TEXTURE_2D, tex); }
  full() { const gl = this.gl; gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  pass(target, name, set, blend) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.frame : null); gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height); if (blend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND); this.use(name, set); this.full(); }

  /** Where a point of the world is in the window: x and y from 0 to 1 (down), and how far away. */
  where(p) { const c = this.cam, d = sub(p, c.eye), z = dot(d, c.f); return { x: .5 + dot(d, c.r) / z / c.tx * .5, y: .5 - dot(d, c.u) / z / c.ty * .5, z }; }

  /**
   * One picture. s holds: cam {eye, to, roll, fov}, time, moon, flash, fires[4], lamps [{p, c, reach, w}], mages [[x, y, z, scale]], solids [{part, dress, m, cast, crowd}], puffs, lines, cards, balls, film {fringe, bloom, light, fade}
   */
  draw(s) {
    const gl = this.gl, T = this.targets, W = this.W, H = this.H, c = s.cam, f = unit(sub(c.to, c.eye)), r0 = unit(cross([0, 0, 1], f)), u0 = cross(f, r0), cr = Math.cos(c.roll * rad), sr = Math.sin(c.roll * rad), r = add(mul(r0, cr), mul(u0, sr)), u = sub(mul(u0, cr), mul(r0, sr)), tx = Math.tan(c.fov * rad / 2) * Math.max(1, (W / H) / (16 / 9) > 1 ? 1 : 1), ty = tx * H / W;
    this.cam = { eye: c.eye, f, r, u, tx, ty }; const near = 12, far = 60000, A = (far + near) / (far - near), B = -2 * far * near / (far - near), e = c.eye;
    const VP = [r[0] / tx, u[0] / ty, f[0] * A, f[0], r[1] / tx, u[1] / ty, f[1] * A, f[1], r[2] / tx, u[2] / ty, f[2] * A, f[2], -dot(r, e) / tx, -dot(u, e) / ty, -dot(f, e) * A + B, -dot(f, e)];
    const m = unit([.32, -.72, .62]), mr = unit(cross([0, 0, 1], m)), mu = cross(m, mr), half = 560, deep = 900, mid = [0, 0, 110]; // the moon looks down on the two of them
    const MVP = [mr[0] / half, mu[0] / half, -m[0] / deep, 0, mr[1] / half, mu[1] / half, -m[1] / deep, 0, mr[2] / half, mu[2] / half, -m[2] / deep, 0, -dot(mr, mid) / half, -dot(mu, mid) / half, dot(m, mid) / deep, 1];
    const d = this.scene, lamps = s.lamps.slice(0, Lamps); d.fill(0); d.set(VP, 0); d.set(MVP, 16); d.set([...e, s.time], 32); d.set([...m, s.moon], 36); d.set(s.fires, 40); lamps.forEach((l, i) => { d.set([...l.p, 1 / l.reach], 44 + i * 4); d.set([...l.c, l.w], 44 + Lamps * 4 + i * 4); });
    const o = 44 + Lamps * 8; d.set(s.mages[0], o); d.set(s.mages[1], o + 4); d.set([lamps.length, s.flash, 0, W], o + 8); d.set(r, o + 12); d.set(u, o + 16); d.set(f, o + 20); d.set([1 / W, 1 / H, tx, ty], o + 24);
    const put = (i, mirror, t) => { d[o + 10] = mirror; d[o + 24] = 1 / t.w; d[o + 25] = 1 / t.h; gl.bindBuffer(gl.UNIFORM_BUFFER, this.blocks[i]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d); }; put(0, 0, T.solid); put(1, 1, T.mirror); put(2, 0, T.air); const scene = i => gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.blocks[i]);
    for (const k of ['puff', 'line', 'ink', 'many']) { const p = this.pools[k], n = p.n; if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, p.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, p.data, 0, n * Rows); } }
    for (const k in this.tex) this.bind(k, this.tex[k]); this.now = null;

    // 1. The moon's shadows of all that moves
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); scene(0); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFrame); gl.viewport(0, 0, ShadowSize, ShadowSize); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (const x of s.solids) if (x.cast) this.solid(x, false, true); gl.disable(gl.POLYGON_OFFSET_FILL);

    // 2. The world upside down, for the wet floor
    this.bind('tShadow', this.tex.tShadow); gl.bindFramebuffer(gl.FRAMEBUFFER, T.mirror0.frame); gl.viewport(0, 0, T.mirror0.w, T.mirror0.h); scene(1); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); for (const x of s.solids) if (!x.floor) this.solid(x, true); this.sky();
    gl.disable(gl.DEPTH_TEST); this.bind('tPic', T.mirror0.tex); this.pass(T.mirror, 'open', {}); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); this.lights(s); gl.depthMask(true); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, T.mirror.tex); gl.generateMipmap(gl.TEXTURE_2D);

    // 3. The world
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, T.draw.frame); gl.viewport(0, 0, W, H); scene(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); for (const x of s.solids) this.solid(x, false); this.sky(); gl.disable(gl.DEPTH_TEST);
    if (T.draw.many) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.draw.frame); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.solid.frame); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.draw.frame); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }

    // 4. The air in front of it, and light on top
    this.bind('tSolid', T.solid.tex); scene(2); this.pass(T.air, 'air', {}); this.over(); this.many('puff'); scene(0); this.bind('tAir', T.air.tex); this.pass(T.pic, 'join', {}); this.over(); this.many('line'); this.ink(); this.shapes(s); gl.disable(gl.BLEND);

    // 5. The lens
    this.bind('tPic', T.pic.tex); let from = T.pic; T.down.forEach((t, i) => { this.bind('tPic', from.tex); this.pass(t, 'down', { Px: [1 / from.w, 1 / from.h, i ? 1e4 : 90] }); from = t; });
    const wide = [.34, .22, .16, .11, .08, .05, .04]; for (let i = 5; i >= 0; i--) { this.bind('tPic', from.tex); this.pass(T.up[i], 'rise', { Px: [1 / from.w, 1 / from.h, i === 5 ? wide[6] : 1] }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.bind('tPic', T.down[i].tex); this.use('rise', { Px: [0, 0, wide[i]] }); this.full(); gl.disable(gl.BLEND); from = T.up[i]; }
    this.bind('tBloom', T.up[0].tex); const mo = this.where(add(e, [0, -9866, 1628])), on = mo.z > 0 ? Math.max(0, Math.min(1, 1.6 - Math.hypot(mo.x - .5, mo.y - .5) * 1.6)) : 0; this.pass(T.rays, 'rays', { MoonAt: [mo.x, 1 - mo.y, on * .55] }); this.bind('tRays', T.rays.tex); this.bind('tPic', T.pic.tex);
    this.pass(null, 'final', { Film: [s.film.fringe, s.film.bloom, s.film.light, s.film.fade] });
  }
  /** Milliseconds for one picture, waiting until each is really finished. */
  time(stage, n = 6) { const gl = this.gl, dot = new Uint8Array(4), all = [], end = performance.now() + 500; for (let i = 0; i < n && performance.now() < end; i++) { const t = performance.now(); stage.tick(.001); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); all.push(performance.now() - t); } return all.sort((a, b) => a - b)[all.length >> 2]; }
  over() { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
  many(kind, look = kind) { const gl = this.gl, p = this.pools[kind]; if (!p.n) return; this.use(look); gl.bindVertexArray(p.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.n); }
  shapes(s) { const gl = this.gl; gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.empty); for (const c of s.cards) { this.use(c.kind, c.set); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } for (const b of s.balls) { this.use(b.kind, b.set); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
  lights(s) { this.over(); this.many('puff'); this.many('line'); this.ink(); this.shapes(s); }
  /** Drawn lines: where two pieces overlap the brighter one counts, so that a line of many pieces is as even as one stroke. */
  ink() { const gl = this.gl; gl.blendEquation(gl.MAX); this.many('ink', 'line'); gl.blendEquation(gl.FUNC_ADD); }
  sky() { const gl = this.gl; this.bind('tMoon', this.moonTex); this.use('sky'); gl.disable(gl.CULL_FACE); gl.depthMask(false); this.full(); gl.depthMask(true); this.bind('tCloth', this.tex.tCloth); }

  solid(x, mirror, shadow) {
    const gl = this.gl, part = this.parts[x.part]; if (x.crowd && !x.crowd.n) return; const back = x.m && flipped(x.m) !== mirror; gl.frontFace((x.m ? back : mirror) ? gl.CCW : gl.CW); // the way round that triangles are listed turns with every mirror
    for (const p of part.pieces) {
      const d = x.dress[p.slot] || x.dress.all; if (!d) continue; let name = d.p; if (shadow) name = x.crowd ? 'shadowMany' : name === 'cloth' ? 'shadowCloth' : 'shadow'; if (!shadow && d.two) gl.disable(gl.CULL_FACE); else if (!shadow) gl.enable(gl.CULL_FACE);
      this.use(name, d.set); this.use(name, { Fit: part.fit, Model: x.m || One }); gl.bindVertexArray(p.vao);
      if (x.crowd) { gl.bindBuffer(gl.ARRAY_BUFFER, this.pools.many.buffer); for (let i = 0; i < 3; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, Rows * 4, (x.crowd.from * Rows + i * 4) * 4); gl.drawElementsInstanced(gl.TRIANGLES, p.count, gl.UNSIGNED_SHORT, 0, x.crowd.n); } else gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_SHORT, 0);
    }
  }
}
const One = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
async function picture(url) { const i = new Image(); i.decoding = 'async'; i.src = url; try { await i.decode(); } catch { throw new Error(url + ' did not load'); } return i; }
