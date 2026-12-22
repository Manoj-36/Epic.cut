// Text that moves in pieces: timing, order, and cutting any script without breaking a letter.
import { describe, expect, it } from 'vitest';
import { PIECE_IN, PIECE_LOOP, along, entering, reachOf, standing, still, turns } from '../src/core/pieces.ts';
import { cleanMore } from '../src/core/carry.ts';
import { fromRight, letters, levels, shapes, visual } from '../src/core/script.ts';
import { fontProblem } from '../src/engine/fontfile.ts';

describe('pieces', () => {
  it('has unique names and moves', () => { const all = [...PIECE_IN, ...PIECE_LOOP]; expect(new Set(all.map((m) => m.id)).size).toBe(all.length); expect(new Set(all.map((m) => m.name)).size).toBe(all.length); });
  it('orders are complete and stable', () => {
    for (const o of ['forward', 'backward', 'mixed'] as const) expect([...turns(9, o)].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(turns(12, 'mixed')).toEqual(turns(12, 'mixed')); expect(turns(12, 'mixed')).not.toEqual(turns(12, 'forward'));
    expect(turns(5, 'middle')).toEqual([2, 1, 0, 1, 2]); expect(turns(4, 'middle')).toEqual([1, 0, 0, 1]); expect(turns(5, 'ends')).toEqual([0, 1, 2, 1, 0]);
  });
  it('every piece starts at nothing, ends in place, and leaves in the order it came', () => {
    for (const d of [0, 0.3, 1]) for (let t = 0; t < 6; t++) { expect(along(0, t, 5, d, false)).toBe(0); expect(along(1, t, 5, d, false)).toBe(1); expect(along(1, t, 5, d, true)).toBe(1); }
    expect(along(0.5, 0, 5, 0.5, false)).toBeGreaterThan(along(0.5, 5, 5, 0.5, false)); expect(along(0.5, 0, 5, 0.5, true)).toBeLessThan(along(0.5, 5, 5, 0.5, true));
  });
  it('moves settle without a jump and stay within their room', () => {
    for (const m of PIECE_IN) for (const z of [0.2, 1, 2]) {
      const q = entering(m.id, 0.9999, 3, 2, z, false), r = still(); expect(entering(m.id, 1, 3, 2, z, false)).toEqual(r);
      for (const k of ['dx', 'dy', 'sx', 'sy', 'rot', 'skew', 'a'] as const) expect(Math.abs(q[k] - r[k]), `${m.id} ${k}`).toBeLessThan(0.02);
      const [x, y] = reachOf(m.id, z, 4); for (let k = 0.02; k < 1; k += 0.02) { const p = entering(m.id, k, 3, 2, z, false); if (p.a > 0.2 && !p.mask) { expect(Math.abs(p.dx), m.id).toBeLessThan(x + 0.6); expect(Math.abs(p.dy), m.id).toBeLessThan(y + 0.6); } }
    }
  });
  it('loops are finite and do something', () => { for (const m of PIECE_LOOP) { const at = [0.2, 0.9, 1.7].map((t) => JSON.stringify(standing(m.id, t, 0.1, 1, 1))); expect(new Set(at).size, m.id).toBeGreaterThan(1); expect(at.join()).not.toContain('null'); } });
  it('settings travel in templates, checked', () => { expect(cleanMore({ pieces: { in: { by: 'word', order: 'no', delay: 9, strength: 1.5 }, x: 1 } })).toEqual({ pieces: { in: { by: 'word', strength: 1.5 } } }); });
});

describe('scripts', () => {
  it('keeps letters whole', () => {
    expect(letters('ಕ್ಷಮಿಸಿ')).toEqual(['ಕ್ಷ', 'ಮಿ', 'ಸಿ']); expect(letters('ಸ್ತ್ರೀ')).toEqual(['ಸ್ತ್ರೀ']); expect(letters('स्त्री')).toEqual(['स्त्री']); expect(letters('నమస్కారం')).toEqual(['న', 'మ', 'స్కా', 'రం']);
    expect(letters('சங்கம்')).toEqual(['ச', 'ங்', 'க', 'ம்']); expect(letters('ശ്രീ')).toEqual(['ശ്രീ']); expect(letters('ශ්‍රී')).toEqual(['ශ්‍රී']); expect(letters('ខ្មែរ')).toEqual(['ខ្មែ', 'រ']); expect(letters('👨‍👩‍👧‍👦🇮🇳')).toEqual(['👨‍👩‍👧‍👦', '🇮🇳']);
  });
  it('holds Arabic letters in the shape they have in the word', () => {
    const j = '\u200d'; expect(shapes('سلام').map((x) => x.s)).toEqual([`س${j}`, `${j}لا`, 'م']); expect(shapes('بيت').map((x) => x.s)).toEqual([`ب${j}`, `${j}ي${j}`, `${j}ت`]); expect(shapes('دار').map((x) => x.s)).toEqual(['د', 'ا', 'ر']); expect(shapes('abc').map((x) => x.s)).toEqual(['a', 'b', 'c']);
  });
  it('puts mixed directions in the order they are read', () => {
    const seen = (s: string) => { const ps = [...s], lv = levels(ps, fromRight(s)); return visual(lv).map(([a, b, l]) => (l % 2 ? ps.slice(a, b).reverse() : ps.slice(a, b)).join('')).join(''); };
    expect(seen('abc שלום def')).toBe('abc םולש def'); expect(seen('שלום abc')).toBe('abc םולש'); expect(seen('מחיר 25.5')).toBe('25.5 ריחמ'); expect(seen('אב 12 גד')).toBe('דג 12 בא'); expect(seen('plain 12.5%')).toBe('plain 12.5%');
  });
});

describe('font files', () => {
  const of = (...b: (number | string)[]) => new Uint8Array(b.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));
  it('says what is wrong', () => {
    expect(fontProblem(of())).toMatch(/empty/); expect(fontProblem(of('ttcf', 0, 0))).toMatch(/several fonts/); expect(fontProblem(of('PK', 3, 4))).toMatch(/ZIP/); expect(fontProblem(of('<html>'))).toMatch(/not a font/);
    expect(fontProblem(of('%!PS-AdobeFont'))).toMatch(/PostScript/); expect(fontProblem(of('wOF2', 0, 1, 0, 0, 0, 1, 0, 0, 1, 2))).toMatch(/missing/); expect(fontProblem(of('OTTO', 0, 1, 0, 0, 0, 0, 0, 0, 'name', 0, 0, 0, 0, 0, 0, 0, 28, 0, 0, 0, 4, 1, 2, 3, 4))).toBeNull();
  });
});
