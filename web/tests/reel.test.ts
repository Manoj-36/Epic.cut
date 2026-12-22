import { expect, test } from 'vitest';
import { reelOf } from '../src/core/reel.ts';
test('reel links are cleaned, others are left alone', () => {
  const r = (u: string) => reelOf(new URL(u));
  expect(r('https://www.instagram.com/reel/DAbc_12-x/?igsh=Zm9v&utm_source=x')).toBe('https://www.instagram.com/reel/DAbc_12-x/');
  expect(r('https://instagram.com/reels/DAbc12')).toBe('https://www.instagram.com/reel/DAbc12/');
  expect(r('https://www.instagram.com/some.one/reel/DAbc12/')).toBe('https://www.instagram.com/reel/DAbc12/');
  expect(r('https://www.instagram.com/share/reel/BAabc12/')).toBe('https://www.instagram.com/share/reel/BAabc12/');
  for (const u of ['https://www.instagram.com/some.one/', 'https://instagram.com.evil.example/reel/DAbc12/', 'https://youtu.be/abc12345']) expect(r(u)).toBeNull();
});
