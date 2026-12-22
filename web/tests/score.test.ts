import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain script, without types
import { distance, plain, score } from '../tools/score.mjs';

describe('measuring', () => {
  it('counts only what is heard', () => { expect(plain("It's  Mysuru, ok?")).toBe('its mysuru ok'); expect(plain('ನಮಸ್ಕಾರ, ಮೈಸೂರು!')).toBe('ನಮಸ್ಕಾರ ಮೈಸೂರು'); expect(plain('ಕ್\u200cಷ')).toBe('ಕ್ಷ'); });
  it('counts the fewest changes', () => { expect(distance([...'kitten'], [...'sitting'])).toBe(3); expect(distance([], [1, 2])).toBe(2); expect(distance([1], [])).toBe(1); });
  it('weighs clips by their length', () => {
    const s = score([['ನಾನು ಮನೆಗೆ ಹೋಗುತ್ತೇನೆ', 'ನಾನು ಮನೆಗೆ ಹೋಗುತೇನೆ'], ['ಸರಿ', 'ಸರಿ']]); expect(s.wer).toBeCloseTo(1 / 4); expect(s.cer).toBeCloseTo(2 / 22); expect(s.clips).toBe(2);
    expect(score([['a b', '']]).wer).toBe(1); expect(score([['', '']]).wer).toBe(0);
  });
});
