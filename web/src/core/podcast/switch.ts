// Chooses the camera while the recording goes on. It hears every microphone, a tenth of a second at a time, and decides
// about a moment only when it is DELAY seconds old: by then it is known who really talks and where the pause before the
// first word was, so the picture changes there and not in the middle of a word. A tapped camera stays until it is handed
// back. The list of switches is what the programme shows and what the project is cut from. See docs/podcast-mode.md, "Live".
import { First } from './first.ts';
import { RATE } from './sync.ts';
import { type Known, type Lane, type Talk, type Turn, talkOf } from './talk.ts';

export const DELAY = 2; // seconds the programme runs behind life
/** From second `t` of the recording on, the camera `source` is on. `hand`: chosen by a person. */
export interface Switch { t: number; source: string; hand?: boolean }
export interface Eye { source: string; who: string; wide: boolean }
const STEP = 0.1, SEE = 14 /* seconds looked at for one decision */, LEARN = 600 /* seconds from which it is learned how loud everybody is */, SHORTEST = 2, ALONE = 9 /* seconds for each camera when nothing tells who talks */;

export class Switcher {
  log: Switch[] = [];
  /** Whether the sound tells who talks, 0 to 1. */
  sure = 0;
  private ears: { who: string; v: Uint8Array; n: number }[]; private eyes: Eye[]; private at = 0; private held = false; private known: Known | null = null; private learned = -Infinity; private first: First; private early = 0; private byTime = false; gaps: number[] = []; private own: number[] = [];
  constructor(mics: string[] /* whom each microphone belongs to */, eyes: Eye[]) {
    this.ears = mics.map((who) => ({ who, v: new Uint8Array(RATE * 600), n: 0 })); this.eyes = eyes; this.first = new First(mics.length);
    if (eyes.length) this.log.push({ t: 0, source: (eyes.find((e) => e.wide) ?? eyes[0]).source });
  }
  /** Loudness readings of a microphone, 50 a second, the first one at second `at` of the recording. */
  hear(mic: number, at: number, v: ArrayLike<number>) {
    const e = this.ears[mic], i = Math.round(at * RATE), from = Math.abs(i - e.n) <= 4 ? e.n : Math.max(e.n, i); if (from + v.length > e.v.length) { const w = new Uint8Array(Math.max(from + v.length, e.v.length * 2)); w.set(e.v); e.v = w; }
    for (let k = from < i ? 0 : from - i > 4 ? from - i : 0, j = from; k < v.length; k++, j++) { e.v[j] = v[k]; e.n = j + 1; }
  }
  /** The sound itself, EAR samples a second. It tells who talks when the microphones even out loudness by themselves. */
  sound(mic: number, at: number, x: Float32Array) { if (this.ears.length > 1) this.first.hear(mic, at, x); }
  /** The latest second that every microphone has reached. One that has stopped is not waited for. */
  get now() { const most = Math.max(0, ...this.ears.map((e) => e.n)); return Math.min(...this.ears.map((e) => e.n).filter((n) => n > most - RATE * 2), most) / RATE; }
  /** The last moment that is decided: what the programme shows now. */
  get shown() { return this.at; }
  get hand() { return this.held; }
  on(t: number): string { let s = this.log[0]?.source ?? ''; for (let i = this.log.length - 1; i >= 0; i--) if (this.log[i].t <= t + 1e-6) { s = this.log[i].source; break; } return s; }
  /** A tap: this camera from now on. Null: Epic Cut chooses again. */
  take(source: string | null) { if (source === null) { this.held = false; return; } this.held = true; this.put(source, true); }
  /** A camera is gone: another one takes over. */
  lose(source: string) { this.eyes = this.eyes.filter((e) => e.source !== source); if (this.eyes.length && this.log.at(-1)?.source === source) { this.held = false; this.put((this.eyes.find((e) => e.wide) ?? this.eyes[0]).source); } }
  /** Decides everything that is old enough. Gives back whether something changed. */
  step(now = this.now): boolean {
    const n = this.log.length, last = this.log.at(-1); if (now - this.at < DELAY + STEP) return false;
    if (now - this.learned > (now < 60 ? 2 : 6)) { this.learned = now; const long = talkOf(this.lanes(), Math.max(0, now - LEARN), now, [], undefined, true); this.learn(long.known!); this.usual(long); this.early = this.first.learn(); const apart = Math.min(...long.known!.gap.flatMap((g, a) => g.filter((_, b) => b !== a))); /* TMP */ this.gaps = [apart, this.sure, this.early]; this.byTime = this.early > 0.25 && (this.sure < 0.6 || apart < 20 /* dB: microphones that leave the loudness alone hear their neighbour far softer */); if (this.byTime) this.sure = this.early; }
    const from = Math.max(0, this.at - SEE + 4), k = talkOf(this.lanes(), from, now, [], this.known ?? undefined, false, this.byTime ? (a, b, t) => this.first.tell(a, b, t) : undefined), turns = this.sure > 0.25 ? this.turnsOf(k.turns) : [];
    const begins = turns.map((t, i) => this.begin(t, turns[i - 1], k.pauses));
    while (now - this.at >= DELAY + STEP) {
      this.at = Math.round((this.at + STEP) * 100) / 100; if (this.held || this.eyes.length < 2) continue;
      const l = this.log.at(-1)!, long = this.at - l.t; if (long < SHORTEST) continue;
      if (this.ears.length < 2) { if (long > ALONE && k.pauses.some(([a, b]) => a < this.at && b > this.at)) this.put(this.eyes[(this.eyes.findIndex((e) => e.source === l.source) + 1) % this.eyes.length].source); continue; }
      if (this.sure <= 0.25) { const w = this.eyes.find((e) => e.wide)?.source; if (w && w !== l.source) this.put(w); continue; }
      let i = turns.length - 1; while (i > 0 && begins[i] > this.at) i--; const t = turns[i]; if (!t) continue; const want = this.eye(t); if (want && want !== l.source) this.put(want, false, Math.max(this.at - STEP, l.t + SHORTEST, Math.min(this.at, begins[i])));
    }
    return this.log.length !== n || this.log.at(-1) !== last;
  }
  /**
   * Two people can be told apart by what was heard only once both have spoken. Until then everybody counts as louder in
   * their own microphone: one heap of values far from the middle is one voice, not two.
   */
  private learn(k: Known) {
    let sure = 1; const P = k.at.length; if (P < 2) return;
    for (let a = 0; a < P; a++) for (let b = 0; b < a; b++) { if (Math.abs(k.at[a][b]) > k.gap[a][b] / 2) { k.at[a][b] = k.at[b][a] = 0; k.gap[a][b] = k.gap[b][a] = Math.max(16, k.gap[a][b]); } else sure = Math.min(sure, k.clear[a][b]); }
    this.known = { ...k, sure }; this.sure = sure;
  }
  /** How loud everybody is in the own microphone while speaking. */
  private usual(k: Talk) { this.own = this.ears.map((e, w) => { const h = new Uint32Array(256); let n = 0, c = 0; for (const t of k.turns) if (t.who === w && !t.both) for (let i = Math.floor(t.a * RATE); i < Math.min(e.n, t.b * RATE); i++) if (e.v[i] > (k.known?.floors[w] ?? 0) * 1.5 + 2) { h[e.v[i]]++; n++; } if (n < RATE * 2) return 0; for (let q = 0; q < 256; q++) if ((c += h[q]) >= n * 0.6) return q; return 0; }); }
  /** The moment at which the picture changes for a turn: just before the first word, and when both talk for a moment, in the middle of that. */
  private begin(t: Turn, p: Turn | undefined, pauses: [number, number][]): number {
    if (this.byTime) { // the first moment from which this voice is heard first for a while
      const as = (x: number) => { let e = 1; for (let b = 0; b < this.ears.length; b++) if (b !== t.who) e = Math.min(e, this.first.tell(t.who, b, x)); return e > 0 ? 1 : 0; };
      for (let x = Math.max(0, t.a - 0.35); x < Math.min(t.b, t.a + 4); x += STEP) if (as(x + 0.05) && as(x + 0.15) + as(x + 0.25) + as(x + 0.35) + as(x + 0.45) > 2) return x;
      return t.a;
    }
    const A = this.ears[t.who], B = p && this.ears[p.who], la = this.own[t.who], lb = p ? this.own[p.who] : 0;
    if (p && !p.both && !t.both && A !== B && la > 8 && lb > 8 && (this.known?.gap[t.who]?.[p.who] ?? 0) > 12) {
      const fa = this.known!.floors[t.who], fb = this.known!.floors[p.who], at = (i: number) => [Math.max(0, (A.v[i] ?? 0) - fa) / la, Math.max(0, (B!.v[i] ?? 0) - fb) / lb], mid = Math.round(t.a * RATE); let from = -1, till = -1;
      const mine = (i: number) => { const [a, b] = at(i); return i < A.n && a > 0.28 && a > 0.45 * b; }, his = (i: number) => { const [a, b] = at(i); return i < B!.n && b > 0.3 && b > 0.7 * a; };
      for (let i = Math.max(0, mid - 40); i < mid + 40 && from < 0; i++) if (mine(i)) { let c = 0; for (let j = i; j < i + 30; j++) if (mine(j)) c++; if (c >= 12) from = i; }
      if (from >= 0) { for (let i = from + 28; i > from - 60 && till < 0; i--) if (i >= 0 && his(i)) { let c = 0; for (let j = i - 14; j <= i; j++) if (his(j)) c++; if (c >= 7) till = i + 1; } const b = till < 0 ? -1 : till / RATE + 0.05; let a = from / RATE; for (const [, e] of pauses) if (e > a - 0.5 && e < a) { a = e; break; } return b <= a ? Math.max(b - 0.08, a - 0.1) : (a + b) / 2 - 0.02; }
    }
    let x = t.a, d = 0.4; for (const [a, b] of pauses) { const e = Math.max(0, a - t.a, t.a - b); if (e < d) { d = e; x = Math.max(a, b - 0.12); } } return x;
  }
  /** Turns long enough to be seen. The last one may still go on. */
  private turnsOf(ts: Turn[]): Turn[] { const o: Turn[] = []; ts.forEach((t, i) => { const l = o.at(-1); if (i && i < ts.length - 1 && t.b - t.a < SHORTEST * 0.6) return; if (l && l.who === t.who && !!l.both === !!t.both) return; o.push(t); }); return o; }
  private eye(t: Turn): string { const wide = this.eyes.find((e) => e.wide), who = this.ears[t.who]?.who; return ((t.both && wide) || this.eyes.find((e) => !e.wide && e.who && e.who === who) || wide)?.source ?? ''; }
  private lanes(): Lane[] { return this.ears.map((e) => ({ who: e.who, files: [{ peaks: e.v.subarray(0, e.n), line: { at: 0, k: 1 } }] })); }
  private put(source: string, hand = false, t = this.at) { const l = this.log.at(-1); if (l && Math.abs(l.t - this.at) < 1e-6) this.log.pop(); const b = this.log.at(-1); if (b?.source === source && !!b.hand === hand) return; this.log.push({ t: Math.round(t * 100) / 100, source, ...(hand ? { hand } : {}) }); }
}
