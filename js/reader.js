// Turns the path drawn by the wand tip (radians, y pointing down) into a gesture name.
// The path is held against a few thousand natural ways of drawing each shape: any corner first, either direction,
// leaning, squashed, uneven, not quite closed. The same method as Duel/Recognizer.cs; Tests/web.mjs compares the two.
const N = 48;
export const MinSize = .11;  // about 6 degrees; smaller is a tremor, not a spell
export const MaxError = .28; // how far from the nearest known way of drawing it still counts
const LeanCos = Math.cos(.6), LeanSin = Math.sin(.6), LeanTan = Math.tan(.6); // a drawing may be turned this far, about 35 degrees

/** gesture is null when the drawing was too far from everything; closest and error then say how near it came. */
export function read(path, rollRange) {
  if (path.length < 4) return { gesture: null, closest: null, error: 0 };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of path) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const size = Math.hypot(x1 - x0, y1 - y0); let closest = null, error = 9;
  if (size >= MinSize)
    // The thumb often goes down a moment early or comes up a moment late, so also try without the very ends.
    for (const from of [0, .05, .1]) for (const to of [1, .95, .9]) {
      const d = waves(normalize(path, from, to)), rest = left(d), cut = .15 * (from + 1 - to);
      for (const t of templates) {
        const more = cut + (t.name === 'circle' ? .03 : 0), e = distance(d, t.p, rest * t.rest, error - more) + more; // a hurried triangle looks round, so a circle has to fit clearly better
        if (e < error) { error = e; closest = t.name; }
      }
    }
  // A turning wrist also swings the tip a little, so a twist is judged by how much more it rolled than moved.
  const spell = ['zigzag', 'circle', 'triangle', 'vee'].includes(closest) && error < .2;
  if (rollRange > .7 && size < rollRange * (spell ? .5 : 1)) return { gesture: 'twist', closest: 'twist', error: 0, turned: true };
  // turned: too little for a sure twist, but enough of one when a twist is just what is needed
  const turned = rollRange > .45 && size < rollRange * 1.8;
  return { gesture: error <= MaxError ? closest : null, closest, error, turned };
}

/** Distance between two drawings of the same size, after leaning one of them the best way. Both are given as waves, whose first few hold nearly all of a drawing:
    when even the best that the others could add (rest) does not bring it below enough, they are not looked at. */
function distance(a, b, rest, enough) {
  let re = 0, im = 0, i = 2;
  for (; i < First; i += 2) { re += a[i] * b[i] + a[i + 1] * b[i + 1]; im += a[i + 1] * b[i] - a[i] * b[i + 1]; }
  if (enough <= 0 || 2 - 2 * (fit(re, im) + rest) > enough * enough + 1e-9) return Infinity;
  for (; i < N * 2; i += 2) { re += a[i] * b[i] + a[i + 1] * b[i + 1]; im += a[i + 1] * b[i] - a[i] * b[i + 1]; }
  return Math.sqrt(Math.max(0, 2 - 2 * fit(re, im)));
}
const fit = (re, im) => { im = Math.abs(im); return re > 0 && im <= re * LeanTan ? Math.sqrt(re * re + im * im) : re * LeanCos + im * LeanSin; };

/** The same drawing as a sum of waves (a cosine transform), slow ones first. This changes nothing about how far two drawings are apart. */
const First = 8, cosines = Float64Array.from({ length: N * N }, (_, j) => Math.sqrt((j < N ? 1 : 2) / N) * Math.cos(Math.PI * (j % N + .5) * Math.floor(j / N) / N));
function waves(p) { const r = new Float64Array(N * 2); for (let k = 1; k < N; k++) { let x = 0, y = 0; for (let i = 0; i < N; i++) { const c = cosines[k * N + i]; x += c * p[i * 2]; y += c * p[i * 2 + 1]; } r[k * 2] = x; r[k * 2 + 1] = y; } return r; } // wave 0 is where the middle is, and that is always 0
const left = d => { let s = 0; for (let i = First; i < N * 2; i++) s += d[i] * d[i]; return Math.sqrt(s); };

/** N points evenly spread along the part of the path between two shares of its length, centred, with size 1. */
function normalize(p, from = 0, to = 1) {
  const n = p.length, at = new Float64Array(n), r = new Float64Array(N * 2); let cx = 0, cy = 0, sum = 0;
  for (let i = 1; i < n; i++) at[i] = at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  for (let k = 0, i = 1; k < N; k++) {
    const target = at[n - 1] * (from + (to - from) * k / (N - 1));
    while (i < n - 1 && at[i] < target) i++;
    const seg = at[i] - at[i - 1], t = seg > 0 ? Math.min(1, Math.max(0, (target - at[i - 1]) / seg)) : 0;
    cx += r[k * 2] = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t; cy += r[k * 2 + 1] = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
  }
  cx /= N; cy /= N;
  for (let k = 0; k < N; k++) sum += (r[k * 2] -= cx) ** 2 + (r[k * 2 + 1] -= cy) ** 2;
  const norm = Math.max(Math.sqrt(sum), 1e-9);
  for (let k = 0; k < N * 2; k++) r[k] /= norm;
  return r;
}

const templates = [...build()];
function* build() {
  const wide = [.55, .75, 1, 1.35, 1.8], both = [1, -1];
  const make = (name, pts, w = 1) => { const p = waves(normalize(pts.map(([x, y]) => [x * w, y]))); return { name, p, rest: left(p) }; };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], from = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], turn = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

  // Flicks, with some winding up before and some springing back after
  for (const [name, d] of [['up', [0, -1]], ['down', [0, 1]], ['left', [-1, 0]], ['right', [1, 0]]])
    for (const wind of [0, .12, .25]) for (const back of [0, .25, .5, .75, 1]) for (const side of back > 0 ? [0, .15, -.15, .3, -.3] : [0])
      yield make(name, [[0, 0], add([0, 0], d, -wind), d, add(d, turn(d, side), -back)]);

  for (let start = 0; start < 8; start++) for (const way of both) for (const far of [.72, .86, 1, 1.14, 1.3, 1.5, 1.75, 2, 2.3]) for (const w of wide)
    yield make('circle', Array.from({ length: N }, (_, i) => { const a = 2 * Math.PI * (start / 8 + way * far * i / (N - 1)); return [Math.cos(a), Math.sin(a)]; }), w);

  // Z, its mirror image, and lightning bolts, with the first and last stroke shorter or longer
  const bolt = [[0, 0], [-.5, .55], [.35, .45], [-.15, 1]];
  for (const first of [.65, 1, 1.45]) for (const last of [.65, 1, 1.45]) for (const w of wide) for (const m of both) {
    yield make('zigzag', [[.5 - first, 0], [.5, 0], [-.5, 1], [last - .5, 1]], w * m);
    yield make('zigzag', [from(bolt[1], bolt[0], first), bolt[1], bolt[2], from(bolt[2], bolt[3], last)], w * m);
  }
  // More teeth: W, M and long lightning bolts
  for (const w of wide) for (const m of both) {
    yield make('zigzag', [[0, 0], [.25, 1], [.5, 0], [.75, 1], [1, 0]], w * m);
    yield make('zigzag', [[0, 1], [.25, 0], [.5, 1], [.75, 0], [1, 1]], w * m);
    yield make('zigzag', [[0, 0], [1, .1], [0, .5], [1, .6], [0, 1]], w * m);
    yield make('zigzag', [[.6, 0], [.1, .35], [.8, .33], [.2, .7], [.9, .66], [.4, 1]], w * m);
  }
  for (const first of [.4, .6, .8, 1]) for (const last of [.4, .6, .8, 1]) for (const w of [.5, .7, .95, 1.3]) for (const m of both)
    yield make('vee', [[-first, 1 - first * 2], [0, 1], [last, 1 - last * 2]], w * m);

  // Triangles, from any corner or halfway along a side, with a gap or going too far at the end, with sharp or soft corners
  const c = [[0, -1], [.87, .5], [-.87, .5]], mid = (a, b) => from(a, b, .5);
  for (let s = 0; s < 3; s++) for (const way of [1, 2]) for (const end of [.7, 1, 1.25, 0]) for (const w of wide) for (const flip of both) for (const soft of [0, .16]) {
    const a = c[s], b = c[(s + way) % 3], e = c[(s + 2 * way) % 3], line = end > 0 ? [a, b, e, from(e, a, end)] : [mid(a, b), b, e, a, mid(a, b)];
    yield make('triangle', soften(line, soft).map(([x, y]) => [x, y * flip]), w);
  }
}

/** Cuts the corners of a line, by averaging it over a share of its length. */
function soften(line, share) {
  if (!share) return line;
  const p = normalize(line), r = Math.floor(N * share / 2);
  return Array.from({ length: N }, (_, i) => { const k = Math.min(r, i, N - 1 - i); let x = 0, y = 0; for (let j = i - k; j <= i + k; j++) { x += p[j * 2]; y += p[j * 2 + 1]; } return [x / (2 * k + 1), y / (2 * k + 1)]; });
}
