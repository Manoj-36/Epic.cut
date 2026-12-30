// Keys and speed curves the way a person works on them: the diamonds on the timeline, the Keys panel, the curve and the speed graph.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { catalog, imp, load, model, ops, project, put, text } from '../build.mjs';
import { OUT, exportTo, sleep } from '../lib.mjs';
const phone = (t) => t.d.w <= 860;
const shot = async (t, n) => { if (process.env.EPIC_SHOT) { await sleep(350); await t.page.screenshot({ path: path.join(OUT, `keys-${t.d.w}-${n}.png`) }); } };
const clip = (t, i = 0) => t.ev((i) => epic.get().project.tracks[0].clips[i], i), sel = (t, id) => t.ev((x) => { epic.select(x); return T.flush(); }, id), seek = async (t, s) => { await t.ev((x) => { epic.player.seek(x); return T.flush(); }, s); await sleep(80); };
const open = async (t, id) => { await sel(t, id); await t.ev((p) => { epic.set(p ? { sheet: 'i:kf', inspect: 'kf' } : { inspect: 'kf' }); return T.flush(); }, phone(t)); await sleep(phone(t) ? 600 : 150); };
const part = async (t, n) => { if (!phone(t)) return; const [x, y] = await t.ev((n) => { const e = [...document.querySelectorAll('.sheet .chips button')].find((b) => b.textContent.toLowerCase() === n.toLowerCase()); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, n); /* the row of tools behind has some of these names too */ await t.ui.tap(x, y); await sleep(150); }, times = (c, p) => (c.kf[p] ?? []).map((k) => +k.t.toFixed(3));
const ready = async (t, kf = {}, n = 2) => { const [a] = await imp(t, 'pic.jpg', 'code.mp4'), p = project([a], 1080, 1920), cs = Array.from({ length: n }, () => put(p, a, { dur: 3, kf: structuredClone(kf) })); await load(t, p); await sel(t, cs[0].id); await sleep(200); return cs; };
const MOVE = { x: [{ t: 0.5, v: -0.2, e: 'ease' }, { t: 1.5, v: 0.2, e: 'linear' }, { t: 2.5, v: 0, e: 'linear' }], scale: [{ t: 0.5, v: 0.5, e: 'ease' }, { t: 2.5, v: 1, e: 'linear' }] };
/** Where a key is on the timeline, in the page, once it has come to rest. */
const spot = (t, id, at) => t.ev(async (id, at) => { const v = epic.timeline; let r = v.rect(id); for (let i = 0; i < 20; i++) { await new Promise((ok) => setTimeout(ok, 60)); await T.flush(); const q = v.rect(id); if (q.x === r.x) break; r = q; } const b = document.querySelector('.tl').getBoundingClientRect(); return { x: b.x + r.x + at * v.zoom, y: b.y + r.y + r.h / 2, zoom: v.zoom }; }, id, at);
const lane = (t, row, at) => t.ev((row, at) => { document.querySelector('.kf-track').scrollIntoView({ block: innerWidth < 861 ? 'start' : 'nearest' }); const b = document.querySelector('.kf-track canvas').getBoundingClientRect(), n = document.querySelectorAll('.kf-names button').length; return { x: b.x + 14 + (at / 3) * (b.width - 28), y: b.y + ((row + 0.45) * b.height) / n, per: (b.width - 28) / 3 }; }, row, at);

export default {
  async onTheTimeline(t) {
    const [c] = await ready(t, MOVE); await seek(t, 1.5); await shot(t, '1-timeline');
    let q = await spot(t, c.id, 2.5); await t.ui.tap(q.x, q.y); await sleep(350);
    let s = await t.ev(() => ({ now: epic.player.now(), picks: epic.keys().picks })); t.check('a tap on a diamond goes to it and chooses its keys', Math.abs(s.now - 2.5) < 0.002 && s.picks.length === 2, s); await shot(t, '2-chosen');
    q = await spot(t, c.id, 2.5); await t.ui.drag(q.x, q.y, q.x - q.zoom * 0.5, q.y + 2); await sleep(200);
    let k = await clip(t); t.check('dragging moves all keys of that moment', Math.abs(k.kf.x[2].t - 2) < 0.12 && k.kf.x[2].t === k.kf.scale[1].t, k.kf); const at = k.kf.x[2].t, past = await t.ev(() => epic.get().past.length);
    s = await t.ev(() => epic.player.now()); t.check('the playhead goes along', Math.abs(s - at) < 0.002, s);
    if (!t.d.touch) { await t.page.keyboard.press('Delete'); await t.ev(() => T.flush()); k = await clip(t); t.check('Delete takes the keys and not the clip', k.kf.x.length === 2 && k.kf.scale.length === 1, k.kf); await t.page.keyboard.down('Control'); await t.page.keyboard.press('z'); await t.page.keyboard.up('Control'); await t.ev(() => T.flush()); }
    await t.ui.press(/^undo/i); k = await clip(t); t.check('one undo brings them back', times(k, 'x').join() === '0.5,1.5,2.5' && times(k, 'scale').join() === '0.5,2.5', [k.kf, past]);
    if (t.d.touch) { await seek(t, 1.5); await t.ev(() => T.flush()); q = await spot(t, c.id, 0.5); await t.ev((id) => { epic.select(null); epic.select(id); }, c.id); await sleep(100); const was = await t.ev(() => epic.player.now()); await t.ui.drag(q.x, q.y, q.x + 60, q.y); await sleep(600); k = await clip(t); t.check('a swipe that starts on a key that is not chosen scrolls', k.kf.x[0].t === 0.5 && (await t.ev(() => epic.player.now())) < was - 0.2, k.kf.x); }
    if (phone(t)) { q = await spot(t, c.id, 0.5); await t.ev(() => T.flush()); await t.ev(() => epic.player.seek(0.7)); await sleep(150); q = await spot(t, c.id, 0.5); await t.ui.tap(q.x, q.y); await sleep(300); await t.ui.press(/^delete keys$/i); k = await clip(t); t.check('the toolbar deletes the chosen keys', k?.kf.x.length === 2 && k.kf.scale.length === 1, k?.kf); }
    const near = await t.ui.box(/^delete the chosen/i); t.check('no keys panel in the way', !near || !phone(t));
  },
  async panel(t) {
    const [c, d] = await ready(t); await seek(t, 0.5); await open(t, c.id); await shot(t, '3-empty');
    await t.ui.press(/^add a key here/i); await seek(t, 2); await t.ev((id) => epic.editClip(id, (q) => { epic.ops.setProp(q, 'scale', 1.8, 2); epic.ops.setProp(q, 'x', 0.3, 2); }), c.id); await sleep(150);
    let k = await clip(t); t.check('a first key covers place, size, turn and opacity', Object.keys(k.kf).length === 5 && k.kf.scale.length === 2, Object.keys(k.kf)); await shot(t, '4-lanes');
    await t.ui.press(/^previous key/i); t.check('back to the key before', Math.abs((await t.ev(() => epic.player.now())) - 0.5) < 0.002); await t.ui.press(/^next key/i); t.check('and on to the next', Math.abs((await t.ev(() => epic.player.now())) - 2) < 0.002);
    // One lane alone.
    const row = model.KF_PROPS.filter((p) => k.kf[p]).indexOf('scale') + 1; let q = await lane(t, row, 2); await t.ui.tap(q.x, q.y); await sleep(150); q = await lane(t, row, 2); await t.ui.drag(q.x, q.y, q.x + q.per * 0.6, q.y); await sleep(150);
    k = await clip(t); t.check('a lane moves its own key only', Math.abs(k.kf.scale[1].t - 2.6) < 0.1 && k.kf.x[1].t === 2, k.kf);
    // Several, by a box over every lane.
    await t.ui.press(/^choose several/i); q = await lane(t, 1, 1.3); const z = await lane(t, 3, 2.9); await t.ui.drag(q.x, q.y - 6, z.x, z.y + 6); await sleep(150); let s = await t.ev(() => epic.keys().picks); t.check('a box chooses keys on many lanes', s.length === 2, s);
    q = await lane(t, 0, 0.5); await t.ui.tap(q.x, q.y); await sleep(150); s = await t.ev(() => epic.keys().picks); t.check('a tap adds more', s.length === 7, s); await shot(t, '5-several');
    await t.ui.press(/^copy the chosen/i); await sel(t, d.id); await seek(t, 3.4); await t.ui.press(/^paste keys/i); await sleep(150); const e = await clip(t, 1);
    t.check('pasted on the other clip at the playhead, with the same spacing', Math.abs(e.kf.scale[0].t - 0.4) < 0.003 && Math.abs(e.kf.scale[1].t - e.kf.scale[0].t - (k.kf.scale[1].t - 0.5)) < 0.003 && Math.abs(model.keyed(e, 'x', 1.9) - 0.3) < 1e-6, e.kf);
    await t.ui.press(/^delete the chosen/i); await sleep(100); t.check('and deleted again', !Object.keys((await clip(t, 1)).kf).length); await t.ui.press(/^undo/i); await t.ui.press(/^undo/i); t.check('undone twice', !Object.keys((await clip(t, 1)).kf).length);
  },
  async shapes(t) {
    const [c] = await ready(t, MOVE); await seek(t, 1); await open(t, c.id); await part(t, 'Graphs'); await sleep(200); await shot(t, '6-movement');
    await t.ui.press(/^Bounce$/); let k = await clip(t); t.check('a shape goes to the movements under the playhead', k.kf.x[0].e === 'bounceOut' && k.kf.scale[0].e === 'bounceOut' && k.kf.x[1].e === 'linear', k.kf);
    await t.ui.press(/^use on all/i); k = await clip(t); t.check('or to all', k.kf.x.every((q) => q.e === 'bounceOut'), k.kf); await t.ui.press(/^Ease in-out$/);
    const h = await t.ui.need(/^start handle/i, 'circle'), past = await t.ev(() => epic.get().past.length); await t.ui.drag(h.x, h.y, h.x - 20, h.y - 60); await sleep(150); k = await clip(t); const n = await t.ev(() => epic.get().past.length);
    t.check('dragging a handle makes a curve of its own', k.kf.x[0].e === 'curve' && k.kf.x[0].b[0] < 0.6 && k.kf.x[0].b[1] > 0.3, k.kf.x[0]); t.check('in one undo step', n === past + 1, [past, n]); await shot(t, '7-curve');
    if (phone(t)) { await part(t, 'Motion blur'); await shot(t, '8-blur'); } const b = await t.ui.need(/^motion blur$/i, 'slider'); await t.ui.tap(b.left + b.w * 0.6, b.y); await sleep(150); k = await clip(t); t.check('motion blur slider', k.motion > 0.4 && k.motion < 0.8, k.motion);
  },
  async bySelf(t) {
    const [c] = await ready(t); await open(t, c.id); await t.ui.press(/^set keys by themselves/i, 'switch'); await seek(t, 0.3); const put = async (v) => { await t.ev((id, v) => epic.editClip(id, (q) => epic.ops.setProp(q, 'rotation', v, epic.player.now() - q.start)), c.id, v); await sleep(60); };
    await put(10); await seek(t, 2); await put(80); const k = await clip(t); t.check('changes at two moments make two keys', k.kf.rotation?.length === 2 && !k.kf.x, k.kf); await t.ui.press(/^set keys by themselves/i, 'switch'); await seek(t, 1); await t.ev((id) => epic.editClip(id, (q) => epic.ops.setProp(q, 'x', 0.2, 1)), c.id); t.check('off again: plain values', !(await clip(t)).kf.x);
  },
  async speedGraph(t) {
    const [a] = await imp(t, 'code.mp4'), p = project([a], 1080, 1920), c = put(p, a, { span: 4 }); c.kf = { x: [{ t: 1, v: 0, e: 'linear' }, { t: 3, v: 0.3, e: 'linear' }] }; await load(t, p); await sel(t, c.id); const src = [1, 3].map((x) => model.sourceTime(c, x));
    await t.ev((ph) => { epic.set(ph ? { sheet: 'i:speed' } : { inspect: 'speed' }); return T.flush(); }, phone(t)); await sleep(600); await t.ui.press(/^curve$/i); await sleep(500); await t.ui.press(/^hero/i); await sleep(200); await shot(t, '9-speed');
    let k = await clip(t); const near = (k) => k.kf.x.every((q, i) => Math.abs(model.sourceTime(k, k.start + q.t) - src[i]) < 0.02); t.check('keys stay with their picture', k.curve && near(k), k.kf.x); const n = k.curve.length;
    const g = await t.ev(() => { const e = document.querySelector('.px-curve'); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }), X = (u) => g.x + ((10 + u * 260) / 280) * g.w, Y = (s) => g.y + ((122 - ((Math.log2(s) - Math.log2(0.1)) / Math.log2(100)) * 112) / 132) * g.h;
    await t.ui.drag(X(0.5), Y(0.35), X(0.44), Y(1.6)); await sleep(150); k = await clip(t); t.check('a point follows the finger', k.curve.length === n && Math.abs(k.curve[2][0] - 0.44) < 0.03 && Math.abs(k.curve[2][1] - 1.6) < 0.25, k.curve); t.check('keys still with their picture', near(k), k.kf.x);
    await t.ui.tap(X(0.17), Y(0.5)); await sleep(150); k = await clip(t); t.check('a tap adds a point', k.curve.length === n + 1, k.curve); await t.ui.press(/^remove point/i); k = await clip(t); t.check('and it can go again', k.curve.length === n, k.curve);
  },
  /** Keys, curves, blur, words and a blurred change: the file shows what the preview does. */
  async exportIsPreview(t) {
    const [a, b] = await imp(t, 'pic.jpg', 'code.mp4'), p = project([a, b], 640, 360), at = [0.35, 0.8, 1.45, 1.95, 2.05, 2.7, 3.3, 3.9];
    put(p, a, { dur: 2, fit: 'cover', motion: 0.7, kf: { x: [{ t: 0.2, v: -0.4, e: 'backOut' }, { t: 1, v: 0.1, e: 'curve', b: [0.2, 1.3, 0.5, 1] }, { t: 1.8, v: 0, e: 'linear' }], scale: [{ t: 0, v: 0.5, e: 'spring' }, { t: 1.5, v: 1.2, e: 'linear' }], 'adjust.saturation': [{ t: 0, v: -1, e: 'linear' }, { t: 2, v: 0.5, e: 'linear' }] } });
    const c = put(p, b, { span: 4, curve: catalog.SPEED_CURVES[1].pts, motion: 0.5, trans: { id: 'slideU', dur: 0.4, blur: 1 }, kf: { rotation: [{ t: 0.3, v: 0, e: 'ease' }, { t: 1.6, v: 25, e: 'elasticOut' }] } });
    const w = text(p, 'KEYS', { start: 0.3, dur: 3, motion: 1 }, { size: 80 }); w.kf = { y: [{ t: 0, v: -0.3, e: 'bounceOut' }, { t: 1.5, v: 0.3, e: 'ease' }, { t: 3, v: 0, e: 'linear' }], 'text.color': [{ t: 0, v: 0xff0000, e: 'linear' }, { t: 3, v: 0x00ff66, e: 'linear' }] }; ops.normalize(p); void c;
    await load(t, p); const r = await exportTo(t, null, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 1 }, 'keys.mp4'), raw = execFileSync('ffmpeg', ['-v', 'error', '-i', r.file, '-map', '0:v:0', '-vf', 'scale=160:90:flags=area,format=rgb24', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { maxBuffer: 1e9 }), size = 160 * 90 * 3, out = {};
    for (const s of at) {
      const n = Math.round(s * 30), pic = await t.ev(async (s) => { const d = await T.pixels(s, 640, 360), o = []; for (let y = 0; y < 90; y++) for (let x = 0; x < 160; x++) for (let k = 0; k < 3; k++) { let v = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) v += d[((y * 4 + j) * 640 + x * 4 + i) * 4 + k]; o.push(v / 16); } return o; }, n / 30 + 1e-4);
      const gap = (m) => { let q = 0; for (let i = 0; i < size; i++) q += Math.abs(raw[m * size + i] - pic[i]); return +(q / size).toFixed(2); }; out[s] = [gap(n), gap(Math.max(0, n - 1)), gap(n + 1)];
    }
    t.measure('difference to the same frame, the one before and the one after, 0 to 255', out); t.check('every frame looks as in the preview', Object.values(out).every(([q]) => q < 6), out); t.check('and is the right one', Object.values(out).filter(([q, a, b]) => q <= Math.min(a, b) + 0.3).length >= 7, out);
  },
  async longProject(t) {
    const [a, b, m] = await imp(t, 'code.mp4', 'pic.jpg', 'beat.wav'), p = project([a, b, m], 1080, 1920); let keys = 0; const some = (n, d, lo, hi) => Array.from({ length: n }, (_, i) => { keys++; return { t: (i * d) / (n - 1), v: i % 2 ? hi : lo, e: ['ease', 'backOut', 'spring', 'curve', 'bounceOut'][i % 5], ...(i % 5 === 3 ? { b: [0.2, 1.2, 0.5, 1] } : {}) }; });
    for (let i = 0; i < 36; i++) put(p, i % 3 === 2 ? b : a, { ...(i % 3 === 2 ? { dur: 1 } : { in: (i * 1.3) % 8, span: 1 }), fit: 'cover', ...(i % 2 ? { motion: 0.6 } : {}), kf: { scale: some(3, 1, 1, 1.4), x: some(3, 1, -0.1, 0.1), ...(i % 4 ? {} : { rotation: some(2, 1, -8, 8) }) }, trans: i % 6 === 5 ? { id: 'slideU', dur: 0.3, blur: 0.8 } : null });
    for (let i = 0; i < 6; i++) { const w = text(p, `Words ${i}`, { start: i * 5, dur: 4 }, { size: 90 }); w.kf = { y: some(4, 4, -0.3, 0.3) }; } put(p, m, { span: 8 }, 'audio', 0);
    // The same edit three times, so that the cost of keys and of blur shows, whatever else this computer is doing.
    const plain = structuredClone(p), sharp = structuredClone(p), out = {}; for (const q of [plain, sharp]) for (const k of q.tracks) for (const c of k.clips) { delete c.motion; if (c.trans) delete c.trans.blur; if (q === plain) c.kf = {}; }
    for (const [n, q] of [['no keys', plain], ['keys', sharp], ['keys and motion blur', p]]) { await load(t, q); await sleep(900); const r = await t.watch(0, 6000); out[n] = Object.fromEntries(['fps', 'medianGap', 'p95Gap', 'worstGap', 'scale', 'soundGaps', 'undecoded', 'load'].map((k) => [k, r[k]])); }
    t.measure(`36 clips and more, ${keys} keys`, out); const [n0, n1, n2] = Object.values(out); t.check('keys cost next to nothing while playing', n1.fps >= Math.min(24, n0.fps * 0.8), out); t.check('motion blur is affordable', n2.fps >= Math.min(24, n0.fps * 0.6), out); t.check('sound has no holes', !n0.soundGaps && !n1.soundGaps && !n2.soundGaps, out);
    // What one step of dragging a key costs, from the edit to the drawn screen.
    const id = p.tracks[0].clips[2].id; await sel(t, id); await seek(t, 2.5); const cost = await t.ev(async (id) => { const o = []; for (let i = 0; i < 30; i++) { const a = performance.now(); epic.editClip(id, (q) => { q.kf.x[1].t = 0.4 + i * 0.005; }, 'keymove'); o.push(performance.now() - a); await new Promise((r) => requestAnimationFrame(r)); } o.sort((x, y) => x - y); return { median: +o[15].toFixed(1), worst: +o[29].toFixed(1) }; }, id); t.measure('one step of a dragged key, ms', cost); t.check('a dragged key keeps up', cost.median < 16, cost);
  },
};
