// Wizard Smash on the big screen: pictures, sounds, phones and the replay. What happens is decided in arena.js.
import { Arena, W as FW, H as FH, Mid, Goal, Small, BallR, Step, Times } from './arena.js';
const Team = ['#ff7a3d', '#3fb2ff'], Names = ['EMBER', 'FROST'], Deep = ['#6b2410', '#0d3f6b'], Items = { fire: ['🔥', 'Fireball', 'Next strike throws it'], ice: ['❄️', 'Ice bomb', 'Freeze them, then smash them'], mine: ['💣', 'Mine', 'Next strike drops it'], giant: ['🍄', 'GIANT!', 'Run them over'], magnet: ['🧲', 'Magnet', 'The ball sticks to you. Strike to shoot'] };
const Bots = ['Robo', 'Beep', 'Clank', 'Zip', 'Bolt', 'Gizmo', 'Rusty'], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), len = Math.hypot, tau = Math.PI * 2, wins = [0, 0], between = (a, b) => a + Math.random() * (b - a);
/** A soft round light, drawn once and used again and again. */
const lights = {}, light = color => lights[color] ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), s = g.createRadialGradient(64, 64, 0, 64, 64, 64); s.addColorStop(0, color); s.addColorStop(.35, color + '88'); s.addColorStop(1, color + '00'); g.fillStyle = s; g.fillRect(0, 0, 128, 128); return c; })();

export class Smash {
  constructor(app) { this.app = app; this.phase = 'teams'; this.bits = []; this.feed = []; this.tape = []; this.shake = 0; this.hold = 0; this.rest = 0; this.trail = []; this.rings = []; }
  get done() { return this.phase === 'end'; }
  start() { const ps = this.app.here, o = [...ps].sort(() => Math.random() - .5); this.side = new Map(o.map((p, i) => [p, i % 2])); this.pages(); this.t0 = this.app.t; }
  stop() { for (const p of this.app.players) delete p.pad; }
  join(p) { if (this.phase === 'teams') { const n = [0, 1].map(t => [...this.side.values()].filter(v => v === t).length); this.side.set(p, n[0] > n[1] ? 1 : 0); return this.pages(); } if (this.phase !== 'play') return; const free = this.arena.all.filter(s => !s.p && s.bot), n = t => this.arena.all.filter(s => s.p && s.team === t).length, s = free.sort((a, b) => n(a.team) - n(b.team))[0]; if (s) { s.p = p; s.bot = 0; s.aim = null; s.name = p.name; s.color = p.color; this.page(s); this.note(p.name + ' takes over from a computer player', p.color); } }
  left(p) { if (!this.app.here.length) return this.app.menu(); if (this.phase === 'teams') { this.side.delete(p); this.pages(); } }
  who(p) { return this.arena?.all.find(s => s.p === p); }

  // ---- phones ----
  pages() { const mouse = p => p.id === 'mouse'; for (const [p, t] of this.side) this.app.show(p, { color: Team[t], art: '🔮', big: 'Team ' + Names[t], hint: mouse(p) ? 'W A S D moves. Hold the button to charge, let go to strike' : 'Left thumb moves. Right thumb: hold, aim, let go. Everybody in the right team?', buttons: [{ do: 'swap', say: 'Switch team' }, { do: 'mix', say: 'Mix the teams' }, { do: 'ready', say: 'Start', main: true }], across: 2 }); }
  page(s) {
    if (!s.p) return; const full = s.ult >= 1, it = Items[s.item], a = this.arena, key = [full, s.item, s.out > 0, a.golden, this.phase].join(); if (s.shown === key) return; s.shown = key;
    this.app.show(s.p, { mode: 'pad', opt: { ult: full }, color: Team[s.team], art: s.out ? '💫' : it?.[0] ?? '', big: s.out ? a.golden ? 'You are out!' : 'Knocked out' : it?.[1] ?? '', hint: s.out ? a.golden ? 'Cheer for your team' : 'Back in a moment' : it?.[2] ?? '', buttons: full && !s.out ? [{ do: 'ult', say: '💥 BIG BLAST: swing the phone, or tap', main: true }] : [] });
  }
  fx(s, what) { if (s?.p) this.app.fx(s.p, what); }
  hear(p, m) {
    if (this.phase === 'teams') { if (m.t !== 'b') return; if (m.do === 'swap') this.side.set(p, 1 - this.side.get(p)); else if (m.do === 'mix') this.start(); else if (m.do === 'ready') return this.go(); this.pages(); return; }
    const s = this.who(p), a = this.arena; if (!s || this.phase !== 'play') return; const n = v => clamp(+v || 0, -1, 1);
    if (m.t === 'm') a.steer(s, n(m.x), n(m.y)); if (m.t === 'aim') a.hold(s, n(m.x), n(m.y)); if (m.t === 'drop') a.drop(s); if (m.t === 'go') a.go(s, n(m.x), n(m.y), clamp(+m.c || 0, 0, 9)); if (m.t === 'ult' || m.t === 'b' && m.do === 'ult') a.blast(s);
  }
  /** From the middle of this player to the mouse. */
  pull(p, x, y) { const s = this.who(p); if (!s || !this.view) return [0, 0]; const [ox, oy, k] = this.view, dx = (x * this.app.W - ox) / k - s.x, dy = (y * this.app.H - oy) / k - s.y, n = len(dx, dy) || 1; return [dx / n, dy / n]; }

  go() {
    const a = this.arena = new Arena({ say: (w, m) => this.on(w, m ?? {}), match: this.app.short ?? Times.match }), count = [0, 1].map(t => [...this.side.values()].filter(v => v === t).length), size = Math.max(2, ...count); let b = 0;
    for (const t of [0, 1]) { for (const [p, v] of this.side) if (v === t) a.add({ team: t, p, name: p.name, color: p.color, bot: 0 }); for (let i = count[t]; i < size; i++) a.add({ team: t, name: Bots[b++ % Bots.length], color: '#c9ccd8', bot: .55 }); }
    this.phase = 'play'; a.begin(); a.wait += 1.6; this.say('GET READY', '#fff', 1.6); this.app.synth.play('bell', .5); for (const s of a.all) this.page(s);
  }

  // ---- what happened ----
  say(text, color, s = 1.5, small) { this.big = { text, color, small, at: this.app.t, till: this.app.t + s }; }
  note(text, color = '#fff') { this.feed.push({ text, color, at: this.app.t }); if (this.feed.length > 4) this.feed.shift(); }
  spray(x, y, color, n, v = 400, size = 7) { for (let i = 0; i < n && this.bits.length < 420; i++) { const a = Math.random() * tau, s = v * (.25 + Math.random()); this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, fade: between(1.2, 2.8), size: size * (.5 + Math.random()), color }); } }
  ring(x, y, r, color, s = .4) { this.rings.push({ x, y, r, color, at: this.app.t, s }); }
  on(w, m) {
    const syn = this.app.synth, play = (n, v, o) => syn.play(n, v, o), pan = x => ({ pan: clamp((x / FW - .5) * 1.4, -1, 1) }), t = this.app.t;
    if (w === 'play') { this.say('GO!', '#ffe27a', .7); play('good', .8); }
    if (w === 'dash') { play('whoosh', .25 + .5 * m.k, { pitch: 1.25 - .3 * m.k, ...pan(m.p.x) }); this.spray(m.p.x, m.p.y, Team[m.p.team], 4 + 10 * m.k, 260, 6); if (m.k > .93) this.shake = Math.max(this.shake, 3); }
    if (w === 'kick') { const k = clamp(m.v / 1500, .1, 1); play('tom', .3 + .6 * k, { pitch: 1.5 - .4 * k, ...pan(m.x) }); if (k > .45) play('snare', .4 * k); this.spray(m.x, m.y, '#fff2b0', 3 + 14 * k, 200 + 400 * k, 5); if (k > .5) { this.shake = Math.max(this.shake, 8 * k); this.ring(m.x, m.y, 90 * k, '#fff6c8', .25); } this.fx(m.p, { buzz: 15 + 35 * k }); }
    if (w === 'wall' && m.v > 250) { play('rim', clamp(m.v / 1800, .1, .8), pan(m.x)); this.spray(m.x, m.y, '#cfd8ff', 4, 180, 4); }
    if (w === 'shove') { play('thud', .6, pan(m.x)); this.spray(m.x, m.y, '#fff', 6, 220, 5); if (!m.soft) this.fx(m.q, { buzz: 60 }); }
    if (w === 'broken') { this.float(m.q.x, m.q.y - 60, 'INTERRUPTED', '#ffe27a'); }
    if (w === 'clash') { play('bottle', .7, pan(m.x)); play('crash', .3); this.spray(m.x, m.y, '#ffe27a', 26, 620, 6); this.ring(m.x, m.y, 120, '#ffe27a'); this.float(m.x, m.y - 50, 'CLASH!', '#ffe27a'); this.shake = 9; this.hold = .07; this.fx(m.p, { buzz: 80 }); this.fx(m.q, { buzz: 80 }); }
    if (w === 'ko') {
      const { q, p, how, streak } = m; play('boom', .55, { pitch: 1.5, ...pan(q.x) }); play(how === 'shatter' ? 'bottle' : 'snare', .8); this.spray(q.x, q.y, Team[q.team], 34, 640, 9); this.spray(q.x, q.y, '#fff', 12, 420, 5); this.ring(q.x, q.y, 150, Team[q.team]); this.shake = Math.max(this.shake, 15); this.hold = Math.max(this.hold, .09); this.fx(q, { buzz: [120, 60, 120], flash: '#ff3b3b' }); this.fx(p, { buzz: 60, sound: 'coin' });
      if (p) this.note(`${p.name}  ${{ strike: '⚡', ult: '💥', fire: '🔥', mine: '💣', shatter: '❄️', giant: '🍄' }[how]}  ${q.name}`, Team[p.team]); if (p && streak > 1) { this.say(['', '', 'DOUBLE KO!', 'TRIPLE KO!', 'MASSACRE!'][Math.min(4, streak)], Team[p.team], 1.4, p.name); play('coin', .8); play('cheer', .4); }
    }
    if (w === 'save') { this.float(m.p.x, m.p.y - 62, 'SAVE!', '#9dffb0'); play('good', .6); this.fx(m.p, { sound: 'good' }); }
    if (w === 'take') { play('coin', .6, pan(m.x)); this.float(m.x, m.y - 46, Items[m.kind][1], '#fff'); this.ring(m.x, m.y, 70, '#fff'); this.fx(m.p, { sound: 'pop', buzz: 30 }); }
    if (w === 'shoot') play(m.kind === 'mine' ? 'click' : 'whoosh', .8, { pitch: .8 });
    if (w === 'burst') { const ice = m.kind === 'ice'; play(ice ? 'bottle' : 'boom', .8, { pitch: ice ? .8 : 1.1, ...pan(m.x) }); this.spray(m.x, m.y, ice ? '#bfefff' : '#ffb347', 40, 560, 9); this.ring(m.x, m.y, ice ? 160 : 190, ice ? '#bfefff' : '#ffb347'); this.shake = Math.max(this.shake, 12); }
    if (w === 'ice') this.fx(m.q, { buzz: 200, flash: '#bfefff' });
    if (w === 'full') { this.fx(m.p, { sound: 'good', buzz: [40, 40, 40] }); this.float(m.p.x, m.p.y - 62, 'BLAST READY', '#ffe27a'); }
    if (w === 'ult') { play('boom', 1); play('zap', .6); this.ring(m.p.x, m.p.y, 520, Team[m.p.team], .6); this.ring(m.p.x, m.p.y, 235, '#fff', .4); this.spray(m.p.x, m.p.y, Team[m.p.team], 60, 900, 10); this.shake = 24; this.hold = .12; this.say('BIG BLAST', Team[m.p.team], 1, m.p.name); this.fx(m.p, { buzz: 200, flash: '#fff' }); }
    if (w === 'back') this.ring(m.p.x, m.p.y, 90, Team[m.p.team]);
    if (w === 'goal') { play('cheer', 1); play('bell', .6); play('kick', .9); this.shake = 20; const gx = m.team ? 0 : FW; for (const c of [Team[m.team], '#fff', '#ffe27a']) this.spray(gx, Mid, c, 50, 900, 10); this.ring(gx, Mid, 420, Team[m.team], .8); const more = m.own ? `Own goal by ${m.own.name}!` : m.by ? `${m.by.name}${m.n === 2 ? ' off the wall: counts double!' : ''}` : ''; this.say(m.own ? 'OWN GOAL!' : m.n === 2 ? 'TRICK SHOT! +2' : 'GOAL!', Team[m.team], 1.35, more); this.goalAt = t; this.film = this.tape.slice(-130); for (const s of this.arena.all) this.fx(s, { buzz: s.team === m.team ? [60, 40, 60, 40, 160] : 250, flash: Team[m.team] }); }
    if (w === 'closing') { this.say('THE WALLS ARE CLOSING', '#ff5f6e', 2, 'Last 30 seconds'); play('bell', .8); play('growl', .7); }
    if (w === 'golden') { this.say('GOLDEN GOAL', '#ffd23f', 2.4, 'Next goal wins. Whoever is knocked out stays out!'); play('bell', 1); }
    if (w === 'end') this.end(m);
  }
  float(x, y, text, color) { (this.floats ??= []).push({ x, y, text, color, at: this.app.t }); }
  end({ team, how }) {
    const a = this.arena, all = a.all, best = (f, least = 1) => { const s = [...all].sort((p, q) => f(q) - f(p))[0]; return f(s) >= least ? s : null; }; this.phase = 'end'; wins[team]++; this.app.synth.play('cheer', 1); this.app.synth.play('bell', .8); this.t0 = this.app.t; this.how = how; this.say('', '#fff', 0);
    const points = s => s.goals * 3 + s.assists * 1.5 + s.saves * .8 + s.kos * .7 - s.own * 2, mvp = [...all].sort((p, q) => points(q) + (q.team === team ? 1 : 0) - points(p) - (p.team === team ? 1 : 0))[0], given = new Set([mvp]), list = [['🏆 Most valuable', mvp, `${mvp.goals} goals, ${mvp.kos} knock-outs`]]; this.points = points;
    for (const [name, f, least, text] of [['⚡ Wrecking ball', s => s.kos, 3, s => `${s.kos} knock-outs`], ['🧱 The wall', s => s.saves, 2, s => `${s.saves} saves`], ['🤡 Wrong way', s => s.own, 1, s => s.own > 1 ? `${s.own} own goals` : 'An own goal'], ['💫 Punching bag', s => s.outs, 4, s => `Knocked out ${s.outs} times`], ['🤝 Best friend', s => s.assists, 1, s => s.assists > 1 ? `${s.assists} assists` : 'An assist']]) { const s = best(s => given.has(s) ? -1 : f(s), least); if (s) { given.add(s); list.push([name, s, text(s)]); } }
    this.list = list.slice(0, 5); for (const s of all) if (s.p) this.app.over(s.p, { color: Team[s.team], art: s.team === team ? '🏆' : '😤', big: s.team === team ? 'You win!' : 'Revenge?', hint: list.find(l => l[1] === s)?.[0] ?? `${s.goals} goals, ${s.kos} knock-outs` });
  }

  // ---- time ----
  tick(dt) {
    if (this.phase !== 'play') return; const a = this.arena; for (const s of a.all) if (s.p) { s.name = s.p.name; const away = s.p.away; if (away && !s.bot) { s.bot = .5; s.mx = s.my = 0; s.aim = null; } else if (!away && s.bot) { s.bot = 0; s.aim = null; s.shown = ''; } }
    if (this.hold > 0) { this.hold -= dt; return; } this.rest = Math.min(.1, this.rest + dt); while (this.rest >= Step && this.phase === 'play') { this.rest -= Step; a.step(Step); if (a.phase === 'play' && (this.nth = (this.nth ?? 0) + 1) % 2 === 0) { this.tape.push(this.frame()); if (this.tape.length > 150) this.tape.shift(); } } for (const s of a.all) this.page(s); if (a.phase === 'kick') this.tape.length = 0;
    const secs = Math.ceil(a.left); if (secs !== this.sec && secs <= 10 && secs > 0 && a.phase === 'play' && !a.golden) this.app.synth.play('tick', 1); this.sec = secs;
  }
  /** Everything that has to be drawn, as it is now. */
  frame() { const a = this.arena, b = a.ball; return { b: [b.x, b.y, b.vx, b.vy], top: a.top, ps: a.all.map(s => ({ s, x: s.x, y: s.y, vx: s.vx, vy: s.vy, face: s.face, out: s.out > 0, r: a.r(s), dash: s.dash > 0 ? s.power : -1, ice: s.ice > 0, stun: s.stun > 0, safe: s.safe > 0, magnet: s.magnet > 0, aim: s.aim ? [s.aim.t, s.aim.x, s.aim.y] : null })), orbs: a.orbs.map(o => ({ ...o })), shots: a.shots.map(s => ({ ...s })), mines: a.mines.map(m => ({ ...m })) }; }

  // ---- pictures ----
  draw(g, W, H, t) {
    const sky = g.createLinearGradient(0, 0, W, H); sky.addColorStop(0, '#2a1420'); sky.addColorStop(.5, '#14101f'); sky.addColorStop(1, '#0d1c30'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (this.phase === 'teams') return this.teams(g, W, H, t); const a = this.arena, dt = Math.min(.05, t - (this.last ?? t)); this.last = t; this.shake *= Math.exp(-dt * 9);
    const k = Math.min((W - 190) / FW, (H - 128) / FH), ox = (W - FW * k) / 2, oy = 104 + (H - 128 - FH * k) / 2; this.view = [ox, oy, k]; let f = null, replay = false; const since = t - (this.goalAt ?? -9);
    if (a.phase === 'goal' && since > 1.4 && this.film?.length > 20) { const i = (since - 1.4) / 2.3 * (this.film.length - 1); f = this.film[Math.min(this.film.length - 1, i | 0)]; replay = true; } f ??= this.frame();
    g.save(); g.translate(ox + between(-1, 1) * this.shake, oy + between(-1, 1) * this.shake); g.scale(k, k); if (replay) { const z = 1.25, cx = clamp(f.b[0], FW * .4, FW * .6), cy = clamp(f.b[1], FH * .4, FH * .6); g.translate(FW / 2, FH / 2); g.scale(z, z); g.translate(-cx, -cy); }
    this.field(g, f.top, t); this.stuff(g, f, t, replay, dt); g.restore(); if (!replay) this.head(g, W, H, t); else { g.fillStyle = '#000'; g.fillRect(0, 0, W, 64); g.fillRect(0, H - 64, W, 64); if (t % .8 < .55) g.word('● REPLAY', 120, 34, { size: 30, color: '#ff5f6e' }); const by = this.big; if (by) g.word((by.text + '   ' + (by.small ?? '')).trim(), W / 2, H - 30, { size: 30, color: by.color, max: W * .8 }); }
    if (!replay && this.big && this.big.till > t && this.big.text) { const b = this.big, q = Math.min(1, (t - b.at) * 7), inPlay = a.phase === 'play', s = (1.6 - .6 * q) * (inPlay ? .5 : 1), y = inPlay ? oy + 62 : H * .42; g.globalAlpha = Math.min(1, (b.till - t) * 5); g.word(b.text, W / 2, y, { size: 120 * s, color: b.color, weight: 900, max: W * .8 * s, shade: '#000a' }); if (b.small) g.word(b.small, W / 2, y + (inPlay ? 46 : 92), { size: inPlay ? 27 : 42, max: W * .8, shade: '#000a' }); g.globalAlpha = 1; }
    if (this.phase === 'end') this.result(g, W, H, t);
  }
  field(g, top, t) {
    const y0 = top, y1 = FH - top, c = 110 * (1 - top / 190 * .5); if (top > 1) { g.fillStyle = '#ff2f4518'; g.fillRect(0, 0, FW, FH); }
    for (const s of [0, 1]) { const x = s ? FW : -78; g.box(x - (s ? 4 : 0), Mid - Goal, 82, Goal * 2, 14, Deep[1 - s === 1 ? 0 : 1], Team[s], 6); g.globalAlpha = .35; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); for (let i = 1; i < 5; i++) { g.moveTo(x + i * 16, Mid - Goal); g.lineTo(x + i * 16, Mid + Goal); } for (let i = 1; i < 14; i++) { g.moveTo(x, Mid - Goal + i * 17); g.lineTo(x + 78, Mid - Goal + i * 17); } g.stroke(); g.globalAlpha = 1; }
    const s = g.createLinearGradient(0, 0, FW, 0); s.addColorStop(0, '#4a2320'); s.addColorStop(.42, '#2b2340'); s.addColorStop(.58, '#232a48'); s.addColorStop(1, '#16395a'); g.box(0, y0, FW, y1 - y0, c, s); g.save(); g.beginPath(); g.roundRect(0, y0, FW, y1 - y0, c); g.clip();
    g.strokeStyle = '#ffffff0b'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= FW; x += 80) { g.moveTo(x, 0); g.lineTo(x, FH); } for (let y = 20; y < FH; y += 80) { g.moveTo(0, y); g.lineTo(FW, y); } g.stroke();
    g.strokeStyle = '#ffffff38'; g.lineWidth = 5; g.beginPath(); g.moveTo(FW / 2, 0); g.lineTo(FW / 2, FH); g.stroke(); g.beginPath(); g.arc(FW / 2, Mid, 120, 0, tau); g.stroke(); g.beginPath(); for (let i = 0; i < 24; i++) { const a = i * tau / 24 + t * .08, q = i % 2 ? 74 : i % 4 ? 92 : 112; g[i ? 'lineTo' : 'moveTo'](FW / 2 + Math.cos(a) * q, Mid + Math.sin(a) * q); } g.closePath(); g.strokeStyle = '#b79cff44'; g.stroke();
    for (const q of [0, 1]) { g.strokeStyle = Team[q] + '66'; g.beginPath(); g.arc(q ? FW : 0, Mid, 200, 0, tau); g.stroke(); } g.restore();
    const rim = top > 1 ? '#ff4d5e' : '#c9b8ff', glow = .35 + (top > 1 ? .3 * Math.sin(t * 8) ** 2 : 0); for (const [wide, al] of [[18, glow * .5], [7, 1]]) { g.globalAlpha = al; g.strokeStyle = rim; g.lineWidth = wide; g.beginPath(); for (const x of [0, FW]) { const d = x ? -1 : 1, m = FW / 2; g.moveTo(m, y0); g.lineTo(x + d * c, y0); g.arcTo(x, y0, x, y0 + c, c); g.lineTo(x, Mid - Goal); g.moveTo(x, Mid + Goal); g.lineTo(x, y1 - c); g.arcTo(x, y1, x + d * c, y1, c); g.lineTo(m, y1); } g.stroke(); } g.globalAlpha = 1;
    for (const x of [0, FW]) for (const y of [Mid - Goal, Mid + Goal]) g.dot(x, y, 11, Team[x ? 1 : 0]);
  }
  glow(g, x, y, r, color, al = 1) { const was = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.globalAlpha = al; g.drawImage(light(color), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = was; }
  stuff(g, f, t, replay, dt) {
    for (const m of f.mines) { const on = m.age > .7; this.glow(g, m.x, m.y, 50, Team[m.team], on ? .4 + .3 * Math.sin(t * 9) : .15); g.word('💣', m.x, m.y, { size: 40 }); g.strokeStyle = Team[m.team]; g.lineWidth = 3; g.beginPath(); g.arc(m.x, m.y, 30, 0, tau); g.stroke(); }
    for (const o of f.orbs) { const y = o.y + Math.sin(t * 3 + o.x) * 5, s = Math.min(1, o.age * 4); this.glow(g, o.x, y, 66 * s, '#b79cff', .7); g.dot(o.x, y, 28 * s, '#2b2150'); g.strokeStyle = '#d9ccff'; g.lineWidth = 3; g.stroke(); g.word(Items[o.kind][0], o.x, y + 2, { size: 32 * s }); }
    // the ball and its tail
    const [bx, by, vx, vy] = f.b, v = len(vx, vy), hot = clamp((v - 500) / 1200, 0, 1), last = this.trail.at(-1); if (!last || len(bx - last[0], by - last[1]) > 260) this.trail.length = 0; this.trail.push([bx, by, hot]); if (this.trail.length > 16) this.trail.shift(); this.trail.forEach(([x, y, h], i) => { if (h > .05) this.glow(g, x, y, 12 + i * 2.2, h > .6 ? '#ff9d3c' : '#ffe9a8', h * i / 30); });
    this.glow(g, bx, by, 62 + 30 * hot, hot > .6 ? '#ff9d3c' : '#fff2c0', .75); g.fillStyle = '#0006'; g.beginPath(); g.ellipse(bx + 4, by + 8, BallR, BallR * .9, 0, 0, tau); g.fill(); g.dot(bx, by, BallR, '#fffbe8'); g.save(); g.translate(bx, by); g.rotate((bx + by) / 40); g.strokeStyle = '#d08a2a'; g.lineWidth = 3.5; g.beginPath(); for (let i = 0; i < 5; i++) { const a = i * tau * .4; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 17, Math.sin(a) * 17); } g.closePath(); g.stroke(); g.restore();
    for (const p of f.ps) if (!p.out) this.wizard(g, p, t, replay);
    for (const s of f.shots) { const c = s.kind === 'ice' ? '#9fe8ff' : '#ff8a2a'; this.glow(g, s.x, s.y, 70, c); this.glow(g, s.x - s.vx * .03, s.y - s.vy * .03, 50, c, .6); this.glow(g, s.x - s.vx * .06, s.y - s.vy * .06, 34, c, .4); g.dot(s.x, s.y, 13, '#fff'); }
    if (replay) return; g.globalCompositeOperation = 'lighter'; for (const b of this.bits) { b.life -= dt * b.fade; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 3 * dt; b.vy *= 1 - 3 * dt; if (b.life > 0) { g.globalAlpha = Math.min(1, b.life * 1.6); g.fillStyle = b.color; const s = b.size * (.4 + b.life * .6); g.fillRect(b.x - s / 2, b.y - s / 2, s, s); } } this.bits = this.bits.filter(b => b.life > 0);
    for (const r of this.rings) { const q = (t - r.at) / r.s; if (q >= 1) continue; g.globalAlpha = 1 - q; g.strokeStyle = r.color; g.lineWidth = 16 * (1 - q) + 2; g.beginPath(); g.arc(r.x, r.y, r.r * (1 - (1 - q) ** 3), 0, tau); g.stroke(); } this.rings = this.rings.filter(r => t - r.at < r.s); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (const q of this.floats ?? []) { const a = t - q.at; g.globalAlpha = clamp(2.4 - a * 2.4, 0, 1); g.word(q.text, q.x, q.y - a * 50, { size: 32, color: q.color, weight: 900, shade: '#000b' }); } this.floats = (this.floats ?? []).filter(q => t - q.at < 1); g.globalAlpha = 1;
  }
  wizard(g, p, t, replay) {
    const s = p.s, r = p.r, c = Team[s.team], full = p.aim ? clamp(p.aim[0] / Times.full, 0, 1) : 0, k = r / Small; if (p.safe && t % .2 < .08) return;
    if (p.dash >= 0) for (let i = 1; i < 6; i++) this.glow(g, p.x - p.vx * .016 * i, p.y - p.vy * .016 * i, r * (1.5 - i * .15), c, (.25 + .5 * p.dash) * (1 - i / 6)); this.glow(g, p.x, p.y, r * 2, c, .32 + .4 * full);
    if (p.aim && !s.item) { const a = p.face, far = 110 + 190 * full, x = Math.cos(a), y = Math.sin(a), w = full > .93 ? '#fff' : c; g.globalAlpha = .75; g.fillStyle = w; g.beginPath(); g.moveTo(p.x + x * r - y * 11, p.y + y * r + x * 11); g.lineTo(p.x + x * far - y * 5, p.y + y * far + x * 5); g.lineTo(p.x + x * (far + 34), p.y + y * (far + 34)); g.lineTo(p.x + x * far + y * 5, p.y + y * far - x * 5); g.lineTo(p.x + x * r + y * 11, p.y + y * r - x * 11); g.fill(); g.globalAlpha = 1; } else if (p.aim) { g.setLineDash([14, 12]); g.strokeStyle = '#fff'; g.globalAlpha = .7; g.lineWidth = 5; g.beginPath(); g.moveTo(p.x + Math.cos(p.face) * r, p.y + Math.sin(p.face) * r); g.lineTo(p.x + Math.cos(p.face) * 430, p.y + Math.sin(p.face) * 430); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    g.fillStyle = '#0007'; g.beginPath(); g.ellipse(p.x + 5, p.y + 10, r, r * .92, 0, 0, tau); g.fill(); g.save(); g.translate(p.x, p.y); if (p.stun) g.rotate(Math.sin(t * 40) * .2); g.scale(k, k);
    g.dot(0, 0, 34, '#150f20'); g.dot(0, 0, 31, c); g.rotate(p.face); g.dot(25, -17, 9, '#ffe0c2'); g.dot(25, 17, 9, '#ffe0c2'); g.strokeStyle = '#6b4522'; g.lineWidth = 6; g.beginPath(); g.moveTo(22, 17); g.lineTo(48, 12); g.stroke(); g.dot(50, 12, 6, full > .93 || s.item ? '#fff' : '#ffe27a');
    g.dot(0, 0, 25, '#150f20'); g.dot(0, 0, 23, c); g.fillStyle = '#0003'; g.beginPath(); g.moveTo(8, -12); g.quadraticCurveTo(-18, -14, -32, 0); g.quadraticCurveTo(-18, 14, 8, 12); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(11, -11); g.quadraticCurveTo(-12, -13, -29, -1); g.quadraticCurveTo(-12, 11, 11, 11); g.fill(); g.strokeStyle = '#150f2066'; g.lineWidth = 2; g.stroke(); g.strokeStyle = s.p ? s.color : '#e8e9f0'; g.lineWidth = 7; g.beginPath(); g.moveTo(13, -14); g.quadraticCurveTo(19, 0, 13, 14); g.stroke(); g.restore();
    if (p.ice) { g.globalAlpha = .7; g.box(p.x - r - 7, p.y - r - 7, r * 2 + 14, r * 2 + 14, 15, '#a8e9ff', '#fff', 4); g.globalAlpha = 1; } if (p.magnet) { g.strokeStyle = '#ff8ad1'; g.lineWidth = 4; g.globalAlpha = .7; g.beginPath(); g.arc(p.x, p.y, r + 22 + Math.sin(t * 12) * 6, 0, tau); g.stroke(); g.globalAlpha = 1; }
    if (s.ult >= 1 && !replay) { g.strokeStyle = '#ffe27a'; g.lineWidth = 5; g.beginPath(); g.arc(p.x, p.y, r + 10, t * 5, t * 5 + 4.4); g.stroke(); } else if (!replay) { g.strokeStyle = '#ffe27a99'; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y, r + 8, -tau / 4, -tau / 4 + tau * s.ult); g.stroke(); }
    g.word(s.name, p.x, p.y + r + 27, { size: 24, color: s.p ? '#fff' : '#b6b9cc', shade: '#000c' }); if (s.item && !replay) { g.dot(p.x + r, p.y - r - 4, 19, '#150f20dd'); g.word(Items[s.item][0], p.x + r, p.y - r - 3, { size: 24 }); }
  }
  head(g, W, H, t) {
    const a = this.arena, m = W / 2, secs = Math.max(0, Math.ceil(a.left)), late = a.left < Times.close; for (const q of [0, 1]) { const d = q ? 1 : -1, pop = a.phase === 'goal' ? 1 + .25 * Math.max(0, 1 - (t - this.goalAt) * 2) : 1; g.box(m + (q ? 92 : -92 - 110), 16, 110, 74, 18, Team[q]); g.word(String(a.score[q]), m + d * 147, 55, { size: 60 * pop, weight: 900, color: '#150f20' }); g.word(Names[q], m + d * 222, 42, { size: 34, align: q ? 'left' : 'right', color: Team[q], weight: 900 }); g.word(wins[q] ? '🏆 ' + wins[q] : '', m + d * 222, 74, { size: 21, align: q ? 'left' : 'right' }); }
    if (a.golden) g.word('GOLDEN', m, 54, { size: 32, color: '#ffd23f', weight: 900, max: 160 }); else g.word(`${secs / 60 | 0}:${String(secs % 60).padStart(2, '0')}`, m, 54, { size: late ? 58 + 6 * Math.sin(t * 8) : 54, color: late ? '#ff5f6e' : '#fff', weight: 900 });
    this.feed = this.feed.filter(f => t - f.at < 4.5); this.feed.forEach((f, i) => { g.globalAlpha = clamp((4.5 - t + f.at) * 2, 0, 1); g.word(f.text, 24, 30 + i * 27, { size: 22, align: 'left', color: f.color, max: W / 2 - 440, shade: '#000a' }); }); g.globalAlpha = 1;
  }
  teams(g, W, H, t) {
    g.word('WIZARD SMASH', W / 2, 92, { size: 92, weight: 900, shade: '#0008' }); for (const q of [0, 1]) { const w = (W - 200) / 2, x = q ? W / 2 + 20 : 80, mine = [...this.side].filter(s => s[1] === q).map(s => s[0]), size = Math.max(2, ...[0, 1].map(v => [...this.side.values()].filter(z => z === v).length)); g.box(x, 165, w, 330, 24, Team[q] + '2e', Team[q], 4); g.word((q ? '❄️ ' : '🔥 ') + Names[q] + (wins[q] ? '   🏆 ' + wins[q] : ''), x + w / 2, 208, { size: 44, color: Team[q], weight: 900 }); for (let i = 0; i < size; i++) { const p = mine[i]; const two = size > 4, cx = x + w / 2 + (two ? (i % 2 ? w / 4 : -w / 4) : 0), cy = 268 + (two ? i / 2 | 0 : i) * 56; g.word(p ? p.name : 'Computer', cx, cy, { size: p ? 40 : 30, color: p?.color ?? '#a9a4bd', max: two ? w / 2 - 20 : w - 40 }); } }
    const rules = [['🕹️', 'Left thumb moves'], ['⚡', 'Right thumb: hold, aim, let go to launch yourself'], ['💫', 'A full charge knocks out. A quick tap breaks their charge'], ['🎱', 'A goal off the wall counts double'], ['💥', 'When your ring is full, swing the phone!']]; rules.forEach(([e, s], i) => { g.word(e, W / 2 - 395, 542 + i * 51, { size: 36 }); g.word(s, W / 2 - 350, 542 + i * 51, { size: 31, align: 'left', weight: 600, max: W / 2 + 300 }); });
    g.word('Press Start on any phone', W / 2, H - 62, { size: 38 + 2 * Math.sin(t * 4), color: '#ffd23f' });
  }
  result(g, W, H, t) {
    const age = t - this.t0, a = this.arena; g.fillStyle = `rgba(8,5,16,${Math.min(.86, age * 2)})`; g.fillRect(0, 0, W, H); if (age < .3) return; g.word(`${Names[a.winner]} WINS!`, W / 2, 118, { size: 104, weight: 900, color: Team[a.winner], shade: '#000' }); g.word(`${a.score[0]} : ${a.score[1]}` + (this.how === 'last' ? '   last team standing' : ''), W / 2, 210, { size: 56 }); this.list.forEach(([name, s, text], i) => { if (age < .7 + i * .45) return; const y = 300 + i * 84; g.box(W / 2 - 470, y - 36, 940, 72, 20, Team[s.team] + (i ? '26' : '55'), Team[s.team], i ? 2 : 4); g.word(name, W / 2 - 445, y + 1, { size: 29, align: 'left', max: 330 }); g.word(s.name, W / 2 - 20, y + 1, { size: 36, color: s.p ? s.color : '#c9ccd8', max: 250 }); g.word(text, W / 2 + 445, y + 1, { size: 25, align: 'right', weight: 600, max: 290 }); });
    if (age > 2) g.word(`Evening so far   ${Names[0]} ${wins[0]} : ${wins[1]} ${Names[1]}`, W / 2, H - 130, { size: 32, color: '#d9d2f2' }); g.word('Play again: press the button on any phone', W / 2, H - 74, { size: 30, color: '#ffd23f' });
  }
}
