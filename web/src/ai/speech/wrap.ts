// Some places that serve the app only take text files beside its own. There a model part travels gzipped and spread
// over plain 7 bit characters: every 7 bytes become 8 characters. The tool that makes such files: tools/speech-wrap.mjs.
/** 8 characters of 7 bits back into 7 bytes. The last group may be shorter. */
export const narrow = (t: Uint8Array): Uint8Array<ArrayBuffer> => {
  const n = Math.floor((t.length * 7) / 8), out = new Uint8Array(n), whole = t.length - (t.length % 8);
  let o = 0, i = 0;
  for (; i < whole; i += 8) {
    const a = t[i], b = t[i + 1], c = t[i + 2], d = t[i + 3], e = t[i + 4], f = t[i + 5], g = t[i + 6], h = t[i + 7];
    out[o++] = (a << 1) | (b >> 6); out[o++] = (b << 2) | (c >> 5); out[o++] = (c << 3) | (d >> 4); out[o++] = (d << 4) | (e >> 3);
    out[o++] = (e << 5) | (f >> 2); out[o++] = (f << 6) | (g >> 1); out[o++] = (g << 7) | h;
  }
  for (let bits = 0, held = 0; i < t.length && o < n; i++) { held = (held << 7) | t[i]; bits += 7; if (bits >= 8) { bits -= 8; out[o++] = held >> bits; held &= (1 << bits) - 1; } }
  return out;
};
export const unwrap = async (text: Blob): Promise<Blob> => {
  const packed = new Blob([narrow(new Uint8Array(await text.arrayBuffer()))]);
  return new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
};
