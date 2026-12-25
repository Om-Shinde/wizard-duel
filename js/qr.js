// Makes the code to scan: letters as bytes, a quarter of it spare (level Q), in the smallest size that fits. Gives back rows of true and false.
const blocks = [null, [[1, 13], 13], [[1, 22], 22], [[2, 17], 18], [[2, 24], 26], [[2, 15, 2, 16], 18], [[4, 19], 24], [[2, 14, 4, 15], 18], [[4, 18, 2, 19], 22], [[4, 16, 4, 17], 20], [[6, 19, 2, 20], 24]]; // per version: blocks and their lengths, spare per block
const middles = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const exp = new Uint8Array(512), log = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { exp[i] = exp[i + 255] = x; log[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0); }
const times = (a, b) => a && b ? exp[log[a] + log[b]] : 0;

export function qr(message) {
  const bytes = [...new TextEncoder().encode(message)];
  let v = 1, lens; for (; ; v++) { if (v > 10) throw new Error('too long for a code'); const [b] = blocks[v]; lens = []; for (let i = 0; i < b.length; i += 2) for (let k = 0; k < b[i]; k++) lens.push(b[i + 1]); if (lens.reduce((a, c) => a + c) >= bytes.length + (v > 9 ? 3 : 2)) break; }
  const spare = blocks[v][1], room = lens.reduce((a, c) => a + c), bits = []; const put = (n, k) => { for (let i = k - 1; i >= 0; i--) bits.push(n >> i & 1); };
  put(4, 4); put(bytes.length, v > 9 ? 16 : 8); for (const b of bytes) put(b, 8); for (let i = 0; i < 4 && bits.length < room * 8; i++) bits.push(0); while (bits.length & 7) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b)); for (let i = 0; data.length < room; i++) data.push(i & 1 ? 17 : 236);
  // Spare parts for every block, then all of them woven together
  let gen = [1]; for (let i = 0; i < spare; i++) { const g = [...gen, 0]; gen.forEach((c, k) => { g[k + 1] ^= times(c, exp[i]); }); gen = g; }
  let from = 0; const parts = lens.map(n => { const d = data.slice(from, from += n), r = [...d, ...Array(spare).fill(0)]; for (let i = 0; i < n; i++) { const c = r[i]; if (c) gen.forEach((g, k) => { r[i + k] ^= times(g, c); }); } return [d, r.slice(n)]; });
  const all = []; for (const which of [0, 1]) for (let i = 0; i < Math.max(...parts.map(p => p[which].length)); i++) for (const p of parts) if (i < p[which].length) all.push(p[which][i]);

  const N = 17 + v * 4, grid = Array.from({ length: N }, () => Array(N).fill(false)), fixed = Array.from({ length: N }, () => Array(N).fill(false));
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < N && y < N) { grid[y][x] = !!on; fixed[y][x] = true; } };
  for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [N - 4, 3], [3, N - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, r !== 2 && r !== 4); }
  const m = middles[v]; for (const cy of m) for (const cx of m) if (!(cx === 6 && cy === 6 || cx === 6 && cy === N - 7 || cx === N - 7 && cy === 6)) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25; const w = v << 12 | r; for (let i = 0; i < 18; i++) { const on = w >> i & 1, a = N - 11 + i % 3, b = Math.floor(i / 3); set(a, b, on); set(b, a, on); } }
  const format = mask => {
    const d = 3 << 3 | mask; let r = d; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const w = (d << 10 | r) ^ 0x5412, bit = i => w >> i & 1; // level Q is 3
    for (let i = 0; i < 6; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(N - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, N - 15 + i, bit(i)); set(8, N - 8, 1);
  };
  format(0);
  let i = 0; for (let right = N - 1; right > 0; right -= 2) { if (right === 6) right = 5; for (let k = 0; k < N; k++) for (const x of [right, right - 1]) { const y = (right + 1 & 2) === 0 ? N - 1 - k : k; if (!fixed[y][x]) { grid[y][x] = i < all.length * 8 && !!(all[i >> 3] >> 7 - (i & 7) & 1); i++; } } }
  const masks = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = f => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!fixed[y][x] && f(x, y) === 0) grid[y][x] = !grid[y][x]; };
  // The mask that leaves the fewest confusing patterns
  const ugly = () => {
    let sum = 0, dark = 0; const line = at => { let run = 0, last, h = [0, 0, 0, 0, 0, 0, 0]; const end = () => { h.shift(); h.push(run); const n = h[4]; if (!last && n > 0 && h[1] === n && h[2] === n && h[3] === 3 * n && h[5] === n && (h[0] >= 4 * n || h[6] >= 4 * n)) sum += 40; if (run >= 5) sum += run - 2; }; for (let k = 0; k < N; k++) { const c = at(k); if (c !== last && k) { end(); run = 0; } last = c; run++; } end(); };
    for (let k = 0; k < N; k++) { line(j => grid[k][j]); line(j => grid[j][k]); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = grid[y][x]; dark += c; if (x && y && c === grid[y][x - 1] && c === grid[y - 1][x] && c === grid[y - 1][x - 1]) sum += 3; }
    return sum + Math.floor(Math.abs(dark * 20 - N * N * 10) / (N * N)) * 10;
  };
  const cost = masks.map((f, k) => { flip(f); format(k); const u = ugly(); flip(f); return u; }), best = cost.indexOf(Math.min(...cost));
  flip(masks[best]); format(best); return grid;
}
