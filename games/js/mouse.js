// A player without a phone, for trying things out alone: the mouse on the big screen does what a phone would do. To the games it is a player like any other.
const now = () => performance.now(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const Help = {
  drum: 'Point at a drum and click. Right click or space is the foot drum', strum: 'Left click strums down, right click up. Space works too', lean: 'Move left and right. Click to tap',
  gun: 'Holster: mouse to the bottom. At the bell go to the middle of the screen, stop, click. Higher when you must aim high', shake: 'Shake the mouse to shake the phone. In Nitro: up, down, left, right or the middle, and hold the right button for face down', toss: 'Click to throw', pad: 'W A S D to move, hold the mouse button to charge, let go to strike. Space or right click: the big blast',
};

export class Mouse {
  constructor(app, canvas, heard) {
    this.app = app; this.heard = heard; this.at = [.5, .5]; this.mode = ''; this.opt = {}; this.speed = 0; this.right = false;
    this.box = document.createElement('div'); this.box.id = 'mouse'; this.box.hidden = true; document.body.append(this.box);
    canvas.addEventListener('pointermove', e => this.move(e)); canvas.addEventListener('contextmenu', e => { if (this.p) e.preventDefault(); });
    canvas.addEventListener('pointerdown', e => { this.move(e); if (e.button === 2) this.right = true; if (canvas.style.cursor !== 'pointer') this.press(e.button === 2); }); addEventListener('pointerup', e => { if (e.button === 2) this.right = false; else this.release(); });
    this.keys = new Set(); const arrows = { ArrowUp: 'KeyW', ArrowLeft: 'KeyA', ArrowDown: 'KeyS', ArrowRight: 'KeyD' }, key = (e, on) => { const k = arrows[e.code] ?? e.code; if (!/^Key[WASD]$/.test(k) || this.mode !== 'pad') return; on ? this.keys.add(k) : this.keys.delete(k); this.walk(); }; addEventListener('keydown', e => key(e, true)); addEventListener('keyup', e => key(e, false)); addEventListener('blur', () => { this.keys.clear(); if (this.mode === 'pad') this.walk(); });
    addEventListener('keydown', e => { if (e.key === ' ' && this.p && !e.repeat && e.target.tagName !== 'BUTTON') { e.preventDefault(); this.press(this.mode === 'drum' || this.mode === 'pad'); } });
  }
  /** What stands in for the connection to a phone. */
  get link() { return { mouse: true, direct: true, least: 0, silence: 0, when: s => now() / 1000 + s, close() { }, send: m => this.show(m) }; }
  send(m) { if (this.p) this.heard(this.p, m, 0); }
  show(m) {
    if (m.t !== 'show') return; const old = this.opt, was = this.mode; this.mode = m.mode ?? ''; this.opt = m.opt ?? {}; if (this.mode && this.mode !== was) this.help = now() + 9000;
    if (this.mode === 'gun' && this.opt.phase !== old.phase) { this.lift = 0; this.shots = 0; this.free = 0; this.said = false; this.low = 0; }
    const list = (m.buttons ?? []).filter(b => b.do !== 'center'); this.box.hidden = !list.length || !this.app.game; const say = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; e.className = cls ?? ''; return e; };
    this.box.replaceChildren(say('b', (m.art ?? '') + ' ' + (m.big ?? '')), say('p', m.hint ?? ''), ...list.map(b => { if (b.label) return say('i', b.label); const e = say('button', b.say, (b.main ? 'main ' : '') + (b.on ? 'on' : '')); e.dataset.do = b.do; e.onclick = () => { e.blur(); this.app.synth.wake(); this.app.synth.play('pop', .5); this.send({ t: 'b', do: b.do }); }; return e; }));
  }
  move(e) { const t = now(), x = e.clientX / innerWidth, y = e.clientY / innerHeight, dt = Math.max(4, t - (this.last ?? 0)) / 1000, far = Math.hypot((x - this.at[0]) * innerWidth / innerHeight, y - this.at[1]); this.speed += (Math.min(6, far / dt) - this.speed) * Math.min(1, dt * 14); this.last = t; this.at = [x, y]; }
  /** Straight in the middle of the screen is level, the bottom is the holster. */
  get angle() { return clamp((.5 - this.at[1]) * 180, -80, 80); }
  get aim() { const a = this.app.game?.point?.(this.p, this.at[0], this.at[1]); return (a ?? [(this.at[0] - .5) * 110, (.5 - this.at[1]) * 80]).map(v => Math.round(v * 10) / 10); }
  walk() { const k = c => this.keys.has('Key' + c) ? 1 : 0; this.send({ t: 'm', x: k('D') - k('A'), y: k('S') - k('W') }); }
  get pull() { const d = this.app.game?.pull?.(this.p, this.at[0], this.at[1]) ?? [0, 0]; return { x: d[0], y: d[1] }; }
  release() { if (!this.p || !this.charging) return; const c = (now() - this.charging) / 1000; this.charging = 0; if (this.mode === 'pad') this.send({ t: 'go', ...this.pull, c }); }
  press(second) {
    if (this.p && this.mode === 'pad') { if (second) return this.send({ t: 'ult' }); this.charging = now(); return this.send({ t: 'aim', ...this.pull }); }
    if (!this.p) return; const o = this.opt;
    if (this.mode === 'drum') this.send(second ? { t: 'hit', v: .8, kick: 1 } : { t: 'hit', v: .8, a: this.aim }); if (this.mode === 'strum') this.send({ t: 'hit', d: second ? 1 : -1, v: .8 }); if (this.mode === 'lean') this.send({ t: 'tap' }); if (this.mode === 'toss' && o.live) this.send({ t: 'toss' });
    if (this.mode === 'gun' && o.phase === 'wait' && !second) { const t = now(), a = this.angle, boot = a < -34; if (t < this.free || this.shots >= 6) return this.app.synth.play('click', .7); this.shots++; this.free = t + (boot ? 1000 : 480); this.send({ t: 'fire', r: Math.round(t - o.at), d: this.lift ? Math.round(this.lift - o.at) : null, a: +a.toFixed(1), s: +(this.speed * 3).toFixed(2), boot }); }
  }
  tick(dt) {
    if (!this.p) return; if (now() - (this.last ?? 0) > 40) this.speed *= Math.exp(-dt * 12); const o = this.opt;
    if (this.mode === 'drum') this.send({ t: 'aim', a: this.aim }); if (this.mode === 'pad' && this.charging) this.send({ t: 'aim', ...this.pull });
    if (this.mode === 'lean') { const x = this.app.game?.point?.(this.p, ...this.at)?.[0] ?? this.at[0]; this.send({ t: 'x', x: clamp(x, 0, 1) }); }
    if (this.mode === 'shake') { const s = innerWidth / innerHeight, x = clamp((this.at[0] - .5) * s / .3, -1, 1), y = clamp((.5 - this.at[1]) / .3, -1, 1), n = Math.max(1, Math.hypot(x, y)), z = Math.sqrt(Math.max(0, 1 - (x * x + y * y) / n / n)); this.send({ t: 'e', e: +(this.speed * 7).toFixed(1), u: [-x / n, y / n, this.right ? -z : z], w: +(this.speed * 2).toFixed(1) }); }
    if (this.mode === 'gun') { const a = this.angle; this.send({ t: 'el', v: Math.round(a) });
      if (o.phase === 'holster') { this.low = a < -48 ? this.low + dt : 0; const ok = this.low > .45; if (ok !== this.said) { this.said = ok; this.send({ t: 'hol', ok }); } }
      if (o.phase === 'wait' && !this.lift && a > -34) { this.lift = now(); this.send({ t: 'lift', r: Math.round(this.lift - o.at) }); } }
  }
  draw(g, W, H) { if (this.p && this.app.game && this.mode && this.help > now()) { g.box(W / 2 - 430, H - 58, 860, 46, 23, '#000b'); g.word('🖱 ' + Help[this.mode], W / 2, H - 34, { size: 22, weight: 600, max: 820 }); } }
}
