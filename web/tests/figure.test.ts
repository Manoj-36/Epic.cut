// The shape of a person from our own program against the general runtime, where the file is here, and ways back with left-out pictures.
// @ts-expect-error the tests run in Node, whose types the app does not install
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Line, join } from '../src/ai/track/cut.ts';
import { packCells } from '../src/engine/matte.ts';
import { unpack } from '../src/ai/pack.ts';
import { bodyOf } from '../src/ai/track/net/body.ts';
import { Desk, readNet } from '../src/ai/track/net/net.ts';
import { program } from '../src/ai/track/net/program.ts';

const FILE = new URL('../public/models/tracking/body-points-full.bin', import.meta.url).pathname;
describe.runIf(fs.existsSync(FILE))('the shape of a person', () => {
  it('is the same as from the general runtime', async () => {
    const S = 256, px = new Uint8ClampedArray(S * S * 4).map((_, i) => { const p = i >> 2, x = (p % S) / S - 0.5, y = Math.floor(p / S) / S - 0.5; return x * x * 9 + y * y * 2 < 0.4 ? 60 + 40 * Math.sin(i / 7) : 190 + 40 * Math.sin(i / 71) * Math.cos(i / 9001); });
    const ort = await import('onnxruntime-web/wasm'); ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; const net = await ort.InferenceSession.create(await unpack(new Uint8Array(fs.readFileSync(FILE))), { executionProviders: ['wasm'] });
    const a = new Float32Array(S * S * 3); for (let i = 0, o = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) a[o++] = px[i + c] / 255; const r = Object.values(await net.run({ [net.inputNames[0]]: new ort.Tensor('float32', a, [1, S, S, 3]) })).find((v) => v.data.length === S * S)!.data as Float32Array;
    const m = bodyOf(await Desk.open(program() as BufferSource), readNet(await unpack(new Uint8Array(fs.readFileSync(FILE)))))(px); let worst = 0; for (let i = 0; i < m.length; i++) worst = Math.max(worst, Math.abs(m[i] - 255 / (1 + Math.exp(-r[i])))); expect(worst).toBeLessThan(2.5);
  }, 60000);
});

describe('ways back with left-out pictures', () => {
  const line = (t: number, x: number): Line => { const c = new Uint8Array(64).fill(255); return { t, rect: [x, 10, 40, 40], w: 8, h: 8, bytes: packCells(c, 8, 8), sure: 1 }; };
  it('an old outline does not stay where the new way left one out', () => {
    const old = new Map<number, Line>(), back = new Map<number, Line>(); for (let i = 0; i <= 40; i++) { old.set(i, line(i / 60, 100)); if (i % 2 === 0) back.set(i, line(i / 60, i < 30 ? 100 : 300)); }
    join(old, back, 40, 0); for (let i = 32; i <= 40; i += 2) expect(old.get(i)!.rect[0]).toBe(300); for (let i = 33; i < 40; i += 2) expect(old.has(i)).toBe(false); expect(old.has(1)).toBe(true);
  });
});
