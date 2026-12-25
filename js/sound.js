// All that is heard. Browsers keep a page silent until somebody clicks or presses a key; wake() is called then.
const Names = ['block', 'count', 'curse', 'fight', 'fireball', 'fizzle', 'hit', 'ice', 'lightning', 'perfect', 'victory', 'whoosh'];
export class Sound {
  constructor(base) {
    this.base = base; this.clips = {}; this.awake = false; const Any = window.AudioContext || window.webkitAudioContext; if (!Any) return; const c = this.c = new Any(); this.out = c.createGain(); const soft = c.createDynamicsCompressor(); soft.threshold.value = -10; soft.ratio.value = 6; soft.attack.value = .004; soft.release.value = .18; this.out.connect(soft); soft.connect(c.destination);
    c.onstatechange = () => { this.awake = c.state === 'running'; }; this.awake = c.state === 'running'; for (const n of Names) this.get(n);
  }
  get(name) { return this.clips[name] ??= fetch(this.base + name + '.mp3').then(r => { if (!r.ok) throw new Error(name + '.mp3: ' + r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => this.c.decodeAudioData(b, ok, no))).then(b => (this.clips[name] = b)).catch(e => { console.warn('sound', e.message); this.clips[name] = null; }); }
  set(volume) { if (this.c) this.out.gain.setTargetAtTime(volume, this.c.currentTime, .03); }
  /** From a click or a key: from now on there is sound. */
  wake() { const c = this.c; if (!c) return; if (c.state !== 'running') c.resume(); if (!this.started) { this.started = true; this.loop('music', .55, 2.5); this.loop('wind', .5, 2); } }
  play(name, volume = 1, pitch = 1) { const b = this.clips[name], c = this.c; if (!c || c.state !== 'running' || !(b instanceof AudioBuffer)) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = pitch; g.gain.value = volume; s.connect(g); g.connect(this.out); s.start(); }
  /** Plays on and on; each turn fades into the next, since mp3 files begin and end with a short silence. */
  async loop(name, volume, fade) {
    const b = await this.get(name), c = this.c; if (!b) return; const turn = at => { const s = c.createBufferSource(), g = c.createGain(), end = at + b.duration; s.buffer = b; s.connect(g); g.connect(this.out); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(volume, at + fade); g.gain.setValueAtTime(volume, end - fade); g.gain.linearRampToValueAtTime(0, end); s.start(at); s.stop(end); s.onended = () => { s.disconnect(); g.disconnect(); }; setTimeout(() => turn(Math.max(end - fade, c.currentTime + .05)), Math.max(0, (end - fade - 5 - c.currentTime) * 1000)); }; turn(c.currentTime + .1);
  }
}
