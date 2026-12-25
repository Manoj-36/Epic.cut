// The parts of the picture staged effects are worked out in: none may leave out something the shader would draw.
import { describe, expect, it } from 'vitest';
import { type Box, bow, manSize, notesOf, stageOf } from '../src/engine/stage.ts';
import { stepSource, fxSource } from '../src/engine/shaders.ts';
import { STAGE_FX } from '../src/core/wear.ts';

const who = [0.52, 0.95, 0.3, 0.8], bb: Box = [0.35, 0.12, 0.7, 0.96], inn = (b: Box, x: number, y: number) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
describe('parts of a staged picture', () => {
  it('exist for every one, at any time, size and shape, and somebody is always inside a near one', () => {
    for (const id of STAGE_FX) for (const asp of [16 / 9, 1, 9 / 16]) for (const sz of [0.5, 1, 2]) for (let t = 0; t < 3; t += 0.04) {
      const s = stageOf(id, t, sz, asp, who, bb, 5); expect(s, id).toBeTruthy(); for (const p of s!.parts) { expect(p.box.every(Number.isFinite), id).toBe(true); expect(p.box[2] > p.box[0] && p.box[3] > p.box[1], `${id} ${t}`).toBe(true); }
      if (id !== 'halfworld' && !s!.flat) expect(s!.parts[0].box, id).toEqual([0, 0, 1, 1]);
    }
    // On plain ground: the corners of the outline, brought to where the shader shows them, lie inside.
    const h = 0.66, asp = 16 / 9, b = stageOf('plainground', 2, 1, asp, who, bb)!.parts[0].box; for (const x of [bb[0], bb[2]]) for (const y of [bb[1], bb[3]]) expect(inn(b, 0.49 + ((x - who[0]) * h) / who[3], 0.5 + ((y - who[1] + who[3] / 2) * h) / who[3])).toBe(true);
  });
  it('hold the rows of large words while they are there: the middle one comes, the others go', () => {
    const wide = (t: number) => stageOf('closeupbox', t, 1, 16 / 9, who, bb, 5)!.parts.filter((p) => p.far).map((p) => Math.round((p.box[1] + p.box[3]) * 50)); expect(wide(0.02)).toEqual([22, 78]); expect(wide(0.3)).toEqual([22, 50, 78]); expect(wide(1)).toEqual([50]);
  });
  it('hold the whole of an arc', () => {
    const asp = 16 / 9; for (const f of [0.22, -0.3, 0.35]) for (const [a, b] of [[[0.2, 0.3], [0.7, 0.6]], [[0.8, 0.2], [0.3, 0.25]], [[0.5, 0.9], [0.5, 0.1]]]) {
      const box = bow(a, b, f, asp), dx = (b[0] - a[0]) * asp, dy = b[1] - a[1], s = Math.sign(f), mx = ((a[0] + b[0]) / 2) * asp - dy * s * 0.5 * Math.abs(f), my = (a[1] + b[1]) / 2 + dx * s * 0.5 * Math.abs(f), R = Math.hypot(dx, dy) * Math.sqrt(0.25 + 0.25 * f * f); let on = 0;
      for (let k = 0; k < 720; k++) { const x = mx + Math.cos((k * Math.PI) / 360) * R, y = my + Math.sin((k * Math.PI) / 360) * R; if ((x - a[0] * asp) * -dy * s + (y - a[1]) * dx * s > 0) continue; on++; expect(inn(box, x / asp, y), `${f} ${x / asp} ${y} ${box}`).toBe(true); }
      expect(on).toBeGreaterThan(50);
    }
  });
  it('need the person in full only where they are shown large', () => { expect(manSize('oneafterother', 16 / 9, 0.8, 0.8)).toBe(0.5); expect(manSize('oneafterother', 16 / 9, 1, 0.8)).toBe(0.75); expect(manSize('plainground', 16 / 9, 1, 0.8)).toBe(1); expect(manSize('halfworld', 1, 1, 0.8)).toBe(1); });
  it('lay boxes on details piece by piece, and the programs know which way they are drawn', () => {
    const dt = new Float32Array(48); dt.set([0.1, 0.1, 0.2, 0.2, 0.5, 0.5, 0.7, 0.6]); expect(notesOf('detailboxes', dt, 1, 1.5).map((n) => n.how)).toEqual([0, 1, 0, 1, 2, 3, 2, 3]); expect(notesOf('detailloops', dt, 1, 1.5).map((n) => n.how)).toEqual([4, 4, 5, 6, 5]); expect(notesOf('detailboxes', new Float32Array(48), 1, 1)).toEqual([]);
    expect(fxSource('measured', 'far')).toContain('#define FAR'); expect(fxSource('measured')).not.toContain('#define FAR'); for (const n of ['one', 'water', 'note', 'drag']) expect(stepSource(n).startsWith('#version 300 es')).toBe(true);
  });
});
