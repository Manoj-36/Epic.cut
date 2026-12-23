// The points of a cut-out and their own undo steps, and the drawn outline.
import { describe, expect, it } from 'vitest';
import { addTap, changed, clearAll, closeStep, dropTap, flipTap, frameOf, moveTap, near, nextTo, noPoints, numbered, redoPoints, setFrame, undoPoints } from '../src/ui/track/points.ts';
import { borders } from '../src/ui/track/outline.ts';

describe('points of a cut-out', () => {
  it('adds, undoes and redoes, any number', () => {
    let p = noPoints(); for (let i = 0; i < 40; i++) p = addTap(p, 1, i, i, i % 5 !== 4);
    expect(numbered(p.marks[0]).length).toBe(40); expect(numbered(p.marks[0])[4]).toMatchObject({ n: 5, keep: false });
    for (let i = 0; i < 38; i++) p = undoPoints(p); expect(p.marks[0].taps).toEqual([[0, 0, 1], [1, 1, 1]]);
    p = redoPoints(p); expect(p.marks[0].taps.length).toBe(3);
    p = addTap(p, 1, 9, 9, true); expect(p.future).toEqual([]);
    for (let i = 0; i < 9; i++) p = undoPoints(p); expect(p.marks).toEqual([]); expect(undoPoints(p)).toBe(p);
  });
  it('one drag is one step', () => {
    let p = addTap(noPoints(), 0, 5, 5, true); for (let i = 0; i < 20; i++) p = moveTap(p, 0, 0, 5 + i, 6, 'd1'); p = closeStep(p); for (let i = 0; i < 3; i++) p = moveTap(p, 0, 0, 50, 6 + i, 'd1');
    expect(p.marks[0].taps[0]).toEqual([50, 8, 1]); p = undoPoints(p); expect(p.marks[0].taps[0]).toEqual([24, 6, 1]); p = undoPoints(p); expect(p.marks[0].taps[0]).toEqual([5, 5, 1]);
  });
  it('flips and deletes points, never a corner of a frame', () => {
    let p = setFrame(addTap(noPoints(), 0, 5, 5, true), 0, [90, 80, 10, 20]); expect(frameOf(p.marks[0])).toEqual([10, 20, 90, 80]); expect(numbered(p.marks[0])).toEqual([{ i: 2, n: 1, x: 5, y: 5, keep: true }]);
    p = flipTap(p, 0, 2); expect(p.marks[0].taps[2]).toEqual([5, 5, 0]); p = flipTap(p, 0, 0); expect(p.marks[0].taps[0][2]).toBe(2);
    p = setFrame(p, 0, [0, 0, 5, 5]); expect(p.marks[0].taps.length).toBe(3); p = setFrame(p, 0, null); expect(p.marks[0].taps).toEqual([[5, 5, 0]]);
    p = dropTap(p, 0, 0); expect(p.marks).toEqual([]);
  });
  it('clears everything and brings it back', () => { const p = addTap(addTap(noPoints(), 0, 1, 1, true), 3, 2, 2, false), q = clearAll(p); expect(q.marks).toEqual([]); expect(undoPoints(q).marks).toBe(p.marks); expect(clearAll(q)).toBe(q); });
  it('keeps pictures apart, but not two readings of the same one', () => {
    const tol = near(30); let p = addTap(noPoints(), 2, 1, 1, true, tol); p = addTap(p, 2.004, 2, 2, true, tol); p = addTap(p, 2.0333, 3, 3, true, tol); p = addTap(p, 1, 4, 4, true, tol);
    expect(p.marks.map((m) => [m.t, m.taps.length])).toEqual([[1, 1], [2, 2], [2.0333, 1]]);
    expect(nextTo([1, 2, 3], 2, 1)).toBe(3); expect(nextTo([1, 2, 3], 2, -1)).toBe(1); expect(nextTo([1], 1, 1)).toBeNull();
  });
  it('says where two lists differ', () => { const a = addTap(addTap(noPoints(), 0, 1, 1, true), 3, 2, 2, false); expect(changed(a.marks, a.marks.map((m) => ({ ...m, taps: m.taps.slice() })))).toEqual([]); expect(changed(a.marks, addTap(a, 3, 5, 5, true).marks)).toEqual([3]); expect(changed(a.marks, addTap(a, 5, 5, 5, true).marks)).toEqual([5]); expect(changed(a.marks, [])).toEqual([0, 3]); });
});

describe('the drawn outline', () => {
  it('runs along the middle between inside and outside', () => {
    const w = 8, h = 6, a = new Uint8Array(w * h); for (let y = 2; y < 4; y++) for (let x = 3; x < 6; x++) a[y * w + x] = 255;
    const l = borders(a, w, h); let x0 = 99, x1 = -9, y0 = 99, y1 = -9; for (let i = 0; i < l.length; i += 2) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); y0 = Math.min(y0, l[i + 1]); y1 = Math.max(y1, l[i + 1]); }
    expect([x0, x1, y0, y1].map((v) => Math.round(v * 10) / 10)).toEqual([3, 6, 2, 4]);
  });
  it('closes at the rim of the picture', () => { const a = new Uint8Array(16).fill(255), l = borders(a, 4, 4); expect(l.length).toBeGreaterThan(40); });
});
