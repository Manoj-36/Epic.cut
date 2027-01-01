// Network files travel small: weights as whole numbers of a step for each channel, all of it zipped (tools/pack-models.py).
// Here the file is put together again as it was. Anything that is no such pack goes through as it came.
const F = new Float32Array(1), U = new Uint32Array(F.buffer);
/** The nearest 16 bit number. */
export const half = (v: number) => {
  F[0] = v; const u = U[0], s = (u >>> 16) & 0x8000, e = (u >>> 23) & 255; let m = u & 0x7fffff; if (e >= 143) return s | 0x7c00; if (e < 102) return s;
  if (e >= 113) { const h = ((e - 112) << 10) | (m >> 13), r = m & 0x1fff; return s | (r > 0x1000 || (r === 0x1000 && h & 1) ? h + 1 : h); }
  m |= 0x800000; const k = 126 - e, h = m >> k, r = m & ((1 << k) - 1), mid = 1 << (k - 1); return s | (r > mid || (r === mid && h & 1) ? h + 1 : h);
};
const unzip = async (b: Uint8Array) => new Uint8Array(await new Response(new Blob([b as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

export const unpack = async (file: Uint8Array): Promise<Uint8Array> => {
  const b = file[0] === 0x1f && file[1] === 0x8b ? await unzip(file) : file; if (!(b[0] === 69 && b[1] === 80 && b[2] === 75 && b[3] === 49)) return b;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength), n = view.getUint32(4, true), { size, parts } = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))) as { size: number; parts: [number, number, number, number, number, number][] };
  const out = new Uint8Array(size), to = new DataView(out.buffer); let s = 8 + n, k = s + 4 * parts.reduce((q, p) => q + p[3], 0), r = k + parts.reduce((q, p) => q + p[1] * p[5], 0), at = 0;
  for (const [o, count, wide, channels, after, bytes] of parts) {
    out.set(b.subarray(r, r + o - at), at); r += o - at; at = o + count * wide; const step = Float32Array.from({ length: channels }, (_, i) => view.getFloat32(s + i * 4, true)); s += 4 * channels; const block = channels * after;
    // Weights repeat: the few numbers one channel can hold are worked out once.
    const table = bytes === 1 && wide === 2 ? new Uint16Array(256 * channels) : null; if (table) for (let c = 0; c < channels; c++) for (let q = -128; q < 128; q++) table[c * 256 + (q & 255)] = half(q * step[c]);
    for (let i0 = 0, i = 0; i0 < count; i0 += block) for (let c = 0; c < channels; c++) for (let j = 0; j < after; j++, i++) {
      if (table) { const h = table[c * 256 + b[k + i]]; out[o + 2 * i] = h; out[o + 2 * i + 1] = h >> 8; continue; }
      const q = bytes === 1 ? (b[k + i] << 24) >> 24 : ((b[k + i] | (b[k + count + i] << 8)) << 16) >> 16; if (wide === 2) to.setUint16(o + 2 * i, half(q * step[c]), true); else to.setFloat32(o + 4 * i, q * step[c], true);
    }
    k += count * bytes;
  }
  out.set(b.subarray(r, r + size - at), at); return out;
};
