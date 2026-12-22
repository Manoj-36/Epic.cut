// Runs the text reader on the videos of kinetic.py and counts single words: found or not, invented or not, and how they look.
// node tests/text/fast.mjs DIR [REGEX] --url=… [--set=tune|held] [--part=1/2] [--save=FILE] [--v]     node tests/text/fast.mjs --table FILE…
import fs from 'node:fs';
import path from 'node:path';
import { start } from '../e2e/lib.mjs';

const plain = (s) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, ''), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN), pc = (a) => (a.length ? `${(mean(a) * 100).toFixed(1)}%` : '-');
/** Every true word with the found text that holds it. */
export const judge = (c, texts) => {
  const pool = texts.map((f) => ({ f, ws: f.text.split(/\s+/).map(plain).filter(Boolean).map((w) => ({ w, by: null })) })), rows = [];
  for (const t of c.words.filter((w) => !w.small)) {
    const fit = pool.filter(({ f }) => Math.min(f.end, t.end) - Math.max(f.start, t.start) > Math.min(0.1, (t.end - t.start) / 3) && Math.abs(f.x - t.x) < f.w / 2 + 0.05 && Math.abs(f.y - t.y) < f.h / 2 + 0.04), hit = fit.flatMap(({ f, ws }) => ws.filter((w) => w.w === plain(t.w) && !w.by).map((w) => ({ f, w })))[0], row = { w: t.w, lang: t.lang, bold: t.weight >= 600, ok: hit ? 1 : 0, at: t.start }; rows.push(row);
    if (!hit) continue; hit.w.by = t; const s = hit.f.style, a = rgb(s.color), b = rgb(t.color);
    Object.assign(row, { heavy: s.weight >= 600 === t.weight >= 600 ? 1 : 0, italic: !!s.italic === t.italic ? 1 : 0, colour: mean(a.map((v, i) => Math.abs(v - b[i]))) < 35 ? 1 : 0, clean: s.bgOn ? 0 : 1, start: Math.abs(hit.f.start - t.start) < 0.15 ? 1 : 0, end: Math.abs(hit.f.end - t.end) < 0.15 ? 1 : 0, font: `${s.font} ${s.weight}`, neutral: t.lang !== 'en' || ['Geist', 'Poppins', 'Montserrat', 'Archivo Black'].includes(s.font) ? 1 : 0 });
  }
  const small = c.words.filter((w) => w.small), print = (f) => small.some((w) => Math.abs(w.y - f.y) < f.h / 2 + 0.05 && Math.min(f.end, w.end) > Math.max(f.start, w.start)), left = pool.flatMap(({ f, ws }) => ws.filter((w) => !w.by).map((w) => ({ w: w.w, print: print(f) })));
  return { rows, wrong: left.filter((q) => !q.print).map((q) => q.w), scraps: pool.filter(({ f }) => print(f)).length };
};
export const table = (all) => {
  const r = all.flatMap((c) => c.rows), hit = r.filter((q) => q.ok), of = (k) => pc(hit.map((q) => q[k])), en = (b) => pc(r.filter((q) => q.lang === 'en' && q.bold === b).map((q) => q.ok));
  return [['Videos, words', `${all.length}, ${r.length}`], ['Words right', pc(r.map((q) => q.ok))], ['… thin or plain Latin', en(false)], ['… bold Latin', en(true)], ['… Kannada', pc(r.filter((q) => q.lang === 'kn').map((q) => q.ok))], ['Wrong or invented words', all.reduce((s, c) => s + c.wrong.length, 0)], ['Texts made of small print', all.reduce((s, c) => s + c.scraps, 0)], ['Bold or not, right', of('heavy')], ['Slanted or not, right', of('italic')], ['Colour right', of('colour')], ['No box invented', of('clean')], ['A plain font for a plain font', of('neutral')], ['Start within 0.15 s', of('start')], ['End within 0.15 s', of('end')], ['Seconds of work for a second of video', (all.reduce((s, c) => s + c.ms, 0) / 1000 / all.reduce((s, c) => s + c.dur, 0)).toFixed(1)]].map(([a, b]) => `| ${a} | ${b} |`).join('\n');
};

const a = process.argv.slice(2), opt = Object.fromEntries(a.filter((x) => x.startsWith('--')).map((x) => { const [k, v = '1'] = x.slice(2).split('='); return [k, v]; })), [dir, re = '.'] = a.filter((x) => !x.startsWith('--'));
if (opt.table) { console.log(table(a.filter((x) => !x.startsWith('--')).flatMap((f) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l))))); process.exit(0); }
const [n, of] = (opt.part ?? '1/1').split('/').map(Number), all = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((c) => new RegExp(re).test(c.id) && (!opt.set || c.set === opt.set)).filter((_, i) => i % of === n - 1), env = await start({ url: opt.url, device: opt.device ?? 'high' }), page = await env.browser.newPage(), out = [];
page.on('pageerror', (e) => console.log('page:', String(e).slice(0, 300))); await page.goto(`${opt.url}tests/text/lab.html`); await page.waitForFunction('window.ready', { timeout: 60000 });
for (const c of all) {
  await page.evaluate((u, v) => { window.R = null; window.read(u, v).then((q) => { q.log = q.log.filter((l) => l[0] !== 'cut' && l[0] !== 'edge'); window.R = q; }, (e) => { window.R = { fail: String(e.stack) }; }); }, `/@fs${path.resolve(dir)}/${c.id}.mp4`, !!opt.v);
  while (!(await page.evaluate('!!window.R'))) await new Promise((r) => setTimeout(r, 300)); const r = await page.evaluate('window.R'); if (r.fail) { console.log(c.id, 'FAILED', r.fail.slice(0, 500)); continue; }
  if (opt.v) for (const l of r.log) console.log('   ', JSON.stringify(l).slice(0, 1500));
  const j = { id: c.id, dur: c.dur, ms: r.ms, ...judge(c, r.texts) }; out.push(j); console.log(c.id, `${r.ms} ms, ${j.rows.filter((q) => q.ok).length} of ${j.rows.length}`, 'missed:', j.rows.filter((q) => !q.ok).map((q) => `${q.w}@${q.at}`).join(' '), '| wrong:', j.wrong.join(' '), '| look:', j.rows.filter((q) => q.ok && !(q.heavy && q.italic && q.colour && q.clean && q.neutral)).map((q) => `${q.w} ${q.font}${['heavy', 'italic', 'colour', 'clean'].filter((k) => !q[k]).map((k) => ` !${k}`).join('')}`).join(', '));
  if (opt.save) fs.appendFileSync(opt.save, `${JSON.stringify(j)}\n`);
}
await env.stop(); if (!opt.save) console.log(table(out)); process.exit(0);
