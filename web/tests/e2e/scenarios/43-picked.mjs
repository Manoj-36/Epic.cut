// Effects on somebody who was picked (engine/shaders.picked.ts), measured by the seven points of docs/looks.md on footage whose truth is known:
// the drawn figure, and one and two faces moved along known paths. Needs the development server, because it calls the app's own modules.
import { execFileSync } from 'node:child_process';
import { exportTo, skip, sleep } from '../lib.mjs';
import { catalog, imp, load, model, project, put, tool } from '../build.mjs';
import { PICKED_9 } from '../../fresh.ts';
import { needOf } from '../../../src/core/wear.ts';
import { packCells, packMatte } from '../../../src/engine/matte.ts';
import { inside, outline, pose } from '../../track/figure.mjs';
import { paths } from '../../track/known.mjs';
const W = 288, H = 512, k = 720 / W, IDS = PICKED_9.map((x) => x[0]), CUT = IDS.filter((id) => needOf(id) === 'cut'), STAND = IDS.filter((id) => id !== 'motiontail') /* a trail needs somebody who goes somewhere, see pickedTrail */, near = new Map(PICKED_9.map((x) => [x[0], x[1]]));
const clean = async (t) => { if (!t.phone) { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); } const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
const low = (t, name, o, bad) => { t.measure(name, Object.entries(o).sort((a, b) => a[1] - b[1]).map(([n, v]) => `${n} ${v.toFixed(1)}`).join(', ')); t.check(`${name}: ${Object.keys(o).length}`, !bad.length, bad); };
const shots = async (t, p, at, w = W, h = H, jump = true) => { await load(t, p); const s = await t.ev(async (at, w, h) => { const out = []; for (const x of at) { const d = await T.pixels(x, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); out.push(btoa(s)); } return out; }, at, w, h); void jump; return s.map((x) => Buffer.from(x, 'base64')); };
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };
const extra = (t, b) => t.ev(async (s) => { return epic.addExtra('matte', new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], 'true')); }, b.toString('base64'));
const spot = (...q) => [[-1, ...q, 0, 1, 20, ...q, 0, 1]], MADE = { from: -1, to: 20, eyes: spot(0.5, 0.4, 0.14, 0.05), face: spot(0.5, 0.45, 0.2, 0.26), faces: spot(0.5, 0.45, 0.2, 0.26) };
const figure = async (t) => { const [a] = await imp(t, 'figure.mp4'), x = await extra(t, await outline(3)); return { a, make: (id, o = {}) => { const p = project([a], 720, 1280), n = needOf(id); p.files = [x]; put(p, a, { fit: 'cover', span: 2.8, ...(n === 'face' ? { worn: MADE } : { matte: x.id }), ...(id ? { effect: id, effectAmount: 0.7 } : {}), ...o }); return p; }, x }; };
const dist = (at) => { const q = pose(Math.floor(at * 60 + 0.01) / 60), d = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = inside(q, (x + 0.5) * k, (y + 0.5) * k) / k; return d; };
const part = (a, b) => (100 * a) / Math.max(1, b);
/** How well an effect sits, in per cent, against the true outline: what has to change changes, and what has to stay stays. */
const sits = (id, on, off, at) => {
  const d = dist(at), ch = (i) => Math.abs(on[4 * i] - off[4 * i]) + Math.abs(on[4 * i + 1] - off[4 * i + 1]) + Math.abs(on[4 * i + 2] - off[4 * i + 2]), green = (i) => on[4 * i + 1] - Math.max(on[4 * i], on[4 * i + 2]) > 60; let inn = 0, out = 0, a = 0, b = 0;
  if (id === 'bodybox') { // the corners of the box against how far the figure really reaches
    let x0 = W, y0 = H, x1 = 0, y1 = 0, X0 = W, Y0 = H, X1 = 0, Y1 = 0; for (let i = 0; i < d.length; i++) { const x = i % W, y = (i / W) | 0; if (d[i] < 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    const line = (i) => Math.abs(on[4 * i] - 56) + Math.abs(on[4 * i + 1] - 242) + Math.abs(on[4 * i + 2] - 155) < 90; const cols = new Uint16Array(W), rows = new Uint16Array(H); for (let i = 0; i < d.length; i++) if (line(i)) { cols[i % W]++; rows[(i / W) | 0]++; } const long = (l, n) => { const m = Math.max(...l) * n, q = [...l.keys()].filter((i) => l[i] >= m); return [q[0], q.at(-1)]; }; [X0, X1] = long(cols, 0.2); [Y0, Y1] = long(rows, 0.5 /* the word above is not a line */);
    const gap = 0.012 * H, off = [x0 - gap - X0, X1 - x1 - gap, y0 - gap - Y0, Y1 - y1 - gap].map((v) => Math.abs(v)); return Math.max(0, 100 - part(Math.max(...off), H) * 2); // a line 1% of the height off costs 2 points
  }
  if (id === 'autozoom' || id === 'keepcentre') { // where the dark blue figure stands in the picture now
    let n = 0, sx = 0; for (let i = 0; i < d.length; i++) if (on[4 * i + 2] - on[4 * i] > 22) { n++; sx += i % W; } return n < 200 ? 0 : Math.max(0, 100 - Math.abs(part(sx / n - W / 2, W))); // one point for each percent of the width beside the middle
  }
  for (let i = 0; i < d.length; i++) {
    const v = ch(i); if (d[i] < -2) { inn++; a += id === 'greenbody' ? green(i) : id === 'greenback' ? v <= 36 : id === 'highlight' ? v <= Math.max(36, 0.15 * (off[4 * i] + off[4 * i + 1] + off[4 * i + 2])) /* they shine a little */ : id === 'censor' ? on[4 * i] + on[4 * i + 1] + on[4 * i + 2] < 45 : id === 'toonbody' ? v > 4 /* flat colours of a drawn figure hardly change; that the rest stays is what counts here */ : v > 24; }
    else if (d[i] > (id === 'highlight' ? 0.12 /* the light round the person reaches out */ : 0.035) * H) { out++; b += id === 'greenback' ? green(i) : id === 'greenbody' || id === 'toonbody' || id === 'censor' ? v <= 24 : id === 'highlight' ? v > 24 || (on[4 * i] + on[4 * i + 1] + on[4 * i + 2]) * 1.6 < off[4 * i] + off[4 * i + 1] + off[4 * i + 2] /* dark ground cannot fall by much */ : id === 'heatbody' ? v > 24 : 1; }
  }
  return Math.min(part(a, inn), id === 'colormask' ? 100 : part(b, out));
};
const mod = (t, id, name) => t.ev(async (id, name) => { const S = await import('/src/ui/store.ts'); S.set({ toasts: [] }); const M = await import('/src/ui/track/wear.ts'), c = epic.get().project.tracks[0].clips[0]; void id; const ok = await M.putOn(c, name, 0.7); await T.flush(); return { ok, clip: epic.get().project.tracks[0].clips[0], toasts: T.toasts() }; }, id, name);
const half = (l, n) => l.filter((_, i) => i % 2 === n);
export default {
  /** Points 1, 2, 5 and the same after a jump, and nearly nothing at almost no strength. */
  ...Object.fromEntries([...[0, 1, 2, 3].map((n) => [`picked${n + 1}`, STAND.filter((_, i) => i % 4 === n)]), ...STAND.map((id) => [`alone_${id}`, [id]])].map(([name, ids]) => [name, async (t) => { if (ids.length === 1 && !t.phone) skip('together with the others in picked1 to picked4');
    const F = await figure(t), at = [0.9, 1.6, 2.3], plain = await shots(t, F.make(''), at), sit = {}, bad = [], apart = {}, same = [], jumps = {}, off = [], faint = {}, much = [];
    for (const id of ids) {
      const w = id === 'censor' ? { effectWay: 2 } : id === 'bodybox' ? { effectLabel: ' ', effectSize: 2 } : {}, p = F.make(id, w), on = await shots(t, p, at), old = near.get(id), was = await shots(t, F.make(old, needOf(old) ? {} : needOf(id) === 'face' ? { worn: MADE } : {}), at);
      apart[id] = Math.max(...on.map((d, i) => diff(d, was[i]))); if (apart[id] < 8 && needOf(id) !== 'face') same.push(`${id} ${apart[id].toFixed(1)}`);
      if (needOf(id) === 'cut') { const j = on.map((d, i) => sits(id, d, plain[i], at[i])).slice(id === 'highlight' || id === 'autozoom' ? (id === 'autozoom' ? 1 : 0) : 0, id === 'highlight' ? 2 : 3); sit[id] = Math.min(...j); if (sit[id] < 95) bad.push(`${id} ${j.map((x) => x.toFixed(0)).join('/')}`); }
      const [j] = (await shots(t, p, [2.7, 0.2, 0.9, 2.3])).slice(3); jumps[id] = diff(on[2], j); if (jumps[id] > 1.5) off.push(`${id} ${jumps[id].toFixed(1)}`);
      const [f] = await shots(t, F.make(id, { effectAmount: 0.004, ...(id === 'censor' ? { effectWay: 0 } : {}) }), [1.6]); faint[id] = diff(f, plain[1]); if (faint[id] > 4) much.push(`${id} ${faint[id].toFixed(1)}`);
    }
    low(t, 'sits right, per cent', sit, bad); low(t, 'apart from the closest', apart, same); low(t, 'jumped to against played up to', jumps, off); low(t, 'left at a strength of 0.4 percent', faint, much); await clean(t);
  }])),
  /** Motion Trail: nothing while somebody stands, ribbons behind and none before somebody who goes, them untouched, the same however one got there. An outline of a known shape crosses the picture in 1.6 seconds. */
  async pickedTrail(t) {
    const F = await figure(t), at = [0.9, 1.6, 2.3], still = await shots(t, F.make(''), at), on = await shots(t, F.make('motiontail'), at); t.check('nothing changes while somebody stands', Math.max(...on.map((d, i) => diff(d, still[i]))) < 0.5, on.map((d, i) => diff(d, still[i]).toFixed(2)));
    const mid = (s) => 0.14 + 0.72 * Math.min(1, s / 1.6), cells = new Uint8Array(64 * 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) cells[y * 64 + x] = Math.max(0, Math.min(255, (1 - Math.hypot((x - 31.5) / 30, (y - 31.5) / 30)) * 1400)); const bytes = packCells(cells, 64, 64), rx = 0.12 * 720, ry = 0.2 * 1280;
    const m = await extra(t, Buffer.from(await packMatte(720, 1280, Array.from({ length: 84 }, (_, i) => ({ t: i / 30, rect: [mid(i / 30) * 720 - rx, 640 - ry, 2 * rx, 2 * ry], w: 64, h: 64, bytes }))).arrayBuffer())), make = (id) => { const p = F.make(id, { matte: m.id }); p.files = [m]; return p; };
    const go = [0.8, 1.2, 1.5], a = await shots(t, make('motiontail'), go), b = await shots(t, make(''), go), again = (await shots(t, make('motiontail'), [2.5, 0.2, 1.2]))[2], keep = [], back = [], front = [], sit = [];
    go.forEach((s, i) => { const n = [0, 0, 0, 0, 0, 0], way = [0, 0]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x / W - mid(s)) / 0.12, v = (y / H - 0.5) / 0.2, r = Math.hypot(u, v), q = (y * W + x) * 4, c = Math.abs(a[i][q] - b[i][q]) + Math.abs(a[i][q + 1] - b[i][q + 1]) + Math.abs(a[i][q + 2] - b[i][q + 2]), tint = Math.max(a[i][q], a[i][q + 1], a[i][q + 2]) - Math.min(a[i][q], a[i][q + 1], a[i][q + 2]) > 40; if (r > 1.05 && c > 60 && tint) { way[0]++; let on = false; for (let z = Math.max(0, s - 1.45); z <= s && !on; z += 1 / 60) on = Math.hypot((x / W - mid(z)) / 0.12, v) < 1.05; if (on) way[1]++; }
      if (r < 0.8) { n[0]++; if (c <= 36) n[1]++; } else if (r > 1.15 && Math.abs(v) < 1) { if (u < 0) { n[2]++; if (tint) n[3]++; } else if (u > 0.4) { n[4]++; if (tint) n[5]++; } } } keep.push(part(n[1], n[0])); back.push(part(n[3], n[2])); front.push(part(n[5], n[4])); sit.push(Math.min(part(n[1], n[0]), part(way[1], way[0]))); });
    t.measure('sits right, per cent', `motiontail ${Math.min(...sit).toFixed(1)}`); t.check('ribbons lie where somebody was', Math.min(...sit) >= 95, sit);
    t.measure('of the person untouched, behind them coloured, before them coloured, per cent', [keep, back, front].map((l) => l.map((v) => v.toFixed(0)).join('/')).join(', ')); t.check('the person stays as they are', Math.min(...keep) >= 95, keep); t.check('ribbons lie behind', Math.min(...back) >= 15, back); t.check('and hardly any before', Math.max(...front) <= 5, front); t.check('the same after a jump', diff(a[1], again) < 1.5, diff(a[1], again)); await clean(t);
  },
  /** Big Head: the head is a true, larger copy of itself on the same neck, and all the rest of the picture stays. Compared with the figure's own head, for the size and the lean that fit best. */
  async pickedHead(t) {
    const F = await figure(t), at = [0.9, 1.6, 2.3], head = (s) => pose(Math.floor(s * 60 + 0.01) / 60).head, line = (f) => [-1, ...Array.from({ length: 90 }, (_, i) => i / 30)].map((s) => { const [x, y, a, b] = head(Math.max(0, s)); return [s, x / 720, y / 1280, (f * 2 * a) / 720, (f * 2 * b) / 1280, 0, 1]; });
    const worn = { from: -1, to: 20, eyes: line(0.7), face: line(1), faces: line(1) }, plain = await shots(t, F.make(''), at), on = await shots(t, F.make('bobblehead', { worn, matte: F.x.id }), at), sit = [], size = [];
    at.forEach((s, i) => {
      const [hx, hy, ha, hb] = head(s).map((v) => v / k), px = hx, py = hy + hb, A = on[i], B = plain[i], q = pose(Math.floor(s * 60 + 0.01) / 60); let best = 0, z0 = 0;
      const pts = []; for (let y = -hb; y <= hb; y++) for (let x = -ha; x <= ha; x++) if (Math.hypot(x / ha, y / hb) < 0.93) pts.push([hx + x - px, hy + y - py]);
      const like = (z, r) => { let n = 0, all = 0; const c = Math.cos(r), e = Math.sin(r); for (const [x, y] of pts) { const X = Math.round(px + z * (x * c - y * e) - 0.5), Y = Math.round(py + z * (x * e + y * c) - 0.5); if (X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) continue; all++; const o = (Math.round(py + y - 0.5) * W + Math.round(px + x - 0.5)) * 4; let d = 999; for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = ((Y + v) * W + X + u) * 4; d = Math.min(d, Math.abs(A[w] - B[o]) + Math.abs(A[w + 1] - B[o + 1]) + Math.abs(A[w + 2] - B[o + 2])); } if (d < 60) n++; } return part(n, all); };
      for (let z = 1.1; z < 2.6; z += 0.05) for (let r = -0.14; r <= 0.14; r += 0.02) { const m = like(z, r); if (m > best) { best = m; z0 = z; } }
      let far = 0, same = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x - hx, y - hy) > (z0 + 0.9) * hb * 1.35 || inside(q, x * k, y * k) / k < -3 && y > py + hb * 0.8) { far++; const w = (y * W + x) * 4; if (Math.abs(A[w] - B[w]) + Math.abs(A[w + 1] - B[w + 1]) + Math.abs(A[w + 2] - B[w + 2]) <= 36) same++; }
      sit.push(Math.min(best, part(same, far))); size.push(z0);
    });
    t.measure('sits right, per cent', `bobblehead ${Math.min(...sit).toFixed(1)}`); t.measure('times as large', size); t.check('a true, larger copy on the same neck', Math.min(...sit) >= 95, sit); t.check('plainly larger', Math.min(...size) >= 1.3, size); await clean(t);
  },
  /** Highlight Reveal ends on the picture itself, and every way of an effect looks different. */
  async pickedWays(t) {
    const F = await figure(t), plain = await shots(t, F.make('', { span: 2.8, speed: 0.5, dur: 5.6 }), [4.6]), end = await shots(t, F.make('highlight', { span: 2.8, speed: 0.5, dur: 5.6 }), [4.6]); t.check('the reveal ends on the untouched picture', diff(plain[0], end[0]) < 0.6, diff(plain[0], end[0]));
    const bad = []; for (const id of IDS.filter((x) => catalog.WAYS[x])) { const l = []; for (let i = 0; i < catalog.WAYS[id].length; i++) l.push(await shots(t, F.make(id, { effectWay: i, span: 2.8, speed: 0.5, dur: 5.6, ...(id === 'highlight' ? { effectSpeed: 2 } : {}) }), [1.2, 3.9])); for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) { const v = Math.max(...l[i].map((d, q) => diff(d, l[j][q]))); if (v < 0.2) bad.push(`${id} ${j}/${i} ${v.toFixed(2)}`); } } t.check('every way looks different', !bad.length, bad); await clean(t);
  },
  /** Everybody's face is covered at every moment, found by the app itself, and the large head sits on the right one. */
  async pickedFaces(t) {
    const cover = async (name, who, upto, turned = '' /* laid in the other way round, see VIDEOS in known.mjs */) => {
      const [a] = await imp(t, name), p = project([a], 720, 1280); put(p, a, { fit: 'cover', span: upto }); await load(t, p); const r = await mod(t, a.id, 'faceblur'); t.check(`${name}: it is on`, r.ok && r.clip.worn?.faces?.length > 0, r.toasts); let hit = 0, all = 0; const gone = [];
      const got = await t.ev(async (l, n) => { const W = await import('/src/core/wear.ts'); return Array.from({ length: n }, (_, i) => W.facesAt(l, i / 30)); }, r.clip.worn.faces, Math.floor(upto * 30) - 1);
      for (const [f, faces] of got.entries()) for (const w of who) { const at = f / 30, [x, y, s, turn] = paths[w](at), z = (720 / 512) * s, g = (turn * Math.PI) / 180, pts = [[203.3, 101], [246.7, 103.3], [226, 122], [224, 143]].map(([u, v]) => { const X = (u - 256) * z * (w === turned ? -1 : 1), Y = (v - 256) * z; return [(0.5 + x) * 720 + X * Math.cos(g) - Y * Math.sin(g), (0.5 + y) * 1280 + X * Math.sin(g) + Y * Math.cos(g)]; });
        all++; const ok = faces.some((q) => pts.every(([X, Y]) => { const u = X - q.x * 720, v = Y - q.y * 1280, c = Math.cos(q.r), e = Math.sin(q.r); return Math.hypot((u * c + v * e) / (q.w * 720 * 0.76 * 0.92), (v * c - u * e + q.h * 720 * 0.04) / (q.h * 720 * 0.8 * 0.92)) < 1; })); if (ok) hit++; else gone.push(`${w} ${at.toFixed(2)}`); }
      t.measure(`${name}: moments at which eyes, nose and mouth are covered`, `${part(hit, all).toFixed(1)}% of ${all}`); t.check(`${name}: covered at 99% of the moments or more`, hit / all >= 0.99, gone.slice(0, 8)); return r;
    };
    await cover('track-face.mp4', ['one'], 5); await cover('track-two.mp4', ['left', 'right'], 2.4, 'left');
    const [a] = await imp(t, 'track-face.mp4'), p = project([a], 720, 1280); put(p, a, { fit: 'cover' }); await load(t, p); const [was] = await shots(t, p, [2]), r = await mod(t, a.id, 'bobblehead'), q = await t.ev(() => epic.get().project), [on] = await shots(t, q, [2]); t.check('Big Head is on and shows', r.ok && diff(was, on) > 3, diff(was, on)); await clean(t);
  },
  /** Nobody there: nothing changes and the app says so. */
  async pickedNobody(t) {
    const [a] = await imp(t, 'b_coffee.mp4'); for (const id of ['faceblur', 'bodybox']) { const p = project([a], 720, 1280); put(p, a, { fit: 'cover', span: 1.2 }); await load(t, p); const was = await t.ev(() => JSON.stringify(epic.get().project.tracks)), r = await mod(t, a.id, id); t.check(`${id}: says that nobody was found and changes nothing`, !r.ok && r.toasts.some((x) => /found in this clip/.test(x)) && (await t.ev(() => JSON.stringify(epic.get().project.tracks))) === was, r.toasts); } await clean(t);
  },
  /** The way a phone does it: the quick finder draws the outline as it plays. */
  async pickedQuick(t) {
    const [a] = await imp(t, 'b_astro.mp4'), bad = [], d = {}; let clip = null; for (const id of CUT) { const p = project([a], 720, 1280); put(p, a, { fit: 'cover', span: 2, ...(clip ? { quickCut: true, worn: clip.worn } : {}) }); await load(t, p); const [was] = await shots(t, p, [1]); if (!clip) { const r = await mod(t, a.id, id); if (!r.ok) { t.check('found without the careful outline', false, r.toasts); return; } clip = r.clip; t.check('phones get the quick outline', !!clip.quickCut || t.device === 'high', clip.quickCut); if (!clip.quickCut) return; } const c = model.mainTrack(p).clips[0]; Object.assign(c, { quickCut: true, worn: clip.worn, effect: id, effectAmount: 0.7 }); const [on] = await shots(t, p, [1]); d[id] = diff(was, on); if (d[id] < (id === 'motiontail' /* they stand still */ ? 0 : id === 'bodybox' ? 1 : 3)) bad.push(id); }
    low(t, 'change with the quick outline', d, bad); await clean(t);
  },
  /** Point 3: a finished file against what the engine draws for the same moments. */
  ...Object.fromEntries([0, 1].map((n) => [`pickedFile${n + 1}`, async (t) => {
    const F = await figure(t), p = F.make(''), at = [], bad = [], d = {}; model.mainTrack(p).clips.length = 0; let s = 0; for (const id of half(IDS, n)) { const c = model.mainTrack(F.make(id)).clips[0]; put(p, F.a, { fit: 'cover', in: 0.4, span: 1.2, matte: c.matte, worn: c.worn, effect: id, effectAmount: 0.7 }); at.push([id, s + 0.9]); s += 1.2; }
    await load(t, p); await sleep(800); const f = await exportTo(t, null, { height: 720, fps: 10, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, `picked${n}.mp4`), pics = await shots(t, p, at.map(([, x]) => (Math.round(x * 10) + 0.02) / 10), 360, 640);
    at.forEach(([id, x], i) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${Math.round(x * 10)}),scale=360:640:flags=area,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); let e = 0; for (let y = 0; y < 160; y++) for (let q = 0; q < 90; q++) for (let c = 0; c < 3; c++) { let v = 0, o = 0; for (let j = 0; j < 4; j++) for (let r = 0; r < 4; r++) { v += pics[i][((y * 4 + j) * 360 + q * 4 + r) * 4 + c]; o += b[((y * 4 + j) * 360 + q * 4 + r) * 3 + c]; } e += Math.abs(v - o) / 16; } d[id] = e / (90 * 160 * 3); if (d[id] > 8) bad.push(`${id} ${d[id].toFixed(1)}`); });
    low(t, 'file against preview', d, bad); await clean(t);
  }])),
  /** With a finger, as a person does it, on the built app too: Body effects, Tracking, tap. The person and the faces are found by the app. */
  async pickedByFinger(t) {
    if (!t.d.touch) skip('phones'); const took = {}, change = {}, dull = [], none = [];
    for (const [file, names] of [['figure.mp4', ['Cartoon Body', 'Green Screen Body', 'Heatmap Body', 'Bounding Box']], ['track-two.mp4', ['Blur Faces', 'Big Head']]]) {
      const [a] = await imp(t, file), p = project([a], 720, 1280), c = put(p, a, { fit: 'cover', span: Math.min(2.8, a.duration) }); await load(t, p); await sleep(500); const at = [1.2, 2], plain = await shots(t, p, at); await load(t, p); await t.ev((id) => epic.set({ sel: [id], sheet: null }), c.id); await sleep(500);
      await tool(t, 'Body effects'); await sleep(500); 
      for (const name of names) {
        const t0 = Date.now(), id = catalog.EFFECTS.find((e) => e.name === name).id, TILE = (n) => [...document.querySelectorAll('.fx-grid .fx-tile')].findIndex((x) => x.textContent.trim().startsWith(n)); let found = (await t.ev(TILE, name)) >= 0;
        for (let q = 0; q < 14 && !found; q++) { await t.ev((q) => [...[...document.querySelectorAll('.sheet button')].find((x) => x.textContent.trim() === 'Trending').parentElement.children][q]?.click(), q); await sleep(350); found = (await t.ev(TILE, name)) >= 0; }
        if (found) await t.ev((n) => { const b = [...document.querySelectorAll('.fx-grid .fx-tile')].find((x) => x.textContent.trim().startsWith(n)); b.scrollIntoView({ block: 'center' }); b.click(); }, name);
        if (!found) { none.push(name); continue; }
        let on = null; for (let i = 0; i < 480 && !on; i++) { await sleep(250); on = await t.ev((id) => { const c = epic.get().project.tracks[0].clips[0]; return c.effect === id && !document.querySelector('.wk') ? c : null; }, id); } took[name] = (Date.now() - t0) / 1000; if (!on) { none.push(`${name}: ${(await t.ev(() => T.toasts())).join(' ')}`); continue; }
        await sleep(400); const now = await t.ev(async (at, w, h) => { epic.player.pause(); const out = []; for (const x of at) { const d = await T.pixels(x, w, h); let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); out.push(btoa(s)); } return out; }, at, W, H); change[name] = Math.max(...now.map((x, i) => diff(Buffer.from(x, 'base64'), plain[i]))); if (change[name] < 0.4) dull.push(name);
      }
      await t.ev(() => epic.set({ sheet: null })); await sleep(300);
    }
    t.measure('seconds from the tap to the effect', took); t.check('each is found and laid on', !none.length, none); low(t, 'of the picture changed, steps of 255', change, dull); await clean(t);
  },
};
