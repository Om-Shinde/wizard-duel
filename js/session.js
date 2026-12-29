// One evening of dueling: the phones and their seats, the lessons, the computer opponent and the clock. The same as Duel/Session.cs and the seats of Duel/PhoneServer.cs.
import { DuelGame, Training, Bot, rules, skills, nameOf, howTo } from './rules.js';
import { read } from './reader.js';
const Sides = ['Azure', 'Crimson'], Colors = ['#5CC8FF', '#FF5C7A'];
const clock = () => performance.now() / 1000;
/** The n numbers that a phone sent, or null. */
export const numbers = (m, n) => Array.isArray(m.d) && m.d.length === n && m.d.every(Number.isFinite) ? m.d : null;
/** What a phone has to know about its wizard. */
export const youAre = p => ({ t: 'you', side: Sides[p], color: Colors[p], spells: rules.spells.map(s => ({ Shape: s.shape, Name: s.name, mana: s.mana / rules.maxMana, block: howTo(s.counters[0]) })) });

export class Session {
  /** say(message) gets everything that the screen has to show, as plain objects: rules, state, event, begin, move, end and aim. */
  constructor(say, inviting = 'Scan the code with your phone') {
    this.say = say; this.inviting = inviting; this.game = new DuelGame(e => this.#tell(e)); this.seats = [0, 1].map(() => ({ id: null, link: null }));
    this.lessons = [null, null]; this.bots = [null, null]; this.names = ['', '']; this.pages = ['', '']; this.last = [{ error: 0 }, { error: 0 }];
    this.demo = this.guest = false; this.level = 1; this.held = false; this.now = this.lastHud = this.complete = 0; this.lastFrame = clock();
    say({ t: 'rules', spells: rules.spells.map(s => ({ Shape: s.shape, mana: s.mana / rules.maxMana })), combos: rules.combos.map(({ name, from, to }) => ({ name, from, to })), roundsToWin: rules.roundsToWin });
  }

  // ---------- phones ----------
  /** A phone has connected. link has send(object) and close(). Gives back what to do with its messages, or null when both seats are taken. */
  join(id, link) {
    const { seats } = this, computer = this.demo ? -1 : this.bots.findIndex(b => b), playing = this.playing;
    const may = i => !this.guest || (i === 1) === id.startsWith('far '); // the right seat is kept for the guest on the other screen
    let p = seats.findIndex((s, i) => s.id === id && may(i)); if (p < 0) p = seats.findIndex((s, i) => may(i) && (s.id === null || (!s.link && !playing)));
    if (p < 0 || (p === computer && playing)) { link.send({ t: 'full' }); return null; }
    const before = seats[p].link; seats[p] = { id, link }; before?.close(); this.#seatChanged(p); // the same phone may come back on a new line
    let path = null, x, y, roll, low, high, heard = clock();
    const phone = {
      p, link, lag: s => { this.game.fighters[p].lag = Math.min(this.guest && p ? .6 : .35, Math.max(0, s)); }, // a guest's movements may have two slow lines to cross
      left: () => { if (seats[p].link !== link) return; seats[p].link = null; this.game.fighters[p].lag = 0; this.#seatChanged(p); },
      silent: () => clock() - heard > 4, // phones say hi every second, so silence means it has dropped out
      hear: (m, sent, age) => { // age: how long ago it was done, if that is known
        if (seats[p].link !== link) return; heard = clock(); let d;
        switch (m.t) {
          case 'me': this.names[p] = clean(String(m.name ?? '')); this.game.fighters[p].beginner = !!m.help; break;
          case 'do': this.#asked(p, String(m.what)); break;
          case 'aim': if (!path && (d = numbers(m, 2))) this.say({ t: 'aim', p, x: d[0], y: d[1] }); break;
          case 'down': path = [[0, 0]]; x = y = roll = low = high = 0; this.say({ t: 'begin', p, sent, lag: this.game.fighters[p].lag }); break;
          case 'm': if (!path || path.length >= 5000 || !(d = numbers(m, 3))) break;
            x += d[0]; y += d[1]; roll += d[2]; low = Math.min(low, roll); high = Math.max(high, roll); path.push([x, y]); this.say({ t: 'move', p, x: d[0], y: d[1], sent }); break;
          case 'up': if (path) { const drawn = path; path = null; this.say({ t: 'end', p }); this.#drawn(p, drawn, high - low, age === undefined ? this.game.fighters[p].lag : Math.min(this.guest && p ? .6 : .35, age)); } break;
        }
      },
    };
    seats[p].phone = phone; return phone;
  }
  connected(p) { return !!this.seats[p].link; }
  send(p, m) { this.seats[p].link?.send(m); }

  // ---------- how things stand ----------
  get againstComputer() { return !this.demo && this.bots.some(b => b); }
  get playing() { return ['Countdown', 'Fight', 'RoundOver'].includes(this.game.phase); }
  here(p) { return this.connected(p) || !!this.bots[p]; }
  get both() { return this.here(0) && this.here(1); }
  get paused() { return this.playing && (this.held || !this.both); }
  get lobby() { return !this.playing && !this.both; }
  name(p) { return this.bots[p] ? this.demo ? Sides[p] : 'Computer' : this.names[p] || Sides[p]; }
  get notice() {
    const { game } = this, f = game.fighters;
    if (this.playing) return !this.paused ? '' : this.held ? 'Paused' : `${this.name(this.here(0) ? 1 : 0)}'s phone dropped out. Waiting for it to come back…`;
    const won = `${this.name(f[0].wins > f[1].wins ? 0 : 1)} wins the duel!`;
    if (game.phase === 'MatchOver' && !this.both) return won;
    if (this.guest && !this.both) return this.here(0) ? 'Your friend is here. Now they scan the code on their own screen' : this.inviting;
    if (!this.here(0) && !this.here(1)) return this.inviting;
    if (!this.both) return `${this.name(this.here(0) ? 0 : 1)} is here. Scan the code with the second phone, or play the computer`;
    const p = this.lessons.findIndex(l => l); if (p >= 0) return `${this.name(p)} is learning the spells`;
    if (game.phase === 'MatchOver' && f.every(x => !x.ready)) return won + ' Cast any spell for a rematch';
    const waiting = f[0].ready || this.bots[0] ? 1 : f[1].ready || this.bots[1] ? 0 : -1;
    return waiting < 0 ? 'Cast any spell when you are ready' : `${this.name(waiting)}, cast any spell when you are ready`;
  }

  // The duel has its own clock, which stands still while a phone is missing.
  #tick() { const t = clock(), dt = t - this.lastFrame; this.lastFrame = t; if (!this.paused) this.now += dt; }
  update() {
    this.#tick();
    for (const s of this.seats) if (s.link && s.phone.silent()) { const { link } = s; s.phone.left(); link.close(); }
    const { game } = this;
    if (!this.paused) {
      game.advance(this.now);
      for (const p of [0, 1]) { if (this.connected(p)) this.lessons[p]?.advance(this.now); if (this.here(1 - p)) this.bots[p]?.think(this.now); }
      if (this.now - this.lastHud > .15) { this.lastHud = this.now; this.#hud(0); this.#hud(1); }
    }
    // When a phone leaves after a match, the result stays up for a moment (the phone may only have dozed off) and then makes room for the next guest.
    if (this.both) this.complete = this.now; else if (game.phase === 'MatchOver' && this.now - this.complete > 4) game.reset();
    for (const p of [0, 1]) if (this.connected(p)) { const page = this.#pageFor(p), key = JSON.stringify(page); if (key !== this.pages[p]) { this.pages[p] = key; this.send(p, page); } }
    this.say(this.state());
  }
  state() {
    const { game } = this;
    return {
      t: 'state', mine: this.guest ? 0 : undefined, phase: game.phase, round: game.round, left: Math.max(0, game.ends - game.now), notice: this.notice, lobby: this.lobby, computer: this.againstComputer, level: skills[this.level].name, demo: this.demo, paused: this.paused, rally: game.rally,
      f: game.fighters.map((f, i) => { const l = this.lessons[i]; return {
        name: this.name(i), hp: f.health / rules.health, mana: f.mana / rules.maxMana, wins: f.wins, here: this.here(i), ready: f.ready, beginner: f.beginner, line: this.#lineOf(i), charging: f.charging?.shape ?? '', tired: rules.spells.map(k => Math.round(game.tired(i, k.shape) * 100) / 100), cost: rules.spells.map(k => game.cost(i, k) / rules.maxMana), next: this.#next(i), combos: f.combos, casts: f.casts, blocks: f.blocks, perfects: f.perfects,
        lesson: l && { step: l.step, steps: l.steps, shape: l.kind.shape, block: l.block, title: l.title, todo: l.todo } }; }),
      s: [...game.spells, ...this.lessons.flatMap(l => l?.spells ?? [])].map(s => ({ id: s.id, shape: s.kind.shape, from: s.from, at: (this.now - s.launched) / (s.arrives - s.launched), T: s.arrives - s.launched, left: s.arrives - this.now, broken: s.broken, returns: s.returns, window: rules.perfectWindow * s.kindness, open: rules.blockWindow * s.kindness * s.easy, easy: s.easy, combo: s.combo?.name ?? '', power: s.damage / s.kind.damage, learner: s.learner })),
    };
  }
  /** The spell that would make a combo now. */
  #next(p) { return this.game.phase === 'Fight' ? this.game.combo(p)?.to ?? '' : ''; }
  /** How a phone is connected and how long its movements take, for the big screen. */
  #lineOf(p) { const { link } = this.seats[p]; if (!link) return ''; const ms = Math.round(this.game.fighters[p].lag * 100) * 10; return (link.direct === undefined ? '' : link.direct ? 'direct ' : 'relay ') + (ms < 10 ? 'under 10' : ms) + ' ms'; }
  #pageFor(p) {
    const page = { page: 'lobby', t: 'page', ready: false, foe: '', computer: false, level: 1, over: false, step: 0, steps: 0, shape: '', block: false, title: '', todo: '' }, l = this.lessons[p];
    if (this.playing) return { ...page, page: 'duel' };
    if (l) return { ...page, page: 'learn', step: l.step, steps: l.steps, shape: l.kind.shape, block: l.block, title: l.title, todo: l.todo };
    return { ...page, ready: this.game.fighters[p].ready, foe: this.here(1 - p) ? this.name(1 - p) : '', computer: !!this.bots[1 - p], level: this.level, over: this.game.phase === 'MatchOver', guest: this.guest };
  }

  // ---------- what players do ----------
  #drawn(p, path, roll, age) {
    this.#tick(); if (this.paused) return;
    const reading = this.last[p] = read(path, roll);
    // A tap, or a spell so small that nobody could tell, costs nothing
    const curse = reading.turned && (this.lessons[p]?.spells ?? this.game.spells).some(s => s.from !== p && s.kind.shape === 'vee');
    if (!reading.closest && !curse) return this.send(p, { t: 'say', text: 'Too small', hint: 'Draw bigger, turning the phone from the wrist', color: '#8D86A8', buzz: [25] });
    if (this.lessons[p]) this.lessons[p].cast(reading, this.now, age); else this.game.cast(p, reading, this.now, age);
  }
  #asked(p, what) {
    this.#tick(); if (this.playing || (this.guest && what !== 'learn' && what !== 'ready')) return;
    if (what === 'learn') this.#learn(p);
    else if (what === 'ready') { this.lessons[p] = null; this.game.getReady(p, this.now); }
    else if (what === 'computer') { if (!this.bots[1 - p]) this.setComputer(true); }
    else if (what === 'friend') this.setComputer(false);
    else { const level = skills.findIndex(s => s.name.toLowerCase() === what); if (level >= 0) this.setLevel(level); }
  }
  #learn(p) { if (this.game.phase === 'MatchOver') this.game.reset(); this.game.fighters[p].ready = false; this.lessons[p] = new Training(p, e => this.#tell(e)); this.lessons[p].again(this.now); }

  /** A wizard at another screen, far away, takes the right seat. False when that has to wait, because a duel is going on here. */
  setGuest(on) {
    if (this.guest === on) return true; if (on && this.playing && !this.demo) return false;
    this.guest = on; this.demo = this.held = false; this.lessons = [null, null]; for (const p of [0, 1]) this.#setBot(p, false); this.game.fighters[1].away = 0;
    const seat = this.seats[1], { link, phone } = seat; phone?.left(); link?.close(); this.seats[1] = { id: null, link: null }; this.names[1] = ''; // a phone from this room comes back by itself, to the left seat if that is free
    this.game.reset(); return true;
  }

  // ---------- buttons on the big screen ----------
  command(word) {
    if (this.guest && ['computer', 'demo', 'learn', 'level'].includes(word)) return;
    if (word === 'computer') this.setComputer(!this.againstComputer);
    else if (word === 'demo') this.startDemo();
    else if (word === 'new') this.newMatch();
    else if (word === 'learn') this.learn();
    else if (word === 'level') this.setLevel((this.level + 1) % skills.length);
    else if (word === 'pause') { this.#tick(); this.held = this.playing && !this.held; }
  }
  /** Lessons for every phone that is here, or the end of them. */
  learn() { if (this.playing) return; const stop = this.lessons.some(l => l); for (const p of [0, 1]) if (stop) this.lessons[p] = null; else if (this.connected(p)) this.#learn(p); }
  setLevel(level) { if (this.playing && !this.demo) return; this.level = level; if (this.againstComputer) this.setComputer(true); }
  setComputer(on) {
    if (this.playing && !this.demo) return;
    const seat = this.connected(1) && !this.connected(0) ? 0 : 1; // opposite the phone
    if (on && this.connected(seat)) return;
    this.demo = false; for (const p of [0, 1]) this.#setBot(p, on && p === seat);
    this.game.reset();
  }
  /** The computer plays both sides, for showing off and for testing. */
  startDemo() { this.demo = true; this.#setBot(0, true); this.#setBot(1, true); this.lessons = [null, null]; this.game.reset(); }
  newMatch() { if (this.demo) this.setComputer(false); this.held = false; this.lessons = [null, null]; this.game.reset(); for (const s of this.seats) if (!s.link) s.id = null; }
  #setBot(p, on) { this.bots[p]?.stop(); this.bots[p] = on ? new Bot(this.game, p, this.level) : null; }

  #seatChanged(p) {
    const here = this.connected(p);
    if (here && (this.demo || (this.bots[p] && !this.playing))) this.setComputer(false);
    if (!this.playing && !this.here(p)) this.game.fighters[p].ready = false;
    this.lessons[p]?.again(this.now); this.pages[p] = '';
    if (!here) return;
    this.send(p, youAre(p));
    this.#hud(p);
  }
  #hud(p) { const f = this.game.fighters[p]; this.send(p, { t: 'hud', hp: f.health / rules.health, mana: f.mana / rules.maxMana, cost: rules.spells.map(k => this.game.cost(p, k) / rules.maxMana), tired: rules.spells.map(k => Math.round(this.game.tired(p, k.shape) * 10) / 10), next: this.#next(p) }); }

  /** Turns what happened into words and buzzes on the phones, and passes it on. */
  #tell(e) {
    const { p, spell } = e, foe = 1 - p, { game } = this;
    if (e.what === 'Fizzle' && !e.note) { const l = this.last[p]; e = l.error < .42 && l.closest ? { ...e, note: 'Almost ' + nameOf(l.closest), near: e.near ?? l.closest } : { ...e, note: 'Could not read that' }; }
    const say = (to, text, color, buzz = [], hint = '') => {
      if (spell && spell.learner >= 0 && spell.learner !== to) return; // practice is nobody else's business
      this.send(to, { t: 'say', text, hint, color, buzz, id: spell?.id ?? 0, shape: spell?.kind.shape ?? e.near ?? '', fx: to === p || e.what === 'Countdown' || e.what === 'Fight' ? e.what : e.what === 'RoundOver' || e.what === 'MatchOver' ? 'Lost' : '' });
    };
    const charging = game.fighters[p].charging;
    switch (e.what) {
      case 'Ready': say(p, 'Ready!', '#FFFFFF', [40]); break;
      case 'Countdown': for (const i of [0, 1]) say(i, `Round ${game.round}`, '#FFFFFF'); break;
      case 'Fight': for (const i of [0, 1]) say(i, 'Duel!', '#FFFFFF', [80]); break;
      case 'Launch':
        if (!spell.returns) say(p, spell.kind.name + '!', spell.kind.color, [30]);
        if (!spell.returns && spell.learner < 0) { // what the wand cannot know by itself
          const add = (text, hint, color, buzz = []) => this.send(p, { t: 'say', text, hint, color, buzz, id: 0, shape: spell.kind.shape, fx: spell.combo ? 'Combo' : '' });
          if (spell.combo) add(spell.combo.name.toUpperCase() + '!', 'Combo: ' + spell.combo.tells, '#FFD700', [30, 40, 90]);
          else if (spell.tired >= .8) add(spell.kind.name + ' is tired', 'It costs more and hits less. Try another spell', '#8D86A8');
          else if (spell.power >= rules.cleanPower - .005) add('Clean ' + spell.kind.name + '!', 'A clean drawing hits harder', '#FFFFFF');
        }
        if (spell.learner < 0 || spell.learner === foe) this.send(foe, { t: 'coming', id: spell.id, shape: spell.kind.shape, time: spell.arrives - this.now - game.fighters[foe].lag, when: this.seats[foe].link?.when?.(spell.arrives - this.now), window: rules.perfectWindow * spell.kindness, easy: spell.easy, buzz: [15] }); // a small warning
        break;
      case 'Charging': say(p, charging.name + '…', charging.color, [15, 30, 15], 'Waiting for mana'); break;
      case 'Block': say(p, 'Blocked', '#FFFFFF', [40], spell.learner < 0 ? `+${rules.blockMana} mana` : ''); break;
      case 'Perfect': say(p, 'PERFECT!', '#FFD700', [30, 30, 30, 30, 120], spell.learner < 0 ? `+${rules.perfectMana} mana` : ''); break;
      case 'Early': say(p, 'Too early', '#FFA500', [25, 30, 25], e.note ?? 'Wait until it is closer'); break;
      case 'Late': say(p, 'Late!', '#FFA500', [150]); break;
      case 'Hit': if (e.damage === 0) say(p, 'Too late', '#FFA500', [150], e.note ?? ''); else say(p, `-${Math.round(e.damage)}`, '#FF6347', [280]); break;
      case 'Wrong': say(p, e.note ? 'Not that one' : 'Wrong counter!', '#FF6347', [60, 40, 60], e.note ?? ''); break;
      case 'Whiff': say(p, 'Nothing to block', '#8D86A8', [], e.note ?? ''); break;
      case 'Fizzle': say(p, 'fizzle…', '#8D86A8', [25], e.note); break;
      case 'NoMana': say(p, 'Not enough mana', '#7882FF', [25], 'The blue bar has to fill up first'); break;
      case 'Learned': say(p, 'You know it all!', '#FFD700', [60, 60, 60, 60, 200]); break;
      case 'RoundOver': case 'MatchOver': { const prize = e.what === 'RoundOver' ? 'round' : 'duel'; say(p, `You win the ${prize}!`, '#FFD700', [80, 60, 80, 60, 250]); say(foe, `You lose the ${prize}`, '#8D86A8', [400]); break; }
    }
    this.#hud(0); this.#hud(1);
    this.say({ t: 'event', what: e.what, p, spell: spell?.id ?? 0, shape: spell?.kind.shape ?? e.near ?? '', returns: spell?.returns ?? 0, damage: e.damage, note: e.note ?? '', learner: spell?.learner ?? -1, combo: spell?.combo?.name ?? '', power: spell?.power ?? 1, tired: spell?.tired ?? 0, easy: spell?.easy ?? 1 });
    if (e.what === 'Learned') { this.lessons[p] = null; game.getReady(p, this.now); }
  }
}
/** Letters that the game's font can show, and not too many of them. */
const clean = name => [...name.trim()].filter(c => c >= ' ' && c <= '~' || c >= '\u00C0' && c <= '\u024F' || c >= '\u0370' && c <= '\u052F').slice(0, 12).join('').trim();
