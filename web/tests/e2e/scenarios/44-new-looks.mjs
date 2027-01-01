// The effects of 1 January (engine/shaders.fresh.ts), new ones and ones drawn again, scored by nine points that older checks did not
// look at and that made them look cheap: is it plain to see, does it burn white, can one still tell what the picture shows, does it
// flicker, does it turn the picture into a flat veil, is it gone at almost no strength, does the canvas show, is a small preview like a
// large export, and is it something else than the closest older one. Each point counts as far as it is met, on three pictures.
import { CREATIVE, FRESH_BODY } from '../../../src/engine/shaders.fresh.ts';
import { FRESH_10, FRESH_11, FRESH_AGAIN, FRESH_AGAIN_2 } from '../../fresh.ts';
import { outline } from '../../track/figure.mjs';
import { imp, load, project, put } from '../build.mjs';
import { skip } from '../lib.mjs';
const NEAR = new Map([...FRESH_10, ...FRESH_11].map((x) => [x[0], x[1]])), W = 144, H = 256, AT = [1.1, 1.9, 2.6], part = (l, n, of) => l.filter((_, i) => i % of === n);
const clean = async (t) => { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
const shots = async (t, p, at, w = W, h = H) => { await load(t, p); const s = await t.ev(async (at, w, h) => { const out = []; for (const x of at) { const d = await T.pixels(x, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); out.push(btoa(s)); } return out; }, at, w, h); return s.map((x) => Buffer.from(x, 'base64')); };
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };
/** Colours of an 18 by 32 picture: what is left when one looks from far away. */
const far = (d, w, h) => { const o = new Float64Array(18 * 32 * 3), n = new Float64Array(18 * 32); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = Math.floor((y * 32) / h) * 18 + Math.floor((x * 18) / w), i = (y * w + x) * 4; n[q]++; for (let c = 0; c < 3; c++) o[q * 3 + c] += d[i + c]; } return o.map((v, i) => v / n[Math.floor(i / 3)]); };
const lum = (o) => Array.from({ length: o.length / 3 }, (_, i) => o[i * 3] * 0.2126 + o[i * 3 + 1] * 0.7152 + o[i * 3 + 2] * 0.0722), mean = (l) => l.reduce((a, v) => a + v, 0) / l.length, dev = (l) => { const m = mean(l); return Math.sqrt(mean(l.map((v) => (v - m) ** 2))); };
const like = (a, b) => { const x = lum(a), y = lum(b), m = mean(x), n = mean(y); return mean(x.map((v, i) => (v - m) * (y[i] - n))) / (dev(x) * dev(y) + 1e-6); };
const white = (d) => { let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) n++; return (n * 4) / d.length; }, green = (d) => { let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 12 && d[i + 1] > 243 && d[i + 2] < 12) n++; return (n * 4) / d.length; };
const to1 = (v) => Math.max(0, Math.min(1, v));
/** Flashes and breaks are what these are for. */
const JUMPY = new Set(['lightning', 'tear', 'datamosh']);

/** These lay the picture out anew, in mirrors or in strips: looked at from far away it is another picture, and is meant to be. */
const LAID = new Set(['kaleido', 'trimirror', 'tri']);

const score = (ids, name, body = false) => async (t) => {
  if (t.phone) skip('compares pictures inside the engine');
  const all = {}, why = []; await t.ev(() => epic.player.resize(100, 100)); let files = [];
  if (body) { const b = (await outline(3)).toString('base64'); files = [await t.ev(async (s) => epic.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')), b)]; }
  for (const pic of body ? ['figure.mp4'] : ['astro.png', 'b_coffee.mp4', 'b_cat.mp4']) {
    const [a] = await imp(t, pic), make = (id, k = 0.6) => { const p = project([a, ...[]], 720, 1280); p.files = [...(p.files ?? []), ...files]; p.bg.color = '#00ff00'; const c = put(p, a, { dur: 3, ...(body ? { span: 2.8, matte: files[0].id } : pic.endsWith('.mp4') ? { span: 2.8 } : {}), fit: 'cover', effect: id, effectAmount: k }); c.scale = 1; return p; };
    const rest = await shots(t, make(''), AT), faint0 = rest[0], gone = green(rest[0]);
    /** What lies behind somebody may change altogether: there it is the person who has to stay plain to see, so only the cells they fill are compared. */
    const them = body ? (await shots(t, make('greenbody', 1), AT)).map((d, i) => far(d, W, H).map((v, j) => Math.abs(v - far(rest[i], W, H)[j]))).map((d) => Array.from({ length: 18 * 32 }, (_, i) => d[i * 3] + d[i * 3 + 1] + d[i * 3 + 2] > 90)) : null, of = (l, i) => (them ? l.filter((_, j) => them[i][Math.floor(j / 3)]) : l);
    for (const id of ids) {
      const on = await shots(t, make(id), [...AT, ...AT.map((x) => x + 1 / 30)]), big = await shots(t, make(id), [AT[1]], W * 3, H * 3), small = await shots(t, make(id, 0.004), [AT[0]]), old = NEAR.get(id) ? await shots(t, make(NEAR.get(id)), [AT[1]]) : null;
      const see = Math.max(...AT.map((_, i) => diff(on[i], rest[i]))), burnt = Math.max(...AT.map((_, i) => white(on[i]) - white(rest[i]))), tell = mean(AT.map((_, i) => like(of(far(rest[i], W, H), i), of(far(on[i], W, H), i)))), rip = mean(AT.map((_, i) => diff(on[i], on[i + 3]) - 0)), veil = mean(AT.map((_, i) => dev(lum(far(on[i], W, H))) / dev(lum(far(rest[i], W, H))))), least = diff(small[0], faint0), bare = Math.max(...on.map(green)) - gone, x = far(big[0], W * 3, H * 3), y = far(on[1], W, H), same = mean(Array.from(x, (v, i) => Math.abs(v - y[i]))), apart = old ? diff(on[1], old[0]) : 99;
      const pts = { 'plain to see': to1(see / (body ? 2.5 : 5)), 'no burnt white': to1(1 - (burnt - 0.03) / 0.15), 'can tell what it shows': to1(tell / 0.6), steady: JUMPY.has(id) ? 1 : to1(1 - (rip - 12) / 14), 'no flat veil': to1(veil / 0.6), 'gone at no strength': to1(1 - (least - 4) / 6), 'no bare edge': bare > 0.0005 ? 0 : 1, 'preview like export': to1(1 - (same - 7) / 10), 'something new': to1(apart / (body ? 4 : 8)) /* somebody fills a part of the picture only */ };
      if (LAID.has(id)) delete pts['can tell what it shows'];
      const s = mean(Object.values(pts)) * 100; (all[id] ??= []).push(s); for (const [n, v] of Object.entries(pts)) if (v < 0.97) why.push(`${id} on ${pic}: ${n} ${Math.round(v * 100)}`);
    }
  }
  const sum = Object.entries(all).map(([id, l]) => [id, mean(l)]).sort((a, b) => a[1] - b[1]); t.measure(`${name}: score`, sum.map(([id, v]) => `${id} ${v.toFixed(1)}`).join(', ')); t.measure(`${name}: points lost`, why.join('; ') || 'none');
  t.check(`${ids.length} at 95 or more`, sum.every((x) => x[1] >= 95), sum.filter((x) => x[1] < 95)); await clean(t);
};
const ALL = Object.keys(CREATIVE);
export default { newLooks1: score(part(ALL, 0, 2), 'new, first half'), newLooks2: score(part(ALL, 1, 2), 'new, second half'), again1: score(part(FRESH_AGAIN, 0, 2), 'drawn again, first half'), again2: score(part(FRESH_AGAIN, 1, 2), 'drawn again, second half'), again3: score([...FRESH_AGAIN_2, 'rainbow', 'edgefire', 'butterflies', 'tri', 'diamondzoom'], 'second round, drawn again'), peopleAgain: score('smoulder lightwings spraywall bodytrippy bodyspot crowd vanishing'.split(' '), 'second round, on people', true), newOnPeople: score(Object.keys(FRESH_BODY), 'on people', true) };
