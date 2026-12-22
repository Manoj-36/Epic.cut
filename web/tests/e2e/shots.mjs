// Pictures of the main screens on a device profile: node tests/e2e/shots.mjs [--device=iphone] [--url=…]. Writes scratch/out/shot-*.png
import fs from 'node:fs';
import path from 'node:path';
import { OUT, open, sleep, start } from './lib.mjs';
import { imp, load, project, put, text } from './build.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, device = arg('device', 'iphone');
const env = await start({ url: arg('url', 'http://127.0.0.1:5190/'), device }), t = await open(env, { editor: false });
fs.mkdirSync(OUT, { recursive: true });
const shot = async (n) => { await sleep(500); await t.page.screenshot({ path: path.join(OUT, `shot-${device}-${n}.png`) }); };
await shot('1-home');
const [a, b, m] = await imp(t, 'hd.mp4', 'astro.png', 'beat.wav'), p = project([a, b, m], 1080, 1920);
const c = put(p, a, { span: 3 }); put(p, b, { dur: 2, fit: 'cover', trans: { id: 'zoomin', dur: 0.5 } }); put(p, a, { in: 3, span: 2 }); put(p, m, { span: 6 }, 'audio', 0.5); text(p, 'Mysuru in one day', { start: 0.5, dur: 3 });
await load(t, p); await t.ev(() => epic.player.seek(1)); await sleep(1200); await shot('2-editor');
await t.ev((id) => epic.set({ sel: [id] }), c.id); await shot('3-clip');
for (const s of ['text', 'effects', 'audio', 'filters']) { await t.ev((x) => epic.set({ sel: [], sheet: x, panel: x }), s); await shot(`4-${s}`); }
await t.ev(() => epic.set({ sheet: null, exportOpen: true })); await shot('5-export'); await t.ev(() => epic.set({ exportOpen: false }));
if (env.d.touch) { await t.page.setViewport({ width: env.d.h, height: env.d.w, deviceScaleFactor: env.d.dpr, hasTouch: true, isMobile: true }); await shot('6-sideways'); }
await env.stop();
