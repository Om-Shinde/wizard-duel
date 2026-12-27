// The party games for up to eight phones, and the mix of all three for points. When few people are here, the computer sends some guests.
const between = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const Guests = [['Robo', '#9aa7b8'], ['Beep', '#c2b59a'], ['Clank', '#a3b89a']];

/** What the three have in common: who plays, an explanation before, a ranking after. */
class Game {
  constructor(app, mix) { this.app = app; this.mix = mix; this.phase = 'intro'; this.t0 = app.t; }
  start() { this.all = this.app.here.map(p => this.guy(p, p.name, p.color)); while (this.all.length < 3) { const [n, c] = Guests[this.all.length]; this.all.push(this.guy(null, n, c)); } for (const s of this.all) this.page(s, { art: this.art, big: this.title, hint: this.how }); }
  guy(p, name, color) { return { p, name, color, e: 0, u: [0, 0, 1], nerve: Math.random() }; }
  page(s, page) { if (s.p) this.app.show(s.p, page); }
  hear(p, m, age) { const s = this.all?.find(s => s.p === p); if (s) this.heard(s, m, age); }
  heard() {} join() {} left(p) { const s = this.all?.find(s => s.p === p); if (s) { s.p = null; s.bot = true; } if (!this.all.some(s => s.p)) this.app.menu(); }
  get age() { return this.app.t - this.t0; }
  tick(dt) { if (this.phase === 'intro' && this.age > 5) { this.phase = 'play'; this.t0 = this.app.t; this.begin(); this.app.synth.play('good'); } else if (this.phase === 'play') this.run(dt); }
  /** order: the players, best first. */
  finish(order) { this.phase = 'end'; this.done = !this.mix; this.t0 = this.app.t; this.order = order; this.app.synth.play('cheer', .9); order.forEach((s, i) => { const page = { art: ['🥇', '🥈', '🥉'][i] ?? '🎈', big: i ? `Place ${i + 1}` : 'You win!', hint: this.title }; if (s.p) this.mix ? this.app.show(s.p, page) : this.app.over(s.p, page); }); this.mix?.scored(order); }
  back(g, W, H, a, b) { const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(0, 0, W, H); }
  draw(g, W, H, t) {
    this.scene(g, W, H, t); if (this.phase === 'intro') { g.fillStyle = '#0009'; g.fillRect(0, 0, W, H); g.word(this.art, W / 2, H * .26, { size: 150 }); g.word(this.title, W / 2, H * .47, { size: 92, weight: 900 }); this.rules.forEach((r, i) => g.word(r, W / 2, H * .6 + i * 48, { size: 34, weight: 600, color: '#f1ecff', max: W * .85 })); g.word(String(Math.max(1, Math.ceil(5 - this.age))), W / 2, H * .88, { size: 80, color: '#ffd23f' }); }
    if (this.phase === 'end') { g.fillStyle = '#000b'; g.fillRect(0, 0, W, H); g.word(this.order[0].name + ' wins!', W / 2, H * .2, { size: 96, color: this.order[0].color, weight: 900, max: W * .85 }); this.order.slice(0, 8).forEach((s, i) => g.word(`${['🥇', '🥈', '🥉'][i] ?? i + 1 + '.'}  ${s.name}`, W / 2, H * .36 + i * 58, { size: 42, color: s.color })); }
  }
}
/** A round little hero in its player's colour. */
const hero = (g, x, y, s, { size = 1, bob = 0, face = '•‿•', out = false } = {}) => { g.save(); g.translate(x, y - Math.abs(bob) * 16 * size); g.scale(size, size); g.globalAlpha *= out ? .4 : 1; g.fillStyle = s.color; g.strokeStyle = s.color; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(-10, -10); g.lineTo(-13 + bob * 13, 8); g.moveTo(10, -10); g.lineTo(13 - bob * 13, 8); g.stroke(); g.box(-29, -72, 58, 66, 26, s.color, '#0005', 3); g.word(out ? '×_×' : face, 0, -46, { size: 23, color: '#1a1424', weight: 900 }); g.restore(); };

/** Shake to run. When the dragon opens its eyes, freeze. */
export class Dragon extends Game {
  art = '🐉'; title = 'Sleeping dragon'; how = 'Shake the phone to run. Freeze the moment the dragon opens its eyes!'; rules = ['Shake your phone to run for the treasure', 'When the dragon opens its eyes: freeze!', 'Whoever still moves is blown back'];
  begin() { this.eye = 0; this.look = false; this.turnAt = this.app.t + between(2.5, 4.5); this.till = this.app.t + 75; this.home = []; for (const s of this.all) { s.far = 0; s.e = 0; this.page(s, { mode: 'shake', art: '🏃', big: 'RUN!', hint: 'Shake!' }); } }
  heard(s, m) { if (m.t === 'e') { s.e = +m.e || 0; s.w = +m.w || 0; } }
  run(dt) {
    const t = this.app.t; if (t > this.turnAt) { this.look = !this.look; if (this.look) { if (Math.random() < .25 && !this.bluffed) { this.look = false; this.bluffed = true; this.twitch = t; this.app.synth.play('growl', .4); this.turnAt = t + between(.7, 1.6); return; } this.bluffed = false; this.since = t; this.app.synth.play('growl', 1); this.turnAt = t + between(1.8, 3); } else this.turnAt = t + between(1.6, 4.6); for (const s of this.all) if (!s.home) { s.caught = false; s.slip = Math.random() < .2; this.page(s, this.look ? { mode: 'shake', color: '#ff4d4d', art: '🛑', big: 'FREEZE!', hint: 'Not a twitch!' } : { mode: 'shake', art: '🏃', big: 'RUN!', hint: 'Shake!' }); if (s.p && this.look) this.app.fx(s.p, { buzz: 120 }); } }
    this.eye += ((this.look ? 1 : t - (this.twitch ?? -9) < .3 ? .3 : 0) - this.eye) * Math.min(1, dt * 14);
    for (const s of this.all) { if (s.home) continue; if (!s.p) s.e = this.look ? (s.slip && t - this.since < .9 ? 14 : 0) : 13 + 5 * s.nerve; const pace = clamp((s.e - 3) / 17, 0, 1);
      if (!this.look) { s.far += pace * dt * .062; s.step = (s.step ?? 0) + pace * dt * 16; } else if (t - this.since > .55 + Math.min(.4, 1.5 * (s.p?.lag ?? 0)) && s.e > 5 && !s.caught) { s.caught = true; s.hot = t; s.far = Math.max(0, s.far - .16); this.app.synth.play('zap', .8); if (s.p) { this.page(s, { mode: 'shake', color: '#ff4d4d', art: '🔥', big: 'Caught!', hint: 'Blown back. Hold still' }); this.app.fx(s.p, { buzz: 350 }); } }
      if (s.far >= 1) { s.home = true; this.home.push(s); this.app.synth.play('coin'); this.page(s, { art: '💎', big: `Treasure! Place ${this.home.length}`, hint: 'Watch the others sweat' }); } }
    if (this.home.length >= Math.min(3, this.all.length - 1) || !this.all.some(s => s.p && !s.home) || t > this.till) this.finish([...this.home, ...this.all.filter(s => !s.home).sort((a, b) => b.far - a.far)]);
  }
  scene(g, W, H, t) {
    this.back(g, W, H, '#1d2b3f', '#2b1a30'); const n = this.all.length, y0 = 300, dy = (H - y0 - 60) / n, x0 = 210, x1 = W - 170, eye = this.eye ?? 0; if (this.look) { g.fillStyle = '#ff2a2a22'; g.fillRect(0, 0, W, H); }
    g.fillStyle = '#3f8f5a'; g.beginPath(); g.ellipse(W * .62, 210, 330, 92, 0, 0, 7); g.fill(); for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(W * .62 + 20 + i * 32, 138 + i * i * .7); g.lineTo(W * .62 + 36 + i * 32, 100 + i * i); g.lineTo(W * .62 + 52 + i * 32, 142 + i * i); g.fill(); } g.beginPath(); g.ellipse(W * .62 - 300, 190 - eye * 40 + Math.sin(t * 1.5) * 4, 150, 86, -.1, 0, 7); g.fill(); g.fillStyle = '#2c6a41'; g.dot(W * .62 - 425, 196 - eye * 40, 8, '#1a3a26'); g.dot(W * .62 - 412, 176 - eye * 40, 8, '#1a3a26');
    for (const dx of [-340, -262]) { const x = W * .62 + dx, y = 160 - eye * 40; g.fillStyle = '#ffe14d'; g.beginPath(); g.ellipse(x, y, 27, Math.max(2, 27 * eye), 0, 0, 7); g.fill(); g.fillStyle = '#1a0d0d'; g.beginPath(); g.ellipse(x, y, 6, Math.max(1, 23 * eye), 0, 0, 7); g.fill(); } if (eye < .3) g.word('Z z z', W * .62 - 380, 70 + Math.sin(t * 2) * 8, { size: 46, color: '#cfe6ff99' });
    if (this.phase === 'play') g.word(this.look ? 'FREEZE!' : 'RUN!', 60, 96, { size: 92, align: 'left', color: this.look ? '#ff6b5e' : '#7df09a', weight: 900 }); g.word('💎', W - 90, H / 2 + 110, { size: 100 });
    this.all.forEach((s, i) => { const y = y0 + dy * (i + .5), x = x0 + (x1 - x0) * Math.min(1, s.far ?? 0); g.fillStyle = '#ffffff10'; g.fillRect(x0 - 30, y + 20, x1 - x0 + 60, 4); g.word(s.name, 30, y, { size: 26, align: 'left', color: s.color, max: 140 }); hero(g, x, y + 20, s, { size: Math.min(1, dy / 84), bob: this.look ? 0 : Math.sin(s.step ?? 0), face: s.home ? '^‿^' : this.look ? 'o_o' : '•‿•' }); if (s.hot && t - s.hot < .8) g.word('🔥', x + 40, y - 10, { size: 64 }); });
  }
}

/** One phone is the bomb. A swing throws it to whoever the arrow points at. */
export class Bomb extends Game {
  art = '💣'; title = 'Hot bomb'; how = 'When the bomb is on your phone, swing the phone to throw it. Do not let go of it!'; rules = ['One phone holds the bomb. Swing it to throw, but do not let go!', 'It flies to whoever the arrow points at', 'Boom: you are out. The last one left wins'];
  begin() { this.out = []; this.next(); }
  get in() { return this.all.filter(s => !s.dead); }
  next() { this.fuse = this.app.t + between(9, 19); this.lit = this.app.t; this.give(pick(this.in)); }
  give(s) { this.has = s; this.got = this.app.t; this.fly = null; this.think = this.app.t + between(.7, 1.8); for (const q of this.in) this.page(q, q === s ? { mode: 'toss', opt: { live: true }, color: '#ff3b30', art: '💣', big: 'THROW IT!', hint: 'Swing when the arrow is on somebody' } : { mode: 'toss', opt: { live: false }, art: '😌', big: 'Safe for now', hint: 'Be ready to catch it' }); if (s.p) this.app.fx(s.p, { buzz: 90 }); }
  get aim() { const o = this.in.filter(s => s !== this.has); return o[Math.floor((this.app.t - this.got) / .75) % o.length]; }
  toss(s) { if (this.has !== s || this.fly || this.app.t - this.got < .4) return; const to = this.aim; this.fly = { from: s, to, at: this.app.t }; this.app.synth.play('whoosh', .9); this.page(s, { mode: 'toss', opt: { live: false }, art: '😮‍💨', big: 'Phew!', hint: 'It is on its way to ' + to.name }); }
  heard(s, m) { if (m.t === 'toss' && this.phase === 'play') this.toss(s); }
  run() {
    const t = this.app.t; if (this.pause) { if (t > this.pause) { this.pause = 0; if (this.in.length < 2) return this.finish([...this.in, ...this.out.reverse()]); this.next(); } return; }
    if (this.fly && t - this.fly.at > .55) { this.app.synth.play('pop'); return this.give(this.fly.to); } if (!this.has.p && !this.fly && t > this.think) this.toss(this.has);
    const left = this.fuse - t; if (t > (this.tickAt ?? 0)) { this.app.synth.play('tick', .7, { pitch: left < 3 ? 1.5 : 1 }); this.tickAt = t + clamp(left / 16, .09, .6); }
    if (left < 0 && !this.fly) { const s = this.has; s.dead = true; this.out.push(s); this.blown = { s, at: t }; this.app.synth.play('boom', 1); this.page(s, { color: '#777', art: '💥', big: 'BOOM!', hint: 'You are out. Cheer for somebody' }); if (s.p) this.app.fx(s.p, { buzz: [500], flash: '#ff7a1a', ms: 900, sound: 'boom' }); this.pause = t + 2.4; }
  }
  scene(g, W, H, t) {
    const late = this.phase === 'play' ? clamp((t - this.lit) / 19, 0, 1) : 0; this.back(g, W, H, '#2a1530', late > .5 ? '#7a1f1f' : '#4a2233'); const n = this.all.length, R = Math.min(W * .36, 560), at = i => { const a = i / n * 2 * Math.PI - Math.PI / 2; return [W / 2 + Math.cos(a) * R, H * .54 + Math.sin(a) * H * .31]; }, pos = s => at(this.all.indexOf(s)), aim = this.phase === 'play' && !this.fly && !this.pause && this.has ? this.aim : null;
    if (aim) { const [x, y] = pos(this.has), [u, v] = pos(aim); g.strokeStyle = '#ffe14d'; g.lineWidth = 9; g.setLineDash([26, 18]); g.lineDashOffset = -t * 130; g.beginPath(); g.moveTo(x, y - 40); g.lineTo(u, v - 40); g.stroke(); g.setLineDash([]); g.dot(u, v - 40, 74, '#ffe14d44'); }
    this.all.forEach((s, i) => { const [x, y] = at(i); hero(g, x, y, s, { size: 1.4, out: s.dead, face: s === this.has && !this.fly ? '>o<' : '•‿•', bob: s === this.has ? Math.sin(t * 20) * .3 : 0 }); g.word(s.name, x, y + 38, { size: 27, color: s.dead ? '#aaa' : s.color }); });
    if (this.phase === 'play' && !this.pause) { let [x, y] = pos(this.has), size = 84 + Math.sin(t * (6 + late * 20)) * (4 + late * 12); y -= 120; if (this.fly) { const k = clamp((t - this.fly.at) / .55, 0, 1), [u, v] = pos(this.fly.to); x += (u - x) * k; y += (v - 120 - y) * k - Math.sin(k * Math.PI) * 130; } g.word('💣', x, y, { size, glow: '#ff7a1a' }); }
    if (this.blown && t - this.blown.at < 1.4) { const k = (t - this.blown.at) / 1.4, [x, y] = pos(this.blown.s); g.globalAlpha = 1 - k; g.dot(x, y - 50, 80 + k * 500, '#ff9a3d88'); g.word('💥', x, y - 50, { size: 180 + k * 160 }); g.globalAlpha = 1; g.word(this.blown.s.name + ' is out!', W / 2, 90, { size: 60, color: '#ffd23f' }); }
  }
}

/** Everybody carries nitro. The screen calls a pose; get there in time, but gently. */
const Poses = [{ say: 'Flat like a tray', art: '🫴', ok: u => u[2] > .8 }, { say: 'Point it at the sky', art: '☝️', ok: u => u[1] > .8 }, { say: 'Upside down', art: '🙃', ok: u => u[1] < -.75 }, { say: 'Face down', art: '🫳', ok: u => u[2] < -.8 }, { say: 'On its left side', art: '👈', ok: u => u[0] > .75 }, { say: 'On its right side', art: '👉', ok: u => u[0] < -.75 }];
export class Nitro extends Game {
  art = '🧪'; title = 'Nitro'; how = 'Do the pose on the screen in time, but gently. One jerk and it blows up!'; rules = ['Your phone is a bottle of nitro', 'Turn it into the pose on the screen before time runs out', 'But gently: one jerk and it blows up. The last one left wins'];
  begin() { this.out = []; this.turn = 0; this.pose = null; for (const s of this.all) s.fill = 0; this.next(); }
  get in() { return this.all.filter(s => !s.dead); }
  next() { this.turn++; this.pose = pick(Poses.filter(p => p !== this.pose)); this.long = Math.max(.6, 5 * .9 ** (this.turn - 1)); this.most = Math.max(3.4, 10 - this.turn * .45); this.at = this.app.t; this.app.synth.play('good', .7); for (const s of this.in) { s.ok = false; s.plan = between(.6, this.long * .85); s.fails = Math.random() < .05 + this.turn * .022; this.page(s, { mode: 'shake', art: this.pose.art, big: this.pose.say, hint: 'Gently!' }); } }
  heard(s, m) { if (m.t === 'e' && !s.dead) { s.e = +m.e || 0; if (Array.isArray(m.u)) s.u = m.u; } }
  drop(s, why) { s.dead = true; s.why = why; s.boom = this.app.t; this.out.push(s); this.app.synth.play('boom', .7); this.page(s, { color: '#777', art: '💥', big: why, hint: `You lasted ${this.turn - 1} poses` }); if (s.p) this.app.fx(s.p, { buzz: 400, flash: '#5ff0e0', ms: 700, sound: 'bottle' }); }
  run() {
    const t = this.app.t, age = t - this.at, many = this.in.length; for (const s of this.in) { if (!s.p) { s.ok = age > s.plan && !s.fails; s.e = s.ok ? .5 : this.most * .5; } else s.ok = !!this.pose.ok(s.u); if (s.p && age > .35 && s.e > this.most) this.drop(s, 'Too rough!'); }
    if (age > this.long + .25) { for (const s of this.in) if (!s.ok) this.drop(s, 'Too slow!'); if (this.in.length > 1) this.next(); }
    if (this.in.length < 2) { const last = this.in; this.finish([...last, ...this.out.reverse()]); }
  }
  scene(g, W, H, t) {
    this.back(g, W, H, '#0e2a33', '#123a3a'); if (this.phase === 'play' && this.pose) { const left = clamp(1 - (t - this.at) / this.long, 0, 1); g.word(this.pose.art, W / 2, 130, { size: 130 }); g.word(this.pose.say, W / 2, 262, { size: 84, weight: 900, max: W * .9 }); g.box(W / 2 - 400, 326, 800, 24, 12, '#ffffff22'); g.box(W / 2 - 400, 326, Math.max(1, 800 * left), 24, 12, left < .3 ? '#ff6b5e' : '#5ff0e0'); g.word('Pose ' + this.turn, 60, 60, { size: 34, align: 'left', color: '#c8f5f0' }); }
    const n = this.all.length, w = (W - 80) / n; this.all.forEach((s, i) => { const x = 40 + w * (i + .5), y = H - 150, risk = clamp((s.e ?? 0) / (this.most ?? 10), 0, 1); hero(g, x, y, s, { size: Math.min(1.7, w / 100), out: s.dead, face: s.ok ? '^‿^' : risk > .6 ? 'O_O' : '•_•', bob: risk > .6 ? Math.sin(t * 40) * .2 : 0 }); g.word(s.name, x, y + 44, { size: 27, color: s.dead ? '#999' : s.color, max: w - 14 }); if (!s.dead) { g.word('🧪', x + Math.sin(t * 60) * risk * 7, y - 170, { size: 66 }); g.box(x - 50, y + 72, 100, 12, 6, '#ffffff22'); g.box(x - 50, y + 72, Math.max(1, 100 * risk), 12, 6, risk > .7 ? '#ff6b5e' : '#5ff0e0'); if (s.ok) g.word('✔', x + 52, y - 150, { size: 40, color: '#9df5b0' }); } else { g.word(s.why, x, y - 160, { size: 24, color: '#ffb3a8', max: w - 14 }); if (t - s.boom < .6) g.word('💥', x, y - 60, { size: 120 + (t - s.boom) * 200 }); } });
  }
}

/** All three in a row. First place gives 5 points, then 3, 2 and 1. */
export class Party {
  constructor(app) { this.app = app; this.list = [Dragon, Bomb, Nitro].sort(() => Math.random() - .5); this.points = new Map(); this.n = 0; }
  start() { this.done = false; this.game = new this.list[this.n](this.app, this); this.game.start(); }
  scored(order) { order.forEach((s, i) => { const had = this.points.get(s.name) ?? { name: s.name, color: s.color, p: s.p, sum: 0 }; had.sum += [5, 3, 2, 1][i] ?? 0; had.p = s.p; this.points.set(s.name, had); }); this.till = this.app.t + 5; }
  get table() { return [...this.points.values()].sort((a, b) => b.sum - a.sum); }
  hear(p, m, age) { if (!this.done) this.game.hear(p, m, age); }
  join(p) { this.app.show(p, { art: '⏳', big: 'Hello!', hint: 'You are in at the next round' }); } left(p) { if (!this.done) this.game.left(p); }
  tick(dt) { if (this.done) return; this.game.tick(dt); if (this.till && this.app.t > this.till) { this.till = 0; if (++this.n < this.list.length) return this.start(); this.done = true; this.app.synth.play('cheer'); this.table.forEach((s, i) => { if (s.p) this.app.over(s.p, { art: i ? '🎈' : '🏆', big: i ? `Place ${i + 1}` : 'Party champion!', hint: s.sum + ' points' }); }); } }
  draw(g, W, H, t) {
    if (!this.done) { this.game.draw(g, W, H, t); g.word(`Round ${this.n + 1} of 3`, W / 2, 30, { size: 24, color: '#fffc' }); return; }
    g.fillStyle = '#241a44'; g.fillRect(0, 0, W, H); for (let i = 0; i < 70; i++) g.dot((i * 211 + Math.sin(t + i) * 40) % W, (i * 97 + t * (90 + i % 7 * 20)) % (H + 40) - 20, 7, this.app.Colors[i % 8]); const T = this.table; g.word('🏆 ' + T[0].name, W / 2, 130, { size: 110, color: T[0].color, weight: 900, max: W * .9 }); T.slice(0, 8).forEach((s, i) => { const y = 270 + i * 70; g.box(W / 2 - 330, y - 30, 660, 60, 16, '#ffffff16'); g.word(`${i + 1}.  ${s.name}`, W / 2 - 305, y, { size: 36, align: 'left', color: s.color, max: 430 }); g.word(s.sum + ' points', W / 2 + 305, y, { size: 32, align: 'right' }); });
  }
}
