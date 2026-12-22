// What each filter and effect costs at 720p: node tests/e2e/cost.mjs effects|filters [--device=low] [--part=1/2] [--url=…] [--ids=a,b]
// Prints milliseconds on top of the plain picture, as the preview draws it and in full. The numbers come from a
// graphics chip played by the processor, so only compare them with each other.
import { open, start } from './lib.mjs';
import { catalog, imp, load, project, put } from './build.mjs';
const what = process.argv[2] ?? 'effects', opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, only = opt('ids', '').split(',').filter(Boolean), [part, of] = opt('part', '1/1').split('/').map(Number);
const all = (what === 'filters' ? catalog.FILTERS : catalog.EFFECTS).filter((x) => !only.length || only.includes(x.id)), n = Math.ceil(all.length / of), list = all.slice((part - 1) * n, part * n);
const env = await start({ url: opt('url', 'http://127.0.0.1:5190/'), device: opt('device', 'low') }), t = await open(env), [a] = await imp(t, 'pic.jpg'), p = project([a], 1280, 720), c = put(p, a, { dur: 6, fit: 'cover' });
await t.ev(() => epic.player.resize(64, 36)); await load(t, p);
const time = async (o) => { Object.assign(c, { effect: '', filter: '' }, o); return t.ev(async (q) => {
  epic.set({ project: q }); epic.edit(() => {}); await T.flush(); const one = async (quick) => { const m = []; for (let i = 0; i < 3; i++) { const t0 = performance.now(); await epic.player.remote.call('pixels', [1 + i * 0.13, 1280, 720, quick]); m.push(performance.now() - t0); } return Math.min(...m); };
  return [await one(true), await one(false)];
}, p); };
const plain = await time({}), rows = [];
for (const x of list) { const v = await time(what === 'filters' ? { filter: x.id, filterAmount: 1 } : { effect: x.id, effectAmount: 0.7 }); rows.push([x.id, ...v.map((ms, i) => Math.max(0, Math.round((ms - plain[i]) * 10) / 10))]); }
const q = await t.probe(); rows.sort((x, y) => y[2] - x[2]);
console.log(`plain ${plain.map((v) => v.toFixed(1)).join(' / ')} ms, WebGL errors: ${q.glErrors.length}`); console.log(rows.map((r) => `${r[0]} ${r[1]}/${r[2]}`).join('  ')); await env.stop();
