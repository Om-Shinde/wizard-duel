// The songs, and what each instrument has to do in them. Two are old tunes that belong to everybody, two were made for this game.
const Notes = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, midi = s => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + Notes[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
/** "E4 E4 F4:2 -:1": notes with their length in beats, one beat when nothing is said; - is a rest. */
const tune = s => { let at = 0; const out = []; for (const w of s.trim().split(/[\s|]+/)) { const [n, l] = w.split(':'), long = +(l ?? 1); if (n !== '-') out.push({ at, long, midi: midi(n) }); at += long; } return out; };
export const Songs = [
  { key: 'joy', name: 'Ode to Joy', by: 'Beethoven, with a beat', bpm: 100, turns: 2, chords: 'C G C G C G Am G G C G C C G C G',
    tune: `E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:.5 D4:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2 | D4 D4 E4 C4 | D4 E4:.5 F4:.5 E4 C4 | D4 E4:.5 F4:.5 E4 D4 | C4 D4 G3:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2`, fix: { 7: 'C', 15: 'C', 9: 'C', 11: 'G' } },
  { key: 'saints', name: 'When the Saints', by: 'an old New Orleans tune', bpm: 126, turns: 2, chords: 'C C C C C C G G C C7 F F C G C C',
    tune: `G4:4 | - C4 E4 F4 | G4:4 | - C4 E4 F4 | G4:2 E4:2 | C4:2 E4:2 | D4:4 | - E4 E4 D4 | C4:3 C4 | E4:2 G4 G4 | F4:4 | -:2 E4 F4 | G4:2 E4:2 | C4:2 D4:2 | C4:4 | - C4 E4 F4` },
  { key: 'camp', name: 'Campfire', by: 'made for beginners, nice and slow', bpm: 84, turns: 2, chords: 'G D Em C G D C C Em C G D Em C D D',
    tune: `B4:2 D5:2 | A4:2 F#4:2 | G4:2 B4:2 | E4:4 | B4:2 D5:2 | A4:3 B4 | C5:2 B4:2 | G4:4 | B4 B4 B4 G4 | E4:2 G4:2 | B4 B4 D5 B4 | A4:4 | G4 A4 B4 G4 | E4:2 G4:2 | A4:2 F#4:2 | A4:4` },
  { key: 'rock', name: 'Garage Rock', by: 'made for this game, loud', bpm: 132, turns: 2, power: true, chords: 'Em Em G A Em Em G D C C G G A A D D',
    tune: `E4 G4 A4 B4 | -:1 B4 A4 G4 | D4:2 G4:2 | A4:3 G4 | E4 G4 A4 B4 | -:1 D5 B4 A4 | G4:2 B4:2 | A4:4 | G4 G4 E4 G4 | C5:3 B4 | B4 B4 A4 G4 | D4:4 | E4 A4 C5 A4 | E5:2 C5:2 | D5:2 A4:2 | F#4:2 A4:2` },
  { key: 'jam', name: 'Free jam', by: 'no notes to follow, play what you like', bpm: 96, turns: 7, jam: true, chords: 'Am Am F F C C G G' },
];
const Shapes = { C: [48, 52, 55, 60, 64], G: [43, 47, 50, 55, 59, 67], Am: [45, 52, 57, 60, 64], F: [41, 48, 53, 57, 60, 65], D: [50, 57, 62, 66], Em: [40, 47, 52, 55, 59, 64], A: [45, 52, 57, 61, 64], C7: [48, 52, 58, 60, 64] };
/** The drums as they stand around the player: yaw to the right in degrees, high ones a bit up. More of them on the harder levels. */
const Pad = { hat: { metal: true, color: '#ffd23f', say: 'HAT' }, snare: { color: '#4db8ff', say: 'SNARE' }, tom: { color: '#5fe08a', say: 'TOM' }, floor: { color: '#ff6b5e', say: 'FLOOR' }, crash: { metal: true, color: '#ff9d3c', say: 'CRASH' }, ride: { metal: true, color: '#c58bff', say: 'RIDE' }, kick: { color: '#ffffff', say: 'THUMB' } };
export const Kits = [[['hat', -34], ['snare', 0], ['floor', 34]], [['hat', -44], ['snare', -21], ['tom', 2, 1], ['floor', 24], ['crash', 47, 1]], [['crash', -55, 1], ['hat', -35], ['snare', -12], ['tom', 10, 1], ['floor', 32], ['ride', 55, 1]]].map(k => k.map(([drum, yaw, high]) => ({ drum, yaw, high: !!high, ...Pad[drum] }))); export const Kick = { drum: 'kick', yaw: 0, ...Pad.kick };
export const Levels = ['Easy', 'Normal', 'Pro'];
const Strums = [[0, 2], [0, 1, 1.5, 2.5, 3], [0, .5, 1, 1.5, 2, 2.5, 3, 3.5]], Low = [[0, 1, 2, 3].map((k, i) => [k, i % 2 ? 'snare' : 'floor']), [[0, 'hat'], [1, 'snare'], [2, 'hat'], [2.5, 'hat'], [3, 'snare']], [[0, 'hat'], [0, 'kick'], [.5, 'hat'], [1, 'snare'], [1.5, 'hat'], [2, 'hat'], [2.5, 'kick'], [3, 'snare'], [3.5, 'hat']]], High = [[0, 1, 2, 3].map((k, i) => [k, i % 2 ? 'snare' : 'hat']), [[0, 'hat'], [1, 'snare'], [2, 'floor'], [2.5, 'floor'], [3, 'snare']], [[0, 'ride'], [0, 'kick'], [.5, 'ride'], [1, 'snare'], [1.5, 'ride'], [2, 'ride'], [2.5, 'kick'], [3, 'snare'], [3.5, 'ride']]], Fill = [null, [[0, 'snare'], [1, 'tom'], [2, 'tom'], [2.5, 'floor'], [3, 'floor']], [[0, 'snare'], [.5, 'snare'], [1, 'tom'], [1.5, 'tom'], [2, 'tom'], [2.5, 'floor'], [3, 'floor'], [3.5, 'floor']]];

/** The whole song in seconds from its first beat. */
export function write(song) {
  const beat = 60 / song.bpm, names = song.chords.split(' ').map((c, i) => song.fix?.[i] ?? c), one = names.length, chords = []; for (let r = 0; r < song.turns; r++) chords.push(...names);
  const melody = []; if (song.tune) for (let r = 0; r < song.turns; r++) for (const n of tune(song.tune)) melody.push({ t: (n.at + r * one * 4) * beat, long: n.long * beat, midi: n.midi });
  return { song, beat, bars: chords.length, end: chords.length * 4 * beat, chords, melody, last: Shapes[names[0]], shape: bar => { const s = Shapes[chords[Math.min(chords.length - 1, bar)]]; return song.power ? [s[0], s[0] + 7, s[0] + 12] : s; }, root: bar => { let n = Shapes[chords[bar]][0]; while (n > 43) n -= 12; return n; } };
}
/** What one player has to do: a list of { t, ... }. half: 0 or 1 when two phones share the drums. */
export function part(sheet, what, level, half) {
  const { beat, bars } = sheet, out = [];
  if (what === 'guitar') for (let b = 0; b < bars; b++) for (const k of Strums[level]) out.push({ t: (b * 4 + k) * beat, bar: b, up: k % 1 > 0, name: k === 0 || out.length === 0 ? sheet.chords[b] : '' });
  if (what === 'drums') for (let b = 0; b < bars; b++) { const fill = Fill[level] && b % 8 === 7, list = fill ? Fill[level] : (b % 8 < 4 ? Low : High)[level]; for (const [k, drum] of list) out.push({ t: (b * 4 + k) * beat, drum: k === 0 && drum !== 'kick' && b % 8 === 0 && b && level ? 'crash' : drum }); }
  if (what === 'drums' && half != null) return out.filter(n => ['hat', 'crash', 'ride'].includes(n.drum) === (half === 1)); // two sticks: one has the skins, the other the metal
  if (what === 'keys' && sheet.melody.length) { let last = -9; const all = sheet.melody.map(n => n.midi), lo = Math.min(...all), hi = Math.max(...all); for (const n of sheet.melody) { const main = level > 0 || n.t - last >= beat * 1.9; if (main) { last = n.t; out.push({ ...n, x: .1 + .8 * (n.midi - lo) / (hi - lo), also: [] }); } else out.at(-1).also.push(n); } }
  return out;
}
