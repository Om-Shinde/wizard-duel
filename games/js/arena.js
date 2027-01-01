// The rules of Wizard Smash, without any picture or sound, so that they can be tried out in node. Two teams, one ball. Players glide about and launch themselves like a carrom striker.
export const W = 1600, H = 760, Goal = 118, Mid = H / 2, Small = 34, Big = 62, BallR = 24, Step = 1 / 120;
export const Times = { match: 150, close: 30, kick: 1.9, goal: 3.8, back: 2.6, full: .7 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), len = Math.hypot;

export class Arena {
  /** say(what, more) hears everything that happens. */
  constructor({ say = () => { }, rand = Math.random, match = Times.match } = {}) { Object.assign(this, { say, rand, left: match, score: [0, 0], all: [], orbs: [], shots: [], mines: [], phase: 'kick', wait: Times.kick + .6, squeeze: 0, golden: false, t: 0, nextOrb: 3 }); this.ball = { x: W / 2, y: Mid, vx: 0, vy: 0, touch: null, before: null, banks: 0, idle: 0 }; }
  add(more) { const p = { mx: 0, my: 0, aim: null, item: null, ult: 0, out: 0, safe: 0, stun: 0, ice: 0, giant: 0, magnet: 0, dash: 0, power: 0, cold: 0, x: 0, y: 0, vx: 0, vy: 0, face: 0, think: 0, goals: 0, assists: 0, kos: 0, outs: 0, saves: 0, own: 0, ...more }; this.all.push(p); return p; }
  get top() { return this.squeeze * 190; }
  r(p) { return p.giant > 0 ? Big : Small; }
  between(a, b) { return a + this.rand() * (b - a); }
  /** Everybody to their own half. */
  line() {
    for (const team of [0, 1]) { const mine = this.all.filter(p => p.team === team); mine.forEach((p, i) => { Object.assign(p, { x: team ? W - 330 - i % 2 * 150 : 330 + i % 2 * 150, y: Mid + (i - (mine.length - 1) / 2) * Math.min(150, (H - 2 * this.top - 90) / mine.length), vx: 0, vy: 0, out: 0, stun: 0, ice: 0, giant: 0, magnet: 0, dash: 0, aim: null, safe: 0, face: team ? Math.PI : 0 }); }); }
    Object.assign(this.ball, { x: W / 2, y: Mid, vx: 0, vy: 0, touch: null, before: null, banks: 0, idle: 0 }); this.shots = []; this.mines = [];
  }
  begin() { this.line(); this.phase = 'kick'; this.wait = Times.kick; }

  // ---- what a player does ----
  steer(p, x, y) { const n = Math.max(1, len(x, y)); p.mx = x / n || 0; p.my = y / n || 0; }
  /** Holding the strike button: it charges while you aim. */
  hold(p, x, y) { if (p.out || p.stun > 0 || p.ice > 0 || p.cold > 0 || this.phase !== 'play') return; const n = len(x, y); p.aim ??= { t: 0 }; if (n > .15) { p.aim.x = x / n; p.aim.y = y / n; } }
  drop(p) { p.aim = null; }
  /** Letting go: the held item flies, or the player does. */
  go(p, x, y, held) {
    const a = p.aim; p.aim = null; if (p.out || p.stun > 0 || p.ice > 0 || p.cold > 0 || this.phase !== 'play') return false;
    let n = len(x ?? 0, y ?? 0); if (!(n > .15)) { x = a?.x ?? Math.cos(p.face); y = a?.y ?? Math.sin(p.face); n = 1; } x /= n; y /= n; p.face = Math.atan2(y, x);
    if (p.item) { const kind = p.item; p.item = null; p.cold = .3; if (kind === 'mine') this.mines.push({ x: p.x, y: p.y, team: p.team, by: p, age: 0 }); else this.shots.push({ kind, x: p.x + x * 50, y: p.y + y * 50, vx: x * 1050, vy: y * 1050, team: p.team, by: p, life: 1.5, bounced: 0 }); this.say('shoot', { p, kind }); return true; }
    const k = clamp((a ? Math.min(a.t + .06, held ?? 9) : 0) / Times.full, 0, 1), v = 620 + 900 * k; Object.assign(p, { vx: x * v, vy: y * v, dash: .2 + .16 * k, power: k, cold: .42 + .12 * k }); p.hit = null; this.say('dash', { p, k }); return true;
  }
  /** The big one, once the bar is full. */
  blast(p) {
    if (p.ult < 1 || p.out || p.ice > 0 || this.phase !== 'play') return false; p.ult = 0; this.say('ult', { p });
    for (const q of this.all) if (q.team !== p.team && !q.out) { const d = len(q.x - p.x, q.y - p.y) || 1; if (d < 235) this.knock(q, p, 'ult'); else if (d < 520) { q.vx += (q.x - p.x) / d * 900; q.vy += (q.y - p.y) / d * 900; q.stun = Math.max(q.stun, .45); q.aim = null; } }
    const b = this.ball; if (len(b.x - p.x, b.y - p.y) < 520) { const gx = (p.team ? 0 : W) - b.x, gy = Mid + this.between(-90, 90) - b.y, n = len(gx, gy) || 1; this.touch(p); b.vx = gx / n * 1750; b.vy = gy / n * 1750; } return true;
  }
  /** Whoever is behind charges faster: a match is never over early. */
  gain(p, v) { const was = p.ult, behind = Math.max(0, this.score[1 - p.team] - this.score[p.team]); p.ult = Math.min(1, p.ult + v * (1 + Math.min(1.2, behind * .4))); if (was < 1 && p.ult >= 1) this.say('full', { p }); }
  knock(q, p, how) {
    if (q.out || q.safe > 0 || q.giant > 0) return false; q.out = this.golden ? 1e9 : Times.back; q.aim = null; q.item = null; q.outs++; q.ice = q.stun = q.dash = q.magnet = 0; if (p && p !== q) { p.kos++; this.gain(p, .16); p.streak = this.t - (p.lastKo ?? -9) < 4 ? (p.streak ?? 1) + 1 : 1; p.lastKo = this.t; } this.say('ko', { q, p, how, streak: p?.streak ?? 1 });
    if (this.golden && this.all.every(o => o.team !== q.team || o.out)) this.finish(1 - q.team, 'last'); return true;
  }
  touch(p) { const b = this.ball; if (b.touch !== p) { b.before = b.touch; b.beforeAt = b.at; } b.touch = p; b.at = this.t; b.banks = 0; b.idle = 0; }
  burst(x, y, by, team, kind) {
    this.say('burst', { x, y, kind, by }); for (const q of this.all) { if (q.out || q.team === team) continue; const d = len(q.x - x, q.y - y) || 1, rr = this.r(q); if (kind === 'ice') { if (d < 125 + rr && !(q.safe > 0) && !(q.giant > 0)) { q.ice = 1.7; q.aim = null; q.dash = 0; this.say('ice', { q, by }); } } else if (d < 62 + rr) { if (!this.knock(q, by, kind)) { q.vx += (q.x - x) / d * 500; q.vy += (q.y - y) / d * 500; } } else if (d < 150 + rr) { q.vx += (q.x - x) / d * 800; q.vy += (q.y - y) / d * 800; q.stun = Math.max(q.stun, .3); q.aim = null; } }
    const b = this.ball, d = len(b.x - x, b.y - y) || 1; if (d < 165) { this.touch(by); const f = kind === 'ice' ? 350 : 1050; b.vx += (b.x - x) / d * f; b.vy += (b.y - y) / d * f; }
  }

  // ---- time goes on ----
  step(dt = Step) {
    this.t += dt; if (this.phase === 'end') return;
    if (this.phase === 'kick') { if ((this.wait -= dt) <= 0) { this.phase = 'play'; this.say('play'); } return; }
    if (this.phase === 'goal') { if ((this.wait -= dt) <= 0) { if (this.golden || this.left <= 0 && this.score[0] !== this.score[1]) return this.finish(this.score[0] > this.score[1] ? 0 : 1, 'goals'); if (this.left <= 0) this.gild(); this.begin(); } else { this.ball.x = clamp(this.ball.x + this.ball.vx * dt * .2, -58, W + 58); this.ball.vx *= 1 - 3 * dt; this.ball.vy *= 1 - 3 * dt; } return; }
    const was = this.left; this.left -= dt; if (was > Times.close && this.left <= Times.close) this.say('closing'); if (this.left < Times.close) this.squeeze = Math.min(1, this.squeeze + dt / 22);
    if (this.left <= 0 && !this.golden) { if (this.score[0] !== this.score[1]) return this.finish(this.score[0] > this.score[1] ? 0 : 1, 'time'); this.gild(); return this.begin(); }
    for (const p of this.all) this.move(p, dt); this.bump(); this.roll(dt); this.things(dt);
  }
  /** A draw: the next goal wins, and whoever is knocked out stays out. */
  gild() { this.golden = true; this.squeeze = Math.max(this.squeeze, .6); this.say('golden'); }
  finish(team, how) { this.phase = 'end'; this.winner = team; this.how = how; this.say('end', { team, how }); }

  move(p, dt) {
    for (const k of ['safe', 'stun', 'ice', 'giant', 'magnet', 'cold', 'dash']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    if (p.out) { if (!this.golden && (p.out -= dt) <= 0) { Object.assign(p, { out: 0, x: p.team ? W - 90 : 90, y: Mid + this.between(-90, 90), vx: 0, vy: 0, safe: 1.3, aim: null }); this.say('back', { p }); } return; }
    if (p.bot) this.brain(p, dt); this.gain(p, dt / 90); if (p.aim) p.aim.t += dt;
    if (p.ice > 0) { const f = Math.exp(-dt * .5); p.vx *= f; p.vy *= f; } else if (p.dash > 0) { const f = Math.exp(-dt * 1.1); p.vx *= f; p.vy *= f; } else if (p.stun > 0) { const f = Math.exp(-dt * 2.6); p.vx *= f; p.vy *= f; }
    else { const top = (p.aim ? 210 : 440) * (p.giant > 0 ? .85 : 1), k = 1 - Math.exp(-dt * (len(p.mx, p.my) > .1 ? 9 : 6)); p.vx += (p.mx * top - p.vx) * k; p.vy += (p.my * top - p.vy) * k; if (p.aim?.x != null) p.face = Math.atan2(p.aim.y, p.aim.x); else if (len(p.mx, p.my) > .2) p.face = Math.atan2(p.my, p.mx); }
    p.x += p.vx * dt; p.y += p.vy * dt; this.walls(p, this.r(p), p.dash > 0 || p.ice > 0 || p.stun > 0 ? .85 : 0);
  }
  /** Keeps something round inside the field with its round corners. True when it bounced. */
  walls(o, r, back, hole) {
    let hit = false; const y0 = this.top, y1 = H - y0, c = 110 * (1 - this.squeeze * .5), turn = (nx, ny) => { const v = o.vx * nx + o.vy * ny; if (v < 0) { o.vx -= (1 + back) * v * nx; o.vy -= (1 + back) * v * ny; if (v < -60) hit = true; } };
    if (hole && Math.abs(o.y - Mid) < Goal - r * .6 || o.x < 0 || o.x > W) { if (hole && (o.x < r || o.x > W - r)) { if (o.y < Mid - Goal + r) { o.y = Mid - Goal + r; turn(0, 1); } if (o.y > Mid + Goal - r) { o.y = Mid + Goal - r; turn(0, -1); } return false; } if (hole) { if (o.y < y0 + r) { o.y = y0 + r; turn(0, 1); } if (o.y > y1 - r) { o.y = y1 - r; turn(0, -1); } return hit; } }
    if (o.x < r) { o.x = r; turn(1, 0); } if (o.x > W - r) { o.x = W - r; turn(-1, 0); } if (o.y < y0 + r) { o.y = y0 + r; turn(0, 1); } if (o.y > y1 - r) { o.y = y1 - r; turn(0, -1); }
    const cx = o.x < c ? c : o.x > W - c ? W - c : null, cy = o.y < y0 + c ? y0 + c : o.y > y1 - c ? y1 - c : null; if (cx != null && cy != null && c > r) { const dx = o.x - cx, dy = o.y - cy, d = len(dx, dy); if (d > c - r) { o.x = cx + dx / d * (c - r); o.y = cy + dy / d * (c - r); turn(-dx / d, -dy / d); } }
    return hit;
  }
  /** Players against players. */
  bump() {
    const a = this.all; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j]; if (p.out || q.out) continue; const dx = q.x - p.x, dy = q.y - p.y, d = len(dx, dy) || 1, rr = this.r(p) + this.r(q); if (d >= rr) continue;
      const nx = dx / d, ny = dy / d, v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny, mp = (p.giant > 0 ? 5 : 1) * (p.dash > 0 ? 1.6 : 1), mq = (q.giant > 0 ? 5 : 1) * (q.dash > 0 ? 1.6 : 1), over = rr - d; p.x -= nx * over * mq / (mp + mq); p.y -= ny * over * mq / (mp + mq); q.x += nx * over * mp / (mp + mq); q.y += ny * over * mp / (mp + mq); if (v <= 0) continue;
      const foe = p.team !== q.team, strike = (s, o, dir) => s.dash > 0 && (s.vx * nx + s.vy * ny) * dir > 420, sp = strike(p, q, 1), sq = strike(q, p, -1), I = 1.75 * v / (1 / mp + 1 / mq); p.vx -= I / mp * nx; p.vy -= I / mp * ny; q.vx += I / mq * nx; q.vy += I / mq * ny;
      if (foe && sp && sq) { p.stun = q.stun = .22; p.dash = q.dash = 0; this.say('clash', { x: p.x + nx * 34, y: p.y + ny * 34, p, q }); continue; }
      for (const [s, o, on] of [[p, q, sp], [q, p, sq]]) if (on && s.hit !== o) { s.hit = o; if (!foe) { this.say('shove', { p: s, q: o, x: o.x, y: o.y, soft: true }); continue; } if ((s.power > .93 || s.giant > 0 || o.ice > 0) && this.knock(o, s, o.ice > 0 ? 'shatter' : s.giant > 0 ? 'giant' : 'strike')) { s.vx *= .8; s.vy *= .8; } else { o.stun = Math.max(o.stun, .32 + s.power * .25); if (o.aim) { o.aim = null; this.say('broken', { q: o, p: s }); } this.gain(s, .03); this.say('shove', { p: s, q: o, x: o.x, y: o.y }); } }
    }
  }
  roll(dt) {
    const b = this.ball; b.idle += dt; const f = Math.exp(-dt * .42); b.vx *= f; b.vy *= f;
    for (const p of this.all) if (!p.out && p.magnet > 0) { const tx = p.x + Math.cos(p.face) * 64, ty = p.y + Math.sin(p.face) * 64, d = len(b.x - p.x, b.y - p.y); if (d < 210) { const k = 1 - Math.exp(-dt * 16); b.vx += ((tx - b.x) * 13 + p.vx - b.vx) * k; b.vy += ((ty - b.y) * 13 + p.vy - b.vy) * k; if (b.touch !== p) this.touch(p); } if (p.dash > 0 && d < 125) { const v = 1150 + 750 * p.power; b.vx = Math.cos(p.face) * v; b.vy = Math.sin(p.face) * v; p.magnet = 0; this.touch(p); this.say('kick', { p, v, x: b.x, y: b.y }); } }
    if (b.idle > 6) { b.vx += (W / 2 - b.x) * dt * .9; b.vy += (Mid - b.y) * dt * .9; }
    const s = len(b.vx, b.vy); if (s > 2150) { b.vx *= 2150 / s; b.vy *= 2150 / s; } b.x += b.vx * dt; b.y += b.vy * dt; if (this.walls(b, BallR, .92, true)) { b.banks++; this.say('wall', { x: b.x, y: b.y, v: s }); }
    for (const p of this.all) {
      if (p.out) continue; const dx = b.x - p.x, dy = b.y - p.y, d = len(dx, dy) || 1, rr = this.r(p) + BallR; if (d >= rr) continue; const nx = dx / d, ny = dy / d, v = (p.vx - b.vx) * nx + (p.vy - b.vy) * ny; b.x = p.x + nx * rr; b.y = p.y + ny * rr; if (v <= 0) continue;
      const danger = this.threat(1 - p.team), m = p.dash > 0 ? 3.2 : 1.2, I = 1.85 * v / (1 / m + 1 / .4); b.vx += I / .4 * nx; b.vy += I / .4 * ny; if (!(p.giant > 0)) { p.vx -= I / m * nx * .35; p.vy -= I / m * ny * .35; } const foe = b.touch && b.touch.team !== p.team; this.touch(p);
      if (v > 250) { this.gain(p, .015 + .02 * (p.dash > 0 ? p.power : 0)); this.say('kick', { p, v, x: b.x - nx * BallR, y: b.y - ny * BallR }); } if (danger && foe && !this.threat(1 - p.team)) { p.saves++; this.gain(p, .1); this.say('save', { p }); }
    }
    this.walls(b, BallR, .92, true); if (b.x < -BallR || b.x > W + BallR) this.goal(b.x > W ? 0 : 1);
  }
  /** Is the ball on its way into the goal that this team shoots at? */
  threat(team) { const b = this.ball, far = team ? -b.x : W - b.x; if (b.vx * far <= 0 || Math.abs(b.vx) < 350) return false; const t = far / b.vx; return t < .9 && Math.abs(b.y + b.vy * t - Mid) < Goal; }
  goal(team) {
    const b = this.ball, bank = b.banks > 0, last = b.touch; let by = last; if (last && last.team !== team) by = b.before?.team === team && this.t - b.beforeAt < 2 ? b.before : null; const own = last && !by, n = bank && by === last && by ? 2 : 1; this.score[team] += n; if (by) { by.goals++; this.gain(by, .12); const q = b.before; if (by === last && q && q !== by && q.team === team && this.t - b.beforeAt < 4) { q.assists++; this.gain(q, .1); } } if (own) last.own++;
    this.phase = 'goal'; this.wait = Times.goal; for (const p of this.all) { p.aim = null; } this.say('goal', { team, by, n, own: own ? last : null });
  }
  things(dt) {
    if ((this.nextOrb -= dt) <= 0) { this.nextOrb = this.between(2.2, 4); if (this.orbs.length < 3) { const kinds = ['fire', 'fire', 'ice', 'ice', 'mine', 'giant', 'magnet'], o = { kind: kinds[this.rand() * kinds.length | 0], x: W / 2 + this.between(-420, 420), y: this.between(this.top + 90, H - this.top - 90), age: 0 }; this.orbs.push(o); this.say('orb', o); } }
    for (const o of this.orbs) { o.age += dt; o.y = clamp(o.y, this.top + 40, H - this.top - 40); for (const p of this.all) if (!o.gone && !p.out && len(p.x - o.x, p.y - o.y) < this.r(p) + 28) { const at = o.kind === 'giant' || o.kind === 'magnet'; if (!at && p.item) continue; o.gone = true; if (o.kind === 'giant') p.giant = 6; else if (o.kind === 'magnet') p.magnet = 5; else p.item = o.kind; this.say('take', { p, kind: o.kind, x: o.x, y: o.y }); } } this.orbs = this.orbs.filter(o => !o.gone);
    for (const s of this.shots) { s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; let hit = s.life <= 0; if (this.walls(s, 16, .95) && ++s.bounced > 1) hit = true; for (const q of this.all) if (!q.out && q.team !== s.team && len(q.x - s.x, q.y - s.y) < this.r(q) + 20) hit = true; if (len(this.ball.x - s.x, this.ball.y - s.y) < BallR + 20) hit = true; if (hit) { s.gone = true; this.burst(s.x, s.y, s.by, s.team, s.kind); if (this.phase !== 'play') return; } } this.shots = this.shots.filter(s => !s.gone);
    for (const m of this.mines) { m.age += dt; m.y = clamp(m.y, this.top + 30, H - this.top - 30); if (m.age > .7 && (len(this.ball.x - m.x, this.ball.y - m.y) < 62 || this.all.some(q => !q.out && q.team !== m.team && len(q.x - m.x, q.y - m.y) < this.r(q) + 34)) || m.age > 25) { m.gone = true; this.burst(m.x, m.y, m.by, m.team, 'mine'); if (this.phase !== 'play') return; } } this.mines = this.mines.filter(m => !m.gone);
  }

  // ---- the computer's players ----
  /** Looks again a few times a second, and never aims perfectly. p.bot: how good, 0 to 1. */
  brain(p, dt) {
    const b = this.ball, d = p.plan; if (p.aim && d) { this.hold(p, d.ax, d.ay); if (p.aim && p.aim.t >= d.until) { const e = (1 - p.bot) * .34, a = Math.atan2(d.ay, d.ax) + this.between(-e, e); this.go(p, Math.cos(a), Math.sin(a)); } }
    if ((p.think -= dt) > 0) return; p.think = this.between(.1, .2) + (1 - p.bot) * .14;
    const side = p.team ? -1 : 1, gx = p.team ? 0 : W, own = W - gx, mates = this.all.filter(q => q.team === p.team && !q.out), foes = this.all.filter(q => q.team !== p.team && !q.out), far = (q, o) => len(q.x - o.x, q.y - o.y), want = q => far(q, b) + ((b.x - q.x) * side < 0 ? 260 : 0), rank = mates.filter(q => want(q) < want(p)).length, near = foes.reduce((m, q) => !m || far(p, q) < far(p, m) ? q : m, null);
    const walk = (x, y) => { const dx = x - p.x, dy = y - p.y, n = len(dx, dy); this.steer(p, n < 14 ? 0 : dx / Math.max(n, 70), n < 14 ? 0 : dy / Math.max(n, 70)); }, strike = (x, y, until) => { const dx = x - p.x, dy = y - p.y, n = len(dx, dy) || 1; if (!p.aim) { this.hold(p, dx / n, dy / n); p.plan = { until }; } Object.assign(p.plan, { ax: dx / n, ay: dy / n }); };
    if (p.ult >= 1 && this.rand() < .5 && (foes.filter(q => far(p, q) < 220).length >= Math.min(2, foes.length) || far(p, b) < 400 && ((own - b.x) * side > -380 || this.rand() < .25))) this.blast(p);
    if (p.item && near && far(p, near) < 520) { const t = far(p, near) / 1050; if (p.item === 'mine') { if (far(p, near) < 260 || Math.abs(p.x - own) < 260) strike(near.x, near.y, .1); } else strike(near.x + near.vx * t, near.y + near.vy * t, .22); if (p.aim) return; }
    const bx = b.x + b.vx * .22, by = clamp(b.y + b.vy * .22, this.top + 30, H - this.top - 30);
    if (rank === 0) {
      const ty = Mid + Math.sin(this.t * .7 + p.team * 2) * 85, dx = gx - bx, dy = ty - by, n = len(dx, dy) || 1, ux = dx / n, uy = dy / n, px = bx - p.x, py = by - p.y, pd = len(px, py) || 1, line = (px * ux + py * uy) / pd;
      if (line > .86 - (1 - p.bot) * .12 && pd < 300) { const reach = pd < 130 ? .3 : .55; strike(bx, by, this.between(reach * .6, reach + .2)); walk(bx - ux * 90, by - uy * 90); }
      else if (Math.abs(b.x - own) < 260 && pd < 190 && (b.x - p.x) * side > -20) strike(bx, by, .12);
      else { const off = line < .2 ? 105 : 20, sgn = px * uy - py * ux > 0 ? 1 : -1; walk(bx - ux * 120 - uy * off * sgn * (line < .2 ? 1 : 0), by - uy * 120 + ux * off * sgn * (line < .2 ? 1 : 0)); }
    } else if (rank === mates.length - 1) { walk(own + (b.x - own) * .24, Mid + (b.y - Mid) * .42); if (far(p, { x: bx, y: by }) < 230 && (bx - p.x) * side > 0) strike(bx, by, .15); }
    else { const orb = p.item ? null : this.orbs.reduce((m, o) => !m || far(p, o) < far(p, m) ? o : m, null); if (orb && far(p, orb) < 600) walk(orb.x, orb.y); else walk(b.x - side * 240, b.y + (p.y > b.y ? 170 : -170)); }
    if (!p.aim && near && far(p, near) < 270 && this.rand() < .1 + .12 * p.bot) strike(near.x + near.vx * .2, near.y + near.vy * .2, this.rand() < .55 ? .72 : .1);
  }
}
