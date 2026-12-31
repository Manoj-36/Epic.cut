import { expect, it } from 'vitest';
// @ts-expect-error the tests run in Node, whose types the app does not install
import { readFileSync, readdirSync } from 'node:fs';

it('no shader asks the size of a sampler that was handed to a function: older Chrome on Android answers wrong', () => {
  for (const f of readdirSync('src/engine') as string[]) if (/^shaders.*\.ts$/.test(f)) {
    const s = readFileSync(`src/engine/${f}`, 'utf8') as string;
    for (const m of s.matchAll(/(?<!uniform )\bsampler2D (\w+)[,)]/g)) expect(new RegExp(`textureSize\\(${m[1]},`).test(s.slice(m.index, m.index + 700)), `${f}: ${m[1]}`).toBe(false);
  }
});
