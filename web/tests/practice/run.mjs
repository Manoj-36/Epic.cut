// Turns the practice videos of make.py into templates and scores them against their recipes.
// node tests/practice/run.mjs DIR [REGEX] --url=http://… [--set=tune|held] [--device=high|low] [--save=DIR] [--v]
import fs from 'node:fs';
import path from 'node:path';
import { open, start } from '../e2e/lib.mjs';
import { PARTS, judge, line } from './score.mjs';

const a = process.argv.slice(2), opt = Object.fromEntries(a.filter((x) => x.startsWith('--')).map((x) => { const [k, v = '1'] = x.slice(2).split('='); return [k, v]; })), [dir, re = '.'] = a.filter((x) => !x.startsWith('--'));
const all = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((c) => new RegExp(re).test(c.id) && (!opt.set || c.set === opt.set)), out = []; let secs = 0;
if (opt.save) fs.mkdirSync(opt.save, { recursive: true });
const env = await start({ url: opt.url, device: opt.device ?? 'high' });
for (const G of all) {
  const t = await open(env), inp = await t.page.evaluateHandle(() => { const i = document.createElement('input'); i.type = 'file'; i.id = 'reel'; document.body.append(i); return i; }); await inp.uploadFile(path.resolve(dir, `${G.id}.mp4`)); const t0 = Date.now();
  let r; try { r = await t.page.evaluate(async () => { const f = document.getElementById('reel').files[0], s = await epic.player.remote.call('studyFile', [f, f.name, document.baseURI]), T = await import('/src/core/template.ts'); return { s, t: T.templateFrom(s, 'p', 'r1') }; }); } catch (e) { console.log(G.id, 'FAILED', String(e.message).slice(0, 300)); await t.page.close(); continue; }
  const s = (Date.now() - t0) / 1000, R = judge(G, r, opt.v ? (x) => console.log('   ', x) : undefined); secs += s; out.push(R); console.log(G.id, `${s.toFixed(0)} s `, line(R));
  if (opt.save) fs.writeFileSync(path.join(opt.save, `${G.id}.json`), JSON.stringify(r)); await t.page.close();
}
const mean = Object.fromEntries(PARTS.map((k) => { const v = out.map((R) => R[k]).filter((x) => x !== undefined && !Number.isNaN(x)); return [k, v.length ? v.reduce((x, y) => x + y, 0) / v.length : undefined]; })), v = Object.values(mean).filter((x) => x !== undefined);
console.log(`ALL ${out.length} videos, ${(secs / out.length).toFixed(0)} s each: `, line(mean), ` mean ${((v.reduce((x, y) => x + y, 0) / v.length) * 100).toFixed(1)}`); await env.stop(); process.exit(0);
