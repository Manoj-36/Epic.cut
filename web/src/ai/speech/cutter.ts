// Finds speech in a stream of sound and hands it out in pieces a model can take. Only the sound still needed is
// kept, so an hour of film costs no more memory than a minute.
import { Fourier, RATE } from './dsp.ts';

const HOP = 160, WIN = 512; // 10 ms steps, 32 ms windows
export const FPS = RATE / HOP;
const LOW = Math.ceil((150 * WIN) / RATE), HIGH = Math.floor((4000 * WIN) / RATE);

/** Loudness in the speech band (dB) and flatness of the spectrum there: near 0 for a voice, 0.6 for hiss. */
export class Ear {
  private f = new Fourier(WIN); private a = new Float64Array(WIN); private b = new Float64Array(WIN); private pa = new Float64Array(WIN / 2 + 1); private pb = new Float64Array(WIN / 2 + 1);
  private win = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));
  look(x: Float32Array, frames: number, out: (db: number, flat: number) => void) {
    const say = (p: Float64Array) => { let s = 0, g = 0; for (let k = LOW; k <= HIGH; k++) { const v = p[k] + 1e-9; s += v; g += Math.log(v); } const n = HIGH - LOW + 1; out(10 * Math.log10(s / (WIN * WIN * 0.1875)), Math.exp(g / n) / (s / n)); };
    for (let t = 0; t < frames; t += 2) {
      for (let i = 0; i < WIN; i++) { this.a[i] = this.win[i] * (x[t * HOP + i] ?? 0); this.b[i] = this.win[i] * (x[(t + 1) * HOP + i] ?? 0); }
      this.f.power(this.a, this.b, this.pa, this.pb); say(this.pa); if (t + 1 < frames) say(this.pb);
    }
  }
}

/** Stretches of speech as frame numbers, from loudness and flatness. */
export const voiced = (db: ArrayLike<number>, flat: ArrayLike<number>, from: number, to: number, history = 6000): [number, number][] => {
  const n = to - from;
  if (n < 1) return [];
  // The room's own noise is what is heard one tenth of the time or more. Talk without a pause hides it, so it is never put close under the voice.
  const near: number[] = []; for (let i = Math.max(0, from - history); i < to; i += 3) near.push(db[i]);
  near.sort((a, b) => a - b);
  const top = near[Math.floor(near.length * 0.95)], floor = Math.max(-92, Math.min(near[Math.floor(near.length * 0.1)], top - 24));
  if (top < -76) return []; // a voice recorded far too quietly is still a voice; hum and hiss go by their flatness
  const on = (i: number, by: number) => db[i] > Math.max(-80, floor + by) && (flat[i] < 0.42 || (flat[i] < 0.62 && db[i] > floor + 24 && db[i] > top - 12));
  const runs: [number, number][] = [];
  let st = -1, off = 0;
  for (let i = from; i <= to; i++) {
    const loud = i < to && on(i, st < 0 ? 10 : 7);
    if (loud) { if (st < 0) st = i; off = 0; } else if (st >= 0 && (++off > 18 || i === to)) { runs.push([st, i - off + 1]); st = -1; off = 0; }
  }
  return runs.filter(([a, b]) => { if (b - a < 9) return false; let v = 0; for (let i = a; i < b; i++) if (flat[i] < 0.35) v++; return v >= 6; }); // clicks and breaths go
};

export interface Piece {
  x: Float32Array; // the sound, 16 kHz
  at: number; // when x begins, in seconds of the source
  from: number; to: number; // the part this piece answers for; x reaches further where it overlaps its neighbour
  runs: [number, number][]; // speech inside, in seconds from the start of x
  open: boolean; // ends in the middle of speech, so words at the end must be matched with the next piece
}

/** How far two pieces overlap on each side of a cut through speech. */
export const LAP = 1.2;

export class Cutter {
  private ear = new Ear();
  private db: number[] = []; private flat: number[] = [];
  private buf = new Float32Array(0); private base = 0; // sample number of buf[0]
  private got = 0; private pos = 0; private done = false; private lap = false;
  private start: number; private longest: number; private join: number;
  /** `start`: source second of the first sample. `longest`: seconds a model takes well. `join`: silence that may stay inside a piece. */
  constructor(start: number, longest: number, join = 1.2) { this.start = start; this.longest = longest; this.join = join; }

  push(x: Float32Array) {
    const all = new Float32Array(this.buf.length + x.length); all.set(this.buf); all.set(x, this.buf.length); this.buf = all; this.got += x.length;
    this.frames(false);
  }
  end() { this.done = true; this.frames(true); }
  private frames(last: boolean) {
    const have = this.db.length, off = have * HOP - this.base, n = last ? Math.ceil(this.got / HOP) - have : Math.floor((this.got - have * HOP - WIN) / HOP) + 1;
    if (n > 0) this.ear.look(this.buf.subarray(off), n, (d, f) => { this.db.push(d); this.flat.push(f); });
  }
  private drop(frame: number) { const cut = Math.max(0, Math.min(this.buf.length, frame * HOP - this.base)); if (cut > RATE) { this.buf = this.buf.slice(cut); this.base += cut; } }

  /** The next piece, or null when more sound is needed (or, after `end`, when there is none left). */
  next(): Piece | null {
    const n = this.db.length, max = Math.round(this.longest * FPS), join = Math.round(this.join * FPS), lap = Math.round(LAP * FPS);
    const runs = voiced(this.db, this.flat, this.pos, n);
    if (!runs.length) { if (n - this.pos > 200) { this.pos = Math.max(this.pos, n - 100); this.lap = false; } this.drop(this.pos - 30); return null; }
    const a = runs[0][0];
    let k = 0, e = runs[0][1], open = false;
    if (e - a > max) { e = this.quietest(a + Math.round(max * 0.55), a + max - lap); open = true; } else {
      while (k + 1 < runs.length && runs[k + 1][0] - e <= join && runs[k + 1][1] - a <= max) e = runs[++k][1];
      // More talk may still belong to this piece: wait for it.
      if (!this.done && n - e <= join + 20 && e - a < max) return null;
    }
    const next = open ? n : runs[k + 1]?.[0] ?? n, prev = this.lap ? lap : Math.min(25, a - this.pos), b = open ? Math.min(n, e + lap) : e + Math.min(35, Math.max(0, (next - e) >> 1));
    const s = Math.max(Math.ceil(this.base / HOP), a - prev), x = this.buf.slice(s * HOP - this.base, Math.min(this.buf.length, b * HOP - this.base));
    const sec = (f: number) => this.start + f / FPS;
    const inside = voiced(this.db, this.flat, s, Math.min(n, b)).map(([p, q]): [number, number] => [(p - s) / FPS, (q - s) / FPS]);
    this.pos = e; this.lap = open;
    this.drop(open ? e - lap - 5 : e - 30);
    return { x, at: sec(s), from: sec(a), to: sec(e), runs: inside.length ? inside : [[0, x.length / RATE]], open };
  }
  /** The best moment to cut when nobody pauses: the middle of the longest quiet dip. */
  private quietest(from: number, to: number) {
    let best = Infinity, at = to;
    for (let i = from; i < to; i++) { let e = 0; for (let j = -6; j <= 6; j++) e += this.db[i + j]; e /= 13; if (e < best) { best = e; at = i; } }
    return at;
  }
}
