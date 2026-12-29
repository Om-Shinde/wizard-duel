// The wand answers by itself. The big screen decides everything, but its answer needs a round trip, which over mobile data is a third of a second or more.
// So the wand reads its own drawing, with the same reader as the big screen, and shows, buzzes and sounds at once what is certain to come of it.
// Whatever it cannot be sure of (a perfect block, a late one, mana that is only just there) still waits for the big screen, whose word always counts.
import { read } from './reader.js';
import { rules, meant, soonest } from './rules.js';
const clock = () => performance.now() / 1000, Patience = 2.5;
let path = null, x, y, roll, low, high; // the drawing, added up from the same numbers that the big screen gets
let costs = null; const need = k => costs?.[rules.spells.indexOf(k)] ?? k.mana / rules.maxMana; // what each spell costs just now, as the big screen last said
let fighting = false, news = -9, locked = 0, casts = [], shields = new Map();
const owed = () => { casts = casts.filter(c => clock() - c.at < Patience); return casts.reduce((a, c) => a + c.mana, 0); }; // mana that the big screen does not know yet to be spent

/** page: the wand page's own state and what it can do, see build.mjs. */
export function quick(page) {
  const show = (m, word) => { page.say(word, '', m.color); page.react({ hint: '', id: 0, ...m }); navigator.vibrate?.(m.buzz); sound(m.fx); };
  const done = () => {
    const drawn = path, turned = high - low; path = null; const learning = page.page.page === 'learn', now = clock();
    if (!(learning || (page.page.page === 'duel' && fighting && now - news < 1)) || now < locked) return; // the big screen sends news all the time, except when the duel is paused
    const r = read(drawn, turned), foes = page.coming.filter(s => !shields.has(s.id)).sort((a, b) => a.at - b.at), kindly = s => (s.window / rules.perfectWindow || 1) * (s.easy ?? 1);
    const curse = foes.find(s => s.shape === 'vee'); if (curse) { if (learning) { if (r.gesture === 'circle' || r.turned) r.meant = 'twist'; } else r.meant = meant(r, 'vee', curse.at - now, kindly(curse)); }
    const gesture = r.meant ?? r.gesture, kind = rules.spells.find(k => k.shape === gesture);
    if (!gesture) { if (r.closest) locked = now + rules.fizzleLock + .1; return; }
    if (kind) {
      if (learning ? page.page.block || page.page.shape !== kind.shape : page.look.mana < need(kind) + .01) return;
      casts.push({ shape: kind.shape, at: now, mana: learning ? 0 : need(kind) }); page.look.mana = Math.max(0, page.look.mana - (learning ? 0 : need(kind)));
      return show({ fx: 'Launch', shape: kind.shape, color: kind.color, buzz: [30] }, kind.name + '!');
    }
    const s = foes.find(s => rules.spells.find(k => k.shape === s.shape)?.counters.includes(gesture));
    if (!s || s.at - now < .05) return;
    const over = s.at - now - soonest(r, kindly(s)); if (over > -.03) { if (over > .03 && !learning) locked = now + rules.earlyLock; return; } // too early, or nearly so: the big screen says it
    shields.set(s.id, now); show({ fx: 'Block', id: s.id, shape: s.shape, color: '#FFFFFF', buzz: [40] }, 'Blocked');
  };
  return {
    /** What the wand tells the big screen. */
    sent(m) {
      if (m.t === 'down') { path = [[0, 0]]; x = y = roll = low = high = 0; }
      else if (m.t === 'm' && path) { x += m.d[0]; y += m.d[1]; roll += m.d[2]; low = Math.min(low, roll); high = Math.max(high, roll); path.push([x, y]); }
      else if (m.t === 'up' && path) done();
    },
    /** What the big screen says. Gives back what is still new to the player, or null. */
    heard(m) {
      if (m.t === 'hud') { news = clock(); costs = Array.isArray(m.cost) ? m.cost : null; return { ...m, mana: Math.max(0, m.mana - owed()) }; }
      if (m.t === 'you') { casts = []; shields.clear(); }
      if (m.t === 'coming') { fighting = true; sound('coming'); if (Number.isFinite(m.when)) return { ...m, time: Math.max(.05, m.when - clock()) }; } // when: the moment it arrives, by this phone's clock
      if (m.t !== 'say') return m;
      if (m.fx === 'Fight') fighting = true; if (['Countdown', 'RoundOver', 'MatchOver', 'Lost'].includes(m.fx)) { fighting = false; casts = []; }
      if (m.fx === 'Launch') { const i = casts.findIndex(c => c.shape === m.shape); if (i >= 0) { casts.splice(i, 1); return null; } }
      if (['Charging', 'NoMana', 'Fizzle'].includes(m.fx)) casts.shift(); // not what the wand had thought
      if (shields.has(m.id)) { shields.delete(m.id); if (m.fx === 'Block') return null; }
      sound(m.fx); return m;
    },
  };
}

// ---------- the wand's voice: short and soft, since the big screen makes the real noise. On an iPhone, which cannot buzz for a web page, it is all there is to feel
let out, air; const Any = window.AudioContext ?? window.webkitAudioContext;
const wake = () => { if (!Any) return; if (!out) { const c = new Any(); out = c.createGain(); out.gain.value = .5; out.connect(c.destination); air = c.createBuffer(1, c.sampleRate * .5, c.sampleRate); const d = air.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (out.context.state !== 'running') out.context.resume().catch(() => {}); };
for (const e of ['click', 'pointerup', 'touchend']) addEventListener(e, wake, { capture: true, passive: true });
/** One note that slides from one pitch to another and dies away. */
export function note(to, at, from, till, long, loud, form = 'sine') { const c = to.context, o = c.createOscillator(), g = c.createGain(); o.type = form; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(till, at + long); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + .008); g.gain.exponentialRampToValueAtTime(.0005, at + long); o.connect(g); g.connect(to); o.start(at); o.stop(at + long + .02); }
/** A breath of wind through a narrow gap that moves from one pitch to another. */
export function breath(to, at, from, till, long, loud, air) { const c = to.context, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = air; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(till, at + long); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + long * .2); g.gain.exponentialRampToValueAtTime(.0005, at + long); s.connect(f); f.connect(g); g.connect(to); s.start(at); s.stop(at + long + .02); }
export const voices = {
  Launch: (o, t, a) => { breath(o, t, 500, 3800, .28, .5, a); note(o, t, 520, 1560, .2, .22); note(o, t + .05, 1560, 2340, .22, .1); },
  Block: (o, t) => { note(o, t, 880, 860, .3, .3, 'triangle'); note(o, t, 1320, 1300, .22, .14); },
  Perfect: (o, t) => [784, 1175, 1568, 2349].forEach((f, i) => note(o, t + i * .055, f, f, .42, .22)),
  coming: (o, t) => { note(o, t, 300, 420, .1, .3, 'triangle'); note(o, t + .11, 420, 560, .1, .26, 'triangle'); },
  Hit: (o, t, a) => { note(o, t, 190, 60, .3, .8, 'triangle'); breath(o, t, 900, 160, .22, .8, a); },
  Late: (o, t, a) => voices.Hit(o, t, a), Wrong: (o, t) => { note(o, t, 240, 150, .22, .4, 'triangle'); },
  Fizzle: (o, t, a) => breath(o, t, 1400, 300, .25, .45, a), NoMana: (o, t) => { note(o, t, 330, 220, .2, .3, 'triangle'); },
  Ready: (o, t) => { note(o, t, 660, 660, .25, .22); note(o, t + .09, 990, 990, .35, .2); }, Fight: (o, t) => { note(o, t, 392, 392, .4, .26, 'triangle'); note(o, t, 784, 784, .5, .2); },
  RoundOver: (o, t) => [523, 659, 784, 1047].forEach((f, i) => note(o, t + i * .09, f, f, .5, .22)), MatchOver: (o, t) => voices.RoundOver(o, t), Learned: (o, t) => voices.RoundOver(o, t), Lost: (o, t) => { note(o, t, 392, 370, .4, .24, 'triangle'); note(o, t + .22, 294, 262, .6, .24, 'triangle'); },
};
function sound(name) { if (out?.context.state === 'running') voices[name]?.(out, out.context.currentTime, air); }
