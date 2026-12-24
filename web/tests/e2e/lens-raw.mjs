// Raw pictures of the effects in engine/shaders.lens.ts, for measuring: node tests/e2e/lens-raw.mjs plan.json outdir [--device=high]
// plan: [{ name, id, media, from, at: [seconds], size?: [w, h], amount?, tones?, effectSize?, matte? }]. Writes name-N.rgba, w x h, 4 bytes a point.
import fs from 'node:fs';
import { open, start } from './lib.mjs';
import { imp, project, put } from './build.mjs';
import { outline } from '../track/figure.mjs';
const [plan, out] = [JSON.parse(fs.readFileSync(process.argv[2])), process.argv[3]], device = process.argv.find((a) => a.startsWith('--device='))?.slice(9) ?? 'high';
fs.mkdirSync(out, { recursive: true }); const env = await start({ url: 'http://127.0.0.1:5221/', device }), t = await open(env); await t.ev(() => epic.player.resize(100, 100));
const names = [...new Set(plan.map((x) => x.media))], as = await imp(t, ...names), by = Object.fromEntries(names.map((n, i) => [n, as[i]]));
// matte: true puts the known outline of the drawn figure on the clip.
const line = plan.some((x) => x.matte) ? await t.ev(async (s) => { const S = await import('/src/ui/store.ts'); return S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, (await outline(3)).toString('base64')) : null;
for (const x of plan) {
  const [w, h] = x.size ?? [960, 734], p = project([by[x.media]], w, h); p.fps = x.fps ?? 24; if (line) p.files = [line];
  put(p, by[x.media], { fit: 'cover', ...(/mp4$/.test(x.media) ? { in: x.from ?? 0 } : { dur: 8 }), ...(x.matte ? { matte: line.id } : {}), ...(x.id ? { effect: x.id, effectAmount: x.amount ?? 0.6, ...(x.tones ? { tones: x.tones } : {}), ...(x.effectSize ? { effectSize: x.effectSize } : {}) } : {}) });
  for (const [i, at] of x.at.entries()) { const b = await t.ev(async (p, at, w, h) => { epic.load(p); await T.flush(); const d = await T.pixels(at + 1e-4, w, h), u = new Uint8Array(d.buffer ?? d); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, p, at, w, h); fs.writeFileSync(`${out}/${x.name}-${i}.rgba`, Buffer.from(b, 'base64')); }
}
const q = await t.probe(); console.log(plan.length, 'plans, WebGL errors:', q.glErrors.length, t.errors.filter((e) => !/WebSocket/.test(e)).slice(0, 2).join('\n')); await env.stop();
