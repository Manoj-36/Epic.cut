// The lists of text looks and the whole-text tools: names, fonts that are really there, and what a look may and may not change.
import { describe, expect, it } from 'vitest';
import { FONTS, HAS_KANNADA, TEXT_PRESETS } from '../src/core/catalog.ts';
import { type Project, DEFAULT_TEXT, findClip, newClip, newProject } from '../src/core/model.ts';
import { place } from '../src/core/ops.ts';
import { autoSplit, lasting, partsOf } from '../src/core/textedit.ts';
import { BUBBLES, MOVE_NAMES, OUT_NAMES, TEXT_KINDS, TEXT_STYLES, TEXT_TEMPLATES, WORD_ART, dress, fontKind, fontsFor, wear, wears } from '../src/core/textlooks.ts';
import { ANIM_IN, ANIM_LOOP } from '../src/core/catalog.ts';
import { PIECE_IN, PIECE_LOOP } from '../src/core/pieces.ts';
import { BUBBLE_SHAPES, PLATES } from '../src/engine/plates.ts';

const unique = (l: string[]) => expect(new Set(l).size).toBe(l.length), text = () => ({ ...DEFAULT_TEXT, text: 'Mine' });
const withText = (o = {}, s = {}): [Project, string] => { const p = newProject('T', '16:9'), c = newClip('text', { start: 1, dur: 2, text: { ...text(), ...s }, ...o }); place(p, c); return [p, c.id]; };
describe('lists', () => {
  it('has them all, each id and name once', () => {
    const own = TEXT_TEMPLATES.filter((x) => x.id.startsWith('t-')); expect(own.length).toBeGreaterThanOrEqual(30); expect(TEXT_TEMPLATES.length).toBe(own.length + TEXT_PRESETS.length); expect(WORD_ART.length).toBeGreaterThanOrEqual(30); expect(TEXT_STYLES.length).toBe(22); expect(BUBBLES.length).toBeGreaterThanOrEqual(16); expect(new Set(BUBBLES.map((x) => x.style.plate!.id)).size).toBeGreaterThanOrEqual(8);
    for (const l of [TEXT_TEMPLATES, WORD_ART, TEXT_STYLES, BUBBLES]) { unique(l.map((x) => x.id)); unique(l.map((x) => x.name)); }
  });
  it('every kind has something, and nothing stands in a kind that is not shown', () => { for (const [l, k] of [[TEXT_TEMPLATES, TEXT_KINDS.templates], [WORD_ART, TEXT_KINDS.effects]] as const) { for (const n of k) expect(l.filter((x) => x.kinds.includes(n)).length, n).toBeGreaterThan(3); for (const x of l) for (const n of x.kinds) expect(k, x.id).toContain(n); } });
  it('uses fonts, moves and shapes the app has', () => {
    const f = new Set(FONTS.map((x) => x.id)), mv = new Set([...ANIM_IN, ...ANIM_LOOP, ...PIECE_IN, ...PIECE_LOOP].map((x) => x.id));
    for (const x of TEXT_TEMPLATES) { expect(f.has(x.style.font!), x.id).toBe(true); if (x.style.small?.font) expect(f.has(x.style.small.font), x.id).toBe(true); for (const m of [x.animIn, x.animLoop]) if (m) expect(mv.has(m), `${x.id} ${m}`).toBe(true); if (x.style.plate) expect(PLATES[x.style.plate.id], x.id).toBeTruthy(); }
    for (const x of BUBBLES) expect(BUBBLE_SHAPES).toContain(x.style.plate!.id); for (const id of [...Object.keys(MOVE_NAMES), ...Object.keys(OUT_NAMES)]) expect(mv.has(id), id).toBe(true);
  });
  it('knows the kind of every font, Kannada ones first for Kannada words', () => { for (const x of FONTS) expect(TEXT_KINDS.fonts.includes(fontKind(x.id)) || /Kannada|Tamil|Telugu|Malayalam|Baloo|Akaya|Padyakke|Hubballi|Benne|Kalam|Devanagari|Rozha|Kavivanar|Coiny|Catamaran|Ravi Prakash|Ramabhadra|Chilanka|Gayathri|Tenali/.test(x.id), x.id).toBe(true); expect(HAS_KANNADA.test(fontsFor('ನಮಸ್ಕಾರ')[0].id)).toBe(true); expect(fontsFor('Hello')[0].id).toBe('Geist'); expect(fontsFor('ನಮಸ್ಕಾರ').length).toBe(FONTS.length); });
});
describe('putting a look on', () => {
  it('leaves nothing of the last one', () => { for (const a of WORD_ART) { const q = text(), clean = JSON.stringify(q); dress(q, a.style, 'letters'); expect(wears(q, a.style, 'letters'), a.id).toBe(true); dress(q, null, 'letters'); expect(JSON.stringify(q)).toBe(clean); } });
  it('an effect keeps font, size and box; a bubble keeps the letters', () => { const q = { ...text(), font: 'Lobster', size: 40, bgOn: true, bg: '#123456' }; dress(q, WORD_ART[1].style, 'letters'); expect([q.font, q.size, q.bgOn, q.bg]).toEqual(['Lobster', 40, true, '#123456']); const { color: _, ...o } = BUBBLES[0].style; dress(q, o, 'plate'); expect(q.plate!.id).toBe('speech'); expect(q.stroke).toBe(WORD_ART[1].style.stroke); });
  it('a template keeps typed words and gives Kannada a font that has it', () => { for (const x of TEXT_TEMPLATES) { const q = { ...text(), text: 'ಕ್ಷಮಿಸಿ\nಮೈಸೂರು' }; wear(q, x); expect(q.text).toBe('ಕ್ಷಮಿಸಿ\nಮೈಸೂರು'); expect(HAS_KANNADA.test(q.font), x.id).toBe(true); if (q.small?.font) expect(HAS_KANNADA.test(q.small.font)).toBe(true); } const q = text(); wear(q, TEXT_TEMPLATES[1], true); expect(q.text).toBe(TEXT_TEMPLATES[1].style.text); });
  it('two texts never share a part of a look', () => { const a = text(), b = text(); dress(a, WORD_ART[1].style, 'letters'); dress(b, WORD_ART[1].style, 'letters'); a.cast!.far = 0.9; expect(b.cast!.far).not.toBe(0.9); expect(WORD_ART[1].style.cast!.far).not.toBe(0.9); });
});
describe('whole-text tools', () => {
  it('a lasting text covers the video and its keys stay at their moments', () => { const [p, id] = withText({ kf: { x: [{ t: 0.5, v: 0.1, e: 'ease' }] } }); place(p, newClip('text', { start: 0, dur: 6, text: text() })); expect(lasting(p, id)).toBe(true); const c = findClip(p, id)!.clip; expect([c.start, c.dur, c.kf.x![0].t]).toEqual([0, 6, 1.5]); expect(lasting(p, id)).toBe(false); });
  it('splits by lines, else by sentences, and shares all of the time', () => {
    expect(partsOf('One. Two! Three')).toEqual(['One.', 'Two!', 'Three']); expect(partsOf('a.b\nc')).toEqual(['a.b', 'c']);
    const [p, id] = withText({}, { text: 'Short\nA much longer second line' }), ids = autoSplit(p, id), cs = ids.map((i) => findClip(p, i)!.clip); expect(cs.map((c) => c.text!.text)).toEqual(['Short', 'A much longer second line']); expect(cs[0].start).toBe(1); expect(cs[0].dur + cs[1].dur).toBeCloseTo(2); expect(cs[1].start).toBeCloseTo(1 + cs[0].dur); expect(cs[1].dur).toBeGreaterThan(cs[0].dur); expect(autoSplit(...withText({}, { text: 'one' }))).toEqual([]);
  });
});
