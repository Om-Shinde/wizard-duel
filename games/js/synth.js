// Every sound of the games, worked out by the computer itself: nothing to load, and any note can be played.
export class Synth {
  constructor() { this.kept = {}; const Any = window.AudioContext || window.webkitAudioContext; if (!Any) return; const c = this.c = new Any({ latencyHint: 'interactive' }); this.out = c.createGain(); const soft = c.createDynamicsCompressor(); soft.threshold.value = -12; soft.ratio.value = 5; soft.attack.value = .003; soft.release.value = .16; this.out.connect(soft); soft.connect(c.destination); }
  get awake() { return this.c?.state === 'running'; }
  wake() { if (this.c && !this.awake) this.c.resume().catch(() => {}); }
  mute(on) { if (this.c) this.out.gain.value = on ? 0 : 1; }
  /** The recipe of a sound, cooked once: seconds long, f(t, i, r) gives the wave. */
  #cook(key, seconds, f) { if (this.kept[key]) return this.kept[key]; const r = this.c.sampleRate, b = this.c.createBuffer(1, Math.ceil(seconds * r), r), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = f(i / r, i, r); const tail = Math.min(d.length, r * .02 | 0); for (let i = 0; i < tail; i++) d[d.length - 1 - i] *= i / tail; return this.kept[key] = b; }
  #run(b, volume, at, pitch = 1, pan = 0) { const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = pitch; g.gain.value = volume; s.connect(g); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.out); } else g.connect(this.out); s.start(Math.max(c.currentTime, at ?? 0)); return s; }
  /** One of the sounds below; later: seconds from now. */
  play(name, volume = 1, { later = 0, pitch = 1, pan = 0 } = {}) { if (!this.awake || !Sounds[name]) return; const [seconds, make] = Sounds[name]; this.#run(this.kept[name] ?? this.#cook(name, seconds, make()), volume, this.c.currentTime + later, pitch, pan); }
  /** A plucked string: a burst of noise that goes round and round and loses its edge. */
  pluck(midi, volume = 1, later = 0, seconds = 1.8, bright = .5) {
    if (!this.awake) return; const key = `p${midi},${seconds},${bright}`;
    if (!this.kept[key]) { const r = this.c.sampleRate, n = r / hz(midi), len = Math.floor(n), part = n - len, ring = new Float32Array(len + 2); let low = 0; for (let i = 0; i < ring.length; i++) { low += (Math.random() * 2 - 1 - low) * (.25 + bright * .6); ring[i] = low; } let k = 0, last = 0; const size = ring.length - 1, keep = Math.pow(.001, 1 / (seconds * 1.1 * hz(midi))); this.#cook(key, seconds, () => { const a = ring[k], b = ring[(k + 1) % size], v = a + (b - a) * part * .5; ring[k] = (v * (.5 + bright * .3) + last * (.5 - bright * .3)) * keep; last = v; k = (k + 1) % size; return v * 1.3; }); }
    this.#run(this.kept[key], volume, this.c.currentTime + later);
  }
  strum(notes, volume = 1, up = false, later = 0, seconds) { (up ? notes.slice(-4).reverse() : notes).forEach((n, i) => this.pluck(n, volume * (up ? .3 : .36), later + i * (up ? .009 : .013), seconds)); }
  piano(midi, volume = 1, later = 0) { if (!this.awake) return; const f = hz(midi) * 2 * Math.PI, d = 2.2 + (60 - midi) * .02; this.#run(this.kept['k' + midi] ?? this.#cook('k' + midi, 1.7, t => { let v = 0; for (let h = 1; h < 7; h++) v += Math.sin(f * h * t * (1 + h * h * .00015)) * Math.exp(-t * (d + h * .9)) / (h * h * .7 + .3); return v * .5 * Math.min(1, t * 400); }), volume, this.c.currentTime + later); }
  bass(midi, volume = 1, later = 0, long = .5) { if (!this.awake) return; const f = hz(midi) * 2 * Math.PI; this.#run(this.kept[`b${midi},${long}`] ?? this.#cook(`b${midi},${long}`, long, t => Math.tanh((Math.sin(f * t) + .4 * Math.sin(2 * f * t) + .15 * Math.sin(3 * f * t)) * 1.3) * .5 * Math.min(1, t * 200) * Math.exp(-t * 1.6)), volume, this.c.currentTime + later); }
}
export const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const noise = () => Math.random() * 2 - 1, low = k => { let v = 0; return (x, a = k) => (v += (x - v) * a); }, tau = 2 * Math.PI, ring = (t, fs, d) => fs.reduce((s, [f, a, q = 1]) => s + Math.sin(tau * f * t) * a * Math.exp(-t * d * q), 0);
const sweep = (from, to, speed) => { let ph = 0; return (t, r) => { ph += (to + (from - to) * Math.exp(-t * speed)) / r; return Math.sin(tau * ph); }; };
const Sounds = {
  // Wild West
  gun: [1.6, () => { const a = low(.5), b = low(.06), s = sweep(190, 38, 26); return (t, i, r) => Math.tanh((a(noise()) * Math.exp(-t * 26) * 2.6 + b(noise()) * Math.exp(-t * 4.2) * 2.4 + s(t, r) * Math.exp(-t * 11) * 1.6)) * .95; }],
  ricochet: [.8, () => { const s = sweep(3400, 900, 4), a = low(.6); return (t, i, r) => s(t, r) * Math.exp(-t * 6) * .3 + a(noise()) * Math.exp(-t * 60) * .5; }],
  click: [.09, () => t => ring(t, [[2600, .5], [4100, .3], [900, .4]], 90) + noise() * Math.exp(-t * 300) * .3],
  bell: [3.6, () => t => ring(t, [[523, .5], [1046, .34, 1.4], [1318, .22, 1.8], [1741, .2, 2.6], [2637, .16, 4], [262, .22, .6]], 1.3) + noise() * Math.exp(-t * 200) * .25],
  thud: [.4, () => { const s = sweep(130, 45, 20), a = low(.1); return (t, i, r) => s(t, r) * Math.exp(-t * 14) + a(noise()) * Math.exp(-t * 18) * 1.3; }],
  heart: [.5, () => { const s = sweep(80, 42, 14), u = sweep(70, 40, 14); return (t, i, r) => (s(t, r) * Math.exp(-t * 18) + (t > .19 ? u(t - .19, r) * Math.exp(-(t - .19) * 20) * .8 : 0)) * .9; }],
  crow: [.9, () => { let ph = 0; const a = low(.45); return (t, i, r) => { const k = t % .42, on = t < .84 && k < .27 ? Math.sin(k / .27 * Math.PI) : 0; ph += (620 + 160 * Math.sin(k * 11) + noise() * 90) / r; return a(((ph % 1) * 2 - 1) * on * .55 + noise() * on * .15); }; }],
  bottle: [.7, () => { const fs = [...Array(7)].map((_, i) => [1900 + i * 730 + Math.random() * 300, .16, 1 + i * .4]); return t => noise() * Math.exp(-t * 45) * .6 + ring(t, fs, 9) + (t > .12 ? ring(t - .12, fs.map(([f, a, q]) => [f * 1.2, a * .6, q]), 14) : 0); }],
  creak: [.8, () => { let ph = 0; return (t, i, r) => { ph += (95 + 60 * Math.sin(t * 5)) / r; return Math.pow(Math.max(0, Math.sin(tau * ph)), 14) * Math.sin(t / .8 * Math.PI) * .5 * Math.sin(tau * 700 * t); }; }],
  coin: [.7, () => t => ring(t, [[2093, .3], [3136, .25], [5200, .15, 2]], 7)],
  // Drums
  kick: [.4, () => { const s = sweep(170, 48, 34); return (t, i, r) => Math.tanh(s(t, r) * Math.exp(-t * 9) * 1.7) * .95 + noise() * Math.exp(-t * 400) * .25; }],
  snare: [.32, () => { const s = sweep(260, 175, 30); let p = 0; return (t, i, r) => { const n = noise(), h = n - p; p = n; return h * .5 * Math.exp(-t * 17) + s(t, r) * Math.exp(-t * 24) * .55; }; }],
  hat: [.09, () => { let p = 0; return t => { const n = noise(), h = n - p; p = n; return h * .32 * Math.exp(-t * 55); }; }],
  tom: [.5, () => { const s = sweep(210, 105, 16); return (t, i, r) => s(t, r) * Math.exp(-t * 8) * .9 + noise() * Math.exp(-t * 90) * .2; }],
  floor: [.7, () => { const s = sweep(135, 68, 13); return (t, i, r) => Math.tanh(s(t, r) * Math.exp(-t * 6) * 1.4) * .95 + noise() * Math.exp(-t * 90) * .2; }],
  ride: [1.3, () => { let p = 0; return t => { const n = noise(), h = n - p; p = n; return h * .1 * Math.exp(-t * 6) + ring(t, [[2960, .16], [4730, .12], [6120, .08]], 3.2) + ring(t, [[5400, .25]], 40); }; }],
  rim: [.09, () => t => ring(t, [[820, .5], [1710, .45], [2400, .2]], 60) + noise() * Math.exp(-t * 200) * .3],
  crash: [1.8, () => { let p = 0; return t => { const n = noise(), h = n - p; p = n; return (h * .4 + ring(t, [[3170, .05], [4410, .05], [5230, .04]], 1)) * Math.exp(-t * 2.8); }; }],
  stick: [.06, () => t => ring(t, [[1900, .6], [2900, .3]], 80)], chuck: [.06, () => { const a = low(.35); return t => a(noise()) * Math.exp(-t * 70) * .7; }],
  // The party
  zap: [.6, () => { let ph = 0; return (t, i, r) => { ph += (900 * Math.exp(-t * 6) + 60 + noise() * 260) / r; return ((ph % 1) * 2 - 1) * Math.exp(-t * 6) * .5; }; }],
  growl: [1.1, () => { let ph = 0; const a = low(.18); return (t, i, r) => { ph += (62 + 14 * Math.sin(t * 40) + noise() * 14) / r; return a((ph % 1) * 2 - 1 + noise() * .5) * Math.sin(Math.min(1, t / 1.1) * Math.PI) * 1.4; }; }],
  boom: [2, () => { const a = low(.09), s = sweep(120, 26, 7); return (t, i, r) => Math.tanh(a(noise()) * Math.exp(-t * 3) * 5 + s(t, r) * Math.exp(-t * 3.4) * 1.7) * .95; }],
  tick: [.05, () => t => ring(t, [[1200, .6], [2400, .3]], 110)], whoosh: [.35, () => { const a = low(.2); return t => a(noise(), .08 + .4 * Math.sin(t / .35 * Math.PI)) * Math.sin(t / .35 * Math.PI) * .9; }],
  good: [.5, () => t => ring(t, [[784, .3]], 8) + (t > .09 ? ring(t - .09, [[1175, .3]], 8) : 0)], bad: [.5, () => { let ph = 0; return (t, i, r) => { ph += (170 - t * 90) / r; return ((ph % 1) * 2 - 1) * Math.exp(-t * 5) * .3; }; }],
  cheer: [2.6, () => { const a = low(.22), b = low(.05); return t => (a(noise()) - b(noise())) * Math.min(1, t * 5) * Math.exp(-t * 1.1) * (.8 + .2 * Math.sin(t * 31)) * 1.1; }],
  pop: [.12, () => { const s = sweep(700, 300, 40); return (t, i, r) => s(t, r) * Math.exp(-t * 32) * .6; }],
};
