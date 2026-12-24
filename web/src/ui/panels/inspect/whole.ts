// One bar for the whole of making captions: bringing in what is missing, opening it, and listening. Its parts get as much of
// the bar as they are likely to take of the time. It only ever goes forward, and it keeps moving a little between two reports.
export interface Step { stage: 'fetch' | 'open' | 'hear'; done: number; total: number }

const NET = 8e6; // bytes a second a phone connection is taken to bring in
/** Shares of the bar for [bringing in, opening, listening], together 1. Nothing to bring in: no share for it. */
export const shares = (left: number, sound: number, rate: number): [number, number, number] => {
  const f = left > 0 ? Math.max(6, left / NET) : 0, o = left > 0 ? 6 : 4, h = Math.max(4, sound * rate), all = f + o + h;
  let a = f / all; if (f) a = Math.min(0.6, Math.max(0.3, a)); const b = Math.min(0.12, (o / (o + h)) * (1 - a)); return [a, b, 1 - a - b];
};

export class Whole {
  private shown = 0; private seen = -1; private goal = 0; private roof = 0.01; private tau = 6;
  private part: [number, number, number];
  constructor(left: number, private sound: number, private rate: number) { this.part = shares(left, sound, rate); }
  /** What the work says about itself. */
  report(s: Step) {
    const [a, b, c] = this.part, k = s.total > 0 ? Math.min(1, s.done / s.total) : 0;
    if (s.stage === 'fetch') { this.set(a * k, Math.min(a, a * k + 0.02), 5); return; }
    if (s.stage === 'open') { this.set(a, a + b * 0.95, 5); return; }
    // Listening is reported once a sentence or so. Until then the bar goes on towards where the next report should be.
    const next = Math.min(1, k + 14 / Math.max(14, this.sound)); this.set(a + b + c * k, a + b + c * (k + (next - k) * 0.9), Math.max(1.5, 9 * this.rate));
  }
  private set(goal: number, roof: number, tau: number) { this.goal = Math.max(this.goal, goal); this.roof = Math.max(this.goal, roof); this.tau = tau; }
  /** How much of the bar to show at a moment in milliseconds: between 0 and 0.99, never less than before. */
  at(now: number): number {
    const dt = this.seen < 0 ? 0 : Math.min(1, Math.max(0, (now - this.seen) / 1000)); this.seen = now;
    if (this.shown < this.goal) this.shown += (this.goal - this.shown) * (1 - Math.exp(-dt / 0.25)); // catches up softly
    if (this.shown > this.goal - 0.004) this.shown = Math.max(this.shown, this.shown + (this.roof - this.shown) * (1 - Math.exp(-dt / this.tau)));
    return Math.min(0.99, this.shown);
  }
}
