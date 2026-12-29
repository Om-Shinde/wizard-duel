// The whole duel, with no clock, network or graphics of its own: the caller says what time it is. It began as the rules of Duel/DuelGame.cs; tired spells, combos, clean drawings and mana for blocks are only here.
export const rules = {
  // All times are in seconds.
  perfectWindow: .2,   // counter this close to impact and the spell is sent back
  blockWindow: .5,     // a counter earlier than this before impact is too early: the shield is gone before the spell is there
  circleWindow: .75,   // a circle also blocks the curse, whose sign is a round arrow. It takes longer to draw, so it may be done sooner
  earlyLock: .25,      // pause after a shield that came too early
  lateGrace: .15,      // counter this soon after impact and you take half damage
  returnSpeedup: .85,  // flight time is multiplied by this on every return
  minFlight: .5,       // rallies never get faster than this
  arrivalGap: .45,     // least time between two spells landing on the same wizard
  fizzleLock: .3,      // pause after a messy drawing
  manaPatience: 1,     // a spell drawn up to this long before there is enough mana waits and then leaves by itself
  beginnerTime: 1.4,   // with beginner help, spells take this much longer to arrive and the timing is this much kinder
  // Against casting one spell over and over
  tiredTime: 3.5, tiredMost: 3,          // every cast tires that spell by one step, and a step wears off in this time
  tiredMana: .35, tiredDamage: .22,      // for each step it costs this much more and does this much less
  blockMana: 8, perfectMana: 16,         // what a block gives back
  knownFrom: 3, knownWindow: 1.4,        // from the third of the same spell in a row on, it may be blocked this much sooner
  burnRest: 6,                           // the curse burns mana again only after this time
  messMana: 4,                           // what an unreadable drawing costs, unless there is a spell to block or beginner help is on
  // For those who are good at it
  cleanPower: 1.15, messyPower: .8,      // a clean drawing hits harder, a messy one less so
  comboTime: 3, comboRest: 8,            // the second spell has to leave this soon after the first; the same combo works again after its rest
  combos: [
    { name: 'Shatter', from: 'triangle', to: 'zigzag', damage: 1.6, tells: 'hits far harder' },
    { name: 'Dark storm', from: 'zigzag', to: 'vee', steal: 14, tells: 'steals mana' },
    { name: 'Hellfire', from: 'vee', to: 'circle', damage: 1.35, tells: 'hits far harder' },
    { name: 'Steam burst', from: 'circle', to: 'triangle', speed: .8, tells: 'flies faster' },
  ],
  health: 120, startMana: 50, maxMana: 100, manaPerSecond: 12, roundsToWin: 2,
  spells: [
    { name: 'Lightning', shape: 'zigzag', counters: ['up'], flight: .9, damage: 14, mana: 20, manaBurn: 0, clean: .1, color: '#FFE066' },
    { name: 'Fireball', shape: 'circle', counters: ['left', 'right'], flight: 1.4, damage: 24, mana: 34, manaBurn: 0, clean: .08, color: '#FF8C42' },
    { name: 'Ice spikes', shape: 'triangle', counters: ['down'], flight: 1.1, damage: 18, mana: 26, manaBurn: 0, clean: .1, color: '#9BF6FF' },
    { name: 'Shadow curse', shape: 'vee', counters: ['twist'], flight: 1.2, damage: 12, mana: 24, manaBurn: 15, clean: .075, color: '#C77DFF' },
  ],
};
const CountdownTime = 3, RoundOverTime = 3, RematchDelay = 1.5;

let made = 0;
/** broken: the target answered with the wrong counter. kindness stretches the time to react. learner: only practice, for this player. */
const spellOf = (kind, from, launched, arrives, more) => ({ id: ++made, kind, from, target: 1 - from, launched, arrives, returns: 0, broken: false, kindness: 1, easy: 1, power: 1, tired: 0, combo: null, damage: kind.damage, learner: -1, ...more });
/** How hard a spell hits that was drawn like this. Without an error (a computer that does not say) it is as strong as usual. */
export function powerOf(kind, error) {
  if (error === undefined) return 1; const x = error / kind.clean;
  return x <= 1 ? rules.cleanPower : x <= 1.5 ? rules.cleanPower - (rules.cleanPower - 1) * (x - 1) * 2 : Math.max(rules.messyPower, 1 - (1 - rules.messyPower) * (x - 1.5) / 1.5);
}
/** What a drawing means to someone at whom a spell is flying: near the curse, a circle or half a turn of the wrist is meant as its block. left: seconds until it lands. */
export const meant = (reading, shape, left, kindness = 1) => shape === 'vee' && left <= rules.circleWindow * kindness && (reading.gesture === 'circle' || (reading.turned && left <= rules.blockWindow * kindness)) ? 'twist' : reading.gesture;
/** How soon before it lands a spell may be blocked with this drawing. */
export const soonest = (reading, kindness = 1) => (reading.gesture === 'circle' ? rules.circleWindow : rules.blockWindow) * kindness;
const least = (list, by) => list.reduce((a, b) => by(b) < by(a) ? b : a);

/** Tells happened(event) about everything: { what, p, spell, damage, note, near }. p is whoever it happened to: the caster, the blocker, the one who got hit, the winner. */
export class DuelGame {
  constructor(happened) {
    this.happened = [happened]; this.spells = []; this.phase = 'Ready'; this.ends = 0; this.round = 0; this.rally = 0; this.now = 0;
    // lag: how long this player's movements may take to get here, so that a slow connection does not make a good block late
    this.fighters = [0, 1].map(() => ({ wins: 0, ready: false, beginner: false, casts: 0, blocks: 0, perfects: 0, combos: 0, lag: 0 })); this.#fresh();
  }
  advance(now) {
    // Step from one deadline to the next, so results never depend on the frame rate.
    for (;;) {
      const next = this.phase === 'Countdown' || this.phase === 'RoundOver' ? this.ends
        : this.phase === 'Fight' ? Math.min(Infinity, ...this.spells.map(s => this.#lastChance(s)), ...this.fighters.filter(f => f.charging).map(f => this.now + this.#wait(f, f.charging))) : Infinity;
      const to = Math.max(this.now, Math.min(now, next));
      if (this.phase === 'Fight') for (const f of this.fighters) f.mana = Math.min(rules.maxMana, f.mana + (to - this.now) * rules.manaPerSecond);
      this.now = to;
      if (next > now) return;
      if (this.phase === 'Countdown') { this.phase = 'Fight'; this.#say('Fight', 0); }
      else if (this.phase === 'RoundOver') this.#startRound();
      else { const p = this.fighters.findIndex(f => f.charging && this.#wait(f, f.charging) === 0); if (p >= 0) this.#release(p); else this.#hit(least(this.spells, s => this.#lastChance(s)), 1, 'Hit'); }
    }
  }
  #lastChance(s) { return s.arrives + rules.lateGrace * s.kindness + this.fighters[s.target].lag; }
  /** Seconds until this fighter has the mana for it. */
  #wait(f, kind) { return kind.mana - f.mana < 1e-6 ? 0 : (kind.mana - f.mana) / rules.manaPerSecond; }

  /** How many steps this spell is tired, from 0 to tiredMost. */
  tired(p, shape) { return Math.min(rules.tiredMost, Math.max(0, (this.fighters[p].rested[shape] ?? 0) - this.now) / rules.tiredTime); }
  /** What a spell costs right now. */
  cost(p, kind) { return Math.min(rules.maxMana, kind.mana * (1 + rules.tiredMana * this.tired(p, kind.shape))); }
  /** The combo that this spell would complete if it left now, or null. Without a shape: the one that is open. */
  combo(p, shape) { const { last, comboRest } = this.fighters[p]; return !last || this.now - last.at > rules.comboTime ? null : rules.combos.find(c => c.from === last.shape && (shape === undefined || c.to === shape) && this.now >= (comboRest[c.name] ?? 0)) ?? null; }
  #gain(p, mana) { const f = this.fighters[p]; f.mana = Math.min(rules.maxMana, f.mana + mana); }

  /** This player wants the duel to begin. */
  getReady(p, now) {
    this.advance(now);
    if (!(this.phase === 'Ready' || (this.phase === 'MatchOver' && this.now >= this.ends)) || this.fighters[p].ready) return;
    this.fighters[p].ready = true; this.#say('Ready', p);
    if (this.fighters.every(f => f.ready)) { for (const f of this.fighters) f.wins = f.casts = f.blocks = f.perfects = f.combos = 0; this.round = this.rally = 0; this.#startRound(); }
  }
  /** A finished drawing. gesture is null when it was unreadable. age: how long ago the thumb let go, when that is known better than lag. */
  cast(p, drawing, now, age = this.fighters[p].lag) {
    this.advance(now); const me = this.fighters[p], reading = drawing?.closest === undefined ? { gesture: drawing } : drawing;
    const curse = this.spells.filter(s => s.target === p && !s.broken && s.kind.shape === 'vee').sort((a, b) => a.arrives - b.arrives)[0], gesture = curse ? meant(reading, 'vee', curse.arrives - this.now + age, curse.kindness * curse.easy) : reading.gesture;
    if (gesture && (this.phase === 'Ready' || this.phase === 'MatchOver')) this.getReady(p, now);
    if (this.phase !== 'Fight' || this.now < me.lockedUntil) return;
    const kind = rules.spells.find(s => s.shape === gesture);
    if (!gesture) {
      me.lockedUntil = this.now + rules.fizzleLock; if (!me.beginner && !this.spells.some(s => s.target === p)) me.mana = Math.max(0, me.mana - rules.messMana);
      this.#say('Fizzle', p);
    }
    else if (kind) {
      const order = { ...kind, kind, mana: this.cost(p, kind), tired: this.tired(p, kind.shape), power: Math.max(me.beginner ? 1 : 0, powerOf(kind, reading.error)) }, wait = this.#wait(me, order);
      if (wait > rules.manaPatience) return this.#say('NoMana', p);
      me.charging = order;
      if (wait === 0) this.#release(p); else this.#say('Charging', p);
    } else this.#counter(p, gesture, age, reading);
  }
  reset() { this.phase = 'Ready'; this.spells = []; this.#fresh(); for (const f of this.fighters) { f.wins = 0; f.ready = false; } }

  #release(p) {
    const me = this.fighters[p], { kind, mana, tired, power } = me.charging, { shape } = kind, combo = this.combo(p, shape); me.charging = null; me.mana -= mana; me.casts++;
    me.rested[shape] = Math.min(this.now + rules.tiredTime * rules.tiredMost, Math.max(this.now, me.rested[shape] ?? 0) + rules.tiredTime);
    me.row = me.last?.shape === shape ? me.row + 1 : 1; me.last = { shape, at: this.now }; if (combo) { me.comboRest[combo.name] = this.now + rules.comboRest; me.combos++; }
    this.#launch(kind, p, 0, { power, tired, combo, damage: kind.damage * power * (1 - rules.tiredDamage * tired) * (combo?.damage ?? 1), easy: me.row >= rules.knownFrom ? rules.knownWindow : 1 });
  }
  #counter(p, gesture, age, reading) {
    const me = this.fighters[p], incoming = this.spells.filter(s => s.target === p && !s.broken).sort((a, b) => a.arrives - b.arrives);
    if (!incoming.length) return this.#say('Whiff', p);
    const spell = incoming.find(s => s.kind.counters.includes(gesture));
    if (!spell) { incoming[0].broken = true; return this.#say('Wrong', p, incoming[0]); }
    const early = spell.arrives - this.now + age;
    if (early < 0) return early < -rules.lateGrace * spell.kindness - 1e-6 ? this.#hit(spell, 1, 'Hit') : this.#hit(spell, .5, 'Late');
    if (early > soonest(reading, spell.kindness * spell.easy) + 1e-6) { me.lockedUntil = this.now + rules.earlyLock; return this.#say('Early', p, spell); }
    this.spells = this.spells.filter(s => s !== spell);
    if (early > rules.perfectWindow * spell.kindness) { me.blocks++; this.#gain(p, rules.blockMana); return this.#say('Block', p, spell); }
    me.perfects++; this.#gain(p, rules.perfectMana); this.rally = Math.max(this.rally, spell.returns + 1); this.#say('Perfect', p, spell);
    this.#launch(spell.kind, p, spell.returns + 1, { power: spell.power, damage: spell.damage }); // as strong as it came
  }
  #launch(kind, from, returns, more) {
    const kindness = this.fighters[1 - from].beginner ? rules.beginnerTime : 1;
    let arrives = this.now + Math.max(rules.minFlight, kind.flight * (more.combo?.speed ?? 1) * rules.returnSpeedup ** returns) * kindness + (this.fighters[1 - from].away ?? 0); // away: how much later a screen far away gets to see it
    // Never ask anyone for two different counters at the same instant.
    for (const other of this.spells.filter(s => s.from === from).sort((a, b) => a.arrives - b.arrives)) if (Math.abs(arrives - other.arrives) < rules.arrivalGap) arrives = other.arrives + rules.arrivalGap;
    const spell = spellOf(kind, from, this.now, arrives, { ...more, returns, kindness });
    this.spells.push(spell); this.#say('Launch', from, spell);
  }
  #hit(spell, share, what) {
    this.spells = this.spells.filter(s => s !== spell);
    const victim = this.fighters[spell.target], winner = this.fighters[spell.from];
    victim.health = Math.max(0, victim.health - spell.damage * share);
    if (spell.kind.manaBurn && this.now >= victim.burnRest) { victim.burnRest = this.now + rules.burnRest; victim.mana = Math.max(0, victim.mana - spell.kind.manaBurn * share); }
    if (spell.combo?.steal) { const taken = Math.min(victim.mana, spell.combo.steal * share); victim.mana -= taken; this.#gain(spell.from, taken); }
    this.#say(what, spell.target, spell, spell.damage * share);
    if (victim.health > 0) return;
    this.spells = []; winner.wins++;
    const over = winner.wins >= rules.roundsToWin; this.phase = over ? 'MatchOver' : 'RoundOver'; this.ends = this.now + (over ? RematchDelay : RoundOverTime);
    if (over) for (const f of this.fighters) f.ready = false;
    this.#say(this.phase, spell.from);
  }
  #startRound() { this.#fresh(); this.round++; this.phase = 'Countdown'; this.ends = this.now + CountdownTime; this.#say('Countdown', 0); }
  #fresh() { for (const f of this.fighters) { f.health = rules.health; f.mana = rules.startMana; f.lockedUntil = f.burnRest = f.row = 0; f.charging = f.last = null; f.rested = {}; f.comboRest = {}; } }
  #say(what, p, spell = null, damage = 0) { for (const h of [...this.happened]) h({ what, p, spell, damage }); }
}

/** What a gesture looks like, and what to do to make it. */
export const nameOf = g => ({ zigzag: 'a Z', circle: 'a circle', triangle: 'a triangle', vee: 'a V', up: 'a flick up', down: 'a flick down', left: 'a sideways swipe', right: 'a sideways swipe' })[g] ?? 'a twist';
export const howTo = g => ({ up: 'Flick up', down: 'Flick down', left: 'Swipe sideways', right: 'Swipe sideways', twist: 'Twist your wrist or draw a circle' })[g] ?? 'Draw ' + nameOf(g);

/** Teaches one player the spells and then their blocks, one small success at a time. Nobody gets hurt. */
const LessonFlight = 3, Kindness = 1.75, Rest = 1.6, count = rules.spells.length;
export class Training {
  constructor(me, say) { this.me = me; this.say = (what, p, spell = null, note, near) => say({ what, p, spell, damage: 0, note, near }); this.step = 0; this.spells = []; this.next = 0; }
  get steps() { return count * 2; }
  get done() { return this.step >= this.steps; }
  get block() { return this.step >= count; }
  get kind() { return rules.spells[this.step % count]; }
  get title() { return this.block ? 'Block ' + this.kind.name.toLowerCase() : this.kind.name; }
  get todo() { return this.block ? howTo(this.kind.counters[0]) + ' as the ring closes' : `Hold your thumb, draw ${nameOf(this.kind.shape)}, let go`; }
  /** Starts the current step over, for a phone that was away. */
  again(now) { this.spells = []; this.next = now + Rest; }
  advance(now) {
    for (const s of this.spells.filter(s => now >= s.arrives + (s.from === this.me ? 0 : rules.lateGrace * Kindness))) {
      this.spells = this.spells.filter(x => x !== s);
      if (s.from === this.me) this.say('Block', 1 - this.me, s);
      else { this.say('Hit', this.me, s, 'Too late. ' + this.todo); this.next = now + Rest; }
    }
    if (!this.done && this.block && !this.spells.length && now >= this.next) this.#launch(1 - this.me, LessonFlight, now);
  }
  cast(drawing, now, lag = 0) {
    this.advance(now); const { me, kind } = this, reading = drawing?.closest === undefined ? { gesture: drawing } : drawing; let { gesture } = reading;
    if (this.done) return;
    if (!this.block) {
      if (gesture === kind.shape) { this.#launch(me, kind.flight, now); this.#next(now); }
      else this.say('Fizzle', me, null, gesture ? `That was ${nameOf(gesture)}. ${howTo(kind.shape)}` : undefined, kind.shape);
      return;
    }
    const spell = this.spells.find(s => s.from !== me);
    if (!spell) return this.say('Whiff', me, null, 'Wait for the spell');
    const early = spell.arrives - now + lag; if (kind.shape === 'vee' && (gesture === 'circle' || reading.turned)) gesture = 'twist';
    if (!gesture) return this.say('Fizzle', me);
    if (!kind.counters.includes(gesture)) return this.say('Wrong', me, spell, `That was ${nameOf(gesture)}. ${howTo(kind.counters[0])}`);
    if (early > soonest(reading, Kindness)) return this.say('Early', me, spell, 'Right, but wait until the ring has nearly closed');
    this.spells = this.spells.filter(s => s !== spell);
    this.say(early > rules.perfectWindow * Kindness ? 'Block' : 'Perfect', me, spell);
    this.#next(now);
  }
  #next(now) { this.step++; this.next = now + (this.step === count ? Rest * 2 : Rest); this.say(this.done ? 'Learned' : 'Lesson', this.me); } // blocking is new, so leave time to read
  #launch(from, flight, now) { const s = spellOf(this.kind, from, now, now + flight, { kindness: Kindness, learner: this.me }); this.spells.push(s); this.say('Launch', from, s); }
}

/** How good a computer wizard is: the chances of each answer to a spell (otherwise it misses), and seconds between its attacks. */
export const skills = [
  { name: 'Easy', perfect: .06, block: .38, late: .12, wrong: .16, soonest: 1.9, latest: 4, combo: .1, neat: 1.7 },
  { name: 'Normal', perfect: .15, block: .5, late: .1, wrong: .1, soonest: 1.2, latest: 3, combo: .35, neat: 1.4 },
  { name: 'Hard', perfect: .26, block: .5, late: .08, wrong: .06, soonest: .9, latest: 2.3, combo: .7, neat: 1.15 },
];
const between = (a, b) => a + (b - a) * Math.random();

/** Computer opponent. It has to wait and guess like a person rather than react instantly. */
export class Bot {
  constructor(game, me, level) { this.game = game; this.me = me; this.skill = skills[level]; this.plans = []; this.nextAttack = 0; this.react = e => this.#react(e); game.happened.push(this.react); }
  stop() { this.game.happened = this.game.happened.filter(h => h !== this.react); }
  #react({ what, p, spell }) {
    const { game, skill } = this;
    if (what === 'Fight') { this.plans = []; this.nextAttack = game.now + between(skill.soonest, skill.latest) / 2; }
    if (what !== 'Launch' || p === this.me) return;
    let roll = Math.random(), at, gesture = spell.kind.counters[0];
    if (roll < skill.perfect) at = spell.arrives - between(.03, rules.perfectWindow);
    else if ((roll -= skill.perfect) < skill.block) at = Math.max(game.now + .45, spell.arrives - between(.22, .45));
    else if ((roll -= skill.block) < skill.late) at = spell.arrives + between(.02, rules.lateGrace);
    else if (roll - skill.late < skill.wrong) { at = spell.arrives - between(.1, .4); gesture = rules.spells.find(s => s !== spell.kind).counters[0]; }
    else return;
    this.plans.push({ at, spell, gesture });
  }
  think(now) {
    const { game, me } = this;
    if (game.phase === 'Ready' || game.phase === 'MatchOver') return game.getReady(me, now);
    for (const plan of this.plans.filter(p => p.at <= now).sort((a, b) => a.at - b.at)) { this.plans = this.plans.filter(p => p !== plan); if (game.spells.includes(plan.spell)) game.cast(me, plan.gesture, now); }
    if (game.phase !== 'Fight' || now < this.nextAttack) return;
    const can = rules.spells.filter(s => game.cost(me, s) <= game.fighters[me].mana), rested = can.filter(s => game.tired(me, s.shape) < .6), finish = can.find(s => game.combo(me, s.shape)), from = rested.length ? rested : can;
    if (can.length) { const s = finish && Math.random() < this.skill.combo ? finish : from[Math.floor(Math.random() * from.length)]; game.cast(me, { gesture: s.shape, closest: s.shape, error: s.clean * this.skill.neat * between(.6, 1.4) }, now); }
    this.nextAttack = now + between(this.skill.soonest, this.skill.latest);
  }
}
