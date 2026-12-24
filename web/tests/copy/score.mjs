// How well a finished timeline matches a known edit. The measure was fixed in docs/copy-an-edit.md before the feature was built.
// node tests/copy/score.mjs FOLDER [REGEX] [--studies=DIR] [--v]   FOLDER: practice videos' answer sheets, DIR: studies saved by practice/run.mjs
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { model, template } from '../e2e/build.mjs';
import { judge, line } from '../practice/score.mjs';
import { recipe, KINDS } from '../study/recipes.mjs';
import { PARTS, buildCopy, needsOf, planOf } from '../../src/core/copy.ts';
import { strokeSticker } from '../../src/core/strokes.ts';
import { READY } from '../../src/ui/panels/fx/builtin.ts';

const near = (a, b, d) => Math.abs(a - b) <= d + 1e-6, mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const KIND = { cut: '', flash: 'flashcut', dissolve: 'mix', leak: 'leak', drop: 'slideD' }, FONT = { sans: 'Poppins', serif: 'Playfair Display', other: 'Caveat' };
/** An answer sheet as a study without mistakes. */
export const studyOf = (G) => {
  const [W, H] = G.unit, at = [0, ...G.cuts.map((c) => c[0]), G.end], none = { transDur: 0, zoom: 1, dx: 0, dy: 0, shaky: false, still: false, flashes: 0, luma: 0, contrast: 0, sat: 0, warm: 0, tint: 0 };
  const box = ([x0, y0, x1, y1], w = 1, h = 1) => ({ x: (x0 + x1) / 2 / w, y: (y0 + y1) / 2 / h, w: (x1 - x0) / w, h: (y1 - y0) / h });
  return {
    duration: G.end, width: W, height: H, bpm: 0, beats: [], notes: [], shots: at.slice(1).map((t, i) => ({ ...none, dur: t - at[i], trans: i ? KIND[G.cuts[i - 1][1]] : '', transDur: 0.3, id: i + 1 })),
    layers: G.layers.map(([a, b, ...x], i) => ({ ...none, trans: '', start: a, dur: b - a, box: box(x), round: 0, id: 100 + i })),
    texts: G.texts.map((q) => ({ text: q.text, start: q.start, end: q.end, ...box(q.box, W, H), rot: 0, confidence: 1, animIn: q.in === 'move' ? 'up' : '', animInDur: 0.3, animOut: '', animOutDur: 0.3, animLoop: '', style: { font: FONT[q.kind], weight: { light: 300, bold: 700 }[q.weight] ?? 400, italic: q.italic === true, color: q.color === 'any' ? '#ffffff' : q.color, size: 100 } })),
    strokes: G.strokes.map(([a, b, x0, y0, x1, y1, color]) => ({ start: a, end: b, draw: 0.3, color, width: 0.01, box: box([x0, y0, x1, y1], W, H), pts: [[x0 / W, y0 / H], [x1 / W, y1 / H]] })),
  };
};
/** The project read back as if it were a recipe. A shot and its held last picture are one shot, because nobody sees a cut there. */
export const readBack = (p, was) => {
  const one = (cs) => { const out = []; for (const c of cs) { const b = out.at(-1), l = b?.cs.at(-1); if (l && c.still && !c.trans && c.place?.n === l.place?.n && near(model.clipEnd(l), c.start, 0.02) && (l.still ? c.in === l.in : near(c.in, l.in + l.span, 0.06))) b.cs.push(c); else out.push({ cs: [c] }); } return out.map(({ cs }) => ({ c: cs[0], cs, start: cs[0].start, end: model.clipEnd(cs.at(-1)) })); };
  const main = one(model.mainTrack(p).clips), over = p.tracks.filter((k) => k.kind === 'overlay').flatMap((k) => one(k.clips)), of = (kind) => p.tracks.flatMap((k) => k.clips).filter((c) => c.kind === kind).sort((a, b) => a.start - b.start), S = Math.min(p.width, p.height);
  let end = 0; const slot = (m) => ({ m, dur: m.end - m.start, trans: m.c.trans, animIn: m.c.animIn, animOut: m.cs.at(-1).animOut });
  const slots = main.map((m) => { const gap = m.start - end; end = m.end; return { ...slot(m), gap: gap > 1e-3 ? gap : 0 }; }), free = new Set((was.texts ?? []).keys());
  const layers = over.map((m) => { const a = m.c.place?.aspect ?? p.width / p.height; return { ...slot(m), start: m.start, box: { x: 0.5 + m.c.x, y: 0.5 + m.c.y, w: (m.c.scale * Math.max(p.width, p.height * a)) / p.width, h: (m.c.scale * Math.max(p.width, p.height * a)) / a / p.height } }; });
  // The width of the letters comes from what was read, scaled by the size they have now.
  const texts = of('text').map((c) => { const i = [...free].sort((a, b) => { const f = (k) => { const w = was.texts[k]; return (w.text === c.text.text ? 0 : 5) + Math.abs(w.start - c.start) + Math.abs(w.x - 0.5 - c.x) + Math.abs(w.y - 0.5 - c.y); }; return f(a) - f(b); })[0]; free.delete(i); const w = was.texts[i], k = (c.text.size * c.scale) / (w.style?.size ?? c.text.size); return { s: { ...w, w: w.w * k, h: w.h * k }, t: { start: c.start, end: model.clipEnd(c), x: 0.5 + c.x, y: 0.5 + c.y, text: c.text.text, style: c.text, animIn: c.animIn, animOut: c.animOut, kf: Object.keys(c.kf).length ? c.kf : undefined } }; });
  const pens = [...(was.strokes ?? [])], strokes = of('sticker').filter((c) => c.sticker.startsWith('draw:')).map((c) => { const i = pens.findIndex((k) => near(k.start, c.start, 0.05) && strokeSticker(k, p.width, p.height).sticker === c.sticker), k = pens.splice(Math.max(0, i), 1)[0], z = (c.scale * S * 0.3) / strokeSticker(k, p.width, p.height).side; return { start: c.start, end: model.clipEnd(c), color: c.sticker.split(':')[1], box: { x: 0.5 + c.x, y: 0.5 + c.y, w: k.box.w * z, h: k.box.h * z } }; });
  return { s: { texts: texts.map((x) => x.s) }, t: { slots, layers, texts: texts.map((x) => x.t), strokes, fx: of('fx').map((c) => ({ start: c.start, dur: c.dur, effect: c.effect, amount: c.effectAmount })) } };
};
/** Speed, movement, effects and colours against the recipe that was fed in. */
export const judgeRest = (R, B, tell = () => {}) => {
  const out = {}, ends = (kf) => Object.fromEntries(Object.entries(kf ?? {}).filter(([, v]) => v?.length).map(([k, v]) => [k, [v[0].v, v.at(-1).v]])), sp = [];
  const speed = (want, got, layer) => {
    if (!got) { sp.push(0); return; } const { cs } = got.m, c = cs[0], q = [];
    const rate = c.kind === 'video' && !c.still ? c.dur / c.span : 1, plan = want.curve ? model.stretch({ curve: want.curve }) : 1; q.push(near(Math.log(rate / plan), 0, Math.log(1.25)) && !!c.curve === (!!want.curve && c.kind === 'video' && !c.still) ? 1 : 0);
    if (want.freeze) { const f = cs.slice(1).reduce((a, x) => a + x.dur, 0); q.push(near(f, want.freeze, 0.1) ? 1 : 0); }
    if (!layer) { const A = ends(want.kf), Z = { ...ends(cs[0].kf) }; for (const [k, v] of Object.entries(ends(cs.at(-1).kf))) Z[k] = [Z[k]?.[0] ?? v[0], v[1]]; for (const k of Object.keys(A)) q.push(Z[k] && near(A[k][0], Z[k][0], 0.03) && near(A[k][1], want.freeze ? A[k][1] : Z[k][1], 0.03) ? 1 : 0); }
    const v = mean(q); sp.push(v); if (v < 1) tell(`speed ${c.start.toFixed(2)} rate ${rate.toFixed(2)} wanted ${plan.toFixed(2)} ${q}`);
  };
  R.slots.forEach((s, i) => { if (!s.solid) speed(s, B.slots[i]); }); (R.layers ?? []).forEach((l) => { if (!l.solid) speed(l, B.layers.find((x) => near(x.start, l.start, 0.05) && near(x.box.x, l.box.x, 0.03) && near(x.box.y, l.box.y, 0.03)), true); }); if (sp.length) out.speed = mean(sp);
  const want = [], got = []; let at = 0; const look = (g) => JSON.stringify([g.filter, +(g.amount ?? 1).toFixed(2), Object.entries(g.adjust ?? {}).filter(([, v]) => v).map(([k, v]) => [k, +v.toFixed(3)]).sort()]);
  const add = (s, a) => { if (s.effect) want.push([s.effect, a, a + s.dur, s.effectAmount]); if (!s.solid) want.push([look(s.look ?? { filter: R.filter, amount: R.filterAmount ?? 1, adjust: R.adjust }), a, a + s.dur, 0]); };
  for (const s of R.slots) { at += R.gaps ? s.gap ?? 0 : 0; add(s, at); at += s.dur; } for (const l of R.layers ?? []) add(l, l.start); for (const f of R.fx ?? []) if (f.effect) want.push([f.effect, f.start, Math.min(at, f.start + f.dur), f.amount]);
  const has = (m) => { const c = m.cs[0]; if (c.effect) got.push([c.effect, m.start, m.end, c.effectAmount]); if (c.place) got.push([look({ filter: c.filter, amount: c.filterAmount, adjust: c.adjust }), m.start, m.end, 0]); };
  for (const x of [...B.slots, ...B.layers]) has(x.m); for (const f of B.fx) if (f.effect) got.push([f.effect, f.start, f.start + f.dur, f.amount]);
  const left = [...got]; let n = 0; for (const w of want) { const i = left.findIndex((g) => g[0] === w[0] && near(g[1], w[1], 0.1) && near(g[2], w[2], 0.1) && near(g[3], w[3], 0.1)); if (i < 0) tell(`effect ${w} missing`); else { left.splice(i, 1); n++; } } for (const g of left) tell(`effect ${g} not asked for`);
  if (want.length + got.length) out.effects = (2 * n) / (want.length + got.length);
  return out;
};
/** A recipe as an answer sheet, for the ones that never were a video. */
export const sheetOf = (T) => {
  const r = model.RATIOS.find((x) => x.id === T.ratio), [W, H] = [r.w, r.h]; let at = 0; const cuts = []; for (const s of T.slots) { at += T.gaps ? s.gap ?? 0 : 0; if (at > 0.1) cuts.push([at, fam(s.trans?.id || s.animIn)]); at += s.dur; }
  const b4 = (b) => [b.x - b.w / 2, b.y - b.h / 2, b.x + b.w / 2, b.y + b.h / 2];
  return { unit: [W, H], end: at, cuts, opening: 'none', ending: 'none', layers: (T.layers ?? []).map((l) => [l.start, Math.min(at, l.start + l.dur), ...b4(l.box)]), strokes: [], texts: (T.texts ?? []).map((q) => ({ text: q.text, start: q.start, end: Math.min(at, q.end), box: b4({ x: q.x, y: q.y, w: 0.5, h: 0.08 }).map((v, i) => v * (i % 2 ? H : W)), kind: /Playfair|Cinzel|Fraunces|Noto Serif|Abril|DM Serif|Lora|Bodoni|Cormorant|Instrument Serif|Rozha/.test(q.style?.font) ? 'serif' : /Mono|Pacifico|Caveat|Lobster|Satisfy|Marker|Script/.test(q.style?.font) ? 'other' : 'sans', weight: 'any', italic: !!q.style?.italic, color: q.style?.color?.slice(0, 7) ?? '#ffffff', in: q.animIn ? 'move' : 'none' })) };
};
const fam = (id) => (!id ? 'cut' : /flash|white|flare|bloom|glare|burn|dip/.test(id) ? 'flash' : /leak/.test(id) ? 'leak' : /fromtop|rushtop|slideD|whipD|coverD|droptop/.test(id) ? 'drop' : /^(mix|fade|cross)/.test(id) ? 'dissolve' : id); // the families of practice/score.mjs

/** Two sets of a person's shots: plenty, and too few and too short ones. */
export const SHOTS = { enough: (n) => Array.from({ length: n }, (_, i) => [30, 12, 0, 45][i % 4]), scarce: () => [30, 1.1, 0, 0.4] };
const file = (dur, i) => ({ id: `f${i}`, kind: dur ? 'video' : 'image', name: `Shot ${i + 1}`, size: 1, duration: dur, width: i % 2 ? 1920 : 1080, height: i % 2 ? 1080 : 1920, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' });
/** Builds the edit from a recipe and scores the timeline. `seen`: the recipe comes from a study. Then speed and effects are left out, because the answer sheets do not hold them. */
export const build = (T, lens) => { const p = model.newProject('x', '9:16'), as = lens.map(file); p.assets.push(...as); const plan = planOf(needsOf(T), as.map((a) => ({ id: a.id, name: a.name, dur: a.duration }))); buildCopy(p, T, plan); return { p, plan }; };
export const score = (G, was, T, how, tell, seen = false, spoil) => { const n = needsOf(T).length, { p, plan } = build(T, SHOTS[how](n)); spoil?.(p); const B = readBack(p, was), R = judge(G, B, tell); if (!seen) Object.assign(R, judgeRest(T, B.t, tell)); R.filled = plan.fills.length / n; const v = [...['cuts', 'transitions', 'layers', 'words', 'timing', 'place', 'look', 'strokes'], 'speed', 'effects'].map((k) => R[k]).filter((x) => x !== undefined && !Number.isNaN(x)); R.all = mean(v); return R; };
const said = (R) => `${(R.all * 100).toFixed(1)}  ${line(R)}${R.speed === undefined ? '' : `  speed ${(R.speed * 100).toFixed(0)}`}${R.effects === undefined ? '' : `  effects ${(R.effects * 100).toFixed(0)}`}`;
/** Recipes that never were a video: the ready-made templates, and the edits the study is tested on. */
export const made = () => [...READY, ...KINDS.flatMap((k) => [1, 2].map((n) => Object.assign(recipe(k, n), { id: `${k}-${n}` })))];
export const scoreMade = (T, how, tell, spoil) => { const m = structuredClone(T); return score(sheetOf(m), { texts: (m.texts ?? []).map((q) => ({ ...q, w: 0.5, h: 0.08 })), strokes: [] }, m, how, tell, false, spoil); };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), opt = Object.fromEntries(a.filter((x) => x.startsWith('--')).map((x) => { const [k, v = '1'] = x.slice(2).split('='); return [k, v]; })), [dir, re = '.'] = a.filter((x) => !x.startsWith('--')), tell = opt.v ? (x) => console.log('    ', x) : undefined;
  const all = { 'building enough': [], 'building scarce': [], study: [], 'all the way enough': [], 'all the way scarce': [], 'made enough': [], 'made scarce': [] };
  const note = (k, id, R) => { all[k].push(R.all); if (opt.v || !k.startsWith('made') || R.all < 0.95) console.log(id.padEnd(9), k.padEnd(20), said(R)); };
  for (const f of dir ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && new RegExp(re).test(f)) : []) {
    const G = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), S = studyOf(G); for (const how of ['enough', 'scarce']) note(`building ${how}`, G.id, score(G, S, template.templateFrom(S, 'x', 'x'), how, tell));
    const g = opt.studies && path.join(opt.studies, f); if (!g || !fs.existsSync(g)) continue; const { s } = JSON.parse(fs.readFileSync(g, 'utf8')), T = template.templateFrom(s, 'x', 'x');
    const R = judge(G, { s, t: T }), v = ['cuts', 'transitions', 'layers', 'words', 'timing', 'place', 'look', 'strokes'].map((k) => R[k]).filter((x) => x !== undefined && !Number.isNaN(x)); R.all = mean(v); note('study', G.id, R); for (const how of ['enough', 'scarce']) note(`all the way ${how}`, G.id, score(G, s, T, how, undefined, true));
  }
  for (const T of made()) for (const how of ['enough', 'scarce']) note(`made ${how}`, T.id, scoreMade(T, how, tell));
  console.log(PARTS.length, 'parts can be chosen'); for (const [k, v] of Object.entries(all)) if (v.length) console.log(k.padEnd(20), (mean(v) * 100).toFixed(1), `lowest ${(Math.min(...v) * 100).toFixed(1)}`, `of ${v.length}`);
}
