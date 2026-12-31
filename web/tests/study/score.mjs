// Runs the study over the test videos and counts what was found, missed and wrong, per kind.
// Usage: node score.mjs FOLDER tune|held [name filter] [-v]   (EPIC_STUDIES=file.json reads finished studies made in the browser instead)
import fs from 'node:fs'; import path from 'node:path';
import { describe } from '../../src/engine/describe.ts';
import { beatsOf, read } from './read.mjs';
import { used } from './used.mjs';
import { beatShare } from '../../src/core/template.ts';

const FAMILY = { mix: 'mix', blurmix: 'mix', grainmix: 'mix', bright: 'mix', daydream: 'mix', ripple: 'mix', smoke: 'mix', ink: 'mix', liquid: 'mix', burn: 'mix', black: 'black', screenoff: 'black', white: 'white', flashcut: 'white', flare: 'white', leak: 'white' };
export const family = (id) => FAMILY[id] ?? (/^(slide|cover|uncover|halves|strips|corner|elastic|bouncein|swap|columns|carousel)/.test(id) ? 'slide' : /^whip/.test(id) ? 'whip' : /^(zoom|pass|twist|fishpop|tunnel|growbox)/.test(id) ? 'zoom' : /^(spin|quarter)/.test(id) ? 'spin' : /^(glitch|colourtear|signal|pixelate|blocks|shakecut|shatter|kaleido)/.test(id) ? 'digital' : /^(cube|flip|fold|curl|slats)/.test(id) ? 'turn' : id ? 'wipe' : 'cut');
const iou = (a, b) => { const x0 = Math.max(a.x - a.w / 2, b.x - b.w / 2), x1 = Math.min(a.x + a.w / 2, b.x + b.w / 2), y0 = Math.max(a.y - a.h / 2, b.y - b.h / 2), y1 = Math.min(a.y + a.h / 2, b.y + b.h / 2), o = Math.max(0, x1 - x0) * Math.max(0, y1 - y0); return o / (a.w * a.h + b.w * b.h - o); };
const lap = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])) / (Math.max(a[1], b[1]) - Math.min(a[0], b[0]) || 1);

export const studyFile = async (file) => { const r = read(file), s = describe({ f: r.fs, big: r.big, z: r.z, width: r.i.width, height: r.i.height, duration: Math.min(r.i.duration, r.fs.at(-1).t + 1 / r.i.fps), bars: r.bars ?? { kind: 'none', top: 0, left: 0 } }), b = r.i.sound ? await beatsOf(file) : { bpm: 0, beats: [] }; return { ...s, ...b, beatLock: beatShare({ ...s, ...b }) }; };

export const compare = (t, s, n, say = () => {}, own = { cuts: [], grey: [] }) => {
  const add = (k, v = 1) => { n[k] = (n[k] ?? 0) + v; }, list = (k, v) => { (n[k] ??= []).push(v); };
  // Cuts and transitions.
  const T = []; let at = 0; t.slots.forEach((q, i) => { if (i && !(q.solid && q.solid === t.slots[i - 1].solid)) T.push({ at, id: q.trans?.id ?? '', dur: q.trans?.dur ?? 0, quick: q.dur < 0.2 || t.slots[i - 1].dur < 0.2 }); at += q.dur; });
  const F = []; at = 0; s.shots.forEach((q, i) => { if (i && q.same === undefined) F.push({ at, id: q.trans, dur: q.transDur }); at += q.dur; });
  for (const c of T) {
    const kind = c.quick ? 'quick cut' : c.id ? 'transition' : 'cut', room = c.id ? c.dur / 2 + 0.07 : 0.07, hit = F.filter((x) => !x.used && Math.abs(x.at - c.at) <= room).sort((p, q) => Math.abs(p.at - c.at) - Math.abs(q.at - c.at))[0];
    if (hit) { hit.used = true; add(`${kind} found`); if (!c.id) list('cut time error', Math.abs(hit.at - c.at)); if (c.id) { if (family(c.id) === family(hit.id)) add('transition family right'); if (c.id === hit.id) add('transition name right'); if (family(c.id) !== family(hit.id)) say(`  ${c.at.toFixed(2)} ${c.id} read as ${hit.id || 'cut'}`); } else if (hit.id) { add('cut read as transition'); say(`  ${c.at.toFixed(2)} cut read as ${hit.id}`); } }
    else { add(`${kind} missed`); say(`  missed ${kind} ${c.id} ${c.at.toFixed(2)}`); }
  }
  for (const c of F) if (!c.used) { if (own.cuts.some((x) => Math.abs(x.at - c.at) < 0.07 || (c.id && Math.abs(x.at - c.at) < 0.4))) { add('cuts inside the clips found'); continue; } add('cut or transition wrong'); say(`  wrong ${c.id || 'cut'} ${c.at.toFixed(2)}`); }
  // Layers.
  const L = s.layers.map((l) => ({ ...l }));
  // A cut inside the clip of a panel ends one layer and starts the next.
  for (const x of own.cuts) if (!x.main) { const i = L.findIndex((l) => Math.abs(l.start - x.at) < 0.07), b = L[i], a = b && L.find((l) => l !== b && Math.abs(l.start + l.dur - b.start) < 0.07 && iou(l.box, b.box) > 0.9); if (a) { a.dur += b.dur; L.splice(i, 1); add('cuts inside the clips found'); } }
  for (const l of t.layers) {
    const hit = L.filter((x) => !x.used && Math.abs(x.start - l.start) < 0.1 && Math.abs(x.start + x.dur - l.start - l.dur) < 0.12 && iou(x.box, l.box) > 0.7).sort((p, q) => iou(q.box, l.box) - iou(p.box, l.box))[0], kind = l.round !== undefined ? 'picture in picture' : 'panel';
    if (hit) { hit.used = true; add(`${kind} found`); const e = (b) => [b.x - b.w / 2, b.x + b.w / 2, b.y - b.h / 2, b.y + b.h / 2], p = e(l.box), q = e(hit.box); list('layer edge error', p.reduce((m, v, i) => m + Math.abs(v - q[i]), 0) / 4); list('layer time error', (Math.abs(hit.start - l.start) + Math.abs(hit.start + hit.dur - l.start - l.dur)) / 2); if (kind[1] === 'i') list('rounding error', Math.abs((l.round ?? 0) - hit.round)); if (l.animIn) add(hit.animIn ? (hit.animIn === l.animIn || (l.animIn === 'pop' && hit.animIn === 'grow') ? 'layer entrance right' : 'layer entrance other') : 'layer entrance missed'); else if (hit.animIn) add('layer entrance wrong'); }
    else { add(`${kind} missed`); say(`  missed ${kind} ${l.start.toFixed(2)}-${(l.start + l.dur).toFixed(2)} ${Object.values(l.box).map((v) => v.toFixed(2))}`); }
  }
  for (const l of L) if (!l.used) { add('layer wrong'); say(`  wrong layer ${l.start.toFixed(2)}-${(l.start + l.dur).toFixed(2)} ${Object.values(l.box).map((v) => v.toFixed(2))}`); }
  // Looks over time.
  const looksOf = (slots, spans) => { const o = []; let a = 0; for (const q of slots) { const e = q.effect === 'shake' ? '' : q.effect || (q.look && /^(ink|charcoal|mist|noir|platinum)$/.test(q.look.filter) ? 'mono' : ''); if (e && !q.solid) { const last = o.at(-1); if (last && last.e === e && last.r[1] > a - 0.01 && q.same !== undefined) last.r[1] = a + q.dur; else o.push({ e, r: [a, a + q.dur] }); } a += q.dur; } for (const x of spans) if (x.effect !== 'blackout' && x.effect !== 'beatflash') o.push({ e: x.effect, r: [x.start, x.start + x.dur] }); return o; };
  const TL = looksOf(t.slots, t.fx).filter((x) => /^(halftone|duotone|blur|mono)$/.test(x.e)), FL = looksOf(s.shots, s.spans);
  for (const l of TL) { const hit = FL.find((x) => !x.used && x.e === l.e && lap(x.r, l.r) > 0.6); if (hit) { hit.used = true; add(`look ${l.e} found`); } else { add(`look ${l.e} missed`); say(`  missed look ${l.e} ${l.r.map((v) => v.toFixed(2))}`); } }
  for (const l of FL) if (!l.used) { if (l.e === 'mono' && own.grey.some((g) => lap(g, l.r) > 0.3)) continue; add(`look ${l.e} wrong`); say(`  wrong look ${l.e} ${l.r.map((v) => v.toFixed(2))}`); }
  for (const x of t.fx.filter((q) => q.effect === 'blackout')) add(s.spans.some((q) => q.effect === 'blackout' && lap([q.start, q.start + q.dur], [x.start, x.start + x.dur]) > 0.5) ? 'fade found' : 'fade missed'); for (const q of s.spans) if (q.effect === 'blackout' && !t.fx.some((x) => x.effect === 'blackout' && Math.abs(x.start - q.start) < 0.5)) { add('fade wrong'); say(`  wrong fade ${q.start.toFixed(2)}`); }
  // Moves, shot by shot, where the shot itself was found.
  at = 0; for (const q of t.slots) { let a = 0; const m = s.shots.find((x) => { const ok = Math.abs(a - at) < 0.07 && Math.abs(x.dur - q.dur) < 0.12; a += x.dur; return ok; }); at += q.dur; if (!m || q.solid || q.dur < 0.6) continue;
    const z = q.kf.scale?.length > 1 ? q.kf.scale[1].v / q.kf.scale[0].v : 1; if (z !== 1) { add(Math.sign(m.zoom - 1) === Math.sign(z - 1) && Math.abs(m.zoom - 1) > 0.04 ? 'zoom found' : 'zoom missed'); list('zoom error', Math.abs(m.zoom - z)); }
    if (q.kf.x) { const d = q.kf.x[1].v - q.kf.x[0].v; add(Math.sign(m.dx) === Math.sign(d) && Math.abs(m.dx) > 0.04 ? 'pan found' : 'pan missed'); }
    if (q.effect === 'shake') add(m.shaky ? 'shake found' : 'shake missed'); else if (m.shaky) add('shake wrong');
    if (q.curve) add(m.ramp ? 'speed change found' : 'speed change missed'); else if (m.ramp) add('speed change wrong');
    if (q.freeze) add(m.freeze ? 'freeze found' : 'freeze missed'); else if (m.freeze) add('freeze wrong'); }
  if (t.bpm) { const r = s.bpm / t.bpm; add([1, 2, 0.5].some((k) => Math.abs(r - k) < 0.03) ? 'tempo right' : 'tempo wrong'); add(s.beatLock >= 0.6 ? 'beat lock found' : 'beat lock missed'); } else if (s.beatLock >= 0.6) add('beat lock wrong');
  return n;
};

export const report = (n) => {
  const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}% of ${b}` : '-'), g = (k) => n[k] ?? 0, mean = (v) => (v?.length ? v.reduce((a, b) => a + b, 0) / v.length : 0), rows = [];
  for (const k of ['cut', 'quick cut', 'transition', 'panel', 'picture in picture', 'look halftone', 'look duotone', 'look blur', 'look mono', 'fade', 'zoom', 'pan', 'shake', 'speed change', 'freeze']) rows.push([k, pct(g(`${k} found`), g(`${k} found`) + g(`${k} missed`)), g(`${k} wrong`)]);
  const found = g('cut found') + g('quick cut found') + g('transition found'); rows.push(['all cuts and transitions reported that are real', pct(found, found + g('cut or transition wrong')), g('cut or transition wrong')]);
  rows.push(['cuts read as a transition', String(g('cut read as transition')), ''], ['right family of transition', pct(g('transition family right'), g('transition found')), ''], ['same transition', pct(g('transition name right'), g('transition found')), '']);
  const lay = g('panel found') + g('picture in picture found'); rows.push(['layers reported that are real', pct(lay, lay + g('layer wrong')), g('layer wrong')], ['layer entrance', `${g('layer entrance right')} right, ${g('layer entrance other')} other way, ${g('layer entrance missed')} missed`, g('layer entrance wrong')]);
  rows.push(['cut time error, ms', (mean(n['cut time error']) * 1000).toFixed(0), ''], ['layer edge error, % of the frame', (mean(n['layer edge error']) * 100).toFixed(2), ''], ['layer time error, ms', (mean(n['layer time error']) * 1000).toFixed(0), ''], ['rounding error', mean(n['rounding error']).toFixed(3), ''], ['zoom error', mean(n['zoom error']).toFixed(3), ''], ['tempo', `${g('tempo right')} right, ${g('tempo wrong')} wrong`, ''], ['beat lock', `${g('beat lock found')} found, ${g('beat lock missed')} missed`, g('beat lock wrong')]);
  return '| | found | wrong |\n| --- | --- | --- |\n' + rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
};
if (process.argv[1]?.endsWith('score.mjs')) {
  const [dir, set, only = ''] = process.argv.slice(2).filter((x) => !x.startsWith('-')), loud = process.argv.includes('-v'), done = process.env.EPIC_STUDIES ? JSON.parse(fs.readFileSync(process.env.EPIC_STUDIES)) : null, n = {}; let count = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.startsWith(set) && x.endsWith('.json') && x.includes(only)).sort()) { const t = JSON.parse(fs.readFileSync(path.join(dir, f))), name = f.slice(0, -5), s = done ? done[name] : await studyFile(path.join(dir, `${name}.mp4`)); if (!s) continue; count++; if (loud) console.log(name, `${t.fps} fps, ${t.rate}`); const own = used(name); own.grey.push(...(t.grey ?? [])); compare(t.template, s, n, loud ? console.log : undefined, own); }
  console.log(`${count} videos, ${set}\n${report(n)}`);
}
