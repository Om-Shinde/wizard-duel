// Everything that is seen of the duel: the courtyard, the two wizards, their spells and the camera. A port of Unreal/Source/WizardDuel/DuelStage.cpp; it hears the same messages.
import { add, sub, mul, dot, cross, len, unit, mix3, axes, pose, frame, times, apply } from './gfx.js';

const HalfGap = 385, WizardScale = 1.12, Pi2 = Math.PI * 2, GlyphSize = 64, MaxSparks = 3500, MaxPuffs = 1100, MaxBeams = 5400, MaxSpikes = 160;
const Azure = [.10, .48, 1], Crimson = [1, .07, .13], Gold = [1, .72, .25];
const { sin, cos, min, max, abs, floor, random, exp, sqrt, PI } = Math;
const R = (a, b) => a + (b - a) * random(), clamp = (x, a, b) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, near = (a, b, dt, k) => a + (b - a) * clamp(dt * k, 0, 1), chance = k => random() < k;
const ball = () => { for (;;) { const v = [R(-1, 1), R(-1, 1), R(-1, 1)], l = len(v); if (l > .05 && l < 1) return mul(v, 1 / l); } }, within = r => mul(ball(), r * random() ** .33), plus = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z], tint = (c, k, w = 0) => [c[0] * k + w, c[1] * k + w, c[2] * k + w];
const hash = i => { const s = sin(i * 127.1 + 11.7) * 43758.5453; return (s - floor(s)) * 2 - 1; }, wave = x => { const i = floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10); return lerp(hash(i) * f, hash(i + 1) * (f - 1), u) * 2; }; // smooth noise around nought
export const spellColor = s => ({ zigzag: [1, .74, .16], circle: [1, .26, .04], triangle: [.18, .72, 1] })[s] || [.50, .10, 1];

/** Corners of each spell's shape, x to the right and y up. */
export const corners = s => s === 'zigzag' ? [[-1, 1], [1, 1], [-1, -1], [1, -1]] : s === 'triangle' ? [[0, 1], [1, -.8], [-1, -.8], [0, 1]] : s === 'vee' ? [[-1, 1], [0, -1], [1, 1]] : Array.from({ length: 29 }, (_, i) => [sin(i / 28 * Pi2), cos(i / 28 * Pi2)]);
/** The movement that blocks a spell, as a line with one or two barbed ends. */
export const movement = s => s === 'zigzag' ? [[0, -1], [0, 1]] : s === 'triangle' ? [[0, 1], [0, -1]] : s === 'circle' ? [[-1.1, 0], [1.1, 0]] : Array.from({ length: 25 }, (_, i) => { const a = 2.3 - i / 24 * 4.9; return [cos(a) * .85, sin(a) * .85]; });

const stone = (Tint, wet, size, p = 'stone', ao = 0) => ({ p, set: { Tint, Look: [size, wet, ao, 0] } });
const glow = (Tint, power, above = -1e6) => ({ p: 'glow', set: { Tint, Look: [power, above, 0, 0] } });
const ice = (Tint, power, p = 'crystal') => ({ p, set: { Tint, Look: [power, 0, 0, 0] } });
const plain = (Tint, rough, metal) => ({ p: 'simple', two: true, set: { Tint, Look: [rough, metal, 0, 0], Flash: [0, 0, 0] } });
const cloth = (Tint, Rim) => ({ p: 'cloth', two: true, set: { Tint, Rim, Look: [.1, 0, 0, 0], Flash: [0, 0, 0], Sway: [1, 0] } });

/** A flowing line through the points of a hand's movement: corners stay, the angles between readings of the sensor go. */
function smooth(points) {
  const p = points.filter((a, i) => !i || len(sub(a, points[i - 1])) > .8), out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 2] ?? p[i - 1], b = p[i - 1], c = p[i], d = p[i + 1] ?? c, n = clamp(Math.ceil(len(sub(c, b)) / 7), 1, 8);
    for (let j = 1; j <= n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; out.push(b.map((_, x) => .5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t2 + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t3))); }
  }
  return out;
}

export class Stage {
  /** sound(name, volume, pitch) is called for everything that can be heard. */
  constructor(gfx, sound) {
    this.gfx = gfx; this.sound = sound; this.time = 0; this.sparks = []; this.puffs = []; this.beams = []; this.inks = []; this.spikes = []; this.cards = []; this.texts = []; this.spells = []; this.trails = [[], []];
    this.flashes = Array.from({ length: 6 }, () => ({ p: [0, 0, -3000], c: [1, 1, 1], age: 1, life: 1, power: 0 }));
    this.state = { phase: 'Ready', round: 1, left: 0, notice: '', lobby: true, computer: false, level: 'fair', demo: false, paused: false, rally: 0, f: [0, 1].map(() => ({ name: '', hp: 1, mana: 1, wins: 0, here: false, ready: false, beginner: false, charging: '', casts: 0, blocks: 0, perfects: 0, lesson: null })), s: [] }; this.rules = { spells: [], roundsToWin: 2 };
    Object.assign(this, { winner: -1, slow: 0, shake: 0, punch: 0, orbit: 0, skyFlash: 0, storm: 9, fireIn: 0, mistIn: 0, rally: 0, rallyAge: 99, fightAge: 99, overAge: 99, lastCount: 0, fade: 0 });
    this.build(); this.wizards = [this.wizard(0), this.wizard(1)]; for (let i = 0; i < 60; i++) this.world(.12); // so that fire and mist are there from the start
  }

  // ---------------------------------------------------------------- building
  build() {
    const Floor = stone([.40, .43, .52], 1, 260, 'floor'), Ruin = stone([.50, .50, .55], .25, 300), Cliff = stone([.24, .26, .33], .3, 700), Steps = stone([.40, .43, .52], 1, 260), far = [.10, .12, .19], Far = stone(far, 0, 1500, 'far', .7);
    this.gate = glow([.18, .5, 1], 2.6); const Coal = glow([1, .18, .02], 5); this.solids = [];
    const put = (part, dress, more) => { const s = { part, dress, ...more }; this.solids.push(s); return s; };
    put('gate', { all: Ruin }); put('ruin', { all: Ruin }); put('brazier', { Coal, all: { p: 'iron', set: {} } }); put('steps', { all: Steps }); put('cliff', { all: Cliff }); put('runes', { all: this.gate });
    for (const [part, c] of [['ice0', Azure], ['ice1', Crimson]]) put(part, { all: ice(c, 1.3) });
    // Giant watchers in stone, one behind each fighter
    for (const s of [-1, 1]) put('Wizard', { Glow: glow(s < 0 ? Azure : Crimson, 9, 700), all: Far }, { m: pose([s * 1420, -2500, -190], [0, 90 + s * 24, 0], [6.6, 6.6 * s, 6.6]) });
    const Lit = glow([1, .45, .12], 7);
    for (const [x, y, z, w] of [[-6800, -9000, -900, 2.4], [7600, -10500, -500, 2.9], [-11500, -14500, -1500, 4.2], [12500, -13000, -1900, 3.6], [4200, -19000, -2300, 3.6]]) { put('IslandSmall', { all: Far }, { m: pose([x, y, z], [0, x, 0], w) }); put('Spire', { Window: Lit, all: Far }, { m: pose([x, y, z], [0, y, 0], w * .62) }); }
    // Drifting rubble
    let seed = 4; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); }; for (let i = 0; i < 9; i++) rnd(0, 1); this.floaters = [];
    for (let i = 0; i < 22; i++) { const a = rnd(0, Pi2), d = rnd(2300, 4600), p = [cos(a) * d, -abs(sin(a)) * d - 500, rnd(-400, 1000)]; if (abs(p[0]) < 1150) p[0] += p[0] < 0 ? -1150 : 1150; this.floaters.push({ p, turn: [rnd(0, 360), rnd(0, 360), 0], size: rnd(.25, 1.3) }); }
    this.gfx.crowd('Rock'); this.gfx.crowd('Shard'); put('Rock', { all: { p: 'farMany', set: { Tint: [.24, .26, .33], Look: [700, 0, 0, 0] } } }, { crowd: this.rocks = { from: 0, n: 0 } });
    put('Shard', { all: ice([.25, .7, 1], 1, 'crystalMany') }, { crowd: this.shards = { from: 40, n: 0 }, cast: true });
    this.solids.push({ part: 'floor', dress: { all: Floor }, floor: true });
    this.fires = [[-590, -390, 118], [590, -390, 118], [-255, -880, 118], [255, -880, 118]]; this.fireLight = [60, 60, 60, 60];
    // Soft light from the audience's side, so that faces and robes are never lost against the moon; and the glow of the ice
    this.lamps = [-1, 1].flatMap(s => { const c = s < 0 ? Azure : Crimson; return [{ p: [s * 860, 150, 90], c: tint(c, 14), reach: 600, w: 0 }, { p: [s * 700, -820, 130], c: tint(c, 26), reach: 800, w: 0 }, { p: [s * 330, 560, 420], c: tint(s < 0 ? [.55, .75, 1] : [1, .72, .66], 15), reach: 1100, w: -1 }]; });
    this.rune = { kind: 'rune', set: { At: [0, 0, 3.5], U: [205, 0, 0], V: [0, 205, 0], Color: [.25, .5, 1], Power: .5, Reveal: 1.1, Sides: 4 } };
  }

  wizard(player) {
    const side = player ? -1 : 1, color = player ? Crimson : Azure, w = { side, color, base: [-side * HalfGap, 0, 1], lunge: 0, recoil: 0, flash: 0, glow: 0, fallen: 0, triumph: 0, guide: 0, point: [0, 0], pointAge: 99, aim: [0, 0], aimGoal: [0, 0], drawn: [0, 0], drawing: false, down: false, won: false };
    w.cloth = cloth(player ? [.30, .022, .030] : [.030, .115, .33], color); w.trim = cloth(player ? [.045, .008, .012] : [.010, .018, .055], color); w.eyes = glow(color, 6); w.gem = ice(color, 1); w.gem.set.Tint = color;
    const gold = plain([.95, .58, .20], .28, 1), dress = { Cloth: w.cloth, Trim: w.trim, Gold: gold, Leather: plain([.055, .03, .02], .5, 0), Wood: plain([.10, .055, .03], .55, 0), Void: plain([0, 0, 0], 1, 0), Glow: w.eyes, Crystal: w.gem };
    for (const k of ['Wizard', 'Arm', 'Staff', 'StaffCrystal']) this.solids.unshift(w[k] = { part: k, dress, m: pose([0, 0, 0]), cast: true });
    w.rune = { kind: 'rune', set: { At: add(w.base, [0, 0, 3]), U: [135, 0, 0], V: [0, 135, 0], Color: color, Power: 1.2, Reveal: 1.1, Sides: player ? 5 : 3 } }; return w;
  }

  // ---------------------------------------------------------------- listening to the rules
  hear(m) {
    if (m.t === 'state') this.hearState(m); else if (m.t === 'event') this.happen(m); else if (m.t === 'rules') this.rules = m;
    else if (m.t === 'begin') { const w = this.wizards[m.p]; w.drawn = [0, 0]; w.drawing = true; this.trails[m.p] = [{ p: this.trailStart(m.p), age: 0, start: true }]; w.pen = m.sent === undefined ? null : { late: this.lateness(w, performance.now() - m.sent, m.lag), at: m.sent, next: [], hurry: 0 }; }
    else if (m.t === 'end') { const w = this.wizards[m.p]; if (w.pen) w.pen.ended = true; else w.drawing = false; }
    else if (m.t === 'aim') { const w = this.wizards[m.p]; w.point = [clamp(m.x, -1, 1), clamp(m.y, -1, 1)]; w.pointAge = 0; }
    else if (m.t === 'move') { const w = this.wizards[m.p], { pen } = w; if (pen) { const late = performance.now() - m.sent; pen.next.push(m); pen.late = Math.max(pen.late, late); w.lates.push(late); if (w.lates.length > 150) w.lates.shift(); } else this.stroke(m); }
  }
  /** How long after the hand a drawing is best shown: as late as nearly all of the last movements came in, and no later. The first time that is a guess. */
  lateness(w, late, lag) {
    const old = (w.lates ??= []).slice().sort((a, b) => a - b), usual = old[Math.floor(old.length * .92)];
    if (old.length < 25 || Math.abs(late - old[old.length >> 1]) > 400) { w.lates = []; return late + (lag > .04 ? 70 : 8); } // another phone, or its page was loaded again: its clock starts anew
    return Math.max(late, usual) + 6;
  }
  /** A drawing from a phone comes in lumps, more so from far away. It is shown a moment later but at the pace of the hand, and caught up with once the thumb lets go. */
  follow(w, p, real) {
    const { pen } = w; if (!pen) return; if (pen.ended) pen.hurry += real * 2500; const due = performance.now() - pen.late + pen.hurry;
    while (pen.next.length && pen.next[0].sent <= due) { const m = pen.next.shift(); this.stroke(m); pen.at = m.sent; }
    const m = pen.next[0]; w.tip = null; if (m) { const k = clamp((due - pen.at) / Math.max(1, m.sent - pen.at), 0, 1); w.tip = add(this.trailStart(p), [(w.drawn[0] + m.x * k) * 210, 0, -(w.drawn[1] + m.y * k) * 210]); } else if (pen.ended) { w.pen = null; w.drawing = false; }
  }
  stroke(m) {
    const w = this.wizards[m.p]; w.drawn = [w.drawn[0] + m.x, w.drawn[1] + m.y]; w.aimGoal = w.drawn.map(x => clamp(x, -1, 1)); const p = add(this.trailStart(m.p), [w.drawn[0] * 210, 0, -w.drawn[1] * 210]); this.trails[m.p].push({ p, age: 0 }); this.spark(p, within(60), tint(w.color, 6), R(.3, .8), 2.2, 60);
  }
  hearState(m) {
    this.state = m; if (m.phase === 'Ready') { this.winner = -1; for (const w of this.wizards) w.down = w.won = false; } // a fresh match
    for (const s of this.spells) s.seen = false;
    for (const o of m.s) { const s = this.beginSpell(o.id, o.shape, o.from, o.returns); s.seen = true; s.at = o.at; s.left = o.left; s.broken = o.broken; s.window = o.window; s.open = o.open ?? 9; s.easy = o.easy ?? 1; s.power = o.power ?? 1; s.combo = o.combo ?? ''; s.learner = o.learner; }
    this.spells = this.spells.filter(s => s.seen);
  }

  happen({ what, p, spell, shape, returns, damage, note, learner, combo = '', power = 1, tired = 0 }) {
    const w = this.wizards[p], c = spellColor(shape), sound = this.sound;
    if (what === 'Launch') {
      if (!returns) { w.lunge = w.glow = 1; this.glyph(p, shape, c); this.burst(this.tip(p), tint(c, 7), 60, 330, 2.6); this.puff(this.tip(p), [0, 0, 0], tint(c, 3), .35, 90, 190, 2); this.flashAt(this.tip(p), c, 45, .4); }
      const flying = this.beginSpell(spell, shape, p, returns); flying.learner = learner; flying.combo = combo; if (combo) this.comboCast(p, shape, combo);
      else if (!returns && learner < 0) { if (tired >= .8) this.say(p, 'TIRED SPELL', [.62, .62, .74], 36); else if (power >= 1.145) { this.say(p, 'CLEAN', [.80, 1, .92], 46); this.shock(this.tip(p), 'x', [.7, 1, .9], 2.6, .45); this.burst(this.tip(p), [6, 9, 8], 70, 420, 2.4, 0); } }
      if (returns > 1) { this.rally = returns; this.rallyAge = 0; } else this.rally = 0;
      sound({ zigzag: 'lightning', circle: 'fireball', triangle: 'ice' }[shape] || 'curse', .75, R(.95, 1.05) + returns * .06);
    } else if (what === 'Block') {
      this.shield(p, add(tint(w.color, .8), tint(c, .4)), 3, .7); const at = add(this.chest(p), [w.side * 95, 0, 0]); this.burst(at, tint(c, 8), 130, 620, 2.8); this.shock(at, 'x', c, 3.6, .5); this.flashAt(at, c, 60, .4);
      w.recoil = .35; w.glow = 1; this.shake += .22; if (learner !== 1 - p) this.say(p, 'BLOCKED', [.85, .92, 1], 44); if (learner < 0) this.drink(p, 26); sound('block', .9, R(.94, 1.06));
    } else if (what === 'Perfect') {
      const at = add(this.chest(p), [w.side * 105, 0, 5]); this.shield(p, Gold, 3.6, .9); this.circle(at, 'x', Gold, 3.4, 1, 6); this.shock(at, 'x', Gold, 9, .8); this.shock(plus(w.base, 0, 0, 8), 'z', Gold, 11, .9); this.burst(at, tint(Gold, 12), 380, 1250, 3.2, 180); this.flashAt(at, Gold, 150, .7);
      w.lunge = 1; w.glow = 1.5; w.flash = .6; this.slow = 1; this.punch = 1; this.shake += .5; this.say(p, 'PERFECT', [1, .80, .30], 74, 1.5); if (learner < 0) this.drink(p, 60); sound('perfect', 1, 1);
    } else if (what === 'Hit' && learner >= 0) { this.impact(p, shape, .22); this.say(p, 'TOO LATE', [1, .60, .18], 44); }
    else if (what === 'Hit') { this.impact(p, shape, 1); this.say(p, `-${damage.toFixed(0)}`, combo ? [1, .80, .30] : [1, .86, .78], combo ? 104 : 78); if (combo) this.comboHit(p, shape, combo); }
    else if (what === 'Late') { this.impact(p, shape, .5); this.say(p, `LATE  -${damage.toFixed(0)}`, [1, .60, .18], 48); }
    else if (what === 'Early') { this.say(p, 'TOO EARLY', [1, .60, .18], 40, .9); this.shield(p, tint(w.color, .35), 2.2, .3); sound('whoosh', .8, 1.3); }
    else if (what === 'Wrong') { this.say(p, learner >= 0 ? 'NOT THAT ONE' : 'WRONG BLOCK', [1, .28, .2], 42); w.flash = .25; sound('fizzle', 1, .7); }
    else if (what === 'Fizzle') {
      for (let i = 0; i < 9; i++) this.puff(add(this.tip(p), within(12)), add(within(50), [0, 0, 60]), [.10, .10, .13], R(.7, 1.3), 18, 85, 1); this.burst(this.tip(p), [1.2, 1.2, 1.5], 25, 140, 1.6); this.say(p, note, [.70, .72, .84], 36, 1.6);
      if (shape && !this.state.f[p].lesson) { const o = this.easel(p), q = corners(shape); for (let i = 1; i < q.length; i++) this.beam(this.on(o, q[i - 1]), this.on(o, q[i]), [.5, .55, .8], 4, .9); } // show what it nearly was
      sound('fizzle', .8, 1);
    } else if (what === 'Whiff') sound('whoosh', .8, R(.9, 1.1));
    else if (what === 'NoMana') { this.say(p, 'NOT ENOUGH MANA', [.45, .5, 1], 36); sound('fizzle', .6, 1.4); }
    else if (what === 'Charging') { this.say(p, 'GATHERING MANA', [.45, .5, 1], 34); sound('whoosh', .6, .6); }
    else if (what === 'Lesson' || what === 'Learned') {
      const all = what === 'Learned', at = this.easel(p); this.burst(at, tint(Gold, 10), all ? 420 : 150, all ? 900 : 480, 2.8, 60); this.circle(plus(w.base, 0, 0, 9), 'z', Gold, all ? 6 : 3.4, all ? 2.6 : 1.1, all ? 7 : 6); this.flashAt(at, Gold, all ? 120 : 50, .6); w.glow = 1.2;
      this.say(p, all ? 'YOU KNOW IT ALL' : 'WELL DONE', [1, .80, .30], all ? 60 : 46, all ? 2.4 : 1.2); sound(all ? 'victory' : 'perfect', all ? .7 : .5, all ? 1 : 1.25);
    } else if (what === 'Ready') { w.lunge = w.glow = 1; this.shock(plus(w.base, 0, 0, 6), 'z', w.color, 5, .8); this.burst(this.tip(p), tint(w.color, 8), 80, 380, 2.4, -60); sound('block', .6, 1.3); }
    else if (what === 'Countdown') {
      this.winner = -1; this.lastCount = this.rally = 0;
      for (const x of this.wizards) { if (x.down) for (let k = 0; k < 40; k++) this.puff(plus(x.base, R(-50, 50), R(-50, 50), R(10, 190)), [0, 0, R(40, 160)], tint(x.color, 1.6), R(.5, 1.1), 30, 90, 0); x.down = x.won = false; }
    } else if (what === 'Fight') { this.fightAge = 0; this.shake += .35; this.shock([0, 0, 8], 'z', [.5, .7, 1], 19, 1.1); this.skyFlash = 1; sound('fight', 1, 1); }
    else if (what === 'RoundOver' || what === 'MatchOver') {
      const l = this.wizards[1 - p], end = what === 'MatchOver'; l.down = w.won = true; this.winner = p; this.slow = 1.6; this.orbit = this.overAge = this.rally = 0;
      for (let k = 0; k < 60; k++) this.puff(plus(l.base, R(-45, 45), R(-45, 45), R(20, 200)), add(within(130), [0, 0, 70]), add(tint(l.color, .06), [.02, .02, .03]), R(1.2, 2.8), 45, 190, 1);
      this.burst(plus(l.base, 0, 0, 130), tint(l.color, 9), 420, 760, 3, -40); this.shock(plus(l.base, 0, 0, 8), 'z', l.color, 12, 1.2); this.circle(plus(w.base, 0, 0, 9), 'z', Gold, 6, 3.2, 7); sound(end ? 'victory' : 'perfect', 1, end ? 1 : .8);
    }
  }

  /** The second spell of a combo leaves: both colours wind around the staff, and its name stands over the wizard. */
  comboCast(p, shape, name) {
    const w = this.wizards[p], at = this.tip(p), first = this.rules.combos?.find(c => c.name === name)?.from, a = spellColor(first), b = spellColor(shape); w.lunge = 1; w.glow = 1.7; this.say(p, name.toUpperCase(), Gold, 66, 1.6); this.shake += .3; this.punch = max(this.punch, .55); this.skyFlash = max(this.skyFlash, .5);
    this.circle(add(this.chest(p), [w.side * 120, 0, 5]), 'x', a, 3.8, 1, 6); this.circle(add(this.chest(p), [w.side * 165, 0, 5]), 'x', b, 2.6, 1.2, 3); this.shock(plus(w.base, 0, 0, 8), 'z', Gold, 9, .8); this.flashAt(at, b, 130, .6); this.burst(at, tint(a, 9), 170, 760, 3); this.burst(at, tint(b, 11), 170, 900, 3); this.sound('perfect', .55, .8);
  }
  comboHit(p, shape, name) {
    const w = this.wizards[p], at = this.chest(p), first = this.rules.combos?.find(c => c.name === name)?.from, a = spellColor(first); this.shake += .45; this.punch = max(this.punch, .8); this.slow = max(this.slow, .8); this.shock(at, 'x', Gold, 9, .8); this.shock(plus(w.base, 0, 0, 9), 'z', a, 13, .9); this.burst(at, tint(a, 11), 260, 1200, 3.2, 120); this.flashAt(at, a, 150, .7);
    if (name === 'Shatter') for (let i = 0; i < 26; i++) { const t = i * 2.4, d = R(30, 190); this.spike(plus(w.base, cos(t) * d, sin(t) * d, -6), [R(48, 84), t * 180 / PI, 0], R(.7, 1.1), R(1, 2.4)); }
    else if (name === 'Hellfire') for (let i = 0; i < 40; i++) this.puff(add(at, within(50)), add(within(420), [0, 0, 160]), i % 2 ? [1.1, .1, 1.5] : [1.6, .3, .06], R(.5, 1.2), 70, R(170, 300), 0);
    else if (name === 'Steam burst') for (let i = 0; i < 34; i++) this.puff(add(at, within(60)), add(within(260), [0, 0, 110]), [.42, .47, .55], R(1, 2.2), 70, R(220, 360), 1);
    else { const to = this.chest(1 - p); for (let i = 0; i < 46; i++) this.spark(add(at, within(50)), add(mul(sub(to, at), R(.9, 1.4)), within(90)), [2, 2.4, 11], R(.6, 1), 3.2, 0, .1); } // the mana flies over to the caster
  }
  /** Mana from a blocked spell runs into the staff. */
  drink(p, n) { const to = this.tip(p); for (let i = 0; i < n; i++) { const d = mul(ball(), R(90, 200)); this.spark(add(to, d), mul(d, -2.3), [1.8, 2.2, 10], R(.35, .5), 2.8, 0, 0); } }

  // ---------------------------------------------------------------- effects toolbox
  chest(p) { const w = this.wizards[p]; return plus(w.base, w.side * 26, 0, 146); }
  tip(p) { return apply(this.wizards[p].Staff.m, [0, 0, 65]); }
  easel(p) { const w = this.wizards[p]; return plus(w.base, w.side * 175, 90, 215); }
  on(o, v, k = GlyphSize) { return [o[0] + v[0] * k, o[1], o[2] + v[1] * k]; }
  /** Drawings begin at the middle of the easel; in a lesson, where the shape to copy begins. */
  trailStart(p) { const l = this.state.f[p].lesson; return !l || l.block ? this.easel(p) : this.on(this.easel(p), corners(l.shape)[0]); }
  // Both keep a place of their own: it moves on, and must not take along what it came from
  spark(p, v, c, life, size, fall = 300, drag = 1.5) { if (this.sparks.length < MaxSparks) this.sparks.push({ p: [...p], v: [...v], c, age: 0, life, size, fall, drag }); }
  puff(p, v, c, life, size0, size1, kind) { if (this.puffs.length < MaxPuffs) this.puffs.push({ p: [...p], v: [...v], c, age: 0, life, size0, size1, seed: random(), kind, roll: R(0, Pi2), far: 0 }); }
  beam(a, b, c, width, life = 0) { if (this.beams.length < MaxBeams) this.beams.push({ a, b, c, age: 0, life, width }); }
  bolt(a, b, c, width, wild, life, forks = 2) {
    const n = clamp(floor(len(sub(b, a)) / 26), 4, 26), dir = unit(sub(b, a)); let last = a, drift = [0, 0, 0];
    for (let i = 1; i <= n; i++) {
      const t = i / n; let v = ball(); v = sub(v, mul(dir, dot(v, dir))); drift = add(mul(drift, .72), mul(v, wild * .6)); const p = i === n ? b : add(mix3(a, b, t), mul(drift, sin(t * PI)));
      this.beam(last, p, tint(c, 1.1), width * 3.2, life); this.beam(last, p, [c[0] * 4.8 + 12.8, c[1] * 4.8 + 13.6, c[2] * 4.8 + 16], width, life); if (forks > 0 && chance(.16)) this.bolt(p, add(p, mul(unit(add(dir, mul(ball(), .9))), R(40, 130))), c, width * .5, wild * .6, life, forks - 1); last = p;
    }
  }
  burst(p, c, count, speed, size, fall = 300) { for (let i = 0; i < count; i++) this.spark(p, mul(ball(), speed * sqrt(random())), tint(c, R(.4, 1.3)), R(.25, 1.1), size * R(.5, 1.3), fall, 2.2); }
  /** Flat things: face says along which axis they look. */
  card(kind, p, face, size, life, set, more) { const half = 50, [U, V] = face === 'z' ? [[half, 0, 0], [0, half, 0]] : face === 'y' ? [[half, 0, 0], [0, 0, half]] : [[0, half, 0], [0, 0, half]]; this.cards.push({ kind, size, life, age: 0, U, V, grow: 0, set: { At: p, U, V, ...set }, ...more }); }
  shock(p, face, Color, size, life) { this.card('shock', p, face, size, life, { Color, Age: 0 }); }
  circle(p, face, Color, size, life, Sides) { this.card('rune', p, face, size, life, { Color, Sides, Power: 5, Reveal: 0 }, { grow: .1 }); }
  shield(p, Color, size, life) { const b = this.wizards[p].base; this.cards.push({ kind: 'shield', size, life, age: 0, grow: .12, ball: plus(b, 0, 0, 118), set: { Color, Age: 0, Face: p ? 1 : -1, Ball: [0, 0, 0, 1] } }); }
  flashAt(p, c, power, life) { const f = this.flashes.reduce((a, b) => b.age / b.life > a.age / a.life ? b : a); Object.assign(f, { p, c, power, life, age: 0 }); }
  /** Writes the spell's shape in the air in front of its caster. */
  glyph(p, shape, c) {
    const q = corners(shape), o = this.easel(p), side = this.wizards[p].side;
    for (let i = 1; i < q.length; i++) { const a = this.on(o, q[i - 1]), b = this.on(o, q[i]), n = max(2, floor(len(sub(b, a)) / 7)); this.beam(a, b, tint(c, 1.6), 13, .5); this.beam(a, b, tint(c, 6, 2), 3.4, .5); for (let k = 0; k < n; k++) this.spark(mix3(a, b, k / n), [side * R(40, 280), R(-40, 40), R(-60, 60)], tint(c, 6), R(.3, .7), 2, 0); }
  }
  say(player, text, c, size, life = 1.2) { this.texts = this.texts.filter(t => t.player !== player); this.texts.push({ text, player, c, size, age: 0, life }); }

  impact(p, shape, k) {
    const w = this.wizards[p], at = this.chest(p), c = spellColor(shape); w.recoil = w.flash = k; this.shake += .9 * k; this.punch = max(this.punch, .4 * k); this.flashAt(add(at, [w.side * 60, 50, 30]), c, 140 * k, .6);
    this.shock(at, 'y', c, 7 * k, .6); this.shock(plus(w.base, 0, 0, 7), 'z', c, 9 * k, .7); this.burst(at, tint(c, 10), 260 * k, 950, 3); this.sound('hit', .6 + .4 * k, R(.92, 1.08));
    if (shape === 'zigzag') { // the sky answers
      for (let i = 0; i < 3; i++) this.bolt(add(at, [R(-260, 260), R(-420, -80), 1500]), add(at, within(25)), c, 4 * k + 1.5, 75, .28 + i * .07, 3);
      for (let i = 0; i < 6; i++) { const a = R(0, Pi2); this.bolt(plus(w.base, 0, 0, 8), plus(w.base, cos(a) * R(120, 330), sin(a) * R(120, 330), 5), c, 2, 26, .35, 1); } this.skyFlash = .9 * k; this.sound('lightning', .9 * k, .8);
    } else if (shape === 'circle') {
      for (let i = 0; i < 46 * k; i++) this.puff(add(at, within(35)), add(within(420), [0, 0, 80]), [1.5, .45, .075], R(.35, .95), R(50, 90), R(130, 250), 0);
      for (let i = 0; i < 20 * k; i++) this.puff(add(at, within(45)), add(within(150), [0, 0, 130]), [.035, .03, .03], R(1.2, 2.6), 70, R(200, 330), 1); this.burst(at, [12, 4.2, .72], 200 * k, 700, 2.6, -120);
    } else if (shape === 'triangle') {
      for (let i = 0; i < 20 * k; i++) { const a = i * 2.4, d = R(35, 150); this.spike(plus(w.base, cos(a) * d, sin(a) * d, -6), [R(58, 88), a * 180 / PI, 0], R(1.1, 1.7), R(.8, 1.9)); }
      for (let i = 0; i < 26 * k; i++) this.puff(add(at, add(within(60), [0, 0, -50])), within(170), [.20, .33, .45], R(.8, 1.8), 60, R(150, 260), 1);
    } else { for (let i = 0; i < 44 * k; i++) this.puff(add(at, within(60)), add(within(160), [0, 0, 60]), i % 3 ? [.02, .004, .04] : [.8, .13, 1.6], R(.8, 2.1), 50, R(130, 240), i % 3 ? 1 : 0); this.circle(plus(w.base, 0, 0, 10), 'z', c, 4.4, 1.4, 5); }
  }
  spike(p, turn, life, size) { if (this.spikes.length < MaxSpikes) this.spikes.push({ p, axes: axes(turn), age: 0, life, size }); }

  // ---------------------------------------------------------------- spells in flight
  beginSpell(id, shape, from, returns) {
    let s = this.spells.find(x => x.id === id); if (s) return s; const start = returns ? add(this.chest(from), [this.wizards[from].side * 80, 0, 0]) : this.tip(from);
    s = { id, shape, from, returns, start, pos: start, last: start, at: 0, left: 9, window: 0, learner: -1, age: 0, emit: 0, boltIn: 0, seen: true, light: 0 }; this.spells.push(s);
    if (shape === 'circle' || shape === 'vee') s.orb = { kind: 'orb', set: shape === 'vee' ? { Hot: [.55, .10, 1], Cool: [.10, .01, .30], Core: [.75, .35, 1], Speed: 1.7, Power: 9, Thick: 9, Ball: [0, 0, -999, 1] } : { Hot: [1, .55, .12], Cool: [1, .08, .01], Core: [1, .8, .45], Speed: 2.6, Power: 14, Thick: 3, Ball: [0, 0, -999, 1] } }; return s;
  }
  moveSpells(dt) {
    for (const s of this.spells) {
      s.age += dt; s.emit += dt; const t = clamp(s.at, 0, 1.03), out = sin(min(t, 1) * PI), goal = this.chest(1 - s.from), dir = unit(sub(goal, s.start)), c = spellColor(s.shape), side = this.wizards[s.from].side, grow = ease(s.age / .18) * (1 + .12 * s.returns) * (s.combo ? 1.35 : 1) * (.72 + .28 * clamp(s.power ?? 1, .3, 1.2)); s.last = s.pos; s.pos = mix3(s.start, goal, t); let size = 0; s.ice = null;
      if (s.shape === 'zigzag') {
        s.pos = add(s.pos, [0, sin(s.age * 31) * 14 * out, sin(s.age * 23) * 16 * out]);
        if ((s.boltIn -= dt) <= 0) {
          s.boltIn = .035; this.bolt(s.returns ? s.start : this.tip(s.from), s.pos, c, 3.2, 34, .07); for (let i = 0; i < 3; i++) this.bolt(s.pos, add(s.pos, mul(ball(), R(50, 120))), c, 1.7, 18, .06, 0); if (chance(.4)) this.bolt(s.pos, [s.pos[0] + R(-60, 60), s.pos[1] + R(-60, 60), 3], c, 1.8, 26, .08, 1);
          this.puff(s.pos, [0, 0, 0], tint(c, 2.6), .08, 170 * grow, 210 * grow, 2); this.puff(s.pos, [0, 0, 0], [3, 3, 3.6], .06, 70 * grow, 80 * grow, 2);
        }
        for (; s.emit > .008; s.emit -= .008) this.spark(add(s.pos, within(18)), sub(within(260), mul(dir, 120)), tint(c, 9), R(.15, .5), 2, 500);
      } else if (s.shape === 'circle') {
        s.pos = add(s.pos, [0, 0, 75 * out]); size = 1.15 * grow;
        for (; s.emit > .011; s.emit -= .011) {
          const p = mix3(s.last, s.pos, random()); this.puff(add(p, within(17)), add(add(mul(dir, -R(20, 120)), within(45)), [0, 0, 35]), [1.4, .378, .056], R(.3, .62), 62 * grow, 20, 0); this.spark(add(p, within(25)), sub(within(150), mul(dir, 150)), [11, 3.52, .55], R(.4, 1.2), 2, -40); if (chance(.16)) this.puff(sub(p, mul(dir, 40)), [0, 0, 45], [.03, .027, .03], R(.8, 1.4), 40, 120, 1);
        }
        if ((s.boltIn -= dt) < 0) { s.boltIn = .05; this.puff(s.pos, [0, 0, 0], tint(c, .9), .1, 270, 290, 2); }
      } else if (s.shape === 'triangle') {
        s.ice = []; for (let i = 0; i < 7; i++) { const a = s.age * 7 + i * Pi2 / 6, off = i ? [-side * 14, cos(a) * 25, sin(a) * 25] : [side * 26, 0, 0], x = unit(sub([side, 0, 0], mul(unit(off), i ? .12 : 0))), y0 = unit(cross([0, 0, 1], x)), z0 = cross(x, y0), q = s.age * 5, y = add(mul(y0, cos(q)), mul(z0, sin(q))), z = sub(mul(z0, cos(q)), mul(y0, sin(q))); s.ice.push([add(s.pos, off), [x, y, z], i ? [.52 * grow, .5 * grow, .5 * grow] : [.95 * grow, .8 * grow, .8 * grow]]); }
        for (; s.emit > .02; s.emit -= .02) {
          this.puff(add(s.pos, within(22)), sub(within(35), mul(dir, 40)), [.13, .22, .32], R(.5, 1), 35, 105, 1); this.spark(add(s.pos, within(30)), within(80), tint(c, 7), R(.4, .9), 1.6, 120);
          this.spike([s.pos[0] - side * 25 + R(-14, 14), s.pos[1] + R(-30, 30), -5], [R(50, 82), side > 0 ? R(-40, 40) : R(140, 220), 0], R(.8, 1.2), R(.35, .95)); // ice breaks out of the floor beneath as it passes
        }
        if ((s.boltIn -= dt) < 0) { s.boltIn = .05; this.puff(s.pos, [0, 0, 0], tint(c, 1.1), .1, 210, 230, 2); }
      } else {
        s.pos = add(s.pos, [0, sin(s.age * 5) * 55 * out, cos(s.age * 4.2) * 30 * out]); size = 1.12 * grow * (1 + .06 * sin(s.age * 17));
        for (; s.emit > .012; s.emit -= .012) { const a = s.age * 13 + (chance(.5) ? PI : 0), dark = chance(.6); this.spark(add(s.pos, [0, cos(a) * 52, sin(a) * 52]), mul(dir, -90), tint(c, 9), R(.4, .8), 2.6, 0, .5); this.puff(add(sub(s.pos, mul(dir, 18)), within(22)), add(mul(dir, -60), within(35)), dark ? [.012, .003, .025] : [.42, .05, 1], R(.6, 1.2), 62, 120, dark ? 1 : 0); }
        if ((s.boltIn -= dt) < 0) { s.boltIn = .05; this.puff(s.pos, [0, 0, 0], c, .1, 260, 280, 2); }
      }
      if (s.orb) s.orb.set.Ball = [...s.pos, max(1, size * 50)]; s.light = (s.shape === 'vee' ? 40 : 70) * grow * (s.shape === 'zigzag' ? R(.5, 1.5) : R(.88, 1.12));
    }
    for (const s of this.spells) if (s.combo && chance(dt * 45)) this.spark(add(s.pos, within(34)), within(150), tint(Gold, 10), R(.35, .8), 2.8, 60);
    // Two spells that pass each other tear at one another
    for (const a of this.spells) for (const b of this.spells) if (a.from === 0 && b.from === 1 && a.last[0] < b.last[0] && a.pos[0] >= b.pos[0]) {
      const at = mix3(a.pos, b.pos, .5), ca = spellColor(a.shape), cb = spellColor(b.shape), c = mix3(ca, cb, .5); this.burst(at, tint(ca, 9), 110, 620, 2.6); this.burst(at, tint(cb, 9), 110, 620, 2.6); for (let i = 0; i < 5; i++) this.bolt(at, add(at, mul(ball(), R(70, 190))), i % 2 ? ca : cb, 2, 26, .16, 1);
      this.shock(at, 'y', c, 4.2, .45); this.flashAt(at, c, 80, .3); this.shake += .2; this.sound('block', .45, R(1.35, 1.55));
    }
  }

  // ---------------------------------------------------------------- lessons
  /** In a lesson the shape to draw hangs in the air and a wisp shows the way; later the movement that blocks. */
  guide(p, dt) {
    const w = this.wizards[p], f = this.state.f[p], l = f.lesson; w.guide = near(w.guide, l && f.here ? 1 : 0, dt, 5); if (!l || w.guide < .02) return;
    const o = add(this.easel(p), [0, 0, l.block ? 95 : 0]), coming = this.spells.find(s => s.learner === p && s.from !== p), c = l.block ? Gold : spellColor(l.shape); let k = w.guide * (w.drawing ? .45 : 1); if (l.block) k *= !coming ? .3 : coming.left < coming.window ? 2.2 : lerp(1.1, .45, clamp(coming.left / 2, 0, 1));
    const q = l.block ? movement(l.shape) : corners(l.shape), stroke = (a, b) => { this.beam(this.on(o, a), this.on(o, b), tint(c, .5 * k), 14); this.beam(this.on(o, a), this.on(o, b), tint(c, 2.2 * k, .25 * k), 3); }; let all = 0;
    for (let i = 1; i < q.length; i++) { stroke(q[i - 1], q[i]); all += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); }
    if (l.block) { const barb = (e, x, y) => { const n = Math.hypot(x, y); x /= n; y /= n; for (const s of [-1, 1]) stroke(e, [e[0] - x * .42 - y * .42 * s, e[1] - y * .42 + x * .42 * s]); }, a = q[q.length - 1], b = q[q.length - 2]; barb(a, a[0] - b[0], a[1] - b[1]); if (l.shape === 'circle') barb(q[0], q[0][0] - q[1][0], q[0][1] - q[1][1]); }
    if (w.drawing) return;
    // The wisp runs along the line, a little faster than most people draw, and rests at the end
    const beat = l.block ? 1.1 : 2.3, t = (this.time / beat % 1) * 1.25, back = l.block && l.shape === 'circle' && this.time % (beat * 2) > beat, r = back ? q.slice().reverse() : q; if (t > 1) return; let go = ease(t) * all, at = this.on(o, r[0]);
    for (let i = 1; i < r.length && go > 0; i++) { const a = this.on(o, r[i - 1]), b = this.on(o, r[i]), n = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); at = mix3(a, b, min(1, go / n)); this.beam(a, at, tint(c, 5 * w.guide, 1.5 * w.guide), 4.6); go -= n; }
    this.puff(at, [0, 0, 0], tint(c, 2.4 * w.guide, 1.44 * w.guide), .05, 46, 50, 2); for (let i = 0; i < 2; i++) this.spark(add(at, within(5)), within(55), tint(c, 8), R(.3, .7), 2, 90);
  }

  // ---------------------------------------------------------------- everything that moves
  moveWizards(dt, real) {
    this.inks = []; this.wizards.forEach((w, p) => {
      this.follow(w, p, real);
      const f = this.state.f[p]; w.lunge = max(0, w.lunge - dt * 2.6); w.recoil = max(0, w.recoil - dt * 1.9); w.flash = max(0, w.flash - dt * 3.2); w.glow = max(0, w.glow - dt * 1.5); w.fallen = near(w.fallen, w.down ? 1 : 0, dt, w.down ? 3.2 : 5); w.triumph = near(w.triumph, w.won ? 1 : 0, dt, 3); w.pointAge += dt; w.drawing &&= f.here;
      if (!this.trails[p].length) w.aimGoal = w.pointAge < .5 ? w.point : w.aimGoal.map(x => x * exp(-dt * 5)); w.aim = w.aim.map((x, i) => near(x, w.aimGoal[i], dt, 16));
      const breath = sin(this.time * 1.35 + p * 2.1), kick = ease(w.recoil) * sin(min(w.recoil * 2, 1) * PI * .5), thrust = sin(ease(w.lunge) * PI), big = WizardScale * (1 + w.fallen * .35), tall = WizardScale * lerp(1, .10, w.fallen), at = add(w.base, [w.side * (thrust * 16 - kick * 34), 0, breath * .8 + w.triumph * 24]);
      const root = pose(at, [-thrust * 7 + kick * 15 - w.fallen * 12, 90 - w.side * lerp(78, 26, w.triumph), 0], [big, big * w.side, tall]), lift = -w.aim[1] * 42 + breath * 1.6 + thrust * 24 - kick * 25 + w.triumph * 52;
      w.Wizard.m = root; w.Arm.m = times(root, pose([0, 20, 138], [lift, w.aim[0] * 10 + w.triumph * 34, 0])); w.Staff.m = times(w.Arm.m, pose([57.8, 0, -15], [-lift * .75 - w.side * w.aim[0] * 50 - thrust * 42 + 4, 0, 0])); w.StaffCrystal.m = times(w.Staff.m, pose([0, 0, 53], [0, this.time * 50, 0])); w.mage = [...at, tall];
      const mana = f.mana, alive = 1 - w.fallen, here = f.here ? 1 : .35; w.light = (3.5 + 6 * mana + 55 * w.glow + 60 * w.triumph) * alive * here * (1 + .1 * sin(this.time * 9 + p));
      w.gem.set.Look[0] = (.7 + 1.6 * mana + 6 * w.glow + 5 * w.triumph) * alive * here; w.eyes.set.Look[0] = (7 + 14 * w.glow + 8 * w.triumph) * alive * here; w.cloth.set.Look[0] = .10 + .5 * w.glow; w.cloth.set.Flash = tint([1, .5, .35], w.flash * .3); w.trim.set.Flash = tint([1, .5, .35], w.flash * .2); w.cloth.set.Sway[0] = 1 + w.recoil * 3 + w.lunge * 1.5; w.rune.set.Power = (.35 + 1.3 * mana + 3 * w.glow) * alive * here;
      if (alive > .5 && chance(dt * (8 + 60 * w.glow + 120 * w.triumph))) this.spark(add(this.tip(p), within(9)), add(within(25), [0, 0, 25]), tint(w.color, 6), R(.5, 1.3), 1.5, -30);
      if (w.triumph > .3 && w.won) for (let i = 0; i < 3; i++) { const a = R(0, Pi2); if (chance(dt * 60)) this.spark(plus(w.base, cos(a) * 130, sin(a) * 130, 5), [-sin(a) * 90, cos(a) * 90, R(150, 420)], tint(Gold, 7), R(.7, 1.5), 1.3, -80, .6); }
      if (f.charging) { w.glow = max(w.glow, .6); for (let i = 0; i < 3; i++) if (chance(dt * 60)) { const d = ball(); this.spark(add(this.tip(p), mul(d, R(50, 110))), mul(d, -220), tint(spellColor(f.charging), 7), R(.25, .42), 2.2, 0, 0); } }
      this.guide(p, dt);
      // The line being drawn by the phone: all of it stays until the thumb lets go
      if (!w.drawing) for (const t of this.trails[p]) t.age += dt; const q = this.trails[p] = this.trails[p].filter(t => t.age <= .75);
      if (q.length > 1 || w.tip) { const k = 1 - (q[0]?.age ?? 0) / .75, line = smooth([...q.map(t => t.p), ...(w.tip && w.drawing ? [w.tip] : [])]); for (let i = 1; i < line.length; i++) { this.inks.push([line[i - 1], line[i], tint(w.color, 1.3 * k), 15 * k], [line[i - 1], line[i], tint(w.color, 5 * k, 2.5 * k), 4.6 * k]); } }
    });
  }

  world(dt) {
    this.fireIn += dt; for (; this.fireIn > .03; this.fireIn -= .03) for (const f of this.fires) {
      this.puff(plus(f, R(-20, 20), R(-20, 20), 0), [R(-12, 12), R(-12, 12), R(80, 150)], [1.15, .299, .046], R(.45, .85), 62, 26, 0); if (chance(.10)) this.spark(add(f, within(18)), [R(-30, 30), R(-30, 30), R(90, 230)], [9, 2.7, .45], R(.8, 2.2), 1.5, -45, .7); if (chance(.02)) this.puff(f, [0, 0, 0], [.5, .15, .03], 1.4, 260, 300, 2);
    }
    this.fireLight = this.fires.map((_, i) => 60 * (.86 + .16 * wave(this.time * 5 + i * 17) + .10 * wave(this.time * 13 + i * 5)));
    this.mistIn += dt; for (; this.mistIn > .22; this.mistIn -= .22) { // mist and dust in the moonlight
      const a = R(0, Pi2), d = R(900, 1700); this.puff([cos(a) * d, sin(a) * d - 350, R(-170, -10)], [R(10, 40), R(-8, 8), 2], [.24, .33, .52], R(7, 11), 620, 1000, 3); this.puff([R(-900, 900), R(-900, 350), 18], [R(8, 26), 0, 0], [.17, .24, .40], R(5, 8), 260, 430, 3); this.spark([R(-800, 800), R(-600, 500), R(20, 420)], [R(4, 22), R(-8, 8), R(-3, 9)], tint([.5, .7, 1], R(.6, 2.2)), R(4, 8), 1, 0, 0);
    }
    this.skyFlash = max(0, this.skyFlash - dt * 2.4); if ((this.storm -= dt) < 0) { this.storm = R(7, 19); this.skyFlash = R(.25, .6); this.sound('lightning', .12, R(.35, .5)); } // far-off storm
    this.sheet = this.skyFlash * (this.skyFlash > .1 ? R(.6, 1) : 1); if (!this.wizards) return;
    const f = this.state.f, heat = clamp(1 - min(f[0].hp, f[1].hp), 0, 1), mood = this.winner >= 0 ? this.wizards[this.winner].color : mix3([.18, .5, 1], [.75, .25, .9], this.playing ? heat : 0);
    this.gate.set.Tint = this.rune.set.Color = mood; this.gate.set.Look[0] = 2.6 + .8 * sin(this.time * 1.6) + this.skyFlash * 14 + (this.winner >= 0 ? 9 : 0); this.rune.set.Power = .55 + .2 * sin(this.time * 1.6) + this.skyFlash * 2.5;
  }
  get playing() { return ['Countdown', 'Fight', 'RoundOver'].includes(this.state.phase); }

  camera(dt) {
    this.shake = clamp(this.shake - dt * 1.9, 0, 1.4); this.punch = max(0, this.punch - dt * 1.7); this.orbit = this.winner >= 0 ? min(this.orbit + dt * .55, 1) : max(this.orbit - dt * 1.4, 0); const T = this.time, win = ease(this.orbit), kick = ease(this.punch), s = this.state;
    let eye = [sin(T * .17) * 46, 985 + sin(T * .11) * 24, 132 + sin(T * .23) * 9], to = [sin(T * .13) * 14, 0, 226]; if (s.lobby || s.phase === 'Ready') { eye = add(eye, [0, 130, 10]); to[2] += 12; }
    if (s.phase === 'Countdown') { const t = ease(1 - s.left / 3); eye = mix3([-520, 640, 330], eye, t); to = mix3([150, -300, 190], to, t); }
    if (this.winner >= 0 || win > 0) { const w = this.wizards[max(this.winner, 0)]; eye = mix3(eye, plus(w.base, w.side * 330 + sin(T * .16) * 60, 470, 120), win); to = mix3(to, plus(w.base, 0, 0, 178), win); }
    const k = this.shake * this.shake * (this.calm ?? 1), n = i => wave(T * 17 + i); eye = add(eye, mul([n(0), n(40), n(80)], 26 * k)); const d = len(sub(to, eye)); to = add(to, [n(160) * .03 * k * d, 0, n(120) * .03 * k * d]);
    this.cam = { eye, to, roll: n(200) * 2.4 * k, fov: lerp(60, 47, win) - kick * 6 }; this.fringe = k + kick * .5; const wide = this.gfx.W / this.gfx.H; if (wide < 16 / 9) this.cam.fov = Math.atan(Math.tan(this.cam.fov * PI / 360) * lerp(1, clamp(wide / (16 / 9), .5, 1), .35)) * 360 / PI; // narrow windows see a little less to the sides rather than a lot more sky
  }

  /** Moves everything on by some seconds and draws it. */
  tick(real) {
    this.slow = max(0, this.slow - real * 2.6); const dt = min(real, .05) * lerp(1, .22, ease(this.slow)); // effects hang in the air for a moment; the duel's own clock never slows
    this.time += real; this.fightAge += real; this.overAge += real; this.rallyAge += real; this.fade = min(1, this.fade + real * .8); const s = this.state;
    if (s.phase === 'Countdown' && !s.paused) { const n = Math.ceil(s.left); if (n !== this.lastCount && n > 0) { this.lastCount = n; this.sound('count', .9, 1 + (3 - n) * .12); } }
    this.moveWizards(dt, real); this.moveSpells(dt); this.world(dt); this.camera(real); this.fill(dt); for (const t of this.texts) t.age += real; this.texts = this.texts.filter(t => t.age <= t.life); this.draw();
  }

  fill(dt) {
    const { puff, line, ink, many } = this.gfx.pools, eye = this.cam.eye; let n = 0, o = 0, d = ink.data;
    for (const [a, b, c, width] of this.inks) { if (n >= ink.most) break; d.set(a, o); d[o + 3] = width; d.set(b, o + 4); d.set(c, o + 8); n++; o += 12; } ink.n = n; n = o = 0; d = line.data;
    this.sparks = this.sparks.filter(q => { q.age += dt; if (q.age >= q.life) return false; const k = exp(-q.drag * dt), v = q.v, p = q.p; v[0] *= k; v[1] *= k; v[2] = v[2] * k - q.fall * dt; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; if (p[2] < 2 && v[2] < 0 && p[0] * p[0] + p[1] * p[1] < 1.1e6) { p[2] = 2; v[2] *= -.35; } return true; });
    for (const q of this.sparks) { if (n >= line.most) break; const f = 1 - q.age / q.life, v = q.v, s = Math.hypot(v[0], v[1], v[2]), w = q.size * sqrt(f), h = w * s * .006 / (s || 1); d[o] = q.p[0] - v[0] * h; d[o + 1] = q.p[1] - v[1] * h; d[o + 2] = q.p[2] - v[2] * h; d[o + 3] = w; d[o + 4] = q.p[0] + v[0] * h; d[o + 5] = q.p[1] + v[1] * h; d[o + 6] = q.p[2] + v[2] * h; d[o + 7] = 0; d[o + 8] = q.c[0] * f; d[o + 9] = q.c[1] * f; d[o + 10] = q.c[2] * f; d[o + 11] = 0; n++; o += 12; }
    for (const b of this.beams) { if (n >= line.most) break; const f = b.life > 0 ? 1 - b.age / b.life : 1; d.set(b.a, o); d[o + 3] = b.width * f; d.set(b.b, o + 4); d[o + 7] = 0; d[o + 8] = b.c[0] * f; d[o + 9] = b.c[1] * f; d[o + 10] = b.c[2] * f; d[o + 11] = 0; n++; o += 12; }
    line.n = n; this.beams = this.beams.filter(b => (b.age += max(dt, .0001)) < b.life);
    this.puffs = this.puffs.filter(q => { q.age += dt; if (q.age >= q.life) return false; const k = exp(-1.4 * dt), v = q.v, p = q.p; v[0] *= k; v[1] *= k; v[2] *= k; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; q.far = (p[0] - eye[0]) ** 2 + (p[1] - eye[1]) ** 2 + (p[2] - eye[2]) ** 2; return true; }).sort((a, b) => b.far - a.far);
    d = puff.data; o = 0; for (const q of this.puffs) { const t = q.age / q.life; d[o] = q.p[0]; d[o + 1] = q.p[1]; d[o + 2] = q.p[2]; d[o + 3] = lerp(q.size0, q.size1, sqrt(t)); d[o + 4] = q.c[0]; d[o + 5] = q.c[1]; d[o + 6] = q.c[2]; d[o + 7] = t; d[o + 8] = q.seed; d[o + 9] = q.kind; d[o + 10] = q.roll; o += 12; } puff.n = this.puffs.length;
    d = many.data; const row = (i, at, [x, y, z], s) => { for (let r = 0; r < 3; r++) { const k = i * 12 + r * 4; d[k] = x[r] * s[0]; d[k + 1] = y[r] * s[1]; d[k + 2] = z[r] * s[2]; d[k + 3] = at[r]; } };
    this.floaters.forEach((f, i) => { f.turn[0] += dt * 1.6; f.turn[1] += dt * (i % 5 - 2); row(i, plus(f.p, 0, 0, sin(this.time * .3 + i * 1.7) * 26), axes(f.turn), [f.size, f.size, f.size]); }); this.rocks.n = this.floaters.length;
    let k = 0; this.spikes = this.spikes.filter(q => (q.age += dt) < q.life); for (const q of this.spikes) { const up = max(ease(q.age / .09) * ease((q.life - q.age) / .35), .001); row(this.shards.from + k++, q.p, q.axes, [q.size * up * up, q.size * .85 * up, q.size * .85 * up]); } for (const s of this.spells) if (s.ice) for (const [at, a, z] of s.ice) row(this.shards.from + k++, at, a, z); this.shards.n = k; many.n = this.shards.from + k;
    this.cards = this.cards.filter(c => { c.age += dt; const t = c.age / c.life; if (t >= 1) return false; const z = c.size * (1 + c.grow * t); if (c.ball) { c.set.Ball = [...c.ball, z * 50]; c.set.Age = t; } else { c.set.U = mul(c.U, z); c.set.V = mul(c.V, z); if (c.kind === 'rune') { c.set.Reveal = min(t * 5, 1.1); c.set.Power = 5 * (1 - t) ** 2; } else c.set.Age = t; } return true; });
    for (const f of this.flashes) f.age = min(f.age + dt, f.life);
  }

  draw() {
    const w = this.wizards, lamps = [...this.lamps, ...w.map(x => ({ p: apply(x.Staff.m, [14, 0, 70]), c: tint(x.color, x.light * .5), reach: 900, w: 1 }))], hot = [...this.spells.map(s => ({ p: add(s.pos, [0, 25, 10]), c: tint(spellColor(s.shape), s.light), reach: 1500, w: 1, k: s.light })), ...this.flashes.filter(f => f.age < f.life).map(f => { const k = f.power * (1 - f.age / f.life) ** 2; return { p: f.p, c: tint(f.c, k), reach: 2000, w: 1, k }; })].sort((a, b) => b.k - a.k);
    this.gfx.draw({ cam: this.cam, time: this.time, moon: 3.1 + this.sheet * 4, flash: this.sheet * .35, fires: this.fireLight, lamps: [...lamps, ...hot], mages: w.map(x => x.mage), solids: this.solids, cards: [this.rune, ...w.map(x => x.rune), ...this.cards.filter(c => !c.ball)], balls: [...this.spells.filter(s => s.orb).map(s => s.orb), ...this.cards.filter(c => c.ball)], film: { fringe: this.fringe, bloom: .42, light: 1.05, fade: this.fade } });
  }
}
