// Chooses the camera while the recording goes on. It hears every microphone, a tenth of a second at a time, and decides
// about a moment only when it is DELAY seconds old: by then it is known who really talks and where the pause before the
// first word was, so the picture changes there and not in the middle of a word. A tapped camera stays until it is handed
// back. The list of switches is what the programme shows and what the project is cut from. See docs/podcast-mode.md, "Live".
import { First } from './first.ts';
import { RATE } from './sync.ts';
import { type Known, type Lane, type Turn, talkOf } from './talk.ts';

export const DELAY = 1.5; // seconds the programme runs behind life
/** From second `t` of the recording on, the camera `source` is on. `hand`: chosen by a person. */
export interface Switch { t: number; source: string; hand?: boolean }
export interface Eye { source: string; who: string; wide: boolean }
const STEP = 0.1, SEE = 14 /* seconds looked at for one decision */, LEARN = 600 /* seconds from which it is learned how loud everybody is */, SHORTEST = 2, ALONE = 9 /* seconds for each camera when nothing tells who talks */;

export class Switcher {
  log: Switch[] = [];
  /** Whether the sound tells who talks, 0 to 1. */
  sure = 0;
  private ears: { who: string; v: Uint8Array; n: number }[]; private eyes: Eye[]; private at = 0; private held = false; private known: Known | null = null; private learned = -Infinity; private first: First; private early = 0; private byTime = false;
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
    if (now - this.learned > (now < 60 ? 2 : 6)) { this.learned = now; this.learn(talkOf(this.lanes(), Math.max(0, now - LEARN), now, [], undefined, true).known!); this.early = this.first.learn(); this.byTime = this.sure < 0.6 && this.early > 0.25; if (this.byTime) this.sure = this.early; }
    const from = Math.max(0, this.at - SEE + 4), k = talkOf(this.lanes(), from, now, [], this.known ?? undefined, false, this.byTime ? (a, b, t) => this.first.tell(a, b, t) : undefined), turns = this.sure > 0.25 ? this.turnsOf(k.turns) : [];
    // A turn begins in the pause before its first word.
    const begins = turns.map((t) => { let x = t.a, d = 0.4; for (const [a, b] of k.pauses) { const e = Math.max(0, a - t.a, t.a - b); if (e < d) { d = e; x = Math.max(a, b - 0.12); } } return x; });
    while (now - this.at >= DELAY + STEP) {
      this.at = Math.round((this.at + STEP) * 100) / 100; if (this.held || this.eyes.length < 2) continue;
      const l = this.log.at(-1)!, long = this.at - l.t; if (long < SHORTEST) continue;
      if (this.ears.length < 2) { if (long > ALONE && k.pauses.some(([a, b]) => a < this.at && b > this.at)) this.put(this.eyes[(this.eyes.findIndex((e) => e.source === l.source) + 1) % this.eyes.length].source); continue; }
      if (this.sure <= 0.25) { const w = this.eyes.find((e) => e.wide)?.source; if (w && w !== l.source) this.put(w); continue; }
      let i = turns.length - 1; while (i > 0 && begins[i] > this.at) i--; const t = turns[i]; if (!t) continue; const want = this.eye(t); if (want && want !== l.source) this.put(want);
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
  /** Turns long enough to be seen. The last one may still go on. */
  private turnsOf(ts: Turn[]): Turn[] { const o: Turn[] = []; ts.forEach((t, i) => { const l = o.at(-1); if (i && i < ts.length - 1 && t.b - t.a < SHORTEST * 0.6) return; if (l && l.who === t.who && !!l.both === !!t.both) return; o.push(t); }); return o; }
  private eye(t: Turn): string { const wide = this.eyes.find((e) => e.wide), who = this.ears[t.who]?.who; return ((t.both && wide) || this.eyes.find((e) => !e.wide && e.who && e.who === who) || wide)?.source ?? ''; }
  private lanes(): Lane[] { return this.ears.map((e) => ({ who: e.who, files: [{ peaks: e.v.subarray(0, e.n), line: { at: 0, k: 1 } }] })); }
  private put(source: string, hand = false) { const l = this.log.at(-1); if (l && Math.abs(l.t - this.at) < 1e-6) this.log.pop(); const b = this.log.at(-1); if (b?.source === source && !!b.hand === hand) return; this.log.push({ t: this.at, source, ...(hand ? { hand } : {}) }); }
}
