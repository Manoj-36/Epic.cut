// What each filter and effect costs at 720p: node tests/e2e/cost.mjs effects|filters|transitions|moves|texts [--device=low] [--part=1/2] [--url=…] [--ids=a,b]
// Prints milliseconds a frame on top of the plain picture (for transitions: on top of Mix, which draws both pictures; moves are of a picture; texts: on top of the same words standing still), as the preview draws it and in full. The graphics chip is played by
// the processor here, so the time is the processor time of the whole browser: it does not change when other work runs beside
// it, but it says little about a real chip. Compare the numbers with each other.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { open, start } from './lib.mjs';
import { catalog, imp, load, project, put, text } from './build.mjs';
import { needOf } from '../../src/core/wear.ts';
import { outline } from '../track/figure.mjs';
import { PIECE_IN, PIECE_LOOP } from '../../src/core/pieces.ts';
const what = process.argv[2] ?? 'effects', opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, only = opt('ids', '').split(',').filter(Boolean), [part, of] = opt('part', '1/1').split('/').map(Number);
const all = ({ filters: catalog.FILTERS, transitions: catalog.TRANSITIONS, moves: [...catalog.ANIM_IN, ...catalog.ANIM_LOOP].filter((a) => catalog.isWarp(a.id)), texts: [...PIECE_IN, ...PIECE_LOOP] }[what] ?? catalog.EFFECTS).filter((x) => !only.length || only.includes(x.id)), n = Math.ceil(all.length / of), list = all.slice((part - 1) * n, part * n), N = 4;
const env = await start({ url: opt('url', 'http://127.0.0.1:5190/'), device: opt('device', 'low') }), t = await open(env), [a] = await imp(t, 'pic.jpg'), p = project([a], 1280, 720), cut = what === 'transitions'; put(p, a, { dur: cut ? 1.4 : 6, fit: 'cover', animInDur: 3 }); if (cut) put(p, a, { dur: 6, fit: 'cover' }); const words = what === 'texts' ? text(p, 'Morning light', { dur: 6, animInDur: 3 }, { size: 170, weight: 800, highlight: '#ffb02e' }) : null;
await t.ev(() => epic.player.resize(64, 36)); await load(t, p);
// Effects that sit on somebody get an outline and places that are known already, the hands moving in circles.
const line = (what === 'effects' ? all : []).some((x) => needOf(x.id) === 'cut') ? await t.ev(async (s) => { const S = await import('/src/ui/store.ts'); return S.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, (await outline(0.1)).toString('base64')) : null, hand = (s) => [Array.from({ length: 200 }, (_, i) => [i * 0.05 - 1, 0.5 + s * 0.2 + Math.cos(i * 0.2) * 0.06, 0.45 + Math.sin(i * 0.2) * 0.12, 0.08, 0.08, 0, 1]).flat()], spot = (...q) => [[-1, ...q, 0, 1, 20, ...q, 0, 1]];
const dressed = (id) => ({ matte: undefined, worn: undefined, ...(needOf(id) === 'cut' ? { matte: line.id } : needOf(id) ? { worn: { from: -1, to: 20, left: hand(1), right: hand(-1), eyes: spot(0.5, 0.4, 0.14, 0.05), face: spot(0.5, 0.45, 0.2, 0.26) } } : {}) });
const kids = () => { const of = new Map(); for (const l of execFileSync('ps', ['-eo', 'pid=,ppid=']).toString().trim().split('\n')) { const [id, up] = l.trim().split(/\s+/).map(Number); of.set(up, [...(of.get(up) ?? []), id]); } const out = [env.browser.process().pid]; for (let i = 0; i < out.length; i++) out.push(...(of.get(out[i]) ?? [])); return out; };
const pids = kids(), cpu = () => pids.reduce((s, id) => { try { const f = fs.readFileSync(`/proc/${id}/stat`, 'utf8').split(') ')[1].split(' '); return s + (+f[11] + +f[12]) * 10; } catch { return s; } }, 0);
const draw = (quick, count) => t.ev(async (q, m) => { for (let i = 0; i < m; i++) await epic.player.remote.call('pixels', [1 + i * 0.13, 1280, 720, q]); }, quick, count);
const quiet = async () => { for (let i = 0; i < 20; i++) { const was = cpu(); await new Promise((ok) => setTimeout(ok, 100)); if (cpu() - was <= 10) return; } }; // the page draws and saves by itself after an edit
const time = async (o) => { const [c, c2] = words ? [words] : p.tracks[0].clips; Object.assign(c, { effect: '', filter: '', animIn: '', animLoop: '' }, o); if (c2) c2.trans = { id: o.trans ?? 'mix', dur: 1.2 }; delete c.trans; await t.ev(async (q) => { epic.set({ project: q }); epic.edit(() => {}); await T.flush(); }, p); await quiet(); const r = []; for (const q of [true, false]) { await draw(q, 1); const was = cpu(); await draw(q, N); r.push((cpu() - was) / N); } return r; };
await time({}); const plains = [await time({}), await time({})], plain = [0, 1].map((i) => (plains[0][i] + plains[1][i]) / 2), rows = [];
for (const x of list) { const v = await time(what === 'filters' ? { filter: x.id, filterAmount: 1 } : cut ? { trans: x.id } : what === 'moves' || words ? { [[...catalog.ANIM_LOOP, ...PIECE_LOOP].some((l) => l.id === x.id) ? 'animLoop' : 'animIn']: x.id } : { effect: x.id, effectAmount: 0.7, ...dressed(x.id) }); rows.push([x.id, ...v.map((ms, i) => Math.max(0, Math.round(ms - plain[i])))]); }
const q = await t.probe(); rows.sort((x, y) => y[2] - x[2]);
console.log(`plain ${plain.map((v) => v.toFixed(1)).join(' / ')} ms, WebGL errors: ${q.glErrors.length}`); console.log(rows.map((r) => `${r[0]} ${r[1]}/${r[2]}`).join('  ')); await env.stop();
