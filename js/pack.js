// The 3D scene, rearranged so that it squeezes to less than half its size for the way through the internet. Nothing is lost: spread() gives back
// exactly the file that gather() was given. Points become differences to the point before, byte by byte; corners count back from the highest one so far.
const zig = (v, half) => (v & half ? ~(v << 1) : v << 1), zag = v => (v >> 1) ^ -(v & 1);
const pieces = head => Object.values(head.parts).flatMap(p => p.pieces);
const headOf = file => { const n = new DataView(file.buffer, file.byteOffset).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + n))), 4 + n]; };

/** For the build: the scene file, ready to be squeezed. */
export function gather(file) {
  const [head, base] = headOf(file), out = new Uint8Array(file.length), view = new DataView(file.buffer, file.byteOffset); out.set(file.subarray(0, base)); let to = base;
  for (const q of pieces(head)) {
    const n = q.points, at = base + q.at;
    for (let k = 0; k < 8; k += 2) for (let i = 0, was = 0; i < n; i++) { const v = view.getUint16(at + i * q.size + k, true), d = zig((v - was) & 65535, 32768) & 65535; was = v; out[to + i] = d; out[to + n + i] = d >> 8; if (i === n - 1) to += n * 2; }
    for (let k = 8; k < q.size; k++) for (let i = 0, was = 0; i < n; i++) { const v = file[at + i * q.size + k]; out[to++] = zig((v - was) & 255, 128); was = v; }
    for (let i = 0, top = 0; i < q.count; i++) { const v = view.getUint16(base + q.index + i * 2, true), d = (top - v) & 65535; if (v === top) top++; out[to + i] = d; out[to + q.count + i] = d >> 8; }
    to += q.count * 2;
  }
  return out.subarray(0, to);
}

/** The scene file again, from what gather() made. */
export function spread(bytes, size) {
  const [head, base] = headOf(bytes), out = new Uint8Array(size), view = new DataView(out.buffer); out.set(bytes.subarray(0, base)); let from = base;
  for (const q of pieces(head)) {
    const n = q.points, at = base + q.at, s = q.size;
    for (let k = 0; k < 8; k += 2, from += n * 2) for (let i = 0, was = 0; i < n; i++) { was = (was + zag(bytes[from + i] | bytes[from + n + i] << 8)) & 65535; view.setUint16(at + i * s + k, was, true); }
    for (let k = 8; k < s; k++) for (let i = 0, was = 0; i < n; i++) out[at + i * s + k] = was = (was + zag(bytes[from++])) & 255;
    for (let i = 0, top = 0; i < q.count; i++) { const v = (top - (bytes[from + i] | bytes[from + q.count + i] << 8)) & 65535; if (v === top) top++; view.setUint16(base + q.index + i * 2, v, true); }
    from += q.count * 2;
  }
  return out;
}

/** Fetches the scene. got(share) hears how much of it is here. */
export async function fetchScene(base, got) {
  const load = async name => { const r = await fetch(base + name); if (!r.ok) throw new Error(name + ': ' + r.status); const size = +r.headers.get('content-length') || 4e6, read = r.body.getReader(), bits = []; let n = 0; for (;;) { const { done, value } = await read.read(); if (done) break; bits.push(value); n += value.length; got(Math.min(1, n / size)); } return new Blob(bits); };
  if (window.DecompressionStream) try {
    const b = await load('world.pack'), size = new DataView(await b.slice(0, 4).arrayBuffer()).getUint32(0, true);
    return spread(new Uint8Array(await new Response(b.slice(4).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), size).buffer;
  } catch (e) { console.warn('scene:', e.message); }
  return (await load('world.bin')).arrayBuffer(); // browsers from before 2023
}
