// Runs the study in the real app over a folder of videos and writes what it found, for score.mjs, and how long it took.
// EPIC_MEDIA=folder node browse.mjs OUT.json DEVICE name,name,… [--plain]   (--plain: without the WebAssembly kernel)
import fs from 'node:fs';
import { open, start } from '../e2e/lib.mjs';
const [out, device, list] = process.argv.slice(2), plain = process.argv.includes('--plain'), all = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : {};
// Processor time of the whole browser: wall time says little on a machine that is busy with other things.
const used = () => { const kids = new Map(); let sum = 0; for (const p of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) try { const a = fs.readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' '); kids.set(+p, { up: +a[1], cpu: (+a[11] + +a[12]) / 100 }); } catch { /* it ended */ } const mine = (p) => { for (let k = p, n = 0; k > 1 && n < 20; n++) { if (k === process.pid) return true; k = kids.get(k)?.up ?? 0; } return false; }; for (const [p, k] of kids) if (p !== process.pid && mine(p)) sum += k.cpu; return sum; };
const env = await start({ url: process.env.EPIC_URL || 'http://127.0.0.1:5186/', device });
try {
  if (plain) env.front.block = /study\.wasm/;
  const t = await open(env, { editor: false });
  for (const n of list.split(',')) {
    if (all[n] && !process.argv.includes('--again')) continue;
    const c0 = used(), r = await t.ev(async (f) => { const b = await T.file(f), t0 = performance.now(); let half = 0; try { const s = await epic.player.remote.call('studyFile', [b, f, new URL('.', document.baseURI).href], (v) => { if (!half && v >= 0.6) half = performance.now() - t0; }); return { s, ms: performance.now() - t0, half }; } catch (e) { return { error: e.message }; } }, `${n}.mp4`);
    if (r.error) { console.log(n, r.error); continue; }
    all[n] = { ...r.s, ms: r.ms }; console.log(n, `${r.s.duration.toFixed(1)} s of video in ${(r.ms / 1000).toFixed(1)} s, ${(r.s.duration / (r.ms / 1000)).toFixed(1)} times real time, ${(used() - c0).toFixed(1)} s of processor time; most of the way after ${(r.half / 1000).toFixed(1)} s`);
    fs.writeFileSync(out, JSON.stringify(all));
  }
  if (t.errors.length) console.log(t.errors.slice(0, 4));
} finally { await env.stop(); }
