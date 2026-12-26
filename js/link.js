// How phones reach the big screen without a server of our own.
//
// The code on the scroll holds a random secret. Both sides leave each other notes on public notice boards (MQTT brokers), under a name made
// from the secret and locked with a key made from it, so nobody else can read or write them. With those notes the two browsers find each other
// and from then on talk directly (WebRTC). Where a network does not allow that, as with a phone on mobile data, the notes themselves carry the
// duel, a fifth of a second behind. Then all news goes to every board, so that one that is slow or loses something is made up for by the others.
const Relay = 'wss://wizard-duel.wizard-duel-relay.workers.dev'; // the game's own messenger (Relay/worker.js), with a room for every duel. While it works, the public boards rest
const Boards = [...(Relay ? [Relay + '/{room}'] : []), 'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqttgo.io:8084/mqtt']; // Europe or America, Europe, Taiwan: the nearest one decides the delay
const Ice = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const test = new URLSearchParams(globalThis.location?.search ?? ''); // ?board=ws://localhost:… and ?relay are for trying things out
const boards = test.has('board') ? test.getAll('board') : Boards, relayOnly = test.has('relay');

const text = new TextEncoder(), words = new TextDecoder(), now = () => performance.now() / 1000;
const letters = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const random = n => letters(crypto.getRandomValues(new Uint8Array(n)));

/** The name and the lock that belong to a secret. */
async function lockOf(secret) {
  const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(s + secret)));
  const key = await crypto.subtle.importKey('raw', await hash('wizard duel key '), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    name: 'wzd/' + letters((await hash('wizard duel name ')).subarray(0, 12)),
    async close(o) { const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text.encode(JSON.stringify(o)))), all = new Uint8Array(12 + body.length); all.set(iv); all.set(body, 12); return all; },
    async open(b) { try { return JSON.parse(words.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)))); } catch { return null; } },
  };
}

/** One notice board: just enough MQTT 3.1.1 to put up a note and to be told about new ones. Keeps coming back when the connection breaks. */
class Board {
  // pace: the least time between two notes of a duel. On the game's own board every movement goes out at once, 60 a second. EMQX throws away what comes faster than ten a second
  constructor(url, topic, heard, changed) { const own = url.includes('{room}'); url = url.replace('{room}', topic.split('/')[1]); Object.assign(this, { url, topic, heard, changed, own, open: false, tries: 0, far: 1, pace: own ? .014 : /emqx|most=/.test(url) ? .12 : .03, free: 0, asking: new Set() }); this.#connect(); }
  #connect() {
    if (this.over) return;
    let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch { return; }
    this.ws = ws; ws.binaryType = 'arraybuffer'; let rest = new Uint8Array(0);
    const part = s => { const b = text.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
    ws.onopen = () => this.#put(0x10, [...part('MQTT'), 4, 2, 0, 40, ...part('wzd' + random(9))]);
    ws.onmessage = e => {
      const more = new Uint8Array(e.data), all = new Uint8Array(rest.length + more.length); all.set(rest); all.set(more, rest.length); rest = all;
      for (;;) {
        let n = 0, at = 1, shift = 0, b; do { if (at >= rest.length) return; b = rest[at++]; n |= (b & 127) << shift; shift += 7; } while (b & 128);
        if (rest.length < at + n) return;
        const head = rest[0], kind = head >> 4, body = rest.subarray(at, at + n); rest = rest.slice(at + n);
        if (kind === 2) { if (body[1]) return ws.close(); this.far = now(); this.#put(0x82, [0, 1, ...part(this.topic), 0]); }
        if (kind === 9) { this.far = now() - this.far; this.open = true; // how long a round trip takes
          this.tries = 0; this.changed(); this.#serve(); }
        if (kind === 3) { const long = body[0] << 8 | body[1]; this.heard(body.slice(2 + long + (head & 6 ? 2 : 0)), this); }
      }
    };
    clearInterval(this.beat); this.beat = setInterval(() => ws.readyState === 1 && this.#put(0xC0, []), 25000);
    ws.onclose = () => { clearInterval(this.beat); const was = this.open; this.open = false; if (was) this.changed(); if (!this.over) this.again = setTimeout(() => this.#connect(), Math.min(20000, 700 * 2 ** this.tries++)); };
  }
  #put(head, body) { const size = []; let n = body.length; do { size.push(n & 127 | (n > 127 ? 128 : 0)); n >>= 7; } while (n); const all = new Uint8Array(1 + size.length + body.length); all[0] = head; all.set(size, 1); all.set(body, 1 + size.length); this.ws.send(all); }
  note(topic, bytes) { if (!this.open || this.ws.readyState !== 1) return; const t = text.encode(topic), body = new Uint8Array(2 + t.length + bytes.length); body[0] = t.length >> 8; body[1] = t.length & 255; body.set(t, 2); body.set(bytes, 2 + t.length); this.#put(0x30, body); }
  /** Lets a line put up its news as soon as the pace allows it. */
  want(line) { this.asking.add(line); if (!this.serving && !this.soon) { this.soon = true; queueMicrotask(() => { this.soon = false; this.#serve(); }); } } // what is said in one breath goes into one note
  #serve() {
    clearTimeout(this.serving); this.serving = 0; if (!this.open || !this.asking.size) return;
    const early = this.free - now(); if (early > .001) { this.serving = setTimeout(() => this.#serve(), early * 1000); return; }
    const [line] = this.asking; this.asking.delete(line); if (line.post(this)) this.free = now() + (line.boards().some(b => b !== this && b.open && b.far < this.far - .04) ? Math.max(this.pace, .1) : this.pace); this.#serve(); // a board with a nearer one beside it is only there in case something goes wrong, so it saves mobile data
  }
  close() { this.over = true; clearTimeout(this.again); clearInterval(this.beat); if (this.ws?.readyState === 1) this.#put(0xE0, []); this.ws?.close(); }
}

/** One end of the line between a phone and the screen. The same on both sides; only the phone makes the first offer. */
class Line {
  constructor(first, note, boards) {
    Object.assign(this, { first, note, boards, ice: [], known: new Set(), sent: 0, next: 0, early: new Map(), recent: [], posted: new Map(), heardOn: new Map(), heardAt: now(), lag: 0, best: 0, ages: [], over: false });
    const pc = this.pc = relayOnly || !globalThis.RTCPeerConnection ? null : new RTCPeerConnection(Ice);
    if (!pc) return;
    pc.onicecandidate = e => { if (e.candidate?.candidate) { this.ice.push(e.candidate.toJSON()); this.#tellSoon(); } };
    if (first) { this.#use(pc.createDataChannel('duel', { ordered: false })); this.ready = pc.createOffer().then(d => pc.setLocalDescription(d)); } else pc.ondatachannel = e => this.#use(e.channel);
  }
  get direct() { return this.channel?.readyState === 'open'; }
  #use(channel) { this.channel = channel; channel.onmessage = e => { const o = JSON.parse(e.data); for (const x of o.before ?? []) this.#got(x); this.#got(o); }; channel.onopen = () => { for (const r of this.recent) channel.send(JSON.stringify(r.o)); this.recent = []; this.changed?.(); }; channel.onclose = () => this.changed?.(); }

  // Finding each other. Every note says all there is to say so far, so it does not matter when one is lost or comes twice.
  #tellSoon() { clearTimeout(this.telling); this.telling = setTimeout(() => this.tell(), 60); }
  async tell() { await this.ready?.catch(() => {}); if (!this.over && !this.direct) this.note({ sdp: this.pc?.localDescription?.sdp ?? '', ice: this.ice }); }
  async meet(m) {
    const { pc } = this; if (!pc || !m.sdp) return;
    try {
      if (!this.met) {
        this.met = pc.setRemoteDescription({ type: this.first ? 'answer' : 'offer', sdp: m.sdp });
        if (!this.first) this.ready = this.met.then(() => pc.createAnswer()).then(d => pc.setLocalDescription(d));
      }
      await this.met;
      for (const c of m.ice ?? []) if (!this.known.has(c.candidate)) { this.known.add(c.candidate); await pc.addIceCandidate(c).catch(() => {}); }
    } catch (e) { console.warn('no direct line:', e.message); }
  }

  // Messages are numbered, because the line may change from notes to direct while they are under way.
  // They also say when they were sent, so that a movement can be shown at the pace of the hand.
  send(m) { this.#send({ m, t: Math.round(now() * 1000) }); }
  #send(o) {
    if (this.over) return; o.n = this.sent++; if (this.direct) return this.#say(o);
    const at = now(); this.recent = this.recent.filter(r => r.at > at - 3); this.recent.push({ o, at }); for (const b of this.#ways()) b.want(this);
  }
  /** Straight to the other side, together with what was said in the last moment: when the air swallows one message, the next one makes up for it instead of everything waiting until it is sent again.
      The end of a drawing has no next one, so it is said twice. */
  #say(o) { const at = now(), last = this.last = (this.last ?? []).filter(r => r.at > at - .12).slice(-3); this.channel.send(JSON.stringify({ ...o, before: last.map(r => r.o) })); last.push({ o, at }); if (o.m?.t === 'up') for (const ms of [12, 30]) setTimeout(() => this.direct && this.channel.send(JSON.stringify(o)), ms); }
  /** The boards to use: only the game's own one while the other side is heard through it, which is every second. Otherwise all of them, and they then also get what was said last. */
  #ways() { const all = this.boards(), own = all.find(b => b.own && b.open && now() - (this.heardOn.get(b) ?? -9) < 1.7); return own ? [own] : all; }
  /** Puts what is new since the last note on this board into another one. With no other board to make up for a loss, also a little of what was in the last one. */
  post(board) { const from = (this.posted.get(board) ?? -9) - (this.boards().filter(b => b.open).length > 1 ? 0 : .13), all = this.over ? [] : this.recent.filter(r => r.at >= from).map(r => r.o); if (all.length) { this.posted.set(board, now()); this.note({ all }, board); } return all.length; }
  got(all) { for (const o of all) this.#got(o); }
  #got(o) {
    if (this.over) return; this.heardAt = now();
    if (o.n < this.next || this.early.has(o.n)) return;
    this.early.set(o.n, o); this.#deliver();
    if (this.early.size && !this.gap) this.gap = setTimeout(() => { this.gap = undefined; if (this.early.size) { this.next = Math.min(...this.early.keys()); this.#deliver(); } }, 300); // something was lost for good
  }
  #deliver() {
    for (let o; (o = this.early.get(this.next)); this.next++) {
      this.early.delete(this.next);
      if (o.ping) this.#send({ pong: o.ping, t: Math.round(now() * 1000) });
      else if (o.pong) this.#compare(o);
      else if (o.bye) { this.next++; this.onbye?.(); return; }
      else { const age = this.age(o.t); if (age !== undefined && this.ages.push(age) > 60) this.ages.shift(); this.onmessage?.(o.m, o.t, age); }
    }
    if (!this.early.size) { clearTimeout(this.gap); this.gap = undefined; }
  }
  ping() { this.#send({ ping: now() }); }
  /** Sets the two clocks against each other: the other side's clock was read in the middle of the round trip. The quickest round trip tells it best. */
  #compare(o) {
    const half = (now() - o.pong) / 2, ahead = o.t / 1000 - o.pong - half;
    if (Number.isFinite(ahead) && (this.ahead === undefined || half <= this.best || Math.abs(ahead - this.ahead) > half + this.best + .02)) { if (Math.abs(ahead - this.ahead) > .5) this.ages = []; this.ahead = ahead; this.best = half; } else this.best = Math.min(half, this.best ? this.best * 1.02 : half);
    const all = this.ages.slice().sort((a, b) => a - b); this.lag = all.length > 9 ? all[Math.floor(all.length * .92)] : half; // nearly everything gets here within this time
  }
  /** How long ago the other side sent this, in seconds. Not known before the first ping is back. */
  age(t) { return this.ahead === undefined || !Number.isFinite(t) ? undefined : Math.max(0, now() - t / 1000 + this.ahead); }
  /** What the other side's clock says so many seconds from now. */
  when(later) { return this.ahead === undefined ? undefined : now() + later + this.ahead; }
  close() { if (this.over) return; this.#send({ bye: 1 }); if (!this.direct) for (const b of this.boards()) this.post(b); this.over = true; clearTimeout(this.telling); clearTimeout(this.gap); setTimeout(() => this.pc?.close(), 300); }
}

/** Notes come once from every board; only the first one counts. */
const once = () => { const seen = new Set(); return id => { if (seen.has(id)) return false; seen.add(id); if (seen.size > 500) for (const x of seen) { seen.delete(x); if (seen.size < 300) break; } return true; }; };

/** The big screen's end. arrive(id, link) is called for every phone and gives back { hear(message), left() } or null when there is no place. */
export class Host {
  constructor(secret, arrive, changed = () => {}) { this.lines = new Map(); this.boards = []; this.arrive = arrive; this.changed = changed; this.#start(secret); }
  get online() { return this.boards.some(b => b.open); }
  async #start(secret) {
    const lock = await lockOf(secret), fresh = once();
    const heard = async (bytes, board) => {
      const m = await lock.open(bytes); if (!m?.phone || !fresh(m.id)) return;
      const which = m.from + '.' + m.turn;
      const line = this.lines.get(which) ?? this.#welcome(which, m.phone, (note, only) => lock.close({ ...note, id: random(6), turn: m.turn }).then(b => { for (const x of only ? [only] : this.boards) x.note(`${lock.name}/${m.from}`, b); }));
      if (line.over) return; line.heardOn.set(board, now());
      if (m.all) line.got(m.all); else { await line.meet(m); line.tell(); }
    };
    this.boards = boards.map(url => new Board(url, lock.name + '/screen', heard, this.changed));
    if (this.over) return this.close(); this.beat = setInterval(() => { for (const line of this.lines.values()) if (!line.over) line.ping(); }, 1000);
  }
  close() { this.over = true; clearInterval(this.beat); setTimeout(() => { for (const b of this.boards) b.close(); }, 500); }
  #welcome(which, id, note) {
    const line = new Line(false, note, () => this.boards); this.lines.set(which, line);
    const gone = () => { if (!line.gone) { line.gone = true; phone?.left(); setTimeout(() => this.lines.delete(which), 60000); } };
    const phone = this.arrive(String(id).slice(0, 64), { send: o => line.send(o), close: () => { line.close(); gone(); }, when: s => line.when(s), get direct() { return line.direct; }, get least() { return line.best; }, get silence() { return now() - line.heardAt; } });
    line.onmessage = (o, t, age) => { phone?.lag(line.lag); phone?.hear(o, t, age); }; line.onbye = () => { line.close(); gone(); };
    if (!phone) setTimeout(() => line.close(), 400);
    return line;
  }
}

/** The phone's end. Looks like a WebSocket, so that the page need not know the difference. */
export class PhoneLine {
  static #shared; static #secret; // the boards stay connected when a line is made anew
  /** Connects to the boards ahead of time, so that the wand answers at once. */
  static warm(secret) {
    if (secret !== PhoneLine.#secret) { PhoneLine.#shared?.then(a => a.boards.forEach(b => b.close())); PhoneLine.#shared = undefined; PhoneLine.#secret = secret; } // another screen
    return PhoneLine.#shared ??= (async () => {
      const lock = await lockOf(secret), me = random(9), fresh = once(), all = { lock, me, line: null, boards: [] };
      const heard = async (bytes, board) => { const m = await lock.open(bytes); if (m && fresh(m.id)) all.line?.heard(m, board); };
      all.boards = boards.map(url => new Board(url, `${lock.name}/${me}`, heard, () => all.line?.tell()));
      return all;
    })();
  }
  readyState = 0;
  constructor(id, secret) { this.#start(id, secret); }
  async #start(id, secret) {
    const all = await PhoneLine.warm(secret); if (this.readyState > 1) return;
    all.count = (all.count ?? 0) + 1; const turn = all.count; all.line = this;
    const line = this.line = new Line(true, (note, only) => all.lock.close({ ...note, id: random(6), from: all.me, turn, phone: id }).then(b => { for (const x of only ? [only] : all.boards) x.note(all.lock.name + '/screen', b); }), () => all.boards);
    this.heard = (m, board) => {
      if (m.turn !== turn) return; line.heardOn.set(board, now());
      line.heardAt = now(); if (m.all) line.got(m.all); else line.meet(m); this.#opened();
    };
    this.tell = () => line.tell();
    line.changed = () => line.direct && this.#opened();
    line.onmessage = (m, sent) => this.onmessage?.({ data: JSON.stringify(m), sent }); line.onbye = () => this.#end();
    line.tell(); const start = now();
    this.beat = setInterval(() => { if (!line.direct && (this.readyState === 0 || now() - start < 12)) line.tell(); if (now() - line.heardAt > (this.readyState ? 4 : 15)) this.#end(); }, 1000);
  }
  #opened() { if (this.readyState === 0) { this.readyState = 1; this.onopen?.(); } }
  get direct() { return !!this.line?.direct; }
  send(s) {
    if (this.readyState !== 1) return; const m = JSON.parse(s);
    if (m.t === 'aim' && !this.direct) { if (now() - (this.aimed ?? 0) < .12) return; this.aimed = now(); } // where the staff points is not worth much mobile data
    this.line.send(m);
  }
  close() { this.#end(); }
  #end() { if (this.readyState > 1) return; this.readyState = 3; clearInterval(this.beat); this.line?.close(); this.onclose?.(); }
}
