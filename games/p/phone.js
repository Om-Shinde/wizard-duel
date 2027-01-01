// The controller for all the games. The big screen says what to show and which movements it wants to know about; this page watches the sensors.
import { PhoneLine, random } from '../../js/link.js';
import { Synth } from '../js/synth.js';
const $ = id => document.getElementById(id), clock = () => performance.now(), synth = new Synth(), secret = location.hash.slice(1), iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1; // they count gravity the other way round. Asking for permission is no sign of an iPhone any more: Chrome has learned that too
const memory = { get(k) { try { return localStorage[k] ?? ''; } catch { return ''; } }, set(k, v) { try { localStorage[k] = v; } catch { } } };
const id = (() => { try { return sessionStorage.gamesId ||= random(9); } catch { return random(9); } })();
let ws, mode = '', opt = {}, sensing = false; $('name').value = memory.get('duelName');
if (iPhone) $('ask').textContent = 'Your iPhone will ask about motion. Choose Allow, or the games cannot feel you move';
if (secret.length < 9) { $('ask').textContent = 'Scan the code on the big screen with your camera to join'; $('start').querySelector('form').hidden = true; } else PhoneLine.warm(secret);
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }, buzz = p => { try { navigator.vibrate?.(p); } catch { } };
const flash = (c, ms = 260) => { const f = $('flash'); f.style.background = c; f.animate([{ opacity: .85 }, { opacity: 0 }], ms); };

// ---- what the phone feels ----
// up: where the sky is, seen from the phone (x to its right, y to its top, z out of the glass). The gyroscope turns it at once, gravity slowly puts it right.
// front: the way straight on, kept level, so that the phone knows how far it is turned to the side however it is held
let up = [0, .3, .95], front = [0, .95, -.3], turn = [0, 0, 0], shove = 0, last = 0;
const deg = 180 / Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), size = v => Math.hypot(...v), tip = () => Math.asin(clamp(up[1], -1, 1)) * deg; // tip: how high the top of the phone points, in degrees
/** Something that stands still in the room, seen from a phone that turns by w for dt seconds. Exact, as a drummer turns it by twenty degrees between two readings. */
function rotate(v, w, dt) { const n = size(w), a = -n * dt; if (n < 1e-6) return v; const k = w.map(q => q / n), c = Math.cos(a), s = Math.sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c); return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d]; }
function motion(e) {
  const a = e.accelerationIncludingGravity, r = e.rotationRate, now = clock(), dt = clamp((now - last) / 1000, .001, .1); last = now; if (a?.x == null) return;
  if (r?.alpha != null) { sensing = true; const w = turn = [r.alpha, r.beta, r.gamma].map(v => v / deg); const span = e.interval > 1 ? e.interval / 1000 : e.interval, step = span > .004 && dt < span * 1.8 ? span : dt; up = rotate(up, w, step); front = rotate(front, w, step); }
  const g = [a.x, a.y, a.z].map(v => iPhone ? -v : v), n = size(g), off = Math.abs(n - 9.81), k = off < .6 ? .1 : off < 2.5 ? .03 : .004; if (n > 3) up = up.map((v, i) => v + (g[i] / n - v) * k); const m = size(up) || 1; up = up.map(v => v / m); level();
  const push = size(g.map((v, i) => v - up[i] * 9.81)); shove = Math.max(push, shove * Math.exp(-dt * 9));
  modes[mode]?.feel?.(dt, now, push);
}
const level = () => { const d = front[0] * up[0] + front[1] * up[1] + front[2] * up[2]; front = front.map((v, i) => v - up[i] * d); const m = size(front); front = m > .01 ? front.map(v => v / m) : [1, 0, 0]; };
/** Where the top of the phone points: degrees to the right of straight on, and up. */
const aim = () => { const side = front[2] * up[0] - front[0] * up[2]; return [Math.atan2(side, front[1]) * deg, tip()]; }; // side: the top seen along front x up, which is the right hand
const center = () => { front = [0, 1, 0]; level(); };
let since = {}; const every = (key, ms) => { const now = clock(); if (now - (since[key] ?? 0) < (ws?.direct ? ms : Math.max(ms, 110))) return false; since[key] = now; return true; };

const modes = {
  // Wild West. The top of the phone is the muzzle. opt: { phase, at (when the signal comes, by this phone's clock, in ms), target }
  gun: {
    begin(old) { if (opt.phase !== old.phase) { this.said = this.steady = 0; this.lift = 0; if (opt.phase === 'wait') { this.free = 0; this.shots = 0; this.heard = false; clearTimeout(this.timer); if (opt.at) this.timer = setTimeout(() => this.signal(), opt.at - clock()); } } if (opt.phase === 'off') clearTimeout(this.timer); },
    signal() { if (mode !== 'gun' || opt.phase !== 'wait') return; this.heard = true; buzz([90]); flash('#ffd36b', 500); synth.play('bell', 1); $('big').textContent = 'DRAW!'; $('hint').textContent = opt.target ? 'Aim high, then tap' : 'Raise it level, then tap'; },
    angle() { return sensing ? tip() : this.finger ?? 60; },
    feel(dt, now) {
      const a = this.angle(); if (every('el', 50)) send({ t: 'el', v: Math.round(a) });
      if (opt.phase === 'holster') { this.steady = a < -48 && size(turn) < 1.6 ? this.steady + dt : 0; const ok = this.steady > .45; if (ok !== !!this.said) { this.said = ok; send({ t: 'hol', ok }); if (ok) { buzz(30); synth.play('click', .5); } } }
      if (opt.phase === 'wait' && !this.lift && a > -34) { this.lift = now; send({ t: 'lift', r: opt.at ? Math.round(now - opt.at) : null }); }
    },
    fire() {
      if (opt.phase !== 'wait') return; const now = clock(), r = opt.at ? now - opt.at : NaN; if (now < this.free || this.shots >= 6) { synth.play('click', .7); return; }
      const a = this.angle(), boot = a < -34; this.shots++; this.free = now + (boot ? 1000 : 480); buzz(60); flash('#fff', 180); synth.play('gun', .8); send({ t: 'fire', r: Math.round(r), d: this.lift ? Math.round(this.lift - opt.at) : null, a: +a.toFixed(1), s: +size(sensing ? turn : [0]).toFixed(2), boot });
    },
    down(e) { if (sensing) this.fire(); else { this.y0 = e.clientY; this.finger = -80; } },
    move(e) { if (!sensing && this.y0 != null) this.finger = clamp(-80 + (this.y0 - e.clientY) / innerHeight * 180, -80, 80); }, // no sensor: hold the finger low, slide up to aim, let go to fire
    up() { if (!sensing && this.y0 != null) { this.y0 = null; if (this.finger > -34) this.fire(); this.finger = opt.phase === 'holster' ? 60 : this.finger; } },
  },
  // A strumming hand: every time it swings the other way. It counts as soon as the hand is on its way, not when it has arrived
  strum: {
    begin() { this.axis = [1, 0, 0]; this.way = 0; this.at = 0; },
    feel(dt, now) {
      const w = turn, n = size(w); if (n > 2) { const s = w[0] * this.axis[0] + w[1] * this.axis[1] + w[2] * this.axis[2] < 0 ? -1 : 1, a = this.axis.map((v, i) => v * .9 + w[i] / n * s * .1), m = size(a) || 1; this.axis = a.map(v => v / m); }
      const v = w[0] * this.axis[0] + w[1] * this.axis[1] + w[2] * this.axis[2], way = Math.sign(v); if (Math.abs(v) < 1.1) this.way = 0;
      if (Math.abs(v) > 3 && way !== this.way && now - this.at > 95) { this.way = way; this.at = now; const rise = w[2] * -up[0] + w[0] * up[2]; send({ t: 'hit', d: rise > 0 ? 1 : -1, v: clamp(Math.abs(v) / 9, .35, 1) }); flash(opt.color ?? '#fff', 140); }
    },
    down() { send({ t: 'hit', d: -1, v: .8 }); flash(opt.color ?? '#fff', 140); },
  },
  // A drumstick: the top of the phone swings down and stops
  drum: {
    begin(old, was) { this.top = 0; this.at = 0; this.ready = clock() + (opt.settle ?? 0) * 1000; center(); clearTimeout(this.timer); this.timer = setTimeout(() => { if (mode === 'drum') { buzz(60); $('big').textContent = 'Hit!'; } }, (opt.settle ?? 0) * 1000); },
    tell(m) { const a = aim(); send({ ...m, a: a.map(v => Math.round(v * 10) / 10) }); },
    feel(dt, now) {
      if (now < this.ready && size(turn) < 2 && Math.abs(tip()) < 65) center(); // until the song begins, straight on is wherever the player points
      if (every('aim', 33)) this.tell({ t: 'aim' });
      const down = -(turn[0] * up[2] - turn[2] * up[0]) / Math.max(.35, Math.sqrt(1 - up[1] * up[1])), any = Math.max(down, 0); if (any > this.top) this.top = any;
      if (this.top > 4 && any < this.top * .72 && now - this.at > 110) { this.at = now; this.tell({ t: 'hit', v: clamp(this.top / 12, .4, 1) }); buzz(18); flash(opt.color ?? '#fff', 140); this.top = 0; } if (any < 1) this.top = 0;
    },
    down(e) { if (sensing) send({ t: 'hit', v: .8, kick: 1 }); else send({ t: 'hit', v: .8, a: [(e.clientX / innerWidth - .5) * 110, (.5 - e.clientY / innerHeight) * 80] }); flash(opt.color ?? '#fff', 140); },
  },
  // Lean the phone left and right, or slide a finger
  lean: {
    begin(old, was) { $('bar').hidden = false; if (was !== 'lean') { this.x = .5; this.drag = null; this.zero = null; } },
    feel() { const a = Math.asin(clamp(-up[0], -1, 1)) * deg; if (this.zero == null) this.zero = clamp(a, -12, 12); if (this.drag == null) this.tell(clamp(.5 + (a - this.zero) / 56, 0, 1)); },
    tell(x, now) { this.x = x; $('bar').firstChild.style.left = x * 100 + '%'; if (now || every('x', 30)) send({ t: 'x', x: +x.toFixed(3) }); },
    down(e) { this.move0 = e.clientX; send({ t: 'tap' }); }, move(e) { if (this.move0 != null && (this.drag != null || Math.abs(e.clientX - this.move0) > 12)) { this.drag = true; this.tell(clamp((e.clientX - 40) / (innerWidth - 80), 0, 1)); } }, up() { this.move0 = null; if (sensing) this.drag = null; }, end() { $('bar').hidden = true; },
  },
  // How much it is being shaken, and how it is held
  shake: { feel() { if (every('e', 60)) { send({ t: 'e', e: +shove.toFixed(1), u: up.map(v => +v.toFixed(2)), w: +size(turn).toFixed(1) }); } }, down() { if (!sensing) send({ t: 'e', e: 22, u: up, w: 6 }); } },
  // Two thumbs. Left: walk, wherever the thumb lands. Right: hold to charge, pull to aim, let go to strike. Swinging the phone sets off the big one when the bar is full. opt: { ult }
  pad: {
    begin(old, was) { if (was !== 'pad') { this.l = this.r = null; $('pad').hidden = false; $('play').classList.add('pad'); this.rest(); addEventListener('resize', this.fit = () => this.rest()); this.again = setInterval(() => this.tell(), 50); } if (opt.ult && !old.ult) this.calm = clock() + 500; },
    end() { $('pad').hidden = true; $('play').classList.remove('pad'); removeEventListener('resize', this.fit); clearTimeout(this.full); clearInterval(this.again); },
    rest() { const y = innerHeight - Math.min(190, innerHeight * .34); if (!this.l) this.put('walk', innerWidth * .25, y); if (!this.r) this.put('fire', innerWidth * .75, y); },
    put(which, x, y, dx = 0, dy = 0) { const e = $(which); e.style.left = x + 'px'; e.style.top = y + 'px'; e.firstChild.style.transform = `translate(${dx}px, ${dy}px)`; e.classList.toggle('on', !!(which === 'walk' ? this.l : this.r)); if (!this.r) $('fire').classList.remove('full'); },
    pull(t, e) { let x = e.clientX - t.x, y = e.clientY - t.y; const n = size([x, y]), m = 58; if (n > m) { if (t === this.l) { t.x += x * (1 - m / n); t.y += y * (1 - m / n); } x *= m / n; y *= m / n; } t.dx = x / m; t.dy = y / m; this.put(t === this.l ? 'walk' : 'fire', t.x, t.y, x, y); },
    down(e) { const left = e.clientX < innerWidth / 2, t = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, at: clock() }; if (left ? this.l : this.r) return; if (left) this.l = t; else { this.r = t; send({ t: 'aim', x: 0, y: 0 }); clearTimeout(this.full); this.full = setTimeout(() => { if (this.r === t) { $('fire').classList.add('full'); buzz(25); synth.play('tick', .5); } }, 700); } this.pull(t, e); },
    move(e) { const t = [this.l, this.r].find(t => t?.id === e.pointerId); if (!t) return; this.pull(t, e); this.tell(); },
    tell() { const t = this.r; if (this.l && every('walk', 30)) this.walk(); if (t && every('aim2', 30)) send({ t: 'aim', x: +t.dx.toFixed(2), y: +t.dy.toFixed(2) }); }, // also while the thumbs rest: the last place counts
    walk() { const t = this.l, dead = t && size([t.dx, t.dy]) < .14; send({ t: 'm', x: t && !dead ? +t.dx.toFixed(2) : 0, y: t && !dead ? +t.dy.toFixed(2) : 0 }); },
    up(e) { if (this.l?.id === e.pointerId) { this.l = null; this.walk(); } else if (this.r?.id === e.pointerId) { const t = this.r; this.r = null; clearTimeout(this.full); if (e.type === 'pointercancel') send({ t: 'drop' }); else { send({ t: 'go', x: +t.dx.toFixed(2), y: +t.dy.toFixed(2), c: +((clock() - t.at) / 1000).toFixed(3) }); buzz(20); } } this.rest(); },
    feel(dt, now, push) { if (opt.ult && now > (this.calm ?? 0) && (push > 24 || size(turn) > 12)) { this.calm = now + 1500; send({ t: 'ult' }); } },
  },
  // Throwing: one strong swing
  toss: { begin() { this.free = clock() + 350; clearInterval(this.tick); let n = 0; const go = () => { if (mode !== 'toss' || !opt.live) return clearInterval(this.tick); synth.play('tick', .9); buzz(15); }; this.tick = setInterval(go, 300); }, feel(dt, now, push) { if (opt.live && now > this.free && (push > 15 || size(turn) > 9)) { this.free = now + 900; send({ t: 'toss' }); synth.play('whoosh'); } }, down() { if (opt.live && clock() > this.free) { this.free = clock() + 900; send({ t: 'toss' }); synth.play('whoosh'); } }, end() { clearInterval(this.tick); } },
};

// ---- what the big screen says ----
function hear(m) {
  if (m.t === 'show') {
    const old = opt, was = mode; if (was !== (m.mode ?? '')) modes[was]?.end?.(); mode = m.mode ?? ''; opt = m.opt ?? {};
    $('play').style.setProperty('--c', m.color ?? '#ffb347'); $('me').textContent = m.name ?? ''; $('art').textContent = m.art ?? ''; $('big').textContent = m.big ?? ''; $('hint').textContent = m.hint ?? '';
    const box = $('more'); box.replaceChildren(...(m.buttons ?? []).map(b => { if (b.label) { const d = document.createElement('div'); d.className = 'label'; d.textContent = b.label; return d; } const e = document.createElement('button'); e.textContent = b.say; e.className = (b.main ? 'main ' : '') + (b.on ? 'on' : ''); e.dataset.do = b.do; e.onclick = () => { synth.play('pop', .5); if (b.do === 'center') return center(); send({ t: 'b', do: b.do }); }; return e; })); box.style.setProperty('--n', m.across ?? 1);
    modes[mode]?.begin?.(was === mode ? old : {}, was); if (!sensing && mode) setTimeout(helper, 0);
  }
  if (m.t === 'fx') { if (m.sound) synth.play(m.sound, m.volume ?? 1); if (m.buzz) buzz(m.buzz); if (m.flash) flash(m.flash, m.ms); if (m.big) $('big').textContent = m.big; if (m.hint != null) $('hint').textContent = m.hint; }
}
const helper = () => { if (sensing) return; const s = { gun: 'No motion sensor: hold a finger low on the glass, slide up to aim, let go to fire', strum: 'No motion sensor: tap to play', drum: 'No motion sensor: the glass is your kit, tap left, middle or right', lean: 'Slide your finger left and right', shake: 'No motion sensor: tap quickly', toss: 'Tap to throw', pad: $('hint').textContent }[mode]; if (s) $('hint').textContent = s; };
$('play').addEventListener('touchstart', e => { if (!e.target.closest('button')) e.preventDefault(); }, { passive: false });
$('play').onpointerdown = e => { if (!e.target.closest('button')) modes[mode]?.down?.(e); }; $('play').onpointermove = e => modes[mode]?.move?.(e); $('play').onpointerup = $('play').onpointercancel = e => modes[mode]?.up?.(e);
setInterval(() => { if (!sensing && modes[mode]?.feel && (mode === 'gun' || mode === 'shake')) modes[mode].feel(.05, clock(), shove *= .8); }, 50);

function connect() {
  const line = ws = new PhoneLine(id, secret); $('line').textContent = 'connecting…';
  line.onopen = () => { $('line').textContent = ''; send({ t: 'hi', name: $('name').value.trim().slice(0, 12) }); };
  line.onmessage = e => hear(JSON.parse(e.data)); line.onclose = () => { $('line').textContent = 'looking for the big screen…'; setTimeout(connect, 900); };
}
const whole = () => { const r = document.documentElement, f = r.requestFullscreen ?? r.webkitRequestFullscreen; if (!document.fullscreenElement && !document.webkitFullscreenElement) try { f?.call(r, { navigationUI: 'hide' })?.then?.(() => screen.orientation?.lock?.('portrait'))?.catch?.(() => {}); } catch { } }, awake = () => navigator.wakeLock?.request('screen').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('play').hidden) { awake(); synth.wake(); } }); addEventListener('pointerup', () => synth.wake());
document.querySelector('form').onsubmit = async e => {
  e.preventDefault(); $('name').blur(); memory.set('duelName', $('name').value.trim()); const asked = window.DeviceMotionEvent?.requestPermission?.(); synth.wake(); whole(); awake(); // iPhones ask first, and only right after a touch
  $('start').hidden = true; $('play').hidden = false; $('big').textContent = 'Joining…'; await asked?.catch(() => {}); addEventListener('devicemotion', motion); connect();
};
window.pad = { aim, get sensing() { return sensing; }, get mode() { return mode; }, get opt() { return opt; }, get up() { return up; }, tip, get line() { return ws; } }; // for tests
