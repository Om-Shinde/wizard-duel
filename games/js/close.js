// What a player sees while playing: the own instrument, big, with the notes on the instrument itself. Drums: discs drop onto the drum they belong to.
// Guitar: the strokes slide down the neck to the hand. Keys: bars drop onto the keys. Lengths are in metres, times in seconds.
export const Drop = 1.45, Slide = 2.1; // how long a note can be seen coming
export const Size = { floor: .26, snare: .22, tom: .19, hat: .21, crash: .3, ride: .3 }, Wide = 1.178;
/** Where a drum stands in front of its drummer. */
export const spot = d => { const a = d.yaw * Math.PI / 180 * 1.15, r = d.high ? .86 : .74; return [-Math.sin(a) * r, d.high ? 1.17 : .84, .12 + Math.cos(a) * r]; };
export const keyAt = x => -(x - .5) * Wide;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => a.map(v => v * k), unit = a => mul(a, 1 / Math.hypot(...a)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Eye, target, how tall the picture is (tangent) and how much of the own body must not stand in the way. at() is the player's own place in the circle. */
export function eyeOf(c, at, ratio) {
  if (c.what === 'guitar') return { eye: at(0, 1.95, -1.1), to: at(0, 1.15, 1.6), tall: .55, hide: 1.25 };
  if (c.what === 'keys') return { eye: at(0, 1.95, -.72), to: at(0, 1.16, .66), tall: Math.max(.5, .52 / ratio), hide: .3 };
  return { eye: at(0, 1.95, -.95), to: at(0, 1.1, .72), tall: Math.max(.52, [.5, .6, .68][c.level] / ratio), hide: .3 };
}
const coming = (c, now, ahead) => { const out = []; for (let i = Math.max(0, c.next - 3); i < c.notes.length && c.notes[i].t < now + ahead; i++) { const n = c.notes[i]; if (!n.got && !n.gone) out.push(n); } return out; };

/** Draws everything that only this player sees. Leaves in v.place where a note is played, and in v.tags the words that belong to places. */
export function close(S, v, at, dir, now, dt, t) {
  const c = v.c, col = c.p.color; v.tags = []; if (c.what === 'guitar') return guitar(S, v, now, dt, t);
  v.f.hands.forEach((h, i) => { const s = i ? 1 : -1, m = add(mul(h, .55), at(s * .46, .92, -.02), .45); S.bone(h, m, .034, v.f.skin); S.bone(m, at(s * .72, .5, -.8), .048, col); S.put('ball', h, dir(.062, 0, 0), dir(0, .05, 0), dir(0, 0, .066), v.f.skin); }); // the own arms come from below
  if (c.what === 'keys') { const y0 = .935, up = 1.05, r = [.13, .1, .075][c.level] * Wide; v.place = n => at(keyAt(n.x ?? c.x), y0 + .05, .55);
    for (const n of coming(c, now, Slide)) { const k = Math.max(0, (n.t - now) / Slide), h = Math.max(.05, Math.min(.3, n.long / Slide * up * .8)); S.put('box', at(keyAt(n.x), y0 + k * up + h / 2, .57), dir(.082, 0, 0), dir(0, h, 0), dir(0, 0, .05), col, .55); S.put('box', at(keyAt(n.x), y0 + k * up + .008, .565), dir(.1, 0, 0), dir(0, .016, 0), dir(0, 0, .06), '#ffffff', .9); }
    S.put('box', at(keyAt(c.x), y0, .55), dir(r * 2, 0, 0), dir(0, .018, 0), dir(0, 0, .25), col, .5 + c.arm); for (const s of [-1, 1]) S.put('box', at(keyAt(c.x) + s * r, y0 + .06, .55), dir(.012, 0, 0), dir(0, .14, 0), dir(0, 0, .05), '#ffffff', .9); return; }
  const at0 = Object.fromEntries(c.kit.map(d => [d.drum, spot(d)])); v.place = n => at(...(at0[n.drum] ?? [0, .5, .35])); const first = {};
  for (const n of coming(c, now, Drop)) { const k = Math.max(0, (n.t - now) / Drop);
    if (n.drum === 'kick') { S.put('box', at(0, .62 + k * 1.1, .34), dir(1.5, 0, 0), dir(0, .016, 0), dir(0, 0, .03), '#ffffff', 1); continue; }
    const d = c.kit.find(d => d.drum === n.drum); if (!d) continue; const [x, y, z] = at0[d.drum], r = Size[d.drum]; if (k > .01) { S.put('tube', at(x, y + .035 + k * 1.15, z), dir(r * .72, 0, 0), dir(0, .03, 0), dir(0, 0, r * .72), d.color, .9); }
    if (!first[d.drum]) { first[d.drum] = true; const g = 1 - (n.t - now) / .55; if (g > 0) { const q = r * .95 * Math.min(1, g), a = d.metal ? .16 : 0; S.put('tube', at(x, y + .022, z), dir(q, 0, 0), dir(0, .008 * Math.cos(a), -.008 * Math.sin(a)), dir(0, q * Math.sin(a), q * Math.cos(a)), d.color, .5 + g * .5); } } } // the drum fills with colour: full is the moment to hit
  if (c.level === 2) S.put('box', at(0, .6, .34), dir(1.5, 0, 0), dir(0, .008, 0), dir(0, 0, .02), '#8d86a8', .3 + (c.struck.kick ?? 0));
}

function guitar(S, v, now, dt, t) {
  const c = v.c, col = c.p.color, { X, Y, Z } = v.axes, th = Math.max(.5, Math.min(1.12, Math.atan(1.05 / v.ratio))), D = Math.max((Math.cos(th) * 1.03 + .26) / (v.tall * v.ratio), (Math.sin(th) * 1.03 + .32) / v.tall);
  const n = unit(add(add(mul(X, Math.cos(th)), Y, Math.sin(th)), Z, -.22)), s = unit(cross(Z, n)), f = unit(cross(n, s)), o = add(add(add(v.eye, Z, -D), n, -.5), Y, -.02 * D), P = (k, side = 0, out = 0) => add(add(add(o, n, k), s, side), f, out), box = (k, side, out, a, b, d, color, glow) => S.put('box', P(k, side, out), mul(n, a), mul(s, b), mul(f, d), color, glow), ball = (p, r, color, glow) => S.put('ball', p, mul(n, r[0]), mul(s, r[1]), mul(f, r[2]), color, glow);
  // the body in two rounds, a pale top on it, the hole, the bridge
  for (const [k, a, b, color, out] of [[-.24, .36, .35, '#7d1f14', -.05], [.09, .27, .265, '#7d1f14', -.05], [-.24, .335, .325, '#e8762c', -.015], [.09, .245, .24, '#e8762c', -.015]]) ball(P(k, 0, out), [a, b, .06], color);
  S.put('disc', P(0, 0, .046), mul(s, .118), mul(f, .006), mul(n, .118), '#f6d9a0'); S.put('disc', P(0, 0, .049), mul(s, .1), mul(f, .006), mul(n, .1), '#170a08'); box(-.3, 0, .055, .05, .27, .03, '#3a1d10'); box(-.3, 0, .072, .012, .24, .012, '#f4ead8');
  // the neck: board, frets, dots, head and pegs
  const nut = 1.32, W = .23; box(.73, 0, .03, nut - .13, W * .8, .05, '#7a4a26'); box(.73, 0, .062, nut - .13, W, .016, '#2a1610'); for (let i = 0; i < 13; i++) { const k = -.3 + (nut + .3) * 2 ** (-i / 12); if (k > .15) box(k, 0, .072, i ? .007 : .016, W, .008, i ? '#cfd3dc' : '#f4ead8'); if ([3, 5, 7, 9].includes(i)) S.put('tube', P(k + .035, 0, .0705), mul(s, .014), mul(f, .002), mul(n, .014), '#f4ead8'); }
  box(nut + .14, 0, .04, .28, .27, .04, '#7d1f14'); for (const i of [0, 1, 2]) for (const q of [-1, 1]) { S.rod(P(nut + .06 + i * .08, q * .12, .04), P(nut + .06 + i * .08, q * .185, .04), .009, '#cfd3dc'); ball(P(nut + .06 + i * .08, q * .2, .04), [.022, .03, .018], '#f4ead8'); }
  const line = i => (2.5 - i) * W / 6.4, ring = c.ring = c.arm > .9 ? 1 : Math.max(0, (c.ring ?? 0) - dt * 1.4); for (let i = 0; i < 6; i++) { const w = .0042 - i * .0004, sh = ring * Math.sin(t * (95 + i * 13) + i) * .007; S.rod(P(-.3, line(i), .08), P(.5, line(i) + sh, .083), w, i < 3 ? '#e0b46a' : '#eef2fa', .25 + ring * .7); S.rod(P(.5, line(i) + sh, .083), P(nut + .05, line(i), .08), w, i < 3 ? '#e0b46a' : '#eef2fa', .25 + ring * .7); }
  // where to strum, and the strokes that slide there. Each is an arrow across the strings that points the way the hand should go
  for (const q of [-1, 1]) box(q * .036, 0, .088, .009, W + .06, .008, '#ffffff', .7 + c.arm * 1.4); v.place = () => P(0, 0, .1); v.edge = P(nut, 0, .1);
  for (const m of coming(c, now, Slide)) { const k = Math.max(-.02, (m.t - now) / Slide * nut), way = m.up ? 1 : -1, color = m.up ? '#fff3c4' : col, h = W / 2 + .02, tip = P(k, way * (h + .035), .135); S.rod(P(k, -way * h, .135), tip, .017, color, .9, .011); for (const q of [-1, 1]) S.rod(tip, P(k + q * .05, way * (h - .04), .135), .014, color, .9, .011); if (m.name) v.tags.push({ text: m.name, p: P(k, .21, .1), size: 34 }); }
  // the strumming hand goes through the strings with every stroke, and then gets ready for the next one
  const next = c.notes[c.next], ready = next?.up ? -.17 : .17, goal = c.arm > .12 && c.dir !== undefined ? (c.dir === 1 ? .18 : -.18) : ready; c.hand = (c.hand ?? .17) + (goal - (c.hand ?? .17)) * Math.min(1, dt * (c.arm > .12 ? 34 : 11));
  const h = c.hand, skin = '#f0b48c', w = P(-.1, h + .09, .19); S.rod(P(0, h, .09), P(-.03, h + .035, .13), .03, '#ffffff', .5, .008); ball(P(-.075, h + .05, .165), [.062, .07, .042], skin); for (const [a, b] of [[0, 0], [-.045, -.012], [-.085, -.005]]) S.bone(P(-.06 + a * .5, h + .05, .18), P(-.025 + a, h + .012 + b, .145), .019, skin); S.bone(w, P(-.24, h * .5 + .42, .22), .045, skin); S.bone(P(-.2, h * .55 + .34, .215), P(-.5, .95, .16), .07, col);
  // the other hand holds the chord, up at the head
  const chord = Math.max(0, Math.floor(now / S.bar)), g = nut - .2 - [0, .07, .03, .1][(chord * 7) % 4]; c.grip = (c.grip ?? g) + (g - (c.grip ?? g)) * Math.min(1, dt * 12); for (let i = 0; i < 4; i++) { const k = c.grip + .055 - i * .042, e = P(k, -W / 2 - .035, .075); S.bone(P(k, -W / 2 - .02, .0), e, .02, skin); S.bone(e, P(k, line(5 - (i + chord) % 3), .095), .017, skin); } ball(P(c.grip - .01, -W / 2 - .06, -.02), [.1, .06, .05], skin); S.bone(P(c.grip, -W / 2 - .08, -.03), P(c.grip + .02, -.75, -.1), .05, skin); S.bone(P(c.grip + .01, -.36, -.06), P(c.grip + .1, -2.6, -.15), .072, col);
}
