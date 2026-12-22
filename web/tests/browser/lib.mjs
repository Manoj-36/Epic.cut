// Shared start and finish of the browser tests. puppeteer-core is not a dependency: give its folder in PUPPETEER.
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const E = process.env;
if (!E.PUPPETEER || !E.CHROME) { console.error('Set PUPPETEER (folder of puppeteer-core) and CHROME (browser binary).'); process.exit(1); }
const puppeteer = (await import(pathToFileURL(createRequire(path.join(E.PUPPETEER, 'package.json')).resolve(path.resolve(E.PUPPETEER))).href)).default;
export const URL0 = E.URL ?? 'http://127.0.0.1:5186';
export const launch = (args = []) => puppeteer.launch({ executablePath: E.CHROME, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', ...args], protocolTimeout: 170000 });
export const watch = (p, errors) => { p.on('console', (m) => { if (['error', 'warn'].includes(m.type())) { errors.push(m.text()); console.log(`  [${m.type()}]`, m.text().slice(0, 300)); } }); p.on('pageerror', (e) => { errors.push(String(e)); console.log('  [pageerror]', String(e).slice(0, 500)); }); };
/** Opens the bare engine page. */
export const open = async (query = '') => {
  const b = await launch(), p = await b.newPage(), errors = []; let failed = 0;
  await p.setViewport({ width: 900, height: 700 }); watch(p, errors);
  await p.goto(`${URL0}/tests/harness.html${query}`, { waitUntil: 'load' });
  await p.waitForFunction('window.ok||window.failed', { timeout: 60000 });
  const why = await p.evaluate(() => window.failed); if (why) throw new Error(why);
  const T = async (name, f, ...a) => { const t = Date.now(); try { const r = await p.evaluate(f, ...a), ok = !r?.bad?.length; if (!ok) failed++; console.log(ok ? 'ok  ' : 'BAD ', name, JSON.stringify(r).slice(0, 600), `${Date.now() - t} ms`); return r; } catch (e) { failed++; console.log('FAIL', name, String(e).slice(0, 400)); } };
  const finish = async () => { await b.close(); console.log(failed ? `${failed} failed` : 'all passed', errors.length ? `, ${errors.length} messages` : ''); process.exit(failed ? 1 : 0); };
  return { b, p, T, finish, errors };
};
