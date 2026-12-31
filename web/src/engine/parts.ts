// The voice of a recording, found once and kept as a small file with the project (src/ai/voice). The background is what is left when
// it is taken out of the recording again, so voice and background together are always exactly what was filmed.
import type { Clip } from '../core/model.ts';

const HEAD = 24, RATE = 48000, KEEP = 64, EDGE = 0.02, MAGIC = 0x31565645; // seconds of it held in memory; seconds over which its ends run into the recording as it is
/** What is mixed from: a file's own sound, or one with its voice and background set apart. */
export interface Sounding { rate: number; ensure(from: number, to: number): Promise<void>; sample(from: number, step: number, n: number, L: Float32Array, R: Float32Array, off?: number): void }

/** Puts the file together: the seconds of sound it begins at, then all of the left side, then all of the right when there is one. */
export const packVoice = (from: number, n: number, l: BlobPart[], r: BlobPart[] | null): Blob => { const h = new DataView(new ArrayBuffer(HEAD)); h.setUint32(0, MAGIC, true); h.setUint32(4, r ? 2 : 1, true); h.setFloat64(8, from, true); h.setUint32(16, n, true); return new Blob([h.buffer, ...l, ...(r ?? [])]); };
export const whole = (x: Float32Array): Int16Array<ArrayBuffer> => { const o = new Int16Array(x.length); for (let i = 0; i < x.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))); return o; };
/** Whether two sides differ enough to keep both. One microphone written to both sides comes back from a phone's file with small differences, 40 dB down or less. */
export const apart = (l: Int16Array, r: Int16Array): boolean => { let d = 0, m = 0; for (let i = 0; i < l.length; i++) { d += (l[i] - r[i]) ** 2; m += (l[i] + r[i]) ** 2; } return d > 25 * l.length && d > 1e-4 * m; };

export class VoiceFile {
  private held = new Map<number, { s: Int16Array[]; used: number }>(); private jobs = new Map<number, Promise<void>>(); private tick = 0;
  readonly to: number;
  private constructor(private blob: Blob, readonly from: number, private n: number, private sides: number) { this.to = from + n / RATE; }
  static async open(b: Blob): Promise<VoiceFile> {
    const h = new DataView(await b.slice(0, HEAD).arrayBuffer()); if (h.byteLength < HEAD || h.getUint32(0, true) !== MAGIC) throw new Error('The voice of this clip could not be read.');
    const sides = h.getUint32(4, true), n = h.getUint32(16, true); if ((sides !== 1 && sides !== 2) || b.size < HEAD + n * sides * 2) throw new Error('The voice of this clip could not be read.'); return new VoiceFile(b, h.getFloat64(8, true), n, sides);
  }
  covers(c: Pick<Clip, 'in' | 'span'>) { return c.in >= this.from - 0.03 && c.in + c.span <= this.to + 0.03; }
  async ensure(from: number, to: number) {
    const a = Math.max(0, Math.floor(from - this.from)), b = Math.min(Math.ceil(this.n / RATE) - 1, Math.floor(to - this.from)), jobs: Promise<void>[] = []; this.tick++;
    for (let i = a; i <= b; i++) { const h = this.held.get(i); if (h) { h.used = this.tick; continue; } let j = this.jobs.get(i); if (!j) this.jobs.set(i, (j = this.load(i).finally(() => this.jobs.delete(i)))); jobs.push(j); }
    if (jobs.length) await Promise.all(jobs);
    while (this.held.size > KEEP) { let old = -1, t = this.tick; for (const [k, h] of this.held) if (h.used < t) { t = h.used; old = k; } if (old < 0) break; this.held.delete(old); }
  }
  private async load(i: number) {
    const a = i * RATE, k = Math.min(RATE, this.n - a), side = async (s: number) => new Int16Array(await this.blob.slice(HEAD + (s * this.n + a) * 2, HEAD + (s * this.n + a + k) * 2).arrayBuffer());
    this.held.set(i, { s: await Promise.all(Array.from({ length: this.sides }, (_, s) => side(s))), used: this.tick });
  }
  private at(k: number, side: number) { if (k < 0 || k >= this.n) return 0; const h = this.held.get(Math.floor(k / RATE)); return h ? h.s[Math.min(side, this.sides - 1)][k % RATE] / 32767 : 0; }
  /** Lays the voice and what is left without it over the recording, each as loud as asked. */
  part(voice: number, back: number, from: number, step: number, n: number, L: Float32Array, R: Float32Array, off: number) {
    const x0 = (from - this.from) * RATE, dx = step * RATE, end = this.n - 1, edge = EDGE * RATE, open = this.from <= 0.001; // the very beginning of a file has nothing before it to run into
    for (let i = 0; i < n; i++) {
      const x = x0 + i * dx, w = Math.min(1, open && x >= -1 ? 1 : x / edge, (end - x) / edge); if (w <= 0) continue;
      // The same curve between two samples as the recording itself is read with (media.ts), or the two would not cancel out.
      const k = Math.floor(x + 1e-6), f = x - k, h = 0.5 * f;
      for (let s = 0; s < (R === L ? 1 : 2); s++) {
        let v = this.at(k, s); if (f > 1e-4) { const e0 = this.at(k - 1, s), e2 = this.at(k + 1, s), e3 = this.at(k + 2, s); v += h * (e2 - e0 + f * (2 * e0 - 5 * v + 4 * e2 - e3 + f * (3 * (v - e2) + e3 - e0))); }
        const to = s ? R : L, o = to[off + i]; to[off + i] = o + w * ((back - 1) * o + (voice - back) * v);
      }
    }
  }
}
/** Open ones by the id of the extra file, in every worker that mixes, and on the page. */
export const voiceFiles = new Map<string, VoiceFile>();
/** A clip's sound: as filmed, or with voice and background as loud as they were set. */
export const partsOf = (c: Pick<Clip, 'parts'>, r: Sounding): Sounding => {
  const p = c.parts, f = p && voiceFiles.get(p.id); if (!p || !f || (p.voice === 1 && p.back === 1)) return r;
  return { rate: r.rate, ensure: async (a, b) => { await Promise.all([r.ensure(a, b), f.ensure(a, b)]); }, sample: (a, st, n, L, R, off = 0) => { r.sample(a, st, n, L, R, off); f.part(p.voice, p.back, a, st, n, L, R, off); } };
};
