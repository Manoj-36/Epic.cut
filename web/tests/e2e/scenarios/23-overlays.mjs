// Layers over the video: the signs on their corners, every way to blend, round corners, the edge of a green screen, and which way motion blur lies.
import { add, imp, load, project, put, text, tool } from '../build.mjs';
import { sleep } from '../lib.mjs';
const keep = async (t, name) => { if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/${t.d.w}-${name}.png` }); };
const px = (t, at, W, H) => t.ev(async (at, W, H) => { await T.flush(); return Array.from(await T.pixels(at, W, H)); }, at, W, H);
const at = (d, W, x, y) => d.slice((Math.round(y) * W + Math.round(x)) * 4, (Math.round(y) * W + Math.round(x)) * 4 + 3);
const all = (t) => t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).map((c) => ({ id: c.id, kind: c.kind, start: c.start })));
const solid = (p, color, o = {}) => add(p, 'image', { solid: color, dur: 3, ...o });

export default {
  /** The signs on the corners of a text, a sticker and an overlay: delete, edit or animate, duplicate. Dragged, a corner still changes the size. */
  async signs(t) {
    if (!t.d.touch) return void t.check('phones have the signs', true);
    const [a, b] = await imp(t, 'b_moto.mp4', 'b_cat.mp4'), p = project([a, b], 720, 1280); put(p, a, { fit: 'cover', dur: 3, span: 3 }); const o = put(p, b, { fit: 'contain', dur: 3, span: 3, scale: 0.5, y: 0.15 }, 'overlay', 0), x = text(p, 'Hello', { start: 0, dur: 3, y: -0.25 }), s = add(p, 'sticker', { sticker: 'shape:star:#ffd23f', start: 0, dur: 3, y: 0.38 }); await load(t, p); await t.ev(() => epic.player.seek(1)); await sleep(600);
    const where = (k) => t.ev((k) => { const r = document.querySelector(`.st-dot.d-${k}`)?.getBoundingClientRect(); return !r?.width ? [-1, -1] : [r.x + r.width / 2, r.y + r.height / 2]; } , k), /** Where a sign is once the picture has stood still for a while: a slow phone begins to move it late. */
      dot = async (k) => { let a = await where(k), same = 0; for (let i = 0; i < 150; i++) { await sleep(140); const b = await where(k); if (b[0] >= 0 && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 0.5) { if (++same > 4) return b; } else same = 0; a = b; } return a; }, choose = async (id) => { await t.ev((i) => epic.set({ sel: [i], sheet: null }), id); await sleep(450); }, bad = [];
    for (const [id, kind, open] of [[o.id, 'overlay', 'i:anim'], [x.id, 'text', 'i:text'], [s.id, 'sticker', 'i:anim']]) {
      await choose(id); await keep(t, `signs-${kind}`); let n = (await all(t)).length; await t.ui.tap(...(await dot('tr'))); await sleep(500); if ((await t.ev(() => epic.get().sheet)) !== open) bad.push([kind, 'upper right', await t.ev(() => epic.get().sheet)]);
      await choose(id); await t.ui.tap(...(await dot('bl'))); let now; for (let i = 0; i < 20; i++) { await sleep(300); now = await all(t); if (now.length > n) break; } if (now.length !== n + 1) bad.push([kind, 'duplicate', n, now.length]); await choose(id); n = now.length; await t.ui.tap(...(await dot('tl'))); await sleep(500); const rest = await all(t); if (rest.length !== n - 1 || rest.some((c) => c.id === id)) bad.push([kind, 'delete', n, rest.length]);
      await t.ev(() => epic.act?.undo?.()); await sleep(200); await load(t, p); await t.ev(() => epic.player.seek(1)); await sleep(300);
    }
    t.check('each sign does its work', !bad.length, bad);
    await sleep(1500); await choose(o.id); await sleep(1200); const from = await dot('tl'), size = () => t.ev((i) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === i)?.scale, o.id), was = await size(); await t.ui.drag(from[0], from[1], from[0] - 32, from[1] - 32, { steps: 8, wait: 16 }); await sleep(300); t.check('dragged, it makes the layer larger', (await size()) > was * 1.05, [was, await size(), from, await t.ev((x, y) => [epic.get().sel, epic.get().sheet, epic.get().mode, document.elementFromPoint(x, y)?.outerHTML.slice(0, 80), document.querySelector('.st-dot.d-tl').getBoundingClientRect().toJSON()], from[0], from[1])]); await keep(t, 'signs-end'); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Fourteen ways to blend, by tap, each as its sum says. */
  async blends(t) {
    const [a] = await imp(t, 'pic.jpg'), p = project([a], 200, 200), B = [0.6, 0.35, 0.8], S = [0.3, 0.75, 0.55], hex = (c) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`; p.bg.color = hex(B); p.gaps = true; const c = solid(p, hex(S), { start: 0 }); await load(t, p); await sleep(300); const tr = await t.ev(() => epic.get().project.tracks.map((k) => [k.kind, k.clips.length])); void a;
    const F = { Normal: (b, s) => s, Multiply: (b, s) => b * s, Screen: (b, s) => 1 - (1 - b) * (1 - s), Darken: Math.min, Lighten: Math.max, 'Color dodge': (b, s) => Math.min(1, b / (1 - s)), 'Color burn': (b, s) => 1 - Math.min(1, (1 - b) / s), 'Linear burn': (b, s) => Math.max(0, b + s - 1), Add: (b, s) => Math.min(1, b + s), Difference: (b, s) => Math.abs(b - s), Exclusion: (b, s) => b + s - 2 * b * s, Overlay: (b, s) => (b < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)), 'Hard light': (b, s) => (s < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)) }, bad = [];
    await t.ev((i) => epic.set({ sel: [i] }), c.id); await sleep(300); if (t.d.touch) await tool(t, 'Blend'); else await t.ev(() => epic.set({ inspect: 'basic' })); await sleep(500); await keep(t, 'blend');
    const names = await t.ev(() => [...document.querySelectorAll('.px-blends b')].map((b) => b.textContent)); for (const n of names) { await t.ev((n) => [...document.querySelectorAll('.px-blends button')].find((b) => b.textContent === n).click(), n); await sleep(80); const got = at(await px(t, 1, 40, 40), 40, 20, 20), want = F[n] && B.map((b, i) => Math.round(255 * F[n](b, S[i]))); if (want && want.some((v, i) => Math.abs(v - got[i]) > 5)) bad.push([n, got, want]); }
    t.check('fourteen ways', names.length === 14, [names, tr]); t.check('each is what its name says', !bad.length, bad); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Round corners of a frame, and a green screen whose edge is softened and cleaned. */
  async edges(t) {
    const p = project([], 400, 400), c = solid(p, '#ffffff', { start: 0 }); p.gaps = true; p.bg.color = '#000000'; c.mask = { ...c.mask, shape: 'rect', x: 0, y: 0, w: 0.6, h: 0.6, feather: 0, rotation: 0 }; const share = async (r) => { c.mask.round = r; await load(t, p); await sleep(200); const d = await px(t, 1, 200, 200); let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] / 255; return n / 14400; }, sq = await share(0), half = await share(0.5), full = await share(1);
    t.check('a frame, then rounder, then a circle', Math.abs(sq - 1) < 0.02 && half < sq && Math.abs(full - Math.PI / 4) < 0.03, [sq, half, full]);
    const [g] = await imp(t, 'green.mp4'), q = project([g], 640, 360); q.bg.color = '#c02080'; const k = put(q, g, { fit: 'cover', dur: 1, span: 1 }), key = async (o) => { k.chroma = { ...k.chroma, on: true, ...o }; await load(t, q); await sleep(250); return px(t, 0.5, 640, 360); }, soft = (d) => { let n = 0; for (let y = 2; y < 358; y++) for (let x = 2; x < 637; x++) { const e = Math.abs(d[(y * 640 + x) * 4] - d[(y * 640 + x + 1) * 4]); if (e > 3 && e < 60) n++; } return n; }, hard = soft(await key({})), feathered = soft(await key({ feather: 1 })); t.check('a feathered edge is wider', feathered > hard * 1.2, [hard, feathered]); t.check('no script errors', !t.errors.length, t.errors.slice(0, 3));
  },
  /** Motion blur lies on both sides, before or behind, and twice as long when asked. */
  async blurSides(t) {
    const p = project([], 640, 200), c = add(p, 'sticker', { sticker: 'shape:circle:#ffffff', start: 0, dur: 2, scale: 0.4 }); p.gaps = true; p.bg.color = '#000000'; c.motion = 1; c.kf = { x: [{ t: 0, v: -0.45 }, { t: 1, v: 0.45 }].map((k) => ({ ...k, e: 'linear' })) }; const see = async (o) => { delete c.motionWay; delete c.motionTwice; Object.assign(c, o); await load(t, p); await sleep(200); const d = await px(t, 0.5, 640, 200); let s = 0, m = 0, a = 1e9, b = -1; for (let x = 0; x < 640; x++) { let v = 0; for (let y = 0; y < 200; y++) v += d[(y * 640 + x) * 4]; s += v; m += v * x; if (v > 300) { a = Math.min(a, x); b = Math.max(b, x); } } return [m / s, b - a]; };
    const both = await see({}), ahead = await see({ motionWay: 'before' }), behind = await see({ motionWay: 'after' }), twice = await see({ motionTwice: true }); console.log(JSON.stringify({ 'middle and width': { both, ahead, behind, twice } })); t.check('ahead and behind', ahead[0] > both[0] + 5 && behind[0] < both[0] - 5, [both, ahead, behind]); t.check('twice is longer', twice[1] > both[1] + 10, [both, twice]);
  },
};
