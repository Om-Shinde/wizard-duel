// The air band. Nobody can play a wrong note: the song knows the notes, the players bring the timing. Whoever stops playing leaves a hole in the music.
import { Songs, Levels, Kits, Kick, write, part } from './songs.js';
import { Stage3D } from './stage3d.js';
import { spot, keyAt, Size } from './close.js';
const drumSpot = (d, y) => { const p = spot(d); return [p[0], p[1] + y, p[2] - (d.metal ? .2 : .28)]; }; // the name stands on the near side of the drum
const Kinds = { guitar: { art: '🎸', name: 'Guitar', mode: 'strum', how: 'Strum the air beside you' }, drums: { art: '🥁', name: 'Drums', mode: 'drum', how: 'Hold it like a stick. Point at a drum, then hit it' }, keys: { art: '🎹', name: 'Keys', mode: 'lean', how: 'Lean left and right to catch the notes' } };
let stage; // the 3D picture is made once and kept
const Good = .085, Ok = .19, Ahead = 2.1, Titles = [[.93, 'Superstar'], [.8, 'Headliner'], [.6, 'Local hero'], [.35, 'Garage talent'], [0, 'Air player']];

export class Band {
  constructor(app) { this.app = app; this.phase = 'pick'; this.song = Songs[0]; this.crew = []; this.energy = .4; this.sparks = []; }
  start() { try { stage ??= new Stage3D(document.getElementById('stage')); stage.canvas.hidden = false; } catch (e) { console.warn('no 3D: ' + e.message); stage = null; } for (const p of this.app.here.slice(0, 6)) this.add(p); for (const p of this.app.here.slice(6)) this.app.show(p, { art: '👏', big: 'You are the crowd', hint: 'Six can play at once' }); this.pages(); }
  stop() { if (stage) stage.canvas.hidden = true; }
  add(p) { const n = this.crew.length; this.crew.push({ p, what: ['guitar', 'drums', 'keys'][n % 3], level: 0, set: false, x: .5, arm: 0, aim: [0, 0], turn: [0, 0], struck: {} }); }
  join(p) { if (this.phase !== 'pick' || this.crew.length >= 6) return; this.add(p); this.pages(); }
  left(p) { this.crew = this.crew.filter(c => c.p !== p); if (!this.crew.length) return this.app.menu(); if (this.phase === 'pick') this.pages(); }
  pages() {
    for (const c of this.crew) this.app.show(c.p, c.set ? { art: Kinds[c.what].art, big: 'Ready!', hint: 'Waiting for: ' + (this.crew.filter(q => !q.set).map(q => q.p.name).join(', ') || 'nobody'), buttons: [{ do: 'change', say: 'Change something' }] } : {
      art: '', big: 'Your instrument', hint: Kinds[c.what].how, across: 3, buttons: [...Object.entries(Kinds).map(([k, v]) => ({ do: 'what ' + k, say: v.art + ' ' + v.name, on: c.what === k })), { label: 'How hard?' }, ...Levels.map((l, i) => ({ do: 'level ' + i, say: l, on: c.level === i })), { label: 'The song, for everyone' }, ...Songs.map(s => ({ do: 'song ' + s.key, say: s.name, on: this.song === s })), { do: 'set', say: 'I am ready', main: true }] });
  }
  hear(p, m, age) {
    const c = this.crew.find(c => c.p === p); if (!c) return;
    if (m.t === 'b' && this.phase === 'pick') { const [w, v] = String(m.do).split(' '); if (w === 'what' && Kinds[v]) c.what = v; if (w === 'level' && Levels[v]) c.level = +v; if (w === 'song') this.song = Songs.find(s => s.key === v) ?? this.song; if (w === 'set') c.set = true; if (w === 'change') c.set = false; if (this.crew.every(c => c.set)) return this.play(); this.pages(); }
    if (m.t === 'x') c.x = Math.max(0, Math.min(1, +m.x || 0)); if (m.t === 'aim' && Array.isArray(m.a)) c.aim = [+m.a[0] || 0, +m.a[1] || 0]; if (m.t === 'hit') this.hit(c, age, m); if (m.t === 'tap' && c.what === 'keys') this.press(c, age);
  }
  /** The song's own clock runs on the sound card, so that nothing drifts apart. */
  get now() { const c = this.app.synth.c; return (this.app.synth.awake ? c.currentTime : this.app.t) - this.zero; }
  play() {
    const s = this.sheet = write(this.song), sy = this.app.synth; this.phase = 'play'; this.zero = 0; const lead = 4 * s.beat + (this.crew.some(c => c.what === 'drums') ? 3.4 : 1.6); this.zero = this.now + lead; this.aimed = lead - 1.8; this.lead = lead; this.onCard = sy.awake; this.sent = -5; this.energy = .4; this.done = false;
    const drummers = this.crew.filter(c => c.what === 'drums'); for (const c of this.crew) { c.notes = this.song.jam ? [] : part(s, c.what, c.level, drummers.length > 1 && c.what === 'drums' ? drummers.indexOf(c) % 2 : null); c.score = 0; c.run = c.best = 0; c.off = []; c.word = null; c.next = 0; c.caught = 0; c.kit = Kits[c.level]; c.turn = [0, 0]; c.slips = []; const drum = c.what === 'drums', jam = this.song.jam; this.app.show(c.p, { mode: Kinds[c.what].mode, opt: { color: c.p.color, settle: this.aimed }, art: Kinds[c.what].art, big: c.what === 'guitar' ? 'Strum!' : drum ? 'Point at the screen' : jam ? 'Lean and tap!' : 'Catch!', hint: drum ? (drummers.length > 1 ? (drummers.indexOf(c) % 2 ? 'You have the cymbals. ' : 'You have the drums. ') : '') + 'Then turn to a drum and hit it. A thumb tap is the big foot drum' : jam && c.what === 'keys' ? 'Lean to choose the note, tap to play it' : Kinds[c.what].how, buttons: drum ? [{ do: 'center', say: 'Drums drifted away? Point at the middle, tap here' }] : [] }); }
    this.alone = Object.keys(Kinds).filter(k => !this.crew.some(c => c.what === k)); // the computer plays what is missing, quietly
    this.spare = this.alone.map(k => [k, part(s, k, 1, null), 0]); this.bots = Object.fromEntries(this.alone.map(k => [k, { what: k, bot: true, color: '#8d9ab0', arm: 0, x: .5, kit: Kits[1], aim: [0, 20], struck: {}, dir: -1 }])); this.feet = this.crew.some(c => c.what === 'drums' && c.level === 2) ? [] : s.chords.flatMap((_, b) => [0, 2, 2.5].map(k => (b * 4 + k) * s.beat)); this.foot = 0; this.bass = s.chords.flatMap((_, b) => [[b * 4, 1.8], [b * 4 + 2, 1.3], [b * 4 + 3, .8]].map(([k, long]) => ({ t: k * s.beat, long: long * s.beat, midi: s.root(b) + (k % 4 === 3 ? 7 : 0) }))); this.low = 0; this.hats = 0; this.sticks = 0;
  }
  /** Which drum the stick is over. Sideways counts most, the height helps. The game learns where this player's middle is, as sensors drift. */
  over(c, yaw = c.aim[0], pitch = c.aim[1]) { const y = yaw - c.turn[0], p = pitch - c.turn[1]; let best, d = 1e9; for (const q of c.kit) { const e = Math.abs(y - q.yaw) + .4 * Math.abs(p - (q.high ? 24 : -4)); if (e < d) { d = e; best = q; } } return [best, y - best.yaw]; }
  /** What a hand did, age seconds ago. The game learns whether somebody is always a bit early or late, and forgives it. */
  hit(c, age, m) {
    if (this.phase !== 'play' || !c.notes || c.what === 'keys') return; const drums = c.what === 'drums', v = .55 + .45 * (m.v ?? .7); c.arm = 1; c.dir = m.d ?? 0; let pad = null, off = 0;
    if (drums) { if (m.kick) pad = Kick; else { if (m.a) c.aim = [+m.a[0] || 0, +m.a[1] || 0]; [pad, off] = this.over(c); } c.struck[pad.drum] = 1; }
    const lean = c.off.length > 5 ? Math.max(-.13, Math.min(.13, [...c.off].sort((a, b) => a - b)[c.off.length >> 1])) : 0, t = this.now - age - lean;
    let best = null; for (let i = c.next; i < c.notes.length && c.notes[i].t < t + Ok; i++) { const n = c.notes[i], far = Math.abs(n.t - t) + (drums && n.drum !== pad.drum ? 1 : 0); if (!n.got && Math.abs(n.t - t) < Ok && (!best || far < best.far)) best = { n, far, d: n.t - t }; }
    if (drums && best && !m.kick) { const q = c.kit.find(d => d.drum === best.n.drum); if (q) { const s = c.slips; s.push(c.aim[0] - c.turn[0] - q.yaw); if (s.length > 5) s.shift(); const mid = [...s].sort((a, b) => a - b)[s.length >> 1]; if (s.length > 4 && Math.abs(mid) > 9 && s.every(e => Math.abs(e - mid) < 13)) { c.turn[0] += mid; c.slips = []; } } } // always beside it by the same amount: then it is the sensor that has drifted, not the player
    const right = best && (!drums || best.n.drum === pad.drum), count = best && (right || c.level === 0 && !m.kick);
    if (drums) this.drum(pad, v, off, count ? Math.max(0, best.n.t - this.now) : 0); // a real kit: whatever is hit is heard
    if (!count) { if (!drums) { if (this.song.jam) { this.sound('guitar', { bar: Math.max(0, Math.floor(this.now / this.sheet.beat / 4)) }, v, 0, m.d === 1); this.energy = Math.min(1, this.energy + .01); } else this.app.synth.play('chuck', .28); } else if (best && !m.kick) c.word = [best.n.drum === 'kick' ? '' : 'other drum', this.app.t, 0]; if (this.song.jam) { this.energy = Math.min(1, this.energy + .01); c.score += 10; } return; }
    c.off.push(-best.d + lean); if (c.off.length > 14) c.off.shift(); if (drums && right && !m.kick && Math.abs(off) < 20) c.turn[0] += off * .08;
    this.take(c, best.n, right && Math.abs(best.d) < Good ? 2 : 1); if (!drums) this.sound('guitar', best.n, v, Math.max(0, best.n.t - this.now), m.d === 1);
  }
  /** The middle of a drum sounds full, the edge hard and thin. */
  drum(pad, v, off, later) { const sy = this.app.synth, edge = Math.min(1, Math.abs(off) / 11), pan = pad.yaw / 90; if (pad.metal) return sy.play(pad.drum, v * (pad.drum === 'hat' ? .8 : .75), { later, pan, pitch: 1 + (edge - .4) * .1 }); sy.play(pad.drum, v * (1 - edge * .35), { later, pan, pitch: 1 + edge * .09 }); if (edge > .62) sy.play('rim', v * edge * .7, { later, pan }); }
  press(c, age) { if (this.phase === 'play' && this.song.jam) { const steps = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79]; c.arm = 1; this.energy = Math.min(1, this.energy + .01); c.score += 10; return this.app.synth.piano(steps[Math.min(9, c.x * 10 | 0)], .9); } if (this.phase !== 'play' || c.level < 2) return; const t = this.now - age, n = c.notes.find(n => !n.got && Math.abs(n.t - t) < Ok); if (n && this.under(c, n)) { this.take(c, n, Math.abs(n.t - t) < Good ? 2 : 1); this.sound('keys', n, 1, Math.max(0, n.t - this.now)); } else this.app.synth.play('chuck', .3); }
  under(c, n) { return Math.abs(n.x - c.x) < [.13, .1, .075][c.level]; }
  take(c, n, how) { n.got = how; c.caught += how / 2; c.run++; c.best = Math.max(c.best, c.run); c.score += how * 50 * Math.min(4, 1 + (c.run / 10 | 0)); c.word = [how > 1 ? 'PERFECT' : 'GOOD', this.app.t, how]; this.energy = Math.min(1, this.energy + .012 * how); for (let i = 0; i < how * 5; i++) this.sparks.push({ c, x: 0, y: 0, vx: (Math.random() - .5) * 420, vy: -Math.random() * 420 - 80, a: 1, n }); }
  sound(what, n, v, later = 0, up = false) {
    const sy = this.app.synth, b = this.sheet.beat; if (what === 'guitar') { sy.strum(this.sheet.shape(n.bar), v * (this.song.power ? 1.15 : .95), up || n.up, later, this.song.power ? .9 : 1.7); }
    if (what === 'drums') { sy.play(n.drum, v * (n.drum === 'hat' ? .6 : .95), { later }); if (n.drum === 'crash') sy.play('kick', v, { later }); }
    if (what === 'keys') { sy.piano(n.midi, v * .85, later); if (n.midi < 74) sy.piano(n.midi + 12, v * .25, later); for (const a of n.also ?? []) sy.piano(a.midi, v * .6, later + a.t - n.t); }
  }
  tick(dt) {
    if (this.phase === 'end') { return; } if (this.phase !== 'play') return; const s = this.sheet, sy = this.app.synth;
    if (sy.awake !== this.onCard) { const was = this.lastNow ?? 0; this.onCard = sy.awake; this.zero = 0; this.zero = this.now - was; } const t = this.now; this.lastNow = t;
    // a little ahead, so that everything the computer plays is exactly in time
    while (this.sticks < 4 && (this.sticks - 4) * s.beat < t + .1) { sy.play('stick', .8, { later: Math.max(0, (this.sticks - 4) * s.beat - t) }); this.sticks++; }
    while (this.low < this.bass.length && this.bass[this.low].t < t + .1) { const n = this.bass[this.low++]; if (n.t > t - .1) sy.bass(n.midi, .55, Math.max(0, n.t - t), n.long); }
    while (this.foot < this.feet.length && this.feet[this.foot] < t + .1) { const at = this.feet[this.foot++]; if (at > t - .1) { sy.play('kick', .6, { later: Math.max(0, at - t) }); for (const c of [...this.crew, ...Object.values(this.bots)]) if (c.what === 'drums') c.struck.kick = .8; } }
    while (this.hats < s.bars * 8 && this.hats * s.beat / 2 < t + .1) { const at = this.hats++ * s.beat / 2; if (at > t - .1) sy.play('hat', this.hats % 2 ? .22 : .13, { later: Math.max(0, at - t) }); }
    for (const a of this.spare) while (a[2] < a[1].length && a[1][a[2]].t < t + .1) { const n = a[1][a[2]++]; const b = this.bots[a[0]]; b.arm = 1; b.dir = n.up ? 1 : -1; if (n.x != null) b.x = n.x; if (n.drum) { b.struck[n.drum] = 1; const q = b.kit.find(q => q.drum === n.drum); if (q) b.aim = [q.yaw, q.high ? 20 : -6]; } if (n.t > t - .1) this.sound(a[0], n, a[0] === 'keys' ? .5 : .38, Math.max(0, n.t - t)); }
    for (const c of [...this.crew, ...Object.values(this.bots)]) { for (const k in c.struck) c.struck[k] = Math.max(0, c.struck[k] - dt * 5); if (c.bot) { c.arm = Math.max(0, c.arm - dt * 6); if (c.what === 'drums' && c.arm < .4) c.aim[1] += (26 - c.aim[1]) * Math.min(1, dt * 9); } }
    if (this.song.jam) this.energy = Math.max(.2, this.energy - dt * .03);
    for (const c of this.crew) {
      c.arm = Math.max(0, c.arm - dt * 6); if (c.what === 'keys' && c.level < 2) for (let i = c.next; i < c.notes.length && c.notes[i].t < t + .02; i++) { const n = c.notes[i]; if (!n.got && !n.gone && t - n.t < .13 && this.under(c, n)) { this.take(c, n, Math.abs(n.x - c.x) < .065 ? 2 : 1); this.sound('keys', n, 1); c.arm = 1; } }
      while (c.next < c.notes.length && c.notes[c.next].t < t - Ok - .06 - Math.min(.35, c.p.lag * 1.5)) { const n = c.notes[c.next++]; if (!n.got && !n.gone) { n.gone = true; if (c.run > 9) this.app.fx(c.p, { buzz: 60 }); c.run = 0; c.word = ['miss', this.app.t, 0]; this.energy = Math.max(0, this.energy - .022); } }
    }
    for (const p of this.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.a -= dt * 1.7; } this.sparks = this.sparks.filter(p => p.a > 0);
    if (t > s.end + .05 && !this.last) { this.last = true; sy.strum(s.last, 1); sy.play('crash', .9); sy.play('kick', 1); sy.bass(s.root(0), .7, 0, 1.6); }
    if (t > s.end + 2) this.finish();
  }
  finish() { this.phase = 'end'; this.done = true; this.last = false; this.app.synth.play('cheer', 1); for (const c of this.crew) { const jam = this.song.jam; c.right = jam ? 1 : c.caught / Math.max(1, c.notes.length); c.title = jam ? 'What a jam!' : Titles.find(x => c.right >= x[0])[1]; this.app.over(c.p, { art: Kinds[c.what].art, big: c.title, hint: this.song.jam ? 'You made that up yourself' : `${Math.round(c.right * 100)} % · best run ${c.best}` }); } this.stars = Math.max(1, Math.round(this.crew.reduce((a, c) => a + c.right, 0) / Math.max(1, this.crew.length) * 5)); }

  draw(g, W, H, t) {
    const beat = this.phase === 'play' ? Math.pow(1 - (((this.now / this.sheet.beat) % 1) + 1) % 1, 2) : .3, e = this.energy, n = Math.max(1, this.crew.length), floor = 330;
    if (stage && !stage.lost) { // the 3D picture lies behind this one, which only has the notes and words
      g.clearRect(0, 0, W, H); const folk = this.crew.map(c => ({ what: c.what, color: c.p.color, arm: c.arm, dir: c.dir, x: c.x, aim: [c.aim[0] - c.turn[0], c.aim[1]], kit: c.kit ?? Kits[c.level], struck: c.struck, over: c.what === 'drums' && this.phase === 'play' ? this.over(c)[0].drum : '', joy: Math.min(1, (c.run ?? 0) / 10) })), bots = this.phase === 'pick' ? Object.keys(Kinds).filter(k => !this.crew.some(c => c.what === k)).map(k => ({ what: k, bot: true, color: '#8d9ab0', kit: Kits[1], aim: [0, 20], x: .5 })) : Object.values(this.bots ?? {});
      stage.bar = 4 * (this.sheet?.beat ?? .6); stage.draw({ folk: [...folk, ...bots], t, dt: t - (this.drawn ?? t), beat, energy: e, fire: this.song.key === 'camp', lift: .5, views: this.phase === 'play' ? this.views(W, H) : null, now: this.phase === 'play' ? this.now : 0 }); this.drawn = t; if (this.phase === 'play') return this.closeups(g, W, H, t);
      const d = g.createLinearGradient(0, H * .42, 0, H); d.addColorStop(0, '#0c061800'); d.addColorStop(.25, '#0c0618a8'); d.addColorStop(1, '#0c0618f0'); g.fillStyle = d; g.fillRect(0, H * .42, W, H);
    } else { const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#120a26'); sky.addColorStop(1, '#3a1450'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) { const x = W * (i + .5) / 6, a = Math.sin(t * .8 + i * 1.7) * .35; g.save(); g.translate(x, -20); g.rotate(a); const l = g.createLinearGradient(0, 0, 0, 480); l.addColorStop(0, this.app.Colors[i] + Math.round((.25 + e * .4) * (0.5 + beat * .5) * 255).toString(16).padStart(2, '0')); l.addColorStop(1, '#0000'); g.fillStyle = l; g.beginPath(); g.moveTo(-14, 0); g.lineTo(14, 0); g.lineTo(100, 480); g.lineTo(-100, 480); g.fill(); g.restore(); }
    g.fillStyle = '#1d0f33'; g.fillRect(0, floor, W, H); g.fillStyle = '#ffffff22'; g.fillRect(0, floor, W, 4);
    this.crew.forEach((c, i) => this.player(g, W * (i + .5) / n, floor, c, t, beat));
    }
    if (this.phase === 'pick') return this.choose(g, W, H);
    const each = this.crew.map(c => c.what === 'drums' ? 1.45 : 1), sum = each.reduce((a, b) => a + b, 0), room = Math.min(430 * sum, W - 60), top = 432, line = H - 96; let x0 = (W - room) / 2; if (this.phase === 'play') this.crew.forEach((c, i) => { const w = room * each[i] / sum - 20; c.what === 'drums' ? this.kit(g, x0 + 10, w, top, H - 20, c, t) : this.lane(g, x0 + 10, w, top, line, c, t); x0 += w + 20; });
    g.box(W / 2 - 170, 24, 340, 16, 8, '#ffffff22'); g.box(W / 2 - 170, 24, Math.max(8, 340 * e), 16, 8, e > .7 ? '#ffd23f' : '#c58bff'); g.word(this.song.name, W / 2, 64, { size: 26, color: '#e6dcff' });
    if (this.phase === 'play' && this.now < 0) { const k = Math.ceil(-this.now / this.sheet.beat); g.word(k > 4 ? 'Get ready' : String(5 - k), W / 2, H * .3, { size: 130, glow: '#c58bff' }); }
    if (this.phase === 'end') {  g.word('★'.repeat(this.stars) + '☆'.repeat(5 - this.stars), W / 2, 480, { size: 90, color: '#ffd23f' }); this.crew.forEach((c, i) => { const x = W * (i + .5) / n, m = W / n - 20; g.word(c.p.name, x, 560, { size: 38, color: c.p.color, max: m }); g.word(c.title ?? '', x, 610, { size: 32, max: m }); if (!this.song.jam) g.word(Math.round((c.right ?? 0) * 100) + ' %', x, 670, { size: 56, max: m }); g.word(this.song.jam ? `${c.score} points` : `${c.score} points, best run ${c.best}`, x, 720, { size: 22, weight: 600, color: '#d8ccf0', max: m }); }); }
  }
  /** Everybody gets an own part of the screen; drummers a wider one. */
  views(W, H) {
    const n = this.crew.length, tall = H > W, rows = tall ? (n < 4 ? n : Math.ceil(n / 2)) : n < 4 ? 1 : 2, each = Math.ceil(n / rows), out = [];
    for (let r = 0; r < rows; r++) { const row = this.crew.slice(r * each, r * each + each), wide = row.map(c => c.what === 'drums' ? 1.3 : 1), sum = wide.reduce((a, b) => a + b, 0); let x = 0; row.forEach((c, k) => { out.push({ c, i: r * each + k, box: [x, r / rows, wide[k] / sum, 1 / rows] }); x += wide[k] / sum; }); } return this.eyes = out;
  }
  /** What a mouse at x, y (0 to 1) points at: for drums how a phone would be turned, for keys how far to the right. */
  point(p, x, y) {
    const c = this.crew.find(c => c.p === p), v = this.eyes?.find(v => v.c === c); if (!v?.m || !stage || stage.lost || this.phase !== 'play') return null; const on = (...q) => stage.onto(v, v.at(...q));
    if (c.what === 'keys') { const a = on(keyAt(0), .935, .55)[0], b = on(keyAt(1), .935, .55)[0]; return [(x - a) / (b - a)]; } if (c.what !== 'drums') return null;
    let sum = 0, yaw = 0, pitch = 0; for (const d of c.kit) { const [a, b, z] = spot(d), r = Size[d.drum], m = on(a, b, z), rx = Math.abs(on(a + r, b, z)[0] - m[0]), ry = Math.abs(on(a, b, z + r)[1] - m[1]), w = 1 / (1e-4 + Math.hypot((x - m[0]) / rx, (y - m[1]) / ry) ** 4); sum += w; yaw += w * d.yaw; pitch += w * (d.high ? 24 : -4); }
    return [yaw / sum + c.turn[0], pitch / sum];
  }
  /** The words over the 3D pictures: names, chords, praise, sparks. */
  closeups(g, W, H, t) {
    for (const v of this.eyes) { const { c } = v, [x, y, w, h] = [v.box[0] * W, v.box[1] * H, v.box[2] * W, v.box[3] * H], on = p => { const q = stage.onto(v, p); return [q[0] * W, q[1] * H]; }, col = c.p.color, z = Math.min(1, w / 560), mid = x + w / 2; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      for (const q of v.tags) { const [a, b] = on(q.p); g.word(q.text, a, b, { size: q.size * Math.max(.7, z), shade: '#000c' }); }
      if (c.what === 'drums') for (const d of c.kit) { const [a, b] = on(v.at(...drumSpot(d, d.drum === 'hat' ? -.1 : d.metal ? -.19 : -.05))); g.word(d.say, a, b, { size: 19 * Math.max(.75, z), color: d.color, shade: '#000d' }); }
      for (const p of this.sparks) if (p.c === c) { const [a, b] = on(v.place(p.n)); g.globalAlpha = p.a; g.dot(a + p.x, b + p.y, 6, c.kit && p.n.drum ? c.kit.find(d => d.drum === p.n.drum)?.color ?? '#fff' : col); } g.globalAlpha = 1;
      const foot = g.createLinearGradient(0, y + h - 70, 0, y + h); foot.addColorStop(0, '#0c061800'); foot.addColorStop(1, '#0c0618e0'); g.fillStyle = foot; g.fillRect(x, y + h - 70, w, 70); g.word(c.p.name, x + 22, y + h - 30, { size: 30, align: 'left', color: col, max: w * .45 }); if (c.run > 4) g.word(c.run + ' in a row', x + w - 22, y + h - 30, { size: 26, align: 'right', max: w * .45 });
      const now = this.now, at = Math.max(y + h * .16, y ? 0 : 124); if (c.what === 'drums' && now < 0) { const point = now < this.aimed - this.lead; g.word(point ? 'Point at the screen' : 'Now find your drums', mid, at + 70, { size: 40, max: w - 30, color: point ? '#ffe14d' : '#fff', shade: '#000b' }); }
      if (c.word && c.word[0] && t - c.word[1] < .5) g.word(c.word[0], mid, at - (t - c.word[1]) * 60, { size: (c.word[2] > 1 ? 46 : 36) * Math.max(.7, z), max: w - 30, color: c.word[2] > 1 ? '#fff27a' : c.word[2] ? '#c9f7d0' : '#ff9d92', shade: '#000b' });
      g.restore(); g.strokeStyle = '#0c0618'; g.lineWidth = 6; g.strokeRect(x, y, w, h); }
    const e = this.energy; g.box(W / 2 - 170, 24, 340, 16, 8, '#0c0618c0'); g.box(W / 2 - 170, 24, Math.max(8, 340 * e), 16, 8, e > .7 ? '#ffd23f' : '#c58bff'); g.word(this.song.name, W / 2, 62, { size: 24, color: '#e6dcff', shade: '#000b' });
    if (this.now < 0) { const k = Math.ceil(-this.now / this.sheet.beat); g.word(k > 4 ? 'Get ready' : String(5 - k), W / 2, H * .2, { size: 110, glow: '#c58bff' }); }
  }
  choose(g, W, H) { g.word('Choose on your phones', W / 2, 470, { size: 42 }); const n = Songs.length, w = Math.min(330, (W - 80) / n - 16); Songs.forEach((s, i) => { const x = W / 2 + (i - (n - 1) / 2) * (w + 16) - w / 2, on = this.song === s; this.app.spot(x, 510, w, 116, () => { this.song = s; this.pages(); }, over => { g.box(x, 510, w, 116, 18, on ? '#c58bff55' : over ? '#ffffff2a' : '#ffffff14', on ? '#c58bff' : '#ffffff30', 3); g.word(s.name, x + w / 2, 554, { size: 30, max: w - 24 }); g.word(s.by, x + w / 2, 594, { size: 18, weight: 600, color: '#d8ccf0', max: w - 24 }); }); });
    this.crew.forEach((c, i) => { const m = this.crew.length, x = W * (i + .5) / m; g.word(c.p.name, x, 680, { size: 34, color: c.p.color, max: W / m - 20 }); g.word(`${Kinds[c.what].name}, ${Levels[c.level]}`, x, 722, { size: 26, max: W / m - 20 }); g.word(c.set ? '✔ ready' : 'choosing…', x, 760, { size: 24, color: c.set ? '#9df5b0' : '#d8ccf0', weight: 600 }); });
    g.word('There are no wrong notes. Move with the beat and it sounds right. The computer plays what is missing.', W / 2, 840, { size: 25, weight: 600, color: '#d8ccf0', max: W - 80 }); }
  /** The notes of one player, falling to the line. */
  lane(g, x, w, top, line, c, t) {
    const now = this.now, H = line - top, Y = at => line - (at - now) / Ahead * H, col = c.p.color; g.box(x, top, w, H + 62, 14, '#0c0618b0', col + '66'); g.save(); g.beginPath(); g.rect(x, top, w, H + 62); g.clip();
    const b = this.sheet.beat; for (let k = Math.max(0, Math.ceil(now / b)); k * b < now + Ahead; k++) { g.fillStyle = k % 4 ? '#ffffff12' : '#ffffff30'; g.fillRect(x, Y(k * b) - 1, w, 2); }
    if (c.what === 'keys') { const r = [.13, .1, .075][c.level] * w; g.fillStyle = '#fff'; for (let i = 0; i < 14; i++) { g.fillStyle = '#e9e4f5'; g.fillRect(x + i * w / 14 + 1, line + 16, w / 14 - 2, 44); if (![2, 6, 9, 13].includes(i)) { g.fillStyle = '#120a26'; g.fillRect(x + (i + .72) * w / 14, line + 16, w / 26, 26); } } g.box(x + c.x * w - r, line - 11, r * 2, 22, 11, col, '#fff', 3); } else { g.fillStyle = '#fff'; g.fillRect(x + 12, line - 2, w - 24, 4); g.save(); g.globalAlpha = .25 + c.arm * .6; g.fillStyle = col; g.fillRect(x + 12, line - 9, w - 24, 18); g.restore(); }
    for (let i = Math.max(0, c.next - 3); i < c.notes.length; i++) { const n = c.notes[i], y = Y(n.t); if (y < top - 40) break; if (n.got) continue; g.globalAlpha = n.gone || n.t < now - Ok ? .25 : 1;
      if (c.what === 'guitar') { g.box(x + 26, y - 17, w - 52, 34, 17, col); g.word(n.up ? '▲' : '▼', x + 58, y + 1, { size: 24, color: '#1a1024' }); if (n.name) g.word(n.name, x + w / 2, y + 1, { size: 26, color: '#1a1024' }); }
      if (c.what === 'keys') { const h = Math.max(26, Math.min(150, n.long / Ahead * H * .8)), nx = x + n.x * w; g.box(nx - 24, y - h, 48, h, 10, col, '#fff9', 2); } g.globalAlpha = 1; }
    g.restore(); for (const p of this.sparks) if (p.c === c) { g.globalAlpha = p.a; g.dot(x + (c.what === 'keys' ? p.n.x * w : w / 2) + p.x, line + p.y, 6, col); } g.globalAlpha = 1;
    this.words(g, x, w, top, line - 70, c, t);
  }
  words(g, x, w, top, y, c, t) { if (c.word && t - c.word[1] < .5) g.word(c.word[0], x + w / 2, y - (t - c.word[1]) * 60, { size: c.word[2] > 1 ? 46 : 36, color: c.word[2] > 1 ? '#fff27a' : c.word[2] ? '#c9f7d0' : '#ff9d92', shade: '#000b' }); if (c.run > 4) g.word(c.run + ' in a row', x + w / 2, top + 26, { size: 22, color: '#fff', shade: '#000b' }); }
  /** The kit as the drummer sees it. Notes fall onto the drum they belong to, the stick shows where the phone points. */
  kit(g, x, w, top, end, c, t) {
    const now = this.now, col = c.p.color, X = yaw => x + w * (.5 + yaw / 132), low = end - 74, Y = d => d.high ? low - 74 : low, r = d => w * (c.level ? c.level > 1 ? .073 : .085 : .13), [aimed] = this.over(c); g.box(x, top, w, end - top, 14, '#0c061899', col + '66'); g.save(); g.beginPath(); g.rect(x, top, w, end - top); g.clip();
    const each = c.kit; for (const d of each) { g.fillStyle = d === aimed ? d.color + '30' : '#ffffff0a'; g.fillRect(X(d.yaw) - r(d) * .9, top, r(d) * 1.8, Y(d) - top); }
    if (c.level === 2) { g.fillStyle = '#ffffff30'; g.fillRect(x + 8, end - 14, w - 16, 5); }
    for (const d of [...each].sort((a, b) => b.high - a.high)) { const k = c.struck[d.drum] ?? 0, a = r(d) * (1 + k * .08), px = X(d.yaw), py = Y(d); if (!d.metal) { g.fillStyle = '#2b1d42'; g.beginPath(); g.ellipse(px, py + 26, a, a * .36, 0, 0, Math.PI); g.lineTo(px - a, py); g.lineTo(px + a, py); g.fill(); } g.beginPath(); g.ellipse(px, py, a, a * .36, 0, 0, 7); g.fillStyle = k > .05 ? '#fff' : d.metal ? '#c9962e' : '#e9e2f2'; g.fill(); g.lineWidth = d === aimed ? 7 : 4; g.strokeStyle = d.color; g.stroke(); if (d.metal) { g.beginPath(); g.ellipse(px, py - 3, a * .22, a * .1, 0, 0, 7); g.fillStyle = '#ffe08a'; g.fill(); } g.word(d.say, px, py + 44, { size: 17, color: d.color, max: a * 2 }); }
    for (let i = Math.max(0, c.next - 3); i < c.notes.length; i++) { const n = c.notes[i], k = (n.t - now) / Ahead; if (k > 1) break; if (n.got || n.gone || k < -.06) continue; if (n.drum === 'kick') { const y = end - 12 - k * (end - top); g.box(x + 8, y - 5, w - 16, 10, 5, '#fff'); } else { const d = each.find(d => d.drum === n.drum); if (!d) continue; const y = Y(d) - k * (Y(d) - top + 20), a = r(d) * (.62 + .2 * (1 - k)); g.beginPath(); g.ellipse(X(d.yaw), y, a, a * .42, 0, 0, 7); g.fillStyle = d.color; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); } g.globalAlpha = 1; }
    if (now < this.aimed - this.lead) g.word('Point at the screen', x + w / 2, top + 90, { size: 40, max: w - 30, color: '#ffe14d', shade: '#000b' }); else if (now < 0) g.word('Now find your drums', x + w / 2, top + 90, { size: 36, max: w - 30, shade: '#000b' });
    const yaw = Math.max(-66, Math.min(66, c.aim[0] - c.turn[0])), sx = X(yaw), sy = low - Math.max(-20, Math.min(150, (c.aim[1] + 4) * 2.6)); g.lineCap = 'round'; g.strokeStyle = '#0008'; g.lineWidth = 16; g.beginPath(); g.moveTo(x + w / 2 + yaw * .8, end + 30); g.lineTo(sx, sy); g.stroke(); g.strokeStyle = '#f1dcb0'; g.lineWidth = 9; g.stroke(); g.dot(sx, sy, 9, '#fff6df');
    g.restore(); for (const p of this.sparks) if (p.c === c) { const d = each.find(d => d.drum === p.n.drum); g.globalAlpha = p.a; g.dot((d ? X(d.yaw) : x + w / 2) + p.x, (d ? Y(d) : end - 20) + p.y, 6, d?.color ?? '#fff'); } g.globalAlpha = 1; this.words(g, x, w, top, low - 120, c, t);
  }
  /** A figure on the stage; its hand does what the player's does. */
  player(g, x, y, c, t, beat) {
    const col = c.p.color, bob = beat * 7, dark = '#0b0616'; g.save(); g.translate(x, y - bob * .4); g.lineCap = 'round'; g.strokeStyle = col; g.lineWidth = 15; const h = -118 - bob * .3;
    if (c.what !== 'keys' && c.what !== 'drums') { g.beginPath(); g.moveTo(0, -62); g.lineTo(-22, 0); g.moveTo(0, -62); g.lineTo(24, 0); g.stroke(); } g.lineWidth = 24; g.beginPath(); g.moveTo(0, -62); g.lineTo(0, h + 10); g.stroke(); g.dot(0, h - 26, 23, col); g.fillStyle = dark; g.fillRect(-15, h - 33, 30, 8); g.lineWidth = 12;
    if (c.what === 'guitar') { g.save(); g.translate(4, -80); g.rotate(-.35); g.fillStyle = '#e2572b'; g.beginPath(); g.ellipse(-18, 0, 32, 23, 0, 0, 7); g.fill(); g.fillStyle = '#4a2413'; g.fillRect(4, -6, 92, 11); g.restore(); const s = (c.dir || -1) * -c.arm * 22; g.beginPath(); g.moveTo(-4, h + 18); g.lineTo(-40, -92); g.lineTo(-14, -78 + s); g.moveTo(4, h + 18); g.lineTo(44, -84); g.lineTo(72, -104); g.stroke(); }
    if (c.what === 'drums') { const s = c.arm; g.beginPath(); g.moveTo(-4, h + 18); g.lineTo(-44, -96 - (1 - s) * 20); g.moveTo(4, h + 18); g.lineTo(44, -96 - s * 20); g.stroke(); g.strokeStyle = '#e8d2a8'; g.lineWidth = 6; g.beginPath(); g.moveTo(-44, -96 - (1 - s) * 20); g.lineTo(-70, -72 - (1 - s) * 50); g.moveTo(44, -96 - s * 20); g.lineTo(70, -72 - s * 50); g.stroke(); g.dot(0, -34, 38, '#d8d2e8'); g.dot(0, -34, 31, '#4a2a66'); g.box(-92, -68, 48, 32, 6, '#b84a4a'); g.box(44, -68, 48, 32, 6, '#b84a4a'); g.fillStyle = '#ffd86b'; g.fillRect(-116, -112, 54, 5); g.fillRect(62, -112, 54, 5); }
    if (c.what === 'keys') { const px = (c.x - .5) * 90; g.beginPath(); g.moveTo(-4, h + 18); g.lineTo(px - 24, -64 + c.arm * 5); g.moveTo(4, h + 18); g.lineTo(px + 24, -64 + c.arm * 5); g.stroke(); g.box(-88, -62, 176, 20, 5, '#efeaf8'); g.fillStyle = dark; for (let i = 0; i < 11; i++) g.fillRect(-78 + i * 15, -62, 6, 11); g.box(-72, -42, 10, 42, 2, '#5b4a78'); g.box(62, -42, 10, 42, 2, '#5b4a78'); }
    g.restore();
  }
}
