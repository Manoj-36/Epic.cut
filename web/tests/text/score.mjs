// Runs the text reader on the test videos and compares with the truth.
// node tests/text/score.mjs CASES [REGEX] --url=… [--set=tune|held] [--part=1/3] [--device=high|low] [--save=FILE] [--v]
import fs from 'node:fs';
import path from 'node:path';
import { DEVICES, start } from '../e2e/lib.mjs';
import { judge, table } from './truth.mjs';

const a = process.argv.slice(2), opt = Object.fromEntries(a.filter((x) => x.startsWith('--')).map((x) => { const [k, v = '1'] = x.slice(2).split('='); return [k, v]; })), [dir, re = '.'] = a.filter((x) => !x.startsWith('--'));
const [n, of] = (opt.part ?? '1/1').split('/').map(Number), all = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((c) => new RegExp(re).test(c.id) && (!opt.set || c.set === opt.set)).filter((_, i) => i % of === n - 1);
const env = await start({ url: opt.url, device: opt.device ?? 'high' }), page = await env.browser.newPage(), limit = +(process.env.LIMIT ?? 1e6) * 1000, t0 = Date.now(), out = [];
page.on('pageerror', (e) => console.log('page:', String(e).slice(0, 300)));
await page.goto(`${opt.url}tests/text/lab.html`); await page.waitForFunction('window.ready', { timeout: 60000 });
if (DEVICES[opt.device]?.cpu > 1) await (await page.createCDPSession()).send('Emulation.setCPUThrottlingRate', { rate: DEVICES[opt.device].cpu });
for (const c of all) {
  if (Date.now() - t0 > limit) break;
  try {
    const r = await page.evaluate((u, v) => window.read(u, v), `/@fs${path.resolve(dir)}/${c.id}.mp4`, !!opt.v), j = judge(c, r.texts);
    if (opt.v) for (const l of r.log) console.log('   ', JSON.stringify(l).slice(0, 700));
    out.push({ ...j, id: c.id, ms: r.ms, walk: r.walk, asked: r.asked }); console.log(c.id, `${r.ms} ms`, j.words);
    if (opt.save) fs.appendFileSync(opt.save, `${JSON.stringify(out[out.length - 1])}\n`);
  } catch (e) { console.log(c.id, 'FAILED', String(e.message ?? e).slice(0, 400)); }
}
await env.stop();
if (!opt.save) console.log(table(out));
