// A duel between two screens far apart. The screen that sent the invitation runs the rules, exactly as when both phones are in the room; the guest's
// screen shows the same duel, has a phone of its own and passes on what that phone does. A guest always takes the right seat, on both screens.
import { Host, PhoneLine, random } from './link.js';
import { youAre, numbers } from './session.js';
import { rules } from './rules.js';
const clock = () => performance.now() / 1000, object = m => m && typeof m === 'object';

/** The end of the one who invites. news() is called when something has changed. */
export class FarHost {
  constructor(session, secret, news) { Object.assign(this, { session, news, line: null, phone: null, link: null, phoneId: null, id: '', lag: 0, own: 0, queue: [], last: 0 }); this.host = new Host(secret, (id, line) => this.#arrive(id, line), news); }
  get here() { return !!this.line; }
  #arrive(id, line) {
    if (this.line && this.id !== id && this.line.silence < 5) { line.send({ k: 'busy' }); return null; }
    const before = this.line; this.#gone(); Object.assign(this, { line, id, lag: 0, own: 0, phoneId: null, queue: [] }); before?.close(); this.news();
    return {
      lag: s => { if (this.line === line) { this.lag = s; this.#delay(); } },
      left: () => { if (this.line !== line) return; this.line = null; this.#gone(); this.news(); },
      hear: (m, sent, age) => {
        if (this.line !== line || !object(m)) return;
        if (m.k === 'here') { this.phoneId = 'far ' + String(m.id).slice(0, 60); this.#gone(); this.#seat(); }
        else if (m.k === 'gone') { this.phoneId = null; this.#gone(); }
        else if (m.k === 'p' && object(m.m)) { this.own = Number.isFinite(m.l) ? Math.min(.35, Math.max(0, m.l)) : 0; this.#delay(); this.phone?.hear(m.m, Number.isFinite(m.s) ? m.s : undefined, age === undefined || !Number.isFinite(m.a) ? undefined : age + Math.max(0, m.a)); }
        else if (m.k === 'do' && this.session.guest && (m.what === 'pause' || m.what === 'new')) this.session.command(m.what);
      },
    };
  }
  #gone() { const { phone } = this; this.phone = this.link = null; phone?.left(); }
  #seat() {
    const { line } = this; if (!line || !this.phoneId || this.phone || !this.session.setGuest(true)) return;
    const link = this.link = { when: s => line.when(s), send: m => line.send({ k: 'p', m }), close: () => { if (this.link === link) { this.link = this.phone = null; line.send({ k: 'bye' }); } } };
    this.phone = this.session.join(this.phoneId, link); if (!this.phone) this.link = null; this.#delay();
  }
  // What the guest does is late by both lines. A spell gets there late too, so it is given that much longer to fly.
  #delay() { this.phone?.lag(this.lag + this.own); if (this.session.guest) this.session.game.fighters[1].away = Math.min(.3, this.lag); }
  /** Everything that this screen shows goes to the other one as well. */
  hear(m) {
    const { line, session } = this; if (!line) return;
    if (line.silence > 6) { line.close(); return; }
    if (m.t === 'event') { if (session.guest) this.queue.push(m); }
    else if (m.t === 'state') {
      const now = clock(); if (!session.guest && !session.setGuest(true)) { if (now - this.last > 1) { this.last = now; line.send({ k: 'wait' }); } return; }
      if (this.phoneId && !this.phone && now - this.last > .1) this.#seat();
      if (this.queue.length || now - this.last > (line.direct ? .1 : .2)) { this.last = now; line.send({ k: 's', s: m, q: this.queue, lag: line.least }); this.queue = []; }
    } else if (m.p === 0 && ['aim', 'begin', 'move', 'end'].includes(m.t)) line.send({ k: 'e', m: m.t === 'begin' ? { ...m, lag: Math.max(m.lag, this.lag) } : m });
  }
  close() { this.line?.send({ k: 'over' }); const { line } = this; this.line = null; this.#gone(); line?.close(); this.host.close(); this.session.setGuest(false); }
}

const Empty = { t: 'state', phase: 'Ready', round: 1, left: 0, notice: '', lobby: true, computer: false, level: 'Normal', demo: false, paused: false, rally: 0, s: [], f: ['Your friend', 'You'].map(name => ({ name, hp: 1, mana: 1, wins: 0, here: false, ready: false, beginner: false, charging: '', casts: 0, blocks: 0, perfects: 0, lesson: null })) };
/** The guest's end: stands where the Session stands on the other screen. */
export class FarSession {
  constructor(say, secret) {
    Object.assign(this, { say, secret, phone: null, open: false, seated: false, got: null, base: null, since: clock(), asked: 0, why: '', demo: false });
    try { this.id = sessionStorage.wizardGuest ||= random(9); } catch { this.id = random(9); }
    say({ t: 'rules', spells: rules.spells.map(s => ({ Shape: s.shape, mana: s.mana / rules.maxMana })), combos: rules.combos.map(({ name, from, to }) => ({ name, from, to })), roundsToWin: rules.roundsToWin }); this.shown = Empty; this.#reach();
  }
  #reach() {
    const line = this.line = new PhoneLine(this.id, this.secret);
    line.onopen = () => { this.open = true; this.seated = false; this.why = ''; this.since = clock(); this.#here(); };
    line.onmessage = e => this.#heard(JSON.parse(e.data), e.sent);
    line.onclose = () => { if (this.open) this.since = clock(); this.open = this.seated = false; this.base = null; if (!this.over) setTimeout(() => this.#reach(), 1500); };
  }
  #send(m) { if (this.open) this.line.send(JSON.stringify(m)); }
  #here() { this.asked = clock(); if (this.phone) this.#send({ k: 'here', id: this.phone.id }); }
  #heard(m, sent) {
    if (!object(m)) return;
    if (m.k === 's' && object(m.s) && Array.isArray(m.s.f) && Array.isArray(m.s.s)) {
      this.why = ''; for (const e of Array.isArray(m.q) ? m.q : []) this.say(e);
      const late = performance.now() - sent; this.base = this.base === null ? late : Math.min(this.base + .05, late); this.got = { s: m.s, sent, lag: (Number(m.lag) || 0) * 1000 }; // base: the least that a message has needed, clocks included
    } else if (m.k === 'e' && object(m.m) && m.m.p === 0 && ['aim', 'begin', 'move', 'end'].includes(m.m.t)) this.say(m.m);
    else if (m.k === 'p' && object(m.m)) {
      if (m.m.t === 'you') { this.seated = true; this.phone?.link.send(youAre(1)); if (this.phone?.me) this.#send({ k: 'p', m: this.phone.me }); } // the friend's screen has no say in what the phone writes there
      else if (m.m.t === 'coming' && Number.isFinite(m.m.when)) { const time = m.m.when - clock(); this.phone?.link.send({ ...m.m, time, when: this.phone.link.when?.(time) }); } // from this screen's clock to the phone's
      else this.phone?.link.send(m.m);
    } else if (m.k === 'bye') this.seated = false;
    else if (m.k === 'wait') this.why = 'Your friend is in the middle of a duel. Yours is next';
    else if (m.k === 'busy') this.why = 'Someone else is dueling your friend already';
    else if (m.k === 'over') { this.over = true; this.got = null; this.why = 'Your friend has ended the duel'; }
  }
  /** This screen's own phone. What it draws is shown here at once, and goes on to the other screen. */
  join(id, link) {
    if (this.phone && this.phone.id !== id && clock() - this.phone.heard < 4) { link.send({ t: 'full' }); return null; }
    const me = { id, link, heard: clock(), lag: 0, me: null }, before = this.phone; this.phone = me; this.seated = false; before?.link.close(); this.#here(); let drawing = false, d;
    if (!this.open) link.send({ t: 'say', text: '', hint: 'Looking for your friend’s screen…', color: '#FFFFFF' });
    return {
      lag: s => { me.lag = s; }, left: () => { if (this.phone === me) { this.phone = null; this.seated = false; this.#send({ k: 'gone' }); } },
      hear: (m, sent, age) => {
        if (this.phone !== me) return; me.heard = clock();
        if (m.t === 'me') me.me = m; else if (m.t === 'aim' && !drawing && (d = numbers(m, 2))) this.say({ t: 'aim', p: 1, x: d[0], y: d[1] });
        else if (m.t === 'down') { drawing = true; this.say({ t: 'begin', p: 1, sent, lag: me.lag }); } else if (m.t === 'm' && drawing && (d = numbers(m, 3))) this.say({ t: 'move', p: 1, x: d[0], y: d[1], sent }); else if (m.t === 'up' && drawing) { drawing = false; this.say({ t: 'end', p: 1 }); }
        if (this.seated) this.#send({ k: 'p', m, s: sent, l: Math.round(me.lag * 1000) / 1000, a: age });
      },
    };
  }
  get playing() { return ['Countdown', 'Fight', 'RoundOver'].includes(this.shown.phase); }
  get paused() { return this.shown.paused; }
  command(word) { if (word === 'pause' || word === 'new') this.#send({ k: 'do', what: word }); }
  update() {
    const now = clock(), { phone, got } = this; if (phone && now - phone.heard > 4) { this.phone = null; this.seated = false; this.#send({ k: 'gone' }); phone.link.close(); }
    if (this.open && phone && !this.seated && now - this.asked > 2) this.#here();
    let s = { ...(got?.s ?? Empty), mine: 1 }; const lost = !this.open;
    if (got && !s.paused && !lost) { // the other screen is a little ahead of what has arrived here, so everything is shown where it is by now
      const age = Math.min(.8, Math.max(0, (performance.now() - got.sent - this.base + got.lag) / 1000)); s.left = Math.max(0, s.left - age); s.s = s.s.map(o => ({ ...o, at: o.at + age / (o.T || 1), left: o.left - age }));
    }
    s.f = s.f.map((f, i) => i ? { ...f, here: !!phone && (f.here || !this.seated) } : f);
    const front = s.phase === 'Ready' || s.phase === 'MatchOver'; if (lost && !front) s.paused = true;
    if (this.why) s.notice = this.why; else if (lost) s.notice = now - this.since < 12 ? 'Looking for your friend’s screen…' : 'Your friend’s screen does not answer. Is the game still open there?';
    else if (s.phase === 'Ready' && !phone) s.notice = 'Scan the code with your phone'; else if (s.phase === 'Ready' && !s.f[0].here) s.notice = 'Your friend still has to scan the code over there';
    this.say(this.shown = s);
  }
}
