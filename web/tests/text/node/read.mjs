// Text reader on video files, in Node. node --import ./tests/text/node/setup.mjs tests/text/node/read.mjs CASES [REGEX] [--set=] [--part=1/3] [--save=FILE] [--v], or a single .mp4
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { judge, table } from '../truth.mjs';
import { openVideo } from './video.mjs';
const { TextStudy } = await import('../../../src/ai/text/index.ts');
globalThis.DEBUG = !!process.env.DEBUG;
const a = process.argv.slice(2), opt = Object.fromEntries(a.filter((x) => x.startsWith('--')).map((x) => { const [k, v = '1'] = x.slice(2).split('='); return [k, v]; })), [dir, re = '.'] = a.filter((x) => !x.startsWith('--')), base = pathToFileURL(`${process.cwd()}/`).href;
export const readFile = async (file, v) => {
  const m = openVideo(file); await m.load; const t0 = performance.now(), log = []; let asked = 0;
  const s = new TextStudy({ base, duration: m.duration, side: 480, width: 1080, height: Math.round((1080 * m.h) / m.w), more: (t, w) => { asked++; return m.more(t, w); }, log: v || opt.pics ? (...q) => log.push(q) : undefined });
  for (const f of m.frames) if (s.wants(f.t)) s.push(f.pic, f.t);
  return { texts: await s.finish(), ms: Math.round(performance.now() - t0), asked, log };
};
/** The cut-outs of every line as one picture: as seen, letters, letters with outline. */
const cuts = async (r, f) => {
  const { createCanvas } = await import('@napi-rs/canvas'), { rgbOf } = await import('../../../src/ai/text/pixels.ts'), all = r.log.filter((l) => l[0] === 'cut').map((l) => l[1]), W = Math.max(8, ...all.map((c) => c.ps[0].w)), H = 118, c = createCanvas(W * 3, H * Math.max(1, all.length)), x = c.getContext('2d');
  all.forEach(({ ps, look }, j) => { const { w, h, d } = ps[0], n = w * h; [(i) => rgbOf(d[i], d[n + i], d[2 * n + i]), (i) => Array(3).fill((look?.letters[i] ?? 0) * 255), (i) => Array(3).fill((look?.solid[i] ?? 0) * 255)].forEach((g, q) => { const m = x.createImageData(w, h); for (let i = 0; i < n; i++) { const p = g(i); m.data.set([p[0], p[1], p[2], 255], i * 4); } x.putImageData(m, q * W, j * H); }); });
  fs.writeFileSync(f, c.toBuffer('image/png'));
};
const say = (r) => { for (const l of r.log) if (l[0] !== 'cut') console.log('   ', l[0], JSON.stringify(l[1]).slice(0, 900)); };
if (dir.endsWith('.mp4')) { const r = await readFile(dir, opt.v); say(r); if (opt.pics) await cuts(r, opt.pics); for (const t of r.texts) console.log(`${t.start.toFixed(2)}-${t.end.toFixed(2)} "${t.text.replace(/\n/g, ' / ')}" ${t.style.font} ${t.style.weight} ${t.style.size} ${t.style.color}${t.style.stroke ? ` stroke ${t.style.stroke}${t.style.strokeColor}` : ''}${t.style.bgOn ? ` box ${t.style.bg}` : ''} sh${t.style.shadow} @${t.x.toFixed(3)},${t.y.toFixed(3)} r${t.rot} ${t.animIn || '-'} ${t.animInDur}/${t.animOut || '-'} ${t.animOutDur}/${t.animLoop || '-'} sure ${t.confidence.toFixed(2)} ${t.note ?? ''}`); console.log(r.ms, 'ms', r.asked, 'frames asked'); if (opt.save) fs.writeFileSync(opt.save, JSON.stringify(r.texts)); process.exit(0); }
const [n, of] = (opt.part ?? '1/1').split('/').map(Number), all = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((c) => new RegExp(re).test(c.id) && (!opt.set || c.set === opt.set)).filter((_, i) => i % of === n - 1), out = [];
for (const c of all) {
  try { const r = await readFile(path.join(dir, `${c.id}.mp4`), opt.v), j = judge(c, r.texts); say(r); if (opt.pics) await cuts(r, `${opt.pics}/${c.id}.png`); out.push({ ...j, id: c.id, ms: r.ms, asked: r.asked }); if (opt.save) fs.appendFileSync(opt.save, `${JSON.stringify(out[out.length - 1])}\n`); console.log(`${c.id} [${c.bg.slice(2, 8)}] ${r.ms}ms`, j.words); } catch (e) { console.log(c.id, 'FAILED', String(e.stack ?? e).slice(0, 500)); }
}
if (!opt.save) console.log(table(out));
process.exit(0);
