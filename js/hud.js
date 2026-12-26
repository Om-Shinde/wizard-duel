// Everything written over the picture: a port of Unreal/Source/WizardDuel/DuelHUD.cpp. Painted panels are drawn by the graphics card, words are ordinary text on top. One unit is one pixel on a screen 1080 high.
import { spellColor } from './stage.js';
import { recipes } from './shaders.js';

const White = [1, 1, 1], Soft = [.72, .74, .84], Dim = [.45, .48, .60], Gold = [1, .74, .34], Ink = [.030, .010, .018], Black = [0, 0, 0], Azure = [.10, .48, 1], Crimson = [1, .07, .13];
const Help = [['zigzag', 'Lightning', 'flick up'], ['circle', 'Fireball', 'swipe sideways'], ['triangle', 'Ice spikes', 'flick down'], ['vee', 'Shadow curse', 'twist your wrist']];
const kindOf = s => Math.max(0, Help.findIndex(h => h[0] === s)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), dim = (c, k) => c.map(x => x * k);

const V = 'uniform vec4 Rect; uniform vec2 Room; out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec2 p = (Rect.xy + uv * Rect.zw) / Room * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.); }';
const F = 'in vec2 uv; layout(location = 0) out vec4 O; uniform vec4 Rect; uniform float Px, Fade, Now; uniform sampler2D tNoise; void put(vec3 c, float a) { O = vec4(max(c, vec3(0.)) * a, a) * Fade; }\n#define N_(a) textureLod(tNoise, a, 0.).rgb\n';
Object.assign(recipes, {
  hudBar: ['', V, F + `uniform vec3 Color; uniform float Fill, Ghost, Flip; void main() { float Aspect = Rect.z / Rect.w, aa = Px / Rect.w; float x = Flip > .5 ? 1. - uv.x : uv.x, y = uv.y; vec2 px = vec2(x * Aspect, y), q = abs(px - vec2(Aspect, 1.) * .5) - vec2(Aspect, 1.) * .5 + .5; float sd = length(max(q, 0.)) - .5, in_ = smoothstep(aa, -aa, sd);
    float wob = (N_(vec2(y * .3, Now * .13)).r - .5) * .35 / Aspect, on = smoothstep(.004, -.004, x - Fill - wob * step(.001, Fill) * step(Fill, .999)), was = smoothstep(.004, -.004, x - Ghost), fl = N_(vec2(px.x * .09 - Now * .05, y * .25 + Now * .02)).r * .6 + N_(vec2(px.x * .22 + Now * .08, y * .4)).g * .6;
    vec3 liq = Color * (.45 + fl) + Color * exp(-abs(x - Fill) * Aspect * 3.5) * 1.1 + pow(sat(1. - abs(y - .24) * 4.6), 3.) * .28; float rim = smoothstep(-.13, -.02, sd) * in_; vec3 c = mix(vec3(.012, .014, .03), vec3(1., .92, .8) * .75, was); c = mix(c, liq, on) + rim * vec3(.75, .62, .38) * .75; put(min(c, 1.), in_ * mix(.72, 1., max(max(on, was), rim))); }`],
  hudPlate: ['', V, F + `uniform vec3 Tint; uniform float Notch, Hover, Glass; void main() { vec2 Size = Rect.zw, h = Size * .5, p = (uv - .5) * Size, q = abs(p) - h; float aa = Px, d = max(max(q.x, q.y), Notch - length(q)), outer = smoothstep(1.1 + aa, 1.1 - aa, abs(d + 1.7)), inner = .5 * smoothstep(.45 + aa, .45 - aa, abs(d + 6.)); vec2 s = q + Notch * .42; float stud = smoothstep(aa, -aa, abs(s.x) + abs(s.y) - Notch * .30);
    vec3 n = N_(p * .0016 + .2), n2 = N_(p * .006 + .7); float shine = pow(sat(1. - abs(fract((p.x + p.y * .7) / 900. - Now * .045) - .5) * 7.), 2.); vec3 gold = mix(vec3(.42, .19, .045), vec3(1., .66, .27), sat(n2.r * 1.2 - .1)) * (1. + shine * 1.6 + Hover * .9);
    vec3 glass = mix(vec3(.022, .032, .088), vec3(.006, .009, .030), uv.y) + vec3(.020, .034, .10) * smoothstep(.45, .8, n.r) + Tint * (.05 + .16 * exp(-(d + h.y) * .06)) + Hover * vec3(.030, .055, .16) + exp(d * .22) * (Tint * .5 + vec3(.10, .055, .02) * (1. + 2. * Hover)); float in_ = smoothstep(aa, -aa, d), g = max(sat(outer + inner) * in_, stud); put(min(mix(glass, gold, g), 1.), sat(max(in_ * Glass, g))); }`],
  hudSigil: ['', V, F + `uniform vec3 Color; uniform float Kind, Wide, Glow; float g(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * sat(dot(p, b) / dot(b, b))); }
    float shape(int k, vec2 p) { if (k == 0) return min(min(g(p, vec2(-1, -1), vec2(1, -1)), g(p, vec2(1, -1), vec2(-1, 1))), g(p, vec2(-1, 1), vec2(1, 1))); if (k == 1) return abs(length(p) - 1.); if (k == 2) return min(min(g(p, vec2(0, -1), vec2(1, .8)), g(p, vec2(1, .8), vec2(-1, .8))), g(p, vec2(-1, .8), vec2(0, -1))); if (k == 3) return min(g(p, vec2(-1, -1), vec2(0, 1)), g(p, vec2(0, 1), vec2(1, -1)));
      if (k == 5) { p = abs(p); return min(g(p, vec2(0.), vec2(1.1, 0.)), g(p, vec2(1.1, 0.), vec2(.55, .55))); } if (k == 7) { vec2 e = vec2(-.80, .38), b = vec2(-.63, -.62); float a = atan(p.y, p.x), arc = a > 2.70 || a < -2.25 ? min(length(p - e), length(p - b)) : abs(length(p) - .886); return min(arc, min(g(p, e, e + vec2(.62, .06)), g(p, e, e + vec2(-.02, .66)))); }
      if (k == 8) return max((abs(p.x) + abs(p.y) - .9) * .707, 0.); if (k == 9) return abs(abs(p.x) + abs(p.y) - 1.) * .707; if (k == 6) p.y = -p.y; return min(g(p, vec2(0, 1.05), vec2(0, -1.05)), g(vec2(abs(p.x), p.y), vec2(0, -1.05), vec2(.55, -.48))); }
    void main() { vec2 p = (uv - .5) * 3.2; float aa = Px / Rect.w * 3.2, d = shape(int(Kind + .5), p), core = smoothstep(Wide + aa, Wide - aa, d), halo = exp(-max(d - Wide, 0.) * 5.5) * Glow, dark = smoothstep(Wide + .32, Wide, d) * .62, hot = smoothstep(Wide, 0., d), a = sat(max(core, dark) + halo * .55) * smoothstep(1.6, 1.35, max(abs(p.x), abs(p.y))); put(Color * (core * .85 + halo * .9) + core * hot * Glow * mix(Color, vec3(1.), .6) * .55, a); }`],
  hudRing: ['', V, F + `uniform vec3 Color; uniform float Near, Zone; void main() { vec2 p = (uv - .5) * 2.; float r = length(p), aa = Px / Rect.w * 2.; const float R0 = .36; float R = mix(R0, .93, sat(Near)), Z = mix(R0, .93, sat(Zone)), hot = step(Near, Zone); const vec3 gold = vec3(1., .60, .14);
    float disc = smoothstep(R0 + aa, R0 - aa, r), band = smoothstep(Z + aa, Z - aa, r) * (1. - disc), rim = smoothstep(.014 + aa, .014 - aa, abs(r - R0)), edge = smoothstep(.008 + aa, .008 - aa, abs(r - Z)), ring = smoothstep(.034 + aa, .034 - aa, abs(r - R)), halo = exp(-abs(r - R) * 15.) * smoothstep(1., .92, r);
    vec3 c = mix(Color, gold * 1.4, hot), o = c * (ring + halo * .55) + ring * .5 + gold * (rim * .8 + edge * .5 + band * (.20 + .55 * hot)) + gold * disc * hot * .45; put(o, sat(max(ring, rim * .9) + halo * .45 + edge * .5 + band * (.22 + .3 * hot) + disc * .55)); }`],
  hudLogo: ['', V, F + `uniform sampler2D tCloth; void main() { vec4 t = texture(tCloth, uv); float x = uv.x * 1.5 + uv.y * .22 - fract(Now * .13) * 5. + .5, g = pow(sat(1. - abs(x) * 7.), 2.); put(t.rgb * (1.05 + g * .9) + g * vec3(.5, .32, .12) * t.r, t.a); }`],
  // The code to scan, written on an old scroll that unrolls with Open; the sheet is 540 x 660
  hudScroll: ['', V, F + `uniform sampler2D tMaskA; uniform float N, Open; float box(vec2 q, float h, float r) { q = abs(q) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; } float seg(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * sat(dot(p, b) / dot(b, b))); }
    float D(vec2 c) { return c.x >= 0. && c.y >= 0. && c.x < N && c.y < N ? step(.5, texelFetch(tMaskA, ivec2(c), 0).r) : 0.; }
    void main() { vec2 p = (uv - .5) * vec2(540., 660.); float aa = Px / Rect.z * 540., high = 292. * Open, y = p.y - sign(p.y) * high, side = p.x < 0. ? 0. : .43, tear = (N_(vec2(p.y * .0041, .13 + side)).r - .5) * 22. + (N_(vec2(p.y * .010, .61 + side)).g - .5) * 11., edge = abs(p.x) - 224. - tear;
    vec3 n1 = N_(p * .0019 + .37), n2 = N_(p * .0079 + .11), n3 = N_(p * vec2(.045, .012)), paper = mix(vec3(.93, .81, .58), vec3(.76, .59, .36), smoothstep(.38, .72, n1.r * .7 + n2.g * .3)) * (.95 + .10 * n3.b); float burn = smoothstep(-40., 0., edge + (n2.b - .5) * 26.); paper = mix(paper, vec3(.13, .05, .02), burn * burn); paper *= 1. - .8 * smoothstep(34., 0., high - abs(p.y));
    float cell = 320. / N; vec2 g = p / cell + N * .5, c = floor(g), f = g - c - .5, s = vec2(f.x < 0. ? -1. : 1., f.y < 0. ? -1. : 1.), q = abs(f); float w = aa / cell, me = D(c), h = D(c + vec2(s.x, 0.)), v = D(c + vec2(0., s.y)), d = D(c + s), dot_ = smoothstep(w, -w, length(max(q - .12, 0.)) - .38), fill = smoothstep(-w, w, length(max(q - .22, 0.)) - .28), ink = me > .5 ? max(dot_, step(.5, h + v)) : h * v * d * fill;
    vec2 e = vec2(g.x < N * .5 ? 3.5 : N - 3.5, g.y < N * .5 ? 3.5 : N - 3.5), r = g - e; if (max(abs(r.x), abs(r.y)) < 3.6 && !(g.x > N * .5 && g.y > N * .5)) ink = smoothstep(w, -w, min(max(box(r, 3.5, 1.7), -box(r, 2.5, 1.)), box(r, 1.5, .75)));
    vec2 z = p / cell; float rz = length(z), az = atan(z.y, z.x); ink *= smoothstep(3.75 - w, 3.75 + w, rz); float blob = rz - 3.05 - .10 * sin(az * 5. + 1.) - .07 * sin(az * 9. + 2.), ray = abs(fract(az / 6.28318 * 5. + 1.25) - .5) * 2., star = rz - mix(.85, 2.05, ray * ray * .5 + ray * .5);
    vec2 zl = z + vec2(.22); float rl = length(zl), ray2 = abs(fract(atan(zl.y, zl.x) / 6.28318 * 5. + 1.25) - .5) * 2., star2 = rl - mix(.85, 2.05, ray2 * ray2 * .5 + ray2 * .5); vec3 wax = vec3(.34, .012, .02) * (1.15 - .13 * rz + .5 * (n2.r - .5)); wax += (smoothstep(.12, -.12, star2) - smoothstep(.12, -.12, star)) * vec3(.42, .10, .08) + smoothstep(.10, -.10, star) * vec3(.05, .008, .008); wax += pow(sat(1. - abs(rz - 2.62) * 3.2), 2.) * sat(-(z.x + z.y) * .28) * vec3(.8, .35, .3);
    vec2 b = abs(p); float frame = smoothstep(aa, -aa, abs(box(p, 204., 16.)) - .9) + .7 * smoothstep(aa, -aa, abs(box(p, 199., 13.)) - .45); int k = (p.x > 0. ? 1 : 0) + (p.y > 0. ? 2 : 0); vec2 t = (b - 181.5) * sign(p) / 8.5;
    float gl = k == 0 ? min(min(seg(t, vec2(-1, -1), vec2(1, -1)), seg(t, vec2(1, -1), vec2(-1, 1))), seg(t, vec2(-1, 1), vec2(1, 1))) : k == 1 ? abs(length(t) - 1.) : k == 2 ? min(min(seg(t, vec2(0, -1), vec2(1, .85)), seg(t, vec2(1, .85), vec2(-1, .85))), seg(t, vec2(-1, .85), vec2(0, -1))) : min(seg(t, vec2(-1, -1), vec2(0, 1)), seg(t, vec2(0, 1), vec2(1, -1)));
    vec3 sc = k == 0 ? vec3(.95, .45, .02) : k == 1 ? vec3(1., .13, .01) : k == 2 ? vec3(.02, .30, .85) : vec3(.36, .03, .90); float wake = pow(sat(sin(Now * 1.3 - float(k) * 1.5708)), 3.), rune = smoothstep(aa / 8.5 + .1, .1 - aa / 8.5, gl - .06), halo = exp(-max(gl, 0.) * 2.6) * wake * step(max(b.x, b.y), 203.) * step(160., min(b.x, b.y));
    vec3 dark = vec3(.020, .009, .030) + vec3(.05, .012, .10) * pow(sat(1. - abs(fract((p.x + p.y) * .0009 - Now * .11) - .5) * 9.), 2.), col = mix(paper, dark, sat(ink * (.95 + .1 * n3.r))); col = mix(col, vec3(.09, .035, .03), sat(frame) * .8); col = mix(col, sc, halo * .75); col = mix(col, mix(vec3(.07, .025, .03), sc, wake), rune); col *= 1. - .35 * smoothstep(.7, 0., blob) * step(0., blob); col = mix(col, wax, smoothstep(w * 1.3, -w * 1.3, blob));
    float on = smoothstep(aa, -aa, edge) * step(abs(p.y), high); col += vec3(1., .22, .02) * smoothstep(-6., -1., edge) * on * pow(sat(N_(vec2(p.y * .011 + side, Now * .05)).g * 1.9 - .55), 2.) * 1.6;
    float yr = y / 15., rod = max(abs(y) - 15., abs(p.x) - 240.), round_ = sqrt(sat(1. - yr * yr)); vec3 wood = vec3(.20, .075, .028) * (.55 + .9 * N_(vec2(p.x * .0035, y * .021 + .3)).r) * (.12 + 1.05 * round_ * sat(.75 - yr * .55)) + pow(sat(1. - abs(yr + .42) * 2.2), 3.) * .16; float band = step(abs(abs(p.x) - 233.), 7.) + step(abs(abs(p.x) - 214.), 1.6);
    vec3 gold = vec3(.95, .56, .16) * (.10 + .95 * pow(sat(1. - abs(yr + .35)), 1.6)) + pow(sat(1. - abs(yr + .42) * 3.), 3.) * .8; wood = mix(wood, gold, sat(band)); vec2 kq = vec2(abs(p.x) - 249., y); float kr = length(kq) / 14.; vec3 kn = vec3(sign(p.x) * kq.x, kq.y, 0.) / 14.; kn.z = sqrt(sat(1. - kr * kr)); float kl = sat(dot(kn, normalize(vec3(-.45, -.6, .65)))); vec3 knob = vec3(.95, .56, .16) * (.08 + .95 * kl) + pow(kl, 14.) * .9;
    float rodon = smoothstep(aa, -aa, rod), knobon = smoothstep(1. + aa / 14., 1. - aa / 14., kr); col = mix(mix(col, wood, rodon), knob, knobon); on = max(max(on, rodon), knobon); float away = length(max(vec2(abs(p.x) - 226., abs(p.y) - high), 0.)), glow = exp(-away / 15.) * (.30 + .06 * sin(Now * 1.7)) * (1. - on) * smoothstep(1., .93, max(abs(uv.x - .5), abs(uv.y - .5)) * 2.); put(min(mix(vec3(1., .50, .12) * .8, col, on), 1.), sat(on + glow) * smoothstep(0., .12, Open)); }`],
});

export class Hud {
  /** box: the element that holds the words. ask(word): what the player wants of the rules. settings: hints, volume, muted, level … kept by main.js. */
  constructor(gfx, stage, box, settings, ask) {
    Object.assign(this, { gfx, stage, box, settings, ask, words: [], ghost: [1, 1], open: 0, now: 0, mouse: [-1, -1], click: false, keys: new Set(), online: false, trouble: '', crawls: false, note: '', noteUntil: 0, code: null, shown: null, small: false, silent: true });
    this.pen = document.createElement('canvas').getContext('2d'); this.sizes = new Map(); const gl = gfx.gl; this.logo = null; this.codeTex = gl.createTexture();
    addEventListener('pointermove', e => { this.mouse = [e.clientX, e.clientY]; }); addEventListener('click', e => { this.mouse = [e.clientX, e.clientY]; this.click = true; }); addEventListener('keydown', e => { if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { this.keys.add(e.key.toLowerCase()); if (e.key === ' ') e.preventDefault(); } });
  }
  /** The code for phones: rows of true and false. */
  setCode(rows) { this.code = rows; }
  setLogo(picture) { this.logo = this.gfx.texture(picture, { clamp: true }); }

  // ---------------------------------------------------------------- drawing toolbox
  measure(t, size, bold = false, spacing = 0) { const key = t + '|' + bold; let w = this.sizes.get(key); if (w === undefined) { this.pen.font = `${bold ? 700 : 400} 100px "EB Garamond", Georgia, serif`; w = this.pen.measureText(t).width / 100; if (this.sizes.size > 500) this.sizes.clear(); this.sizes.set(key, w); } return w * size * 1.173 + (t.length - 1) * size * spacing * .001; }
  text(t, x, y, size, c, { align = 0, bold = false, spacing = 0, shadow = true, alpha = 1, pop = 1 } = {}) {
    alpha = clamp(alpha, 0, 1); if (!t || alpha <= .01) return; const i = this.used++; let w = this.words[i]; if (!w) { w = this.words[i] = { e: document.createElement('span') }; this.box.append(w.e); } const s = w.e.style, S = this.S, set = (k, v) => { if (w[k] !== v) { w[k] = v; if (k === 'text') w.e.textContent = v; else s[k] = v; } };
    set('text', t); set('display', 'block'); set('fontSize', (size * 1.173 * S).toFixed(2) + 'px'); set('fontWeight', bold ? '700' : '400'); set('letterSpacing', spacing ? (size * spacing * .001 * S).toFixed(2) + 'px' : 'normal'); set('color', `rgb(${c.map(v => Math.round(clamp(v, 0, 1) * 255)).join()})`); set('opacity', alpha.toFixed(3)); set('textShadow', shadow ? `${1.5 * S}px ${2 * S}px ${1.5 * S}px rgba(0,0,0,.85)` : 'none');
    set('transform', `translate(${((x + (align === .5 && spacing ? size * spacing * .0005 : 0)) * S).toFixed(1)}px, ${(y * S).toFixed(1)}px) translate(${-align * 100}%, -50%) scale(${pop.toFixed(3)})`); set('transformOrigin', `${align * 100}% 50%`);
  }
  /** Centred, and smaller if it would not fit. */
  within(t, x, y, size, room, c, o = {}) { const need = this.measure(t, size); this.text(t, x, y, need > room ? size * room / need : size, c, { align: .5, ...o }); }
  paint(name, x, y, w, h, set) { const gl = this.gfx.gl; this.gfx.use(name, { Rect: [x, y, w, h], Room: [this.wide, this.high], Px: this.px, Now: this.now, Fade: 1, ...set }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  plate(x, y, w, h, { hover = 0, tint = Black, notch = 11, glass = .86, fade = 1 } = {}) { this.paint('hudPlate', x, y, w, h, { Hover: hover, Tint: tint, Notch: notch, Glass: glass, Fade: fade }); }
  icon(kind, x, y, r, Color, glow = 1, fade = 1, wide = .13) { this.paint('hudSigil', x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2, { Kind: kind, Color, Glow: glow, Fade: fade, Wide: wide }); }
  sigil(shape, block, x, y, r, c, glow, fade, wide) { this.icon(kindOf(shape) + (block ? 4 : 0), x, y, r, c, glow, fade, wide); }
  gem(x, y, r, on, c) { this.icon(on ? 8 : 9, x, y, r, c, on ? 1 : 0, on ? 1 : .5, on ? .1 : .12); }
  over(x, y, w, h) { const [a, b] = this.mouse.map(v => v / this.S); const o = a > x && b > y && a < x + w && b < y + h; if (o) this.hand = true; return o; }
  buttons(list, y) {
    const widths = list.map(b => this.measure(b[1], 21) + 78); let x = this.mid - (widths.reduce((a, w) => a + w + 12, -12)) / 2, run;
    list.forEach(([key, label, go], i) => { const w = widths[i], o = this.over(x, y, w, 50); this.plate(x, y, w, 50, { hover: o ? 1 : 0, notch: 9 }); this.text(key, x + 33, y + 25, 22, Gold, { align: .5, bold: true }); this.text(label, x + 62, y + 25, 21, o ? White : Soft); if (this.keys.has(key.toLowerCase()) || (o && this.click)) run = go; x += w + 12; }); run?.();
  }
  /** Where something in the world is on this sheet. */
  spot(p) { const w = this.gfx.where(p); return w.z > 0 ? [w.x * this.wide, w.y * this.high] : null; }
  tell(t) { this.note = t; this.noteUntil = this.now + 1.6; }

  // ---------------------------------------------------------------- before the duel
  drawLogo(y, w) { if (!this.logo) return; this.gfx.bind('tCloth', this.logo); this.paint('hudLogo', this.mid - w / 2, y - w * .1275, w, w * .25); }
  /** The code for phones, written on a scroll that rolls up when nobody needs it. */
  drawScroll(s, dt) {
    const small = this.learning || this.playing, wanted = this.code && this.online && this.free && (s.phase === 'Ready' || s.paused), same = this.shown === this.code && small === this.small; this.open = clamp(this.open + dt * (wanted && same ? 1 : -2.2), 0, 1);
    if (this.open <= 0 && wanted && !same) { this.small = small; if (this.shown !== this.code) { this.shown = this.code; const gl = this.gfx.gl, n = this.code.length, d = new Uint8Array(n * n * 4); this.code.forEach((r, y) => r.forEach((on, x) => { d[(y * n + x) * 4] = on ? 255 : 0; })); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.codeTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); } }
    if (this.open <= 0 || !this.shown) return; const k = this.small ? .66 : 1, un = ease(this.open), x = this.mid, y = this.small ? 262 : this.half + 494; this.gfx.bind('tMaskA', this.codeTex); this.paint('hudScroll', x - 270 * k, y - 330 * k, 540 * k, 660 * k, { N: this.shown.length, Open: Math.max(un, .02) }); this.gfx.bind('tMaskA', this.gfx.tex.tMaskA);
    if (this.small && this.open < 1) return; const o = { alpha: (un - .86) * 7.2, shadow: false }, second = s.f[0].here || s.f[1].here;
    if (this.small) return this.within(this.playing ? 'Lost your phone? Scan again' : 'Second wizard? Scan here', x, y - 248 * k, 25, 375 * k, Ink, o);
    this.within(second ? 'Second wizard, scan here' : 'Scan with your phone’s camera', x, y - 246, 33, 390, Ink, o); this.within('Your phone becomes the wand. Same Wi-Fi is best.', x, y + 226, 21, 392, Ink, o); this.within('If it asks to use motion, choose Allow.', x, y + 250, 20, 392, Ink, o);
  }
  drawBook(y) { Help.forEach(([shape, spell, block], i) => { const x = this.mid - 664 + i * 334, c = spellColor(shape); this.plate(x, y, 326, 84, { tint: dim(c, .5), notch: 10, glass: .8 }); this.sigil(shape, false, x + 48, y + 42, 19, c, .8); this.text(spell, x + 88, y + 27, 27, White); this.sigil(shape, true, x + 100, y + 59, 8.5, Gold, .3, 1, .16); this.text('block: ' + block, x + 120, y + 58, 19, Soft); }); }
  /** Who is standing there, and whether they are ready. */
  drawSeat(p, s) {
    const f = s.f[p], w = this.stage.wizards[p], at = this.spot([w.base[0], w.base[1], w.base[2] + 296]); if (!at) return; const c = w.color, computer = s.computer && f.here && f.name === 'Computer', under = computer ? s.level.toLowerCase() : !f.here ? 'waiting for a phone' : f.ready ? 'READY' : this.free ? 'here' : 'cast any spell to be ready', name = f.name.toUpperCase();
    const room = Math.max(230, this.measure(name, 31, false, 180) + 60, this.measure(under, 20) + 50), x = clamp(at[0], room / 2 + 8, this.wide - room / 2 - 8), y = at[1]; this.plate(x - room / 2, y - 40, room, 80, { hover: f.ready ? .5 : 0, tint: dim(c, f.here ? .55 : .15), notch: 10, glass: .74 });
    this.text(name, x, y - 14, 31, f.here ? mix(c, White, .6) : Dim, { align: .5, spacing: 180 }); this.text(under, x, y + 18, 20, f.ready ? Gold : Soft, { align: .5, bold: f.ready, spacing: f.ready ? 180 : 0 });
  }
  drawLesson(p, s) {
    const f = s.f[p], l = f.lesson; if (!l) return; const c = spellColor(l.shape), x = this.mid + (p ? 520 : -520); this.plate(x - 260, 64, 520, 190, { tint: dim(c, .45), notch: 14, glass: .82 }); this.text(`${f.name}   ·   lesson ${Math.min(l.step + 1, l.steps)} of ${l.steps}`, x, 96, 22, Soft, { align: .5 });
    this.text(l.title.toUpperCase(), x, 140, 42, mix(c, White, .55), { align: .5, spacing: 120 }); this.within(l.todo, x, 184, 27, 480, White); for (let i = 0; i < l.steps; i++) this.gem(x + (i - (l.steps - 1) / 2) * 27, 223, i === l.step ? 9 + Math.sin(this.now * 5) : 7, i <= l.step, i === l.step ? White : Gold);
  }

  // ---------------------------------------------------------------- the duel
  drawFighter(p, s, dt) {
    const f = s.f[p], long = 640, x = p ? this.wide - 56 - long : 56, c = this.stage.wizards[p].color; this.ghost[p] = f.hp > this.ghost[p] ? f.hp : Math.max(f.hp, this.ghost[p] - dt * .28); const edge = p ? x + long - 4 : x + 4, far = p ? x + 4 : x + long - 4, into = p ? -1 : 1;
    this.text(f.name.toUpperCase(), edge, 40, 31, mix(c, White, .6), { align: p, spacing: 220 }); this.text(s.computer && !s.demo && f.name === 'Computer' ? s.level.toLowerCase() : f.beginner ? 'beginner help' : '', far, 43, 20, Dim, { align: 1 - p });
    this.paint('hudBar', x, 64, long, 34, { Color: dim(c, f.hp < .25 ? 1.1 + .5 * Math.sin(this.now * 9) : .95), Fill: f.hp, Ghost: this.ghost[p], Flip: p }); this.paint('hudBar', x, 105, long, 15, { Color: [.24, .26, 1], Fill: f.mana, Ghost: 0, Flip: p });
    const { roundsToWin: n, spells } = this.stage.rules; for (let i = 0; i < n; i++) this.gem(edge + into * (12 + i * 30), 146, 11, i < f.wins, i < f.wins ? Gold : White);
    spells.forEach(({ Shape: shape, mana }, i) => { const can = f.mana >= mana - .001, waiting = f.charging === shape; this.sigil(shape, false, far - into * (16 + (spells.length - 1 - i) * 42), 148, 10.5, spellColor(shape), waiting ? 1.4 + Math.sin(this.now * 14) : can ? .9 : 0, can || waiting ? 1 : .26, .15); });
  }
  /** Over each spell: its shape, the movement that blocks it, and a ring that closes until it lands. */
  drawSpells() {
    const taken = []; for (const v of this.stage.spells) {
      if (v.learner === v.from) continue; const at = this.spot([v.pos[0], v.pos[1], v.pos[2] + 112]); if (!at) continue; for (const t of taken) if (Math.abs(t[0] - at[0]) < 190 && Math.abs(t[1] - at[1]) < 104) at[1] = t[1] - 106; taken.push(at); const c = spellColor(v.shape), [x, y] = at; // two close together: one above the other
      if (v.broken) { this.sigil(v.shape, false, x, y, 20, c, 0, .35); this.text('×', x, y - 4, 84, [1, .10, .06], { align: .5, bold: true }); continue; }
      const from = 1.15, hints = this.settings.hints, now = v.left < v.window, rx = hints ? x + 40 : x; // seconds before landing at which the ring appears, the same for every spell so that it can be learnt
      this.paint('hudRing', rx - 84, y - 84, 168, 168, { Near: Math.max(v.left, 0) / from, Zone: v.window / from, Fade: clamp((from + .15 - v.left) * 6, .45, 1), Color: mix(c, White, .5) }); if (hints) this.sigil(v.shape, false, x - 70, y, 19, c); this.sigil(v.shape, hints, rx, y, hints ? 14.5 : 16, now ? Gold : hints ? White : c, now ? 1.5 : .6, 1, .17);
    }
  }
  /** Words over the wizards; higher where a plate with their name hangs, and under the card in a lesson. */
  drawTexts(plates, s) {
    for (const t of this.stage.texts) { const w = this.stage.wizards[t.player], at = this.spot([w.base[0], w.base[1], w.base[2] + 296]); if (!at) continue; const k = t.age / t.life, pop = 1 + .5 * Math.exp(-t.age * 16), half = this.measure(t.text, t.size, true, 60) * pop / 2 + 30; let x = clamp(at[0], half, this.wide - half), y = at[1] - 34 * k - (plates ? 100 : 0); if (s.f[t.player].lesson) { x = this.mid + (t.player ? 520 : -520); y = 300; } this.text(t.text, x, y, t.size, t.c, { align: .5, bold: true, spacing: 60, alpha: (1 - k) * 2.2, pop }); }
  }
  drawResults(s) {
    const [a, b] = s.f, k = ease((this.stage.overAge - 1.6) * 1.4), y = this.low + 700 + 40 * (1 - k), m = this.mid, win = this.stage.winner; if (k <= 0) return; this.plate(m - 330, y, 660, 216, { tint: win >= 0 ? dim(this.stage.wizards[win].color, .35) : Black, notch: 14, glass: .8, fade: k }); const o = { align: .5, alpha: k };
    this.text(a.name.toUpperCase(), m - 200, y + 36, 25, mix(Azure, White, .6), { ...o, spacing: 120 }); this.text(b.name.toUpperCase(), m + 200, y + 36, 25, mix(Crimson, White, .6), { ...o, spacing: 120 }); let row = y + 76;
    for (const [what, i, j] of [['spells cast', a.casts, b.casts], ['blocked', a.blocks, b.blocks], ['sent back', a.perfects, b.perfects]]) { this.text(what, m, row, 23, Soft, o); this.text(String(i), m - 200, row, 29, i > j ? Gold : White, { ...o, bold: true }); this.text(String(j), m + 200, row, 29, j > i ? Gold : White, { ...o, bold: true }); row += 34; }
    if (s.rally > 0) this.text(`longest rally: ${s.rally}`, m, row + 6, 23, Gold, o);
  }

  draw(dt) {
    const gl = this.gfx.gl, W = innerWidth, H = innerHeight, st = this.stage, s = st.state; this.S = Math.min(H / 1080, W / 1400); this.wide = W / this.S; this.high = H / this.S; this.mid = this.wide / 2; this.half = (this.high - 1080) / 2; this.low = this.high - 1080; this.px = .8 * this.high / this.gfx.canvas.height; this.now += dt; this.used = 0; this.hand = false;
    this.playing = st.playing; this.learning = !!(s.f[0].lesson || s.f[1].lesson); this.free = !s.f[0].here || !s.f[1].here; const front = s.phase === 'Ready', m = this.mid;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.gfx.canvas.width, this.gfx.canvas.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.gfx.empty); this.gfx.bind('tNoise', this.gfx.tex.tNoise);
    if (!front) { this.drawFighter(0, s, dt); this.drawFighter(1, s, dt); } this.drawSpells();
    if (front) { if (this.learning) { this.drawLesson(0, s); this.drawLesson(1, s); if (!this.free) this.drawLogo(92, 640); } else { this.drawLogo(98 + this.half * .5, 1000); this.drawSeat(0, s); this.drawSeat(1, s); this.drawBook(this.low + 842); } }
    this.drawScroll(s, dt); this.drawTexts(front && !this.learning, s);
    if (s.phase === 'Countdown' && !s.paused) { const k = s.left % 1; this.text(`ROUND ${s.round}`, m, 330, 50, Soft, { align: .5, spacing: 380 }); this.text(String(Math.ceil(s.left)), m, 465, 190, White, { align: .5, alpha: k * 2.5, pop: 1 + .32 * k ** 4 }); }
    if (s.phase === 'RoundOver' && !s.paused && st.winner >= 0) this.text(`${s.f[st.winner].name.toUpperCase()} TAKES THE ROUND`, m, this.low + 800, 52, mix(st.wizards[st.winner].color, White, .6), { align: .5, spacing: 200 });
    if (st.fightAge < 1.1) this.text('DUEL', m, 400, 170, Gold, { align: .5, bold: true, spacing: 200, alpha: (1.1 - st.fightAge) * 1.8, pop: 1 + .24 * st.fightAge }); if (s.phase === 'MatchOver') this.drawResults(s);
    if (this.playing && st.rally > 1) this.text(`RALLY ×${st.rally}`, m, 232, 34 + 5 * Math.min(st.rally, 8), Gold, { align: .5, bold: true, spacing: 160, alpha: 2.4 - st.rallyAge * 1.2, pop: 1 + .6 * Math.exp(-st.rallyAge * 9) });
    const notice = front && this.free && this.crawls ? 'Slow picture? Turn on graphics acceleration in this browser’s settings' : front && this.free && !this.online ? this.trouble || 'Waking the magic…' : s.notice; if (notice && ((this.open <= 0 && !this.learning) || s.paused)) { const y = front ? this.half + 494 : s.paused ? this.half + 520 : this.low + 655, room = Math.min(this.measure(notice, 38), this.wide - 160); this.plate(m - room / 2 - 44, y - 40, room + 88, 80, { notch: 12 }); this.within(notice, m, y - 1, 38, room, White); }
    this.controls(s); for (let i = this.used; i < this.words.length; i++) { const w = this.words[i]; if (w.display !== 'none') w.e.style.display = w.display = 'none'; } document.body.style.cursor = this.hand ? 'pointer' : this.playing && !s.paused ? 'none' : 'default'; this.click = false; this.keys.clear(); this.gfx.now = null;
  }

  // ---------------------------------------------------------------- buttons and settings
  controls(s) {
    const ask = w => () => this.ask(w), k = this.keys, set = this.settings, list = [];
    if (this.playing && s.demo) list.push(['D', 'Stop the demo', ask('new')]);
    else if (this.playing && s.paused) { if (!this.free) list.push(['P', 'Go on', ask('pause')]); list.push(['R', 'New match', ask('new')]); }
    else if (!this.playing) { const anyone = (s.f[0].here || s.f[1].here) && !s.demo; list.push(['C', s.computer ? 'Play a friend' : 'Play the computer', ask('computer')]); if (s.computer) list.push(['L', 'Computer: ' + s.level.toLowerCase(), ask('level')]); if (anyone) list.push(['T', this.learning ? 'End the lesson' : 'Teach me the spells', ask('learn')]); list.push(['D', 'Watch a demo', ask('demo')], ['R', 'New match', ask('new')]); }
    else if (k.has('p') || k.has(' ')) this.ask('pause'); else if (k.has('r')) this.ask('new');
    this.buttons(list, this.low + 955);
    const loud = d => { set.volume = clamp(Math.round((set.volume + d) * 10) / 10, 0, 1); set.muted = false; this.tell(`Volume ${Math.round(set.volume * 100)}%`); set.save(); };
    const row = [['H', `block hints: ${set.hints ? 'on' : 'off'}`, () => { set.hints = !set.hints; this.tell(set.hints ? 'Block hints on' : 'Block hints off'); set.save(); }], ['M', this.silent ? 'sound: click anywhere' : `sound: ${set.muted ? 'off' : 'on'}`, () => { if (!this.silent) { set.muted = !set.muted; this.tell(set.muted ? 'Sound off' : 'Sound on'); set.save(); } }], ['−', '', () => loud(-.1)], ['+', `volume: ${Math.round(set.volume * 100)}%`, () => loud(.1)], ['G', `graphics: ${set.quality()}`, () => this.tell('Graphics: ' + set.next())], ...(set.canFill ? [['F', 'full screen', () => set.fill()]] : [])];
    if (k.has('-')) k.add('−'); if (k.has('=')) k.add('+'); const show = !this.playing, gap = 34, widths = row.map(([a, b]) => this.measure(a, 19) + (b ? 10 + this.measure(b, 19) : 0)); let x = m0(this.mid, widths, gap), run; const y = this.low + 1041;
    row.forEach(([key, label, go], i) => { const w = widths[i], o = show && this.over(x - 8, y - 16, w + 16, 32); if (show) { this.text(key, x, y, 19, o ? White : Gold, { alpha: .85 }); if (label) this.text(label, x + this.measure(key, 19) + 10, y, 19, o ? White : Soft, { alpha: .8 }); } if (k.has(key.toLowerCase()) || (o && this.click)) run = go; x += w + gap; }); run?.();
    if (this.now < this.noteUntil) this.text(this.note, this.mid, this.low + 924, 30, Gold, { align: .5, alpha: (this.noteUntil - this.now) * 3 });
  }
}
const m0 = (mid, widths, gap) => mid - widths.reduce((a, w) => a + w + gap, -gap) / 2;
