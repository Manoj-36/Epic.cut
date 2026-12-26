import { describe, expect, it } from 'vitest';
import { pick, roomFor, type Manifest, type SpeechModel } from '../src/ai/speech/manifest.ts';
import large from '../tools/speech/kannada-large.json';
import small from '../tools/speech/kannada.json';

const recipe = (r: object) => ({ ...r, files: {} }) as SpeechModel;
const all: Manifest = { v: 1, models: [recipe(large), recipe(small)] }, got = (d: Parameters<typeof roomFor>[0], webgpu = true) => pick(all, 'kn', { webgpu, memoryMB: roomFor(d) }).model?.id;

describe('the large Kannada captions', () => {
  it('never go to a phone or tablet, however much memory it has', () => {
    for (const gb of [2, 3, 4, 6, 8, 12, 16, 32]) for (const webgpu of [true, false]) {
      expect(got({ apple: true, phone: true, gb }, webgpu)).toBe(all.models[1].id);
      expect(got({ apple: false, phone: true, gb }, webgpu)).toBe(gb <= 2 && all.models[1].memoryMB > 500 ? undefined : all.models[1].id);
    }
  });
  it('go to a computer with more than 4 GB, and the small ones to every other', () => {
    expect(got({ apple: false, phone: false, gb: 8 })).toBe(all.models[0].id); expect(got({ apple: false, phone: false, gb: 4 })).toBe(all.models[1].id);
  });
});
