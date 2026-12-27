// The Wild West duel. The phone hangs at your side, muzzle down. When the bell rings you raise it level and tap. The first good hit wins, but a hasty shot goes wide.
// Every phone takes its own time from the bell to the shot, so a slow connection never decides who was faster.
const Down = 6.5, Graze = 14, Rounds = [
  { name: 'High noon', say: 'Wait for the bell. Raise it level. Tap.' },
  { name: 'Nerves of steel', say: 'Only the bell counts. Ignore everything else.', fakes: 3 },
  { name: 'Shoot the bottle', say: 'Aim high this time, at the bottle over their head.', target: 30 },
  { name: 'Blackout', say: 'The lamps go out. Trust your ears.', dark: true, fakes: 1 },
  { name: 'Long wait', say: 'Easy now. This one may take a while.', fakes: 4, long: 7 },
], Bots = ['Dusty Pete', 'Snake-Eye Sue', 'One-Shot Lou'];
const pick = a => a[Math.random() * a.length | 0], between = (a, b) => a + Math.random() * (b - a);

export class West {
  constructor(app) { this.app = app; this.wins = 3; this.phase = 'off'; this.at = 0; this.smoke = []; this.level = 0; this.round = 0; }
  start() { const ps = this.app.here; this.line = ps.slice(2); this.duel(ps[0], ps[1]); }
  duel(a, b) { this.done = false; this.level = 0; this.side = [a, b].map((p, i) => ({ p, bot: !p, name: p?.name ?? Bots[0], color: p?.color ?? '#b9a58a', wins: 0, strikes: 0, el: -80, arm: -80, i })); this.round = 0; for (const p of this.line) this.app.show(p, { art: '🍺', big: 'At the saloon', hint: 'The winner stays. You are up next' }); this.go('intro', 4); }
  go(phase, s) { this.phase = phase; this.ends = s == null ? Infinity : this.app.t + s; this.since = this.app.t; this[phase]?.(); }
  get rule() { return Rounds[this.round % Rounds.length]; }
  tell(s, page) { if (s.p) this.app.show(s.p, page); }
  gun(s, phase, page, more) { this.tell(s, { mode: 'gun', opt: { phase, target: this.rule.target ?? 0, ...more }, ...page }); }

  intro() { this.shots = []; this.marks = [{}, {}]; this.fakes = []; this.smoke = []; for (const s of this.side) { s.ready = s.bot; s.down = 0; s.hurt = 0; this.gun(s, 'off', { art: '🤠', big: this.rule.name, hint: this.rule.say }); } }
  holster() { for (const s of this.side) { s.ready = s.bot; this.gun(s, 'holster', { art: '👇', big: 'Holster it', hint: 'Let your arm hang, top of the phone to the floor. Hold on tight!' }); } }
  standoff() {
    const r = this.rule, wait = between(2.6, 5.5) + Math.random() * (r.long ?? 0), t = this.app.t; this.cue = t + wait; this.shots = []; this.marks = [{}, {}];
    this.fakes = [...Array(r.fakes ?? 0)].map(() => ({ at: t + between(1, wait - .7), what: pick(['crow', 'bottle', 'creak', 'coin']) })); this.beat = t + .6; this.rung = false;
    for (const s of this.side) { this.gun(s, 'wait', { art: '', big: 'Steady…', hint: 'Do not move until the bell' }, { at: s.p ? Math.round((s.p.link?.when(wait) ?? 0) * 1000) : 0 }); if (s.bot) { const quick = Math.max(.52, 1.12 - this.level * .1); s.plan = [{ r: quick + between(-.07, .16), a: (r.target ?? 0) + between(-1, 1) * Math.max(6, 15 - this.level) }]; s.plan.push({ r: s.plan[0].r + between(.6, .8), a: (r.target ?? 0) + between(-7, 7) }, { r: s.plan[0].r + 1.5, a: (r.target ?? 0) + between(-5, 5) }); } }
  }
  /** Somebody moved before the bell. */
  foul(s) { if (this.phase !== 'standoff') return; s.strikes++; this.fouled = s; this.app.synth.play('bad', .8); this.app.synth.play('crow', .5, { later: .3 }); for (const q of this.side) this.gun(q, 'off', { art: q === s ? '🫣' : '😏', big: q === s ? 'Too early!' : 'They flinched', hint: s.strikes > 1 ? (q === s ? 'Second time. The round is lost' : 'The round is yours') : q === s ? 'Once more and the round is lost' : 'Get ready again' }); if (s.strikes > 1) { s.strikes = 0; this.win(this.side[1 - s.i], `${s.name} drew too early twice`); } else this.go('flinch', 2.4); }

  hear(p, m) {
    const s = this.side?.find(s => s.p === p); if (!s) return;
    if (m.t === 'el') s.el = m.v;
    if (m.t === 'hol' && this.phase === 'holster') s.ready = !!m.ok;
    if (m.t === 'lift' && this.phase === 'standoff') { if (m.r == null || m.r < 90) this.foul(s); else this.marks[s.i].lift = m.r / 1000; } // nobody can hear and move within a tenth of a second
    if (m.t === 'fire' && this.phase === 'standoff') { const r = m.r / 1000; if (!(r > .09)) return this.foul(s); this.shoot(s, { r, a: +m.a || 0, shake: +m.s || 0, boot: !!m.boot, d: m.d == null ? null : m.d / 1000 }); }
  }
  shoot(s, x) {
    const off = x.a - (this.rule.target ?? 0), sway = Math.max(0, (x.shake ?? 0) - 2.2) * 2.4; x.off = Math.sign(off || 1) * (Math.abs(off) + sway); x.s = s.i; x.hit = x.boot ? 0 : Math.abs(x.off) <= Down ? 2 : Math.abs(x.off) <= Graze ? 1 : 0;
    this.shots.push(x); this.shots.sort((a, b) => a.r - b.r); this.app.synth.play('gun', .95, { pan: s.i ? .5 : -.5, pitch: between(.93, 1.07) }); s.kick = 1; s.flash = this.app.t; if (!x.hit) this.app.synth.play('ricochet', .45, { later: .06 }); this.shake = 1;
  }
  /** Decides in the order in which the shots were really fired, once no earlier one can still be on its way. */
  judge() {
    const t = this.app.t - this.cue, hurt = [0, 0], down = [null, null];
    for (const x of this.shots) { if (t < x.r + Math.min(.45, .07 + 1.6 * (this.side[1 - x.s].p?.lag ?? 0))) return; if (down[x.s] != null && x.r > down[x.s] + .05) continue; x.counted = true; const o = 1 - x.s; hurt[o] += x.hit; if (hurt[o] >= 2 && down[o] == null) down[o] = x.r; this.side[o].hurt = hurt[o]; }
    if (down[0] == null && down[1] == null) { if (t > 6 || this.side.every(s => this.shots.filter(x => x.s === s.i).length >= (s.bot ? 3 : 6))) { this.why = 'Nobody hit. The undertaker is disappointed'; this.go('tie', 3.4); } return; }
    for (const s of this.side) if (down[s.i] != null) s.down = this.app.t;
    this.app.synth.play('thud', .9, { later: .35 });
    if (down[0] != null && down[1] != null) { this.why = 'Both down at the same moment!'; return this.go('tie', 4); }
    const w = this.side[down[0] == null ? 0 : 1], x = this.shots.find(x => x.s === w.i && x.hit), both = this.shots.find(x => x.s !== w.i && !x.boot), boot = this.shots.some(x => x.s !== w.i && x.boot);
    this.win(w, boot ? 'The other one shot their own boot' : both && both.r < x.r ? 'Slower, but steadier. Aim beats speed!' : both ? `Faster by ${Math.round((both.r - x.r) * 1000)} thousandths of a second` : 'The other gun never spoke');
  }
  win(w, why) { w.wins++; this.why = why; this.winner = w; const o = this.side[1 - w.i]; if (o.bot) this.level++; else if (w.bot) this.level = Math.max(0, this.level - 1); this.over = w.wins >= this.wins; this.go('won', this.over ? 4.5 : 4.2); }
  cards() { for (const s of this.side) { const m = this.shots.find(x => x.s === s.i && x.hit) ?? this.shots.find(x => x.s === s.i), won = this.phase === 'won' && this.winner === s; this.gun(s, 'off', { art: this.phase === 'tie' ? '🤝' : won ? '🏅' : '🪦', big: this.phase === 'tie' ? 'Again!' : won ? 'You win!' : 'Down you go', hint: m ? `${(m.r).toFixed(3)} s, ${Math.abs(m.off).toFixed(0)}° ${m.boot ? '… into your boot' : m.off > 0 ? 'too high' : 'too low'}` : 'You did not fire' }); if (s.p) this.app.fx(s.p, { buzz: won ? [40, 60, 40] : 300 }); } }
  won() { if (this.fouled && this.shots.length === 0) { this.fouled = null; return; } this.cards(); this.app.synth.play('coin', .8, { later: .9 }); }
  tie() { this.cards(); }
  end() {
    const w = this.winner, l = this.side[1 - w.i]; this.app.synth.play('cheer', .9);
    if (this.line.length) { if (l.p) { this.line.push(l.p); this.app.show(l.p, { art: '🍺', big: 'To the saloon', hint: 'You are back after the others' }); } if (w.p) this.app.show(w.p, { art: '⭐', big: 'You stay!', hint: 'The next one steps up' }); return; }
    this.done = true; for (const s of this.side) if (s.p) this.app.over(s.p, { art: s === w ? '⭐' : '🪦', big: s === w ? 'Fastest in the West!' : 'Better luck next time', hint: `${this.side[0].name} ${this.side[0].wins} : ${this.side[1].wins} ${this.side[1].name}` });
  }
  join(p) { this.line.push(p); this.app.show(p, { art: '🍺', big: 'At the saloon', hint: 'The winner stays. You are up next' }); if (this.side.some(s => s.bot) && !this.done) { this.app.toast(p.name + ' steps in for ' + Bots[0]); const s = this.side.find(s => !s.bot); this.line = this.line.filter(q => q !== p); this.duel(s.p, p); } }
  left(p) { this.line = this.line.filter(q => q !== p); if (this.done) return; const s = this.side.find(s => s.p === p); if (!s) return; const o = this.side[1 - s.i]; const next = this.line.shift(); if (!o.p && !next) return this.app.menu(); if (o.p) this.duel(o.p, next); else this.duel(next); }

  tick(dt) {
    const t = this.app.t, sy = this.app.synth;
    for (const s of this.side) { if (s.bot) { const c = t - this.cue; s.el = this.phase === 'standoff' && s.plan && c > s.plan[0].r - .32 ? s.plan[0].a : -80; if (this.phase === 'standoff' && s.plan?.length && c >= s.plan[0].r) { if (this.marks[s.i].lift == null) this.marks[s.i].lift = Math.max(.15, s.plan[0].r - .32); const x = s.plan.shift(); this.shoot(s, { ...x, d: this.marks[s.i].lift }); if (!s.plan.length) s.plan = null; } } s.arm += (s.el - s.arm) * Math.min(1, dt * 22); s.kick = Math.max(0, (s.kick ?? 0) - dt * 5); } this.shake = Math.max(0, (this.shake ?? 0) - dt * 4);
    if (this.phase === 'holster' && this.side.every(s => s.ready)) { this.held = (this.held ?? 0) + dt; if (this.held > .5) { this.held = 0; return this.go('standoff'); } } else this.held = 0;
    if (this.phase === 'standoff') {
      for (const f of this.fakes) if (!f.done && t >= f.at) { f.done = true; f.shown = t; sy.play(f.what, .75); }
      if (!this.rung && t > this.beat) { sy.play('heart', .8); this.beat = t + Math.max(.5, 1.05 - (t - this.since) * .06); }
      if (!this.rung && t >= this.cue) { this.rung = true; sy.play('bell', 1); }
      if (this.rung) this.judge();
    }
    if (t >= this.ends) { if (this.phase === 'won') { if (this.over) this.go('end', this.line.length ? 5 : null); else { this.round++; this.go('intro', 3); } } else if (this.phase === 'end') { const next = this.line.shift(), w = this.winner.p; w ? this.duel(w, next) : this.duel(next, this.line.shift()); } else if (this.phase === 'tie') this.go('intro', 2.2); else this.go('holster'); }
  }

  draw(g, W, H, t) {
    const r = this.rule, dark = r.dark && ['standoff'].includes(this.phase), floor = H * .8; g.save(); if (this.shake) g.translate(Math.sin(t * 90) * this.shake * 8, Math.cos(t * 77) * this.shake * 5);
    const sky = g.createLinearGradient(0, 0, 0, floor); for (const [k, c] of [[0, '#3b1d4a'], [.35, '#a2394a'], [.7, '#f0833a'], [1, '#ffd37a']]) sky.addColorStop(k, c); g.fillStyle = sky; g.fillRect(-20, -20, W + 40, H + 40);
    g.dot(W / 2, floor - 130, 150, '#ffe9a8'); g.dot(W / 2, floor - 130, 210, '#ffe9a822');
    g.fillStyle = '#7a2f3f'; for (const [x, w, h] of [[.06, 260, 200], [.3, 180, 130], [.7, 210, 160], [.93, 300, 230]]) { g.beginPath(); g.moveTo(W * x - w * .7, floor); g.lineTo(W * x - w * .45, floor - h); g.lineTo(W * x + w * .4, floor - h * .96); g.lineTo(W * x + w * .7, floor); g.fill(); }
    this.town(g, W, floor); const ground = g.createLinearGradient(0, floor, 0, H); ground.addColorStop(0, '#c46a35'); ground.addColorStop(1, '#5a2a20'); g.fillStyle = ground; g.fillRect(-20, floor, W + 40, H - floor + 40);
    const roll = (t * 90) % (W + 500) - 250; g.save(); g.translate(roll, floor + 40 - Math.abs(Math.sin(t * 2.4)) * 34); g.rotate(t * 3); g.strokeStyle = '#4a2418'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(0, 0, 30, 12 + i * 3, i, 0, 7); g.stroke(); } g.restore();
    for (const f of this.fakes ?? []) if (f.shown && t - f.shown < 1.4) { const k = (t - f.shown) / 1.4, e = { crow: '🐦‍⬛', bottle: '🍾', creak: '🚪', coin: '🪙' }[f.what]; g.globalAlpha = 1 - k; g.word(e, W * (.3 + .4 * k), H * (.36 - Math.sin(k * 3) * .1), { size: 90 }); g.globalAlpha = 1; }
    const X = [W * .2, W * .8]; if (r.target) for (const s of this.side) if (!this.shots?.some(x => x.s !== s.i && x.hit && x.counted)) g.word('🍾', X[s.i], floor - 372, { size: 58 });
    for (const s of this.side) this.cowboy(g, X[s.i], floor + 26, s, t); 
    // smoke and bullets
    for (const s of this.side) if (s.flash && t - s.flash < .9) { const a = (t - s.flash), d = s.i ? -1 : 1, x = X[s.i] + d * 145, y = floor - 178 - Math.sin(s.arm * Math.PI / 180) * 120; if (a < .07) { g.dot(x, y, 46, '#fff6c8'); g.dot(x + d * 34, y, 24, '#ffd05a'); } g.dot(x + d * a * 60, y - a * 60, 20 + a * 60, `rgba(255,240,225,${.45 * (1 - a / .9)})`); const x2 = this.shots?.findLast?.(q => q.s === s.i); if (a < .1 && x2 && !x2.boot) { g.strokeStyle = '#fff8'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(X[1 - s.i], floor - 178 - x2.off * 14); g.stroke(); } }
    g.restore(); if (dark) { g.fillStyle = `rgba(6,4,14,${Math.min(.97, (t - this.since) * 1.5)})`; g.fillRect(0, 0, W, H); if (this.shots.some(x => x.r > t - this.cue - .08)) { g.fillStyle = '#ffdf9a66'; g.fillRect(0, 0, W, H); } }
    if (this.phase === 'standoff' && !this.rung) { const v = g.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, W * .62); v.addColorStop(0, '#0000'); v.addColorStop(1, `rgba(20,4,10,${Math.min(.75, (t - this.since) * .16)})`); g.fillStyle = v; g.fillRect(0, 0, W, H); }
    // names and points
    for (const s of this.side) { const x = s.i ? W - 60 : 60, al = s.i ? 'right' : 'left', y0 = s.i ? 90 : 54; g.word(s.name, x, y0, { size: 40, align: al, color: s.color, shade: '#0009', max: W * .3 }); for (let i = 0; i < this.wins; i++) g.word(i < s.wins ? '★' : '☆', x + (s.i ? -1 : 1) * (14 + i * 44), y0 + 46, { size: 42, color: '#ffe08a', shade: '#0009' }); if (s.strikes) g.word('1 early draw', x, y0 + 88, { size: 22, align: al, color: '#ffc2b0', shade: '#0009' }); }
    const mid = (big, small, color = '#fff') => { g.word(big, W / 2, H * .25, { size: 96, color, shade: '#0009', weight: 900, max: W * .84 }); if (small) g.word(small, W / 2, H * .25 + 78, { size: 34, weight: 700, shade: '#0009', max: W * .8 }); };
    if (this.phase === 'intro') mid(r.name, r.say); if (this.phase === 'holster') { mid('Holster your phone', 'Arm down, top of the phone to the floor'); for (const s of this.side) g.word(s.ready ? '✔ ready' : 'waiting…', X[s.i], floor + 92, { size: 32, color: s.ready ? '#c6ff9a' : '#ffe2c4', shade: '#0009' }); }
    if (this.phase === 'standoff') { if (!this.rung) { if (!dark) g.word('…', W / 2, H * .22, { size: 110, color: '#ffffff88' }); } else if (t - this.cue < 1.6) mid('DRAW!', r.target ? 'Aim high!' : '', '#ffe14d'); }
    if (this.phase === 'flinch') mid('Too early!', `${this.fouled.name} moved before the bell. Next time the round is lost`, '#ffb09a'); if (this.phase === 'won' || this.phase === 'tie') { mid(this.phase === 'tie' ? 'No winner' : this.winner.name + ' wins!', this.why, this.phase === 'tie' ? '#fff' : this.winner.color); if (this.shots.length) this.card(g, W, H, Math.min(1, (t - this.since - .3) / 1.6)); }
    if (this.phase === 'end') { mid(this.winner.name + ' is the fastest in the West', this.line.length ? 'The winner stays. Next!' : 'Play again, or pick another game on a phone', this.winner.color); }
  }
  /** Both guns against the clock, in slow motion. */
  card(g, W, H, k) {
    if (k < 0) return; const w = Math.min(1000, W * .74), x0 = (W - w) / 2, y0 = H * .42, most = Math.max(1, ...this.shots.map(x => x.r)) * 1.08; g.box(x0 - 30, y0, w + 60, 236, 16, '#1c0d14d8', '#ffffff30');
    this.side.forEach((s, i) => { const y = y0 + 52 + i * 78, X = r => x0 + 150 + (w - 250) * r / most, all = this.shots.filter(x => x.s === i), lift = all[0]?.d; g.word(s.name, x0, y, { size: 26, align: 'left', color: s.color, max: 140 }); g.box(X(0), y - 4, w - 250, 8, 4, '#ffffff22'); g.save(); g.beginPath(); g.rect(X(0), y - 40, (w - 100) * Math.max(0, k), 84); g.clip(); if (lift != null) { g.box(X(0), y - 4, Math.max(2, X(lift) - X(0)), 8, 4, '#ffffff66'); g.box(X(lift), y - 5, Math.max(2, X(all[0].r) - X(lift)), 10, 4, s.color); g.word('drew ' + lift.toFixed(2), X(lift), y + 22, { size: 16, weight: 600, color: '#dcd0d4' }); } for (const x of all) { g.word(x.boot ? '🥾' : x.hit === 2 ? '🎯' : x.hit ? '🩹' : '💨', X(x.r), y, { size: 30 }); g.word(x.r.toFixed(3) + ' s', X(x.r), y - 28, { size: 19 }); } g.restore(); });
    g.word('🎯 hit   🩹 graze, two of them count as a hit   💨 miss', W / 2, y0 + 208, { size: 18, weight: 600, color: '#ffe9d8', shade: '#0009' });
  }
  town(g, W, y) { g.fillStyle = '#3a1826'; for (const [x, w, h, n] of [[.36, 150, 190, 'BANK'], [.5, 210, 240, 'SALOON'], [.64, 150, 180, 'HOTEL']]) { const X = W * x - w / 2; g.fillStyle = '#3a1826'; g.fillRect(X, y - h, w, h); g.fillRect(X - 10, y - h - 14, w + 20, 18); g.fillStyle = '#ffcf6b'; for (const i of [.18, .62]) g.fillRect(X + w * i, y - h * .62, w * .2, h * .16); g.fillStyle = '#1f0c16'; g.fillRect(X + w * .4, y - h * .34, w * .2, h * .34); g.word(n, W * x, y - h * .82, { size: 26, color: '#ffcf6b' }); } }
  cowboy(g, x, y, s, t) {
    const d = s.i ? -1 : 1, fall = s.down ? Math.min(1, (t - s.down) * 2.4) : 0, dark = '#22101c'; g.save(); g.translate(x, y); g.rotate(-d * fall * fall * 1.45); g.scale(d, 1); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = dark; g.lineWidth = 30; g.beginPath(); g.moveTo(-6, -118); g.lineTo(-34, -8); g.moveTo(8, -118); g.lineTo(34, -8); g.stroke(); g.lineWidth = 18; g.beginPath(); g.moveTo(-36, -4); g.lineTo(-14, -4); g.moveTo(32, -4); g.lineTo(56, -4); g.stroke();
    g.beginPath(); g.moveTo(-34, -112); g.lineTo(-42, -212); g.lineTo(42, -212); g.lineTo(34, -112); g.closePath(); g.fillStyle = dark; g.fill(); g.fillStyle = s.color; g.beginPath(); g.moveTo(-30, -222); g.lineTo(38, -222); g.lineTo(6, -180); g.closePath(); g.fill(); // the scarf shows who it is
    g.dot(4, -240, 28, '#c98a62'); g.fillStyle = dark; g.beginPath(); g.ellipse(4, -258, 60, 11, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-28, -258); g.lineTo(-20, -302); g.quadraticCurveTo(4, -288, 28, -302); g.lineTo(36, -258); g.fill(); g.fillStyle = s.color; g.fillRect(-27, -270, 62, 9);
    g.strokeStyle = dark; g.lineWidth = 20; g.beginPath(); g.moveTo(-34, -200); g.lineTo(-52, -140); g.stroke(); const a = -s.arm * Math.PI / 180 - s.kick * .5; g.translate(30, -200); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.lineTo(84, 0); g.stroke(); g.dot(88, 0, 12, '#c98a62'); g.fillStyle = '#d8d3cf'; g.fillRect(88, -13, 50, 11); g.fillRect(84, -10, 13, 25); g.restore();
    if (s.hurt === 1 && !s.down) g.word('🩹', x + 60, y - 300, { size: 44 });
  }
}
