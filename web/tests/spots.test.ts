// Captions in random places: what must hold whatever number the places come from.
import { expect, test } from 'vitest';
import { type Box, type Measure, SPOT_SETS, SPOT_TONES, faceRoom, gathered, layOut, meet, phrasesOf, placeScene, putPieces, roomOf, scenesOf, dice, writingOf } from '../src/core/spots.ts';
import { READY, layAll, tintPieces } from '../src/core/readystyles.ts';
import { FONTS, HAS_KANNADA } from '../src/core/catalog.ts';
import { fontsFor } from '../src/core/textlooks.ts';
import { clipEnd, newProject } from '../src/core/model.ts';
import { spread, tokens } from '../src/core/words.ts';
import { addCaps, capsOf, oneplace, spotsOf, srtOf, styleCaps } from '../src/ui/panels/inspect/captions.ts';

const SAY: Record<string, string> = { kannada: 'ನಾನು ಇವತ್ತು ನಿಮಗೆ ಒಂದು ಹೊಸ video ತೋರಿಸ್ತೀನಿ ನೋಡಿ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ', hindi: 'आज मैं आपको एक नया वीडियो दिखाता हूँ देखिए बहुत अच्छा है', tamil: 'இன்று நான் உங்களுக்கு ஒரு புதிய காணொளி காட்டுகிறேன்', telugu: 'ఈ రోజు నేను మీకు ఒక కొత్త వీడియో చూపిస్తాను', malayalam: 'ഇന്ന് ഞാൻ നിങ്ങൾക്ക് ഒരു പുതിയ വീഡിയോ കാണിക്കാം', latin: 'today I will show you a brand new video and it is really great' };
const wide: Measure = (st, W) => { const w = [...st.text].length * st.size * 0.55; return { w, h: st.size * st.lineHeight, lines: w > W * 0.92 ? 2 : 1 }; };
const line = (s: string, a = 0, of = 'a') => { const ts = tokens(s); return { of, words: spread(ts, a, a + ts.length * 0.42) }; }, P = { width: 1080, height: 1920 }, look = { set: 'mixed', tones: 'bright' };
const boxOf = (q: { x: number; y: number; style: Parameters<Measure>[0] }, p = P): Box => { const m = wide(q.style, p.width); return [q.x + 0.5 - m.w / p.width / 2, q.y + 0.5 - m.h / p.height / 2, q.x + 0.5 + m.w / p.width / 2, q.y + 0.5 + m.h / p.height / 2]; };

test('every word is said once, in order, and a few at a time', () => {
  for (const s of Object.values(SAY)) { const ps = phrasesOf([line(s)]); expect(ps.flatMap((q) => q.words.map((w) => w.text)).join(' ')).toBe(s); expect(Math.max(...ps.map((q) => q.words.length))).toBeLessThanOrEqual(4); }
  const ps = phrasesOf([line(SAY.latin), line(SAY.latin, 8, 'b')]); for (let k = 0; k < 60; k++) { const sc = scenesOf(ps, dice(k)); expect(sc.flatMap((x) => x.parts).length).toBe(ps.length); sc.forEach((x, i) => { if (sc[i + 1]) expect(x.end).toBeLessThanOrEqual(sc[i + 1].parts[0].start + 1e-6); expect(x.parts.length).toBeLessThanOrEqual(3); }); }
});
test('nothing flashes by when words follow quickly', () => {
  const ps = [0, 0.16, 0.9, 1.02, 1.6, 2.3, 2.44, 3.1].map((a, i, l) => { const e = l[i + 1] ?? 3.9; return { of: 'a', start: a, end: e, words: [{ text: `w${i}`, start: a, end: e }] }; });
  for (let k = 0; k < 80; k++) for (const s of scenesOf(ps, dice(k))) { expect(s.end - s.parts[0].start).toBeGreaterThan(0.55); expect(s.end - s.parts.at(-1)!.start).toBeGreaterThan(0.4); }
});
test('words stay inside the picture, off each other and off a face, on tall, wide and square pictures', () => {
  let hit = 0, all = 0;
  for (const p of [P, { width: 1920, height: 1080 }, { width: 1080, height: 1080 }]) for (let k = 0; k < 40; k++) for (const s of [SAY.kannada, SAY.latin]) {
    const face: Box = [0.3, 0.25, 0.7, 0.55], ps = layOut([line(s)], look, k, p, wide, () => [face]), [a, b, c, d] = roomOf(p.width, p.height);
    for (const q of ps) { const x = boxOf(q, p); expect(x[0]).toBeGreaterThan(a - 0.01); expect(x[2]).toBeLessThan(c + 0.01); expect(x[1]).toBeGreaterThan(b - 0.01); expect(x[3]).toBeLessThan(d + 0.01); all++; if (meet(x, faceRoom(face)) > 0.001) hit++; }
    ps.forEach((q, i) => ps.slice(i + 1).filter((o) => o.phrase.start < q.end - 1e-3).forEach((o) => expect(meet(boxOf(q, p), boxOf(o, p))).toBeLessThan(0.002)));
  }
  expect(hit / all).toBeLessThan(0.03);
});
test('the same number gives the same picture, another one another', () => {
  const a = layOut([line(SAY.kannada)], look, 5, P, wide); expect(layOut([line(SAY.kannada)], look, 5, P, wide)).toEqual(a); expect(layOut([line(SAY.kannada)], look, 6, P, wide)).not.toEqual(a);
});
test('neighbours differ in letters and colour, and every font has the letters it is used for', () => {
  const names = new Set(FONTS.map((f) => f.id));
  for (const [w, s] of Object.entries(SAY)) for (const set of SPOT_SETS) for (let k = 0; k < 12; k++) {
    const ps = layOut([line(s)], { set: set.id, tones: 'bright' }, k, P, wide);
    ps.forEach((q, i) => {
      expect(names.has(q.style.font), q.style.font).toBe(true); const own = writingOf(q.style.text); expect([w, 'latin']).toContain(own); if (own === 'kannada') expect(HAS_KANNADA.test(q.style.font), q.style.font).toBe(true);
      if (own !== 'latin') expect(fontsFor(q.style.text).findIndex((f) => f.id === q.style.font)).toBeLessThan(12);
      if (i) expect(q.style.color).not.toBe(ps[i - 1].style.color); if (i && set.id === 'mixed' && writingOf(ps[i - 1].style.text) === own) expect(q.style.font + q.style.italic).not.toBe(ps[i - 1].style.font + ps[i - 1].style.italic);
    });
  }
  expect(SPOT_TONES.every((t) => t.tones.every(([c, e, n]) => c !== e && n > 0.03))).toBe(true);
});
test('a scene whose only free place is the foot goes there', () => { const g = placeScene([[0.4, 0.05]], [[0, 0, 1, 0.7]], roomOf(1080, 1920), null, dice(3)); expect(g.at[0][1]).toBeGreaterThan(0.7); });

const lines = () => [line(SAY.kannada, 1), line(SAY.latin, 7, 'b')].map((l) => ({ start: l.words[0].start, end: l.words.at(-1)!.end + 0.3, text: l.words.map((w) => w.text).join(' '), words: l.words }));
test('onto the timeline and back into one place', () => {
  const p = newProject(); p.width = 1080; p.height = 1920; addCaps(p, lines()); const was = capsOf(p), ids = new Set(was.map((c) => c.id)), srt = srtOf(p);
  const ps = layOut(was.map((c) => ({ of: c.id, words: c.words!.map((w) => ({ ...w, start: w.start + c.start, end: w.end + c.start })) })), look, 9, p, wide); putPieces(p, ps, look, ids);
  const now = capsOf(p); expect(now.length).toBe(ps.length); expect(now.every((c) => c.spot && c.caption && c.animIn === 'type' && c.animOut === 'fade')).toBe(true); expect(spotsOf(p)).toEqual(look);
  for (const t of p.tracks) { const cs = [...t.clips].sort((a, b) => a.start - b.start); cs.forEach((c, i) => { if (i) expect(c.start).toBeGreaterThan(clipEnd(cs[i - 1]) - 1e-3); }); }
  expect(p.tracks.filter((t) => t.kind === 'text').length).toBeLessThanOrEqual(3);
  // A file of subtitles has whole lines, not pieces.
  const text = (s: string) => s.split('\n').filter((l) => l && !/^\d+$|-->/.test(l)).join(' '); expect(text(srtOf(p))).toBe(text(srt)); expect(srtOf(p).match(/-->/g)!.length).toBe(2); expect(gathered(now).length).toBe(2);
  const at = now.map((c) => [c.x, c.y, c.text!.size]); styleCaps(p, 'c-yellow'); expect(capsOf(p).map((c) => [c.x, c.y, c.text!.size])).toEqual(at);
  oneplace(p); const back = capsOf(p); expect(back.map((c) => c.text!.text)).toEqual(was.map((c) => c.text!.text)); expect(back.every((c) => !c.spot && c.y === 0.3)).toBe(true); back.forEach((c, i) => { expect(c.start).toBeCloseTo(was[i].start, 2); c.words!.forEach((w, k) => expect(w.start).toBeCloseTo(was[i].words![k].start, 2)); }); expect(p.tracks.filter((t) => t.kind === 'text').length).toBe(1);
});

test('ready styles: every word once and in order, inside the picture, off each other and off a face', () => {
  const names = new Set(FONTS.map((f) => f.id)); let hit = 0, all = 0;
  for (const look of READY) for (const p of [P, { width: 1920, height: 1080 }, { width: 1080, height: 1080 }, { width: 1080, height: 1920, film: [0, 0.34, 1, 0.66] as Box }]) for (let k = 0; k < 12; k++) for (const s of Object.values(SAY)) {
    const face: Box = [0.38, 0.4, 0.62, 0.55], ps = layAll([line(s, 0.5), line(SAY.latin, 6.5, 'b')], { set: look.id, tones: look.tones[0].id }, k, p, wide, () => [face]), [a, b, c, d] = roomOf(p.width, p.height, (p as { film?: Box }).film);
    expect([...ps].sort((x, y) => x.phrase.start - y.phrase.start).flatMap((q) => q.phrase.words.map((w) => w.text)).join(' ')).toBe(`${s} ${SAY.latin}`);
    for (const q of ps) { const x = boxOf(q, p); expect(names.has(q.style.font)).toBe(true); expect(x[0]).toBeGreaterThan(a - 0.02); expect(x[2]).toBeLessThan(c + 0.02); expect(x[1]).toBeGreaterThan(b - 0.05); expect(x[3]).toBeLessThan(d + 0.07); expect(q.end - q.phrase.start).toBeGreaterThan(0.1); all++; if (meet(x, face) > 0.002) hit++; }
    ps.forEach((q, i) => ps.slice(i + 1).filter((o) => o.phrase.start < q.end - 1e-3).forEach((o) => { expect(q.row).not.toBe(o.row); const A = boxOf(q, p), B = boxOf(o, p); expect(meet(A, B) / Math.min((A[2] - A[0]) * (A[3] - A[1]), (B[2] - B[0]) * (B[3] - B[1]))).toBeLessThan(look.id === 'stack' ? 0.5 : 0.22); }));
  }
  expect(hit / all).toBeLessThan(0.06);
});
test('ready styles: what makes each one what it is', () => {
  const of = (set: string, k: number, p = P) => layAll([line(SAY.kannada, 0.5), line(SAY.latin, 6.5, 'b')], { set, tones: READY.find((x) => x.id === set)!.tones[0].id }, k, p, wide);
  for (let k = 0; k < 20; k++) {
    const st = of('stack', k), heavy = st.filter((q) => q.part !== 'thin'); expect(heavy.length).toBeGreaterThan(1); expect(heavy.some((q) => q.part === 'block')).toBe(true); expect(heavy.every((q) => q.part === 'hollow' || q.style.worn! > 0)).toBe(true);
    const sp = of('steps', k); expect(new Set(sp.map((q) => q.style.color)).size).toBe(1); sp.forEach((q, i) => { const o = sp[i + 1]; if (o && o.end === q.end) expect(o.x).toBeGreaterThan(q.x - 0.05); });
    const ci = of('cinema', k, { width: 1920, height: 1080 }); expect(ci[0].part).toBe('title'); expect(ci.at(-1)!.style.plate?.id).toBe('rails'); expect(ci.filter((q) => q.part === 'tiny').length).toBeGreaterThan(0); ci.forEach((q, i) => { if (ci[i + 1]) expect(q.end).toBeLessThanOrEqual(ci[i + 1].phrase.start + 1e-6); });
  }
});
test('another colour of a ready style keeps words, places and letters', () => {
  const p = newProject(); p.width = 1080; p.height = 1920; const look = { set: 'stack', tones: 'red' }; putPieces(p, layAll([line(SAY.kannada)], look, 4, p, wide), look, new Set()); const was = capsOf(p).map((c) => [c.x, c.y, c.text!.text, c.text!.font, c.text!.size]), red = capsOf(p).find((c) => c.spot!.part === 'block')!.text!.color;
  tintPieces(capsOf(p), { set: 'stack', tones: 'blue' }, () => null); expect(capsOf(p).map((c) => [c.x, c.y, c.text!.text, c.text!.font, c.text!.size])).toEqual(was); expect(capsOf(p).find((c) => c.spot!.part === 'block')!.text!.color).not.toBe(red); expect(spotsOf(p)).toEqual({ set: 'stack', tones: 'blue' });
});
