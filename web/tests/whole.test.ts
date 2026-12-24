import { describe, expect, it } from 'vitest';
import { Whole, shares } from '../src/ui/panels/inspect/whole.ts';

describe('one bar for captions', () => {
  it('gives every part a fair share, and none to files that are there', () => {
    for (const [l, s, r] of [[4e8, 20, 1], [4e8, 1800, 2], [1e6, 5, 0.5], [0, 60, 1], [0, 1, 1]]) { const p = shares(l, s, r); expect(p[0] + p[1] + p[2]).toBeCloseTo(1); expect(Math.min(...p)).toBeGreaterThanOrEqual(0); if (l) expect(p[0]).toBeGreaterThanOrEqual(0.3); else expect(p[0]).toBe(0); }
  });
  it('never goes back, never stands still, and does not end before the work', () => {
    const w = new Whole(4e8, 60, 1); let t = 0, last = 0, still = 0, worst = 0; const all: number[] = [];
    const run = (sec: number) => { for (let i = 0; i < sec * 10; i++) { t += 100; const v = w.at(t); expect(v).toBeGreaterThanOrEqual(last); still = Math.floor(v * 1000) === Math.floor(last * 1000) ? still + 0.1 : 0; worst = Math.max(worst, still); last = v; all.push(v); } };
    w.report({ stage: 'fetch', done: 0, total: 4e8 }); run(1);
    for (let i = 1; i <= 40; i++) { w.report({ stage: 'fetch', done: i * 1e7, total: 4e8 }); run(1); }
    w.report({ stage: 'fetch', done: 2e8, total: 4e8 }); run(2); // a part that is brought in again
    const f = last; w.report({ stage: 'open', done: 0, total: 1 }); run(6); expect(last).toBeGreaterThan(f);
    for (let i = 0; i < 5; i++) { w.report({ stage: 'hear', done: i * 12, total: 60 }); run(12); } w.report({ stage: 'hear', done: 60, total: 60 }); run(1);
    expect(worst).toBeLessThan(5); expect(last).toBeLessThanOrEqual(0.99); expect(last).toBeGreaterThan(0.95);
  });
  it('is only listening when everything is there', () => { const w = new Whole(0, 40, 1); w.report({ stage: 'hear', done: 20, total: 40 }); w.at(0); for (let t = 100; t < 3000; t += 100) w.at(t); expect(w.at(3000)).toBeGreaterThan(0.5); expect(w.at(3100)).toBeLessThan(0.75); });
});
