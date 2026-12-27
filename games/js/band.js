// The air band. Nobody can play a wrong note: the song knows the notes, the players bring the timing. Whoever stops playing leaves a hole in the music.
import { Songs, Levels, write, part } from './songs.js';
const Kinds = { guitar: { art: '🎸', name: 'Guitar', mode: 'strum', how: 'Strum the air beside you' }, drums: { art: '🥁', name: 'Drums', mode: 'drum', how: 'Hold it like a stick and hit the air' }, keys: { art: '🎹', name: 'Keys', mode: 'lean', how: 'Lean left and right to catch the notes' } }, Drum = { kick: ['#ff6b5e', 'BOOM'], snare: ['#4db8ff', 'CLAP'], hat: ['#ffd23f', 'tss'], tom: ['#5fe08a', 'DUM'], crash: ['#ffffff', 'CRASH'] };
const Good = .085, Ok = .19, Ahead = 2.1, Titles = [[.93, 'Superstar'], [.8, 'Headliner'], [.6, 'Local hero'], [.35, 'Garage talent'], [0, 'Air player']];

export class Band {
  constructor(app) { this.app = app; this.phase = 'pick'; this.song = Songs[0]; this.crew = []; this.energy = .4; this.sparks = []; }
  start() { for (const p of this.app.here.slice(0, 6)) this.add(p); for (const p of this.app.here.slice(6)) this.app.show(p, { art: '👏', big: 'You are the crowd', hint: 'Six can play at once' }); this.pages(); }
  add(p) { const n = this.crew.length; this.crew.push({ p, what: ['guitar', 'drums', 'keys'][n % 3], level: 0, set: false, x: .5, arm: 0 }); }
  join(p) { if (this.phase !== 'pick' || this.crew.length >= 6) return; this.add(p); this.pages(); }
  left(p) { this.crew = this.crew.filter(c => c.p !== p); if (!this.crew.length) return this.app.menu(); if (this.phase === 'pick') this.pages(); }
  pages() {
    for (const c of this.crew) this.app.show(c.p, c.set ? { art: Kinds[c.what].art, big: 'Ready!', hint: 'Waiting for: ' + (this.crew.filter(q => !q.set).map(q => q.p.name).join(', ') || 'nobody'), buttons: [{ do: 'change', say: 'Change something' }] } : {
      art: '', big: 'Your instrument', hint: Kinds[c.what].how, across: 3, buttons: [...Object.entries(Kinds).map(([k, v]) => ({ do: 'what ' + k, say: v.art + ' ' + v.name, on: c.what === k })), { label: 'How hard?' }, ...Levels.map((l, i) => ({ do: 'level ' + i, say: l, on: c.level === i })), { label: 'The song, for everyone' }, ...Songs.map(s => ({ do: 'song ' + s.key, say: s.name, on: this.song === s })), { do: 'set', say: 'I am ready', main: true }] });
  }
  hear(p, m, age) {
    const c = this.crew.find(c => c.p === p); if (!c) return;
    if (m.t === 'b' && this.phase === 'pick') { const [w, v] = String(m.do).split(' '); if (w === 'what' && Kinds[v]) c.what = v; if (w === 'level' && Levels[v]) c.level = +v; if (w === 'song') this.song = Songs.find(s => s.key === v) ?? this.song; if (w === 'set') c.set = true; if (w === 'change') c.set = false; if (this.crew.every(c => c.set)) return this.play(); this.pages(); }
    if (m.t === 'x') c.x = Math.max(0, Math.min(1, +m.x || 0)); if (m.t === 'hit') this.hit(c, age, m); if (m.t === 'tap' && c.what === 'keys') this.press(c, age);
  }
  /** The song's own clock runs on the sound card, so that nothing drifts apart. */
  get now() { const c = this.app.synth.c; return (this.app.synth.awake ? c.currentTime : this.app.t) - this.zero; }
  play() {
    const s = this.sheet = write(this.song), sy = this.app.synth; this.phase = 'play'; this.zero = 0; this.zero = this.now + 4 * s.beat + 1.6; this.onCard = sy.awake; this.sent = -5; this.energy = .4; this.done = false;
    const drummers = this.crew.filter(c => c.what === 'drums'); for (const c of this.crew) { c.notes = part(s, c.what, c.level, drummers.length > 1 && c.what === 'drums' ? drummers.indexOf(c) % 2 : null); c.score = 0; c.run = c.best = 0; c.off = []; c.word = null; c.next = 0; c.caught = 0; this.app.show(c.p, { mode: Kinds[c.what].mode, opt: { color: c.p.color }, art: Kinds[c.what].art, big: c.what === 'guitar' ? 'Strum!' : c.what === 'drums' ? 'Hit!' : 'Catch!', hint: c.what === 'drums' && drummers.length > 1 ? (drummers.indexOf(c) % 2 ? 'You have the high drums' : 'You have the big drum') : Kinds[c.what].how }); }
    this.alone = Object.keys(Kinds).filter(k => !this.crew.some(c => c.what === k)); // the computer plays what is missing, quietly
    this.spare = this.alone.map(k => [k, part(s, k, 1, null), 0]); this.bass = s.chords.flatMap((_, b) => [[b * 4, 1.8], [b * 4 + 2, 1.3], [b * 4 + 3, .8]].map(([k, long]) => ({ t: k * s.beat, long: long * s.beat, midi: s.root(b) + (k % 4 === 3 ? 7 : 0) }))); this.low = 0; this.hats = 0; this.sticks = 0;
  }
  /** What a hand did, age seconds ago. The game learns whether somebody is always a bit early or late, and forgives it. */
  hit(c, age, m) {
    if (this.phase !== 'play' || !c.notes || c.what === 'keys') return; c.arm = 1; c.dir = m.d ?? 0; const lean = c.off.length > 5 ? Math.max(-.13, Math.min(.13, [...c.off].sort((a, b) => a - b)[c.off.length >> 1])) : 0, t = this.now - age - lean;
    let best = null; for (let i = c.next; i < c.notes.length && c.notes[i].t < t + Ok; i++) { const n = c.notes[i]; if (!n.got && Math.abs(n.t - t) < Ok && (!best || Math.abs(n.t - t) < Math.abs(best.t - t))) best = n; }
    if (!best) { this.app.synth.play(c.what === 'guitar' ? 'chuck' : 'hat', .28); return; } // between the notes: only a soft scratch, never wrong
    const d = best.t - t; c.off.push(-d + lean); if (c.off.length > 14) c.off.shift(); this.take(c, best, Math.abs(d) < Good ? 2 : 1); this.sound(c.what, best, .6 + .4 * (m.v ?? .7), Math.max(0, best.t - this.now), m.d === 1);
  }
  press(c, age) { if (this.phase !== 'play' || c.level < 2) return; const t = this.now - age, n = c.notes.find(n => !n.got && Math.abs(n.t - t) < Ok); if (n && this.under(c, n)) { this.take(c, n, Math.abs(n.t - t) < Good ? 2 : 1); this.sound('keys', n, 1, Math.max(0, n.t - this.now)); } else this.app.synth.play('chuck', .3); }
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
    while (this.hats < s.bars * 8 && this.hats * s.beat / 2 < t + .1) { const at = this.hats++ * s.beat / 2; if (at > t - .1) sy.play('hat', this.hats % 2 ? .22 : .13, { later: Math.max(0, at - t) }); }
    for (const a of this.spare) while (a[2] < a[1].length && a[1][a[2]].t < t + .1) { const n = a[1][a[2]++]; if (n.t > t - .1) this.sound(a[0], n, a[0] === 'keys' ? .5 : .38, Math.max(0, n.t - t)); }
    for (const c of this.crew) {
      c.arm = Math.max(0, c.arm - dt * 6); if (c.what === 'keys' && c.level < 2) for (let i = c.next; i < c.notes.length && c.notes[i].t < t + .02; i++) { const n = c.notes[i]; if (!n.got && !n.gone && t - n.t < .13 && this.under(c, n)) { this.take(c, n, Math.abs(n.x - c.x) < .065 ? 2 : 1); this.sound('keys', n, 1); c.arm = 1; } }
      while (c.next < c.notes.length && c.notes[c.next].t < t - Ok - .06 - Math.min(.35, c.p.lag * 1.5)) { const n = c.notes[c.next++]; if (!n.got && !n.gone) { n.gone = true; if (c.run > 9) this.app.fx(c.p, { buzz: 60 }); c.run = 0; c.word = ['miss', this.app.t, 0]; this.energy = Math.max(0, this.energy - .022); } }
    }
    for (const p of this.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.a -= dt * 1.7; } this.sparks = this.sparks.filter(p => p.a > 0);
    if (t > s.end + .05 && !this.last) { this.last = true; sy.strum(s.last, 1); sy.play('crash', .9); sy.play('kick', 1); sy.bass(s.root(0), .7, 0, 1.6); }
    if (t > s.end + 2) this.finish();
  }
  finish() { this.phase = 'end'; this.done = true; this.last = false; this.app.synth.play('cheer', 1); for (const c of this.crew) { c.right = c.caught / Math.max(1, c.notes.length); c.title = Titles.find(x => c.right >= x[0])[1]; this.app.over(c.p, { art: Kinds[c.what].art, big: c.title, hint: `${Math.round(c.right * 100)} % · best run ${c.best}` }); } this.stars = Math.max(1, Math.round(this.crew.reduce((a, c) => a + c.right, 0) / Math.max(1, this.crew.length) * 5)); }

  draw(g, W, H, t) {
    const beat = this.phase === 'play' ? Math.pow(1 - (((this.now / this.sheet.beat) % 1) + 1) % 1, 2) : .3, e = this.energy, sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#120a26'); sky.addColorStop(1, '#3a1450'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) { const x = W * (i + .5) / 6, a = Math.sin(t * .8 + i * 1.7) * .35; g.save(); g.translate(x, -20); g.rotate(a); const l = g.createLinearGradient(0, 0, 0, 480); l.addColorStop(0, this.app.Colors[i] + Math.round((.25 + e * .4) * (0.5 + beat * .5) * 255).toString(16).padStart(2, '0')); l.addColorStop(1, '#0000'); g.fillStyle = l; g.beginPath(); g.moveTo(-14, 0); g.lineTo(14, 0); g.lineTo(100, 480); g.lineTo(-100, 480); g.fill(); g.restore(); }
    const n = Math.max(1, this.crew.length), floor = 330; g.fillStyle = '#1d0f33'; g.fillRect(0, floor, W, H); g.fillStyle = '#ffffff22'; g.fillRect(0, floor, W, 4);
    this.crew.forEach((c, i) => this.player(g, W * (i + .5) / n, floor, c, t, beat));
    if (this.phase === 'pick') return this.choose(g, W, H);
    const w = Math.min(430, (W - 60) / n - 24), top = 372, line = H - 150; if (this.phase === 'play') this.crew.forEach((c, i) => this.lane(g, W * (i + .5) / n - w / 2, w, top, line, c, t));
    // the crowd wakes up when the band is good
    for (let i = 0; i < 40; i++) { const x = W * (i + .5) / 40, up = (beat * 26 + 8) * e * (i % 3 ? 1 : 1.6); g.dot(x, H - 6 - up, 24, '#0b0616'); if ((i * 7) % 10 < e * 10) { g.strokeStyle = '#0b0616'; g.lineWidth = 10; g.beginPath(); g.moveTo(x - 12, H - up); g.lineTo(x - 20, H - 58 - up); g.moveTo(x + 12, H - up); g.lineTo(x + 20, H - 58 - up); g.stroke(); } }
    g.box(W / 2 - 170, 24, 340, 16, 8, '#ffffff22'); g.box(W / 2 - 170, 24, Math.max(8, 340 * e), 16, 8, e > .7 ? '#ffd23f' : '#c58bff'); g.word(this.song.name, W / 2, 64, { size: 26, color: '#e6dcff' });
    if (this.phase === 'play' && this.now < 0) { const k = Math.ceil(-this.now / this.sheet.beat); g.word(k > 4 ? 'Get ready' : String(5 - k), W / 2, H * .3, { size: 130, glow: '#c58bff' }); }
    if (this.phase === 'end') { g.fillStyle = '#120a26d0'; g.fillRect(0, floor + 4, W, H); g.word('★'.repeat(this.stars) + '☆'.repeat(5 - this.stars), W / 2, 440, { size: 100, color: '#ffd23f' }); this.crew.forEach((c, i) => { const x = W * (i + .5) / n, m = W / n - 20; g.word(c.p.name, x, 560, { size: 38, color: c.p.color, max: m }); g.word(c.title ?? '', x, 610, { size: 32, max: m }); g.word(Math.round((c.right ?? 0) * 100) + ' %', x, 670, { size: 56, max: m }); g.word(`${c.score} points, best run ${c.best}`, x, 720, { size: 22, weight: 600, color: '#d8ccf0', max: m }); }); }
  }
  choose(g, W, H) { g.word('Choose on your phones', W / 2, 400, { size: 46 }); const n = Songs.length, w = Math.min(330, (W - 80) / n - 16); Songs.forEach((s, i) => { const x = W / 2 + (i - (n - 1) / 2) * (w + 16) - w / 2, on = this.song === s; this.app.spot(x, 450, w, 130, () => { this.song = s; this.pages(); }, over => { g.box(x, 450, w, 130, 18, on ? '#c58bff55' : over ? '#ffffff2a' : '#ffffff14', on ? '#c58bff' : '#ffffff30', 3); g.word(s.name, x + w / 2, 500, { size: 32, max: w - 24 }); g.word(s.by, x + w / 2, 542, { size: 18, weight: 600, color: '#d8ccf0', max: w - 24 }); }); });
    this.crew.forEach((c, i) => { const m = this.crew.length, x = W * (i + .5) / m; g.word(c.p.name, x, 650, { size: 34, color: c.p.color, max: W / m - 20 }); g.word(`${Kinds[c.what].name}, ${Levels[c.level]}`, x, 694, { size: 26, max: W / m - 20 }); g.word(c.set ? '✔ ready' : 'choosing…', x, 734, { size: 24, color: c.set ? '#9df5b0' : '#d8ccf0', weight: 600 }); });
    g.word('There are no wrong notes. Move with the beat and it sounds right. The computer plays what is missing.', W / 2, 820, { size: 25, weight: 600, color: '#d8ccf0', max: W - 80 }); }
  /** The notes of one player, falling to the line. */
  lane(g, x, w, top, line, c, t) {
    const now = this.now, H = line - top, Y = at => line - (at - now) / Ahead * H, col = c.p.color; g.box(x, top, w, H + 62, 14, '#0c0618b0', col + '66'); g.save(); g.beginPath(); g.rect(x, top, w, H + 62); g.clip();
    const b = this.sheet.beat; for (let k = Math.max(0, Math.ceil(now / b)); k * b < now + Ahead; k++) { g.fillStyle = k % 4 ? '#ffffff12' : '#ffffff30'; g.fillRect(x, Y(k * b) - 1, w, 2); }
    if (c.what === 'keys') { const r = [.13, .1, .075][c.level] * w; g.fillStyle = '#fff'; for (let i = 0; i < 14; i++) { g.fillStyle = '#e9e4f5'; g.fillRect(x + i * w / 14 + 1, line + 16, w / 14 - 2, 44); if (![2, 6, 9, 13].includes(i)) { g.fillStyle = '#120a26'; g.fillRect(x + (i + .72) * w / 14, line + 16, w / 26, 26); } } g.box(x + c.x * w - r, line - 11, r * 2, 22, 11, col, '#fff', 3); } else { g.fillStyle = '#fff'; g.fillRect(x + 12, line - 2, w - 24, 4); g.save(); g.globalAlpha = .25 + c.arm * .6; g.fillStyle = col; g.fillRect(x + 12, line - 9, w - 24, 18); g.restore(); }
    for (let i = Math.max(0, c.next - 3); i < c.notes.length; i++) { const n = c.notes[i], y = Y(n.t); if (y < top - 40) break; if (n.got) continue; g.globalAlpha = n.gone || n.t < now - Ok ? .25 : 1;
      if (c.what === 'guitar') { g.box(x + 26, y - 17, w - 52, 34, 17, col); g.word(n.up ? '▲' : '▼', x + 58, y + 1, { size: 24, color: '#1a1024' }); if (n.name) g.word(n.name, x + w / 2, y + 1, { size: 26, color: '#1a1024' }); }
      if (c.what === 'drums') { const [q, s] = Drum[n.drum]; g.box(x + (n.drum === 'kick' ? 14 : 50), y - 19, w - (n.drum === 'kick' ? 28 : 100), 38, 19, q); g.word(s, x + w / 2, y + 1, { size: 24, color: '#1a1024' }); }
      if (c.what === 'keys') { const h = Math.max(26, Math.min(150, n.long / Ahead * H * .8)), nx = x + n.x * w; g.box(nx - 24, y - h, 48, h, 10, col, '#fff9', 2); } g.globalAlpha = 1; }
    g.restore(); for (const p of this.sparks) if (p.c === c) { g.globalAlpha = p.a; g.dot(x + (c.what === 'keys' ? p.n.x * w : w / 2) + p.x, line + p.y, 6, col); } g.globalAlpha = 1;
    if (c.word && t - c.word[1] < .5) g.word(c.word[0], x + w / 2, line - 70 - (t - c.word[1]) * 60, { size: c.word[2] > 1 ? 46 : 36, color: c.word[2] > 1 ? '#fff27a' : c.word[2] ? '#c9f7d0' : '#ff9d92', shade: '#000b' }); if (c.run > 4) g.word(c.run + ' in a row', x + w / 2, top + 26, { size: 22, color: '#fff', shade: '#000b' });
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
