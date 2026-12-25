// node tests/e2e/run.mjs [filter] [--device=low|mid|high|iphone] [--url=http://127.0.0.1:5190/] [--json=file] [--list]
// The filter matches "file/name" and may be a regular expression. Exit code 1 when something failed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { OUT, Skip, open, start } from './lib.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const filter = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '';
const device = arg('device', 'high'), url = arg('url', process.env.EPIC_URL || 'http://127.0.0.1:5190/');
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'scenarios');
const re = new RegExp(filter, 'i'), all = [];
for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.mjs') && (process.env.EPIC_PHONE || !f.startsWith('99-phone'))) for (const [name, fn] of Object.entries((await import(pathToFileURL(path.join(dir, f)).href)).default)) all.push({ id: `${f.slice(0, -4)}/${name}`, fn });
const todo = all.filter((s) => re.test(s.id));
if (process.argv.includes('--list')) { for (const s of todo) console.log(s.id); process.exit(0); }
if (!todo.length) { console.error(`Nothing matches "${filter}".`); process.exit(2); }

fs.mkdirSync(OUT, { recursive: true });
const env = await start({ url, device });
const results = [];
for (const g of ['SIGTERM', 'SIGINT']) process.on(g, () => { console.log(`\nStopped before the end: ${results.length} of ${todo.length} ran. Give it more time or a narrower filter.`); process.exit(124); });
for (const s of todo) {
  const r = { id: s.id, device, checks: [], measures: {}, state: 'pass' }, t0 = Date.now();
  let t = null;
  try {
    t = await open(env, s.fn.open);
    if (process.env.EPIC_TIER) await t.ev((tier) => { const P = epic.player; let d = P.device; Object.defineProperty(P, 'device', { get: () => d && { ...d, tier }, set: (v) => { d = v; }, configurable: true }); }, process.env.EPIC_TIER); // how the app treats a weaker or a stronger device than this one
    t.check = (name, ok, detail = '') => { r.checks.push({ name, ok: !!ok, detail }); if (!ok) console.log(`    ✗ ${name}${detail !== '' ? `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); return !!ok; };
    t.measure = (k, v) => { r.measures[k] = v; };
    await s.fn(t);
    if (r.checks.some((c) => !c.ok)) r.state = 'FAIL';
  } catch (e) {
    if (e instanceof Skip) { r.state = r.checks.some((c) => !c.ok) ? 'FAIL' : 'skip'; r.why = e.message; } else { r.state = 'FAIL'; r.why = String(e.message ?? e).slice(0, 600); }
  }
  const lacks = process.env.EPIC_PC && r.state === 'FAIL' && !r.checks.some((c) => !c.ok) && /(?:no test file |ENOENT.*[\\/]media[\\/])([\w.-]+)/.exec(r.why ?? ''); if (lacks) { r.state = 'skip'; r.why = `${lacks[1]} is not among the clips here`; }
  if (r.state === 'FAIL' && process.env.EPIC_PC) await t?.page.screenshot({ path: path.join(OUT, `fail-${s.id.replace(/\W+/g, '-')}.png`) }).catch(() => {});
  if (r.state === 'FAIL' && process.env.EPIC_PHONE) await env.phone.picture(path.join(OUT, `fail-${s.id.replace(/\W+/g, '-')}.png`)).catch(() => {});
  if (process.env.EPIC_PC || process.env.EPIC_TIER) r.tier = await t?.ev(() => { const d = window.epic?.player?.device; return d && { tier: d.tier, draw: Math.round(d.draw * 10) / 10, decode: Math.round(d.decode) }; }).catch(() => null);
  r.console = [...new Set(t?.errors ?? [])].slice(0, 8);
  r.seconds = (Date.now() - t0) / 1000;
  results.push(r); { const o = arg('json'); if (o) fs.writeFileSync(o, JSON.stringify(results, null, 1)); }
  console.log(`${r.state.padEnd(4)} ${r.id} (${device}, ${r.seconds.toFixed(1)}s)${r.why ? ` ${r.why}` : ''}${Object.keys(r.measures).length ? `\n     ${JSON.stringify(r.measures)}` : ''}${r.tier ? `\n     device: ${JSON.stringify(r.tier)}` : ''}${r.state === 'FAIL' && r.console.length ? `\n     console: ${r.console.join(' | ').slice(0, 700)}` : ''}`);
  await t?.close();
}
await env.stop();
const n = (k) => results.filter((r) => r.state === k).length;
console.log(`\n${n('pass')} passed, ${n('FAIL')} failed, ${n('skip')} skipped on ${device}`);
const out = arg('json'); if (out) fs.writeFileSync(out, JSON.stringify(results, null, 1));
process.exit(n('FAIL') ? 1 : 0);
