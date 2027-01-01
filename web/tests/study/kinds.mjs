// Scores the template of every video made by kinds.py: node kinds.mjs FOLDER REGEX OUT.json [--fast] [--sheet=DIR]
// The study runs in the app (--fast: in Node, without reading words). Its template is filled with the right photos and drawn by the app,
// then compared with the video at 60 times. Two numbers, fixed before any tuning, and their mean:
//   look    share of the points that differ by no more than 32 of 255 in every colour, among those where the video or ours shows
//           something else than the plain colour round the pictures. Plain bars cannot lift the score.
//   photos  one place for one photo: twice the photos that got a place that shows them and nothing else, over photos plus places.
//   words   (not with --fast) twice the words found, over words there plus words found.
// A video without an answer sheet for the paths (`pics` without `path`) is filled in the order of its places.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [dir, only, out] = process.argv.slice(2), fast = process.argv.includes('--fast'), sheet = process.argv.find((a) => a.startsWith('--sheet='))?.slice(8);
process.env.EPIC_MEDIA = path.resolve(dir);
const { open, start } = await import('../e2e/lib.mjs'), { load, project, template } = await import('../e2e/build.mjs');
const { templateFrom, applyTemplate, fillPlace } = template, W = 90, H = 160, all = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : {};
const names = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && new RegExp(only).test(f)).map((f) => f.slice(0, -5)).sort();
const env = await start({ url: process.env.EPIC_URL || 'http://127.0.0.1:5186/' });
const studyIn = async (t, n) => (fast ? (await import('./score.mjs')).studyFile(path.join(dir, `${n}.mp4`)) : t.ev(async (f) => epic.player.remote.call('studyFile', [await T.file(f), f, new URL('.', document.baseURI).href]), `${n}.mp4`));
const boxAt = (c, t) => { const u = t - c.start, k = (p, v) => { const a = c.kf[p]; if (!a?.length) return v; if (u <= a[0].t) return a[0].v; for (let i = 1; i < a.length; i++) if (u <= a[i].t) return a[i - 1].v + ((a[i].v - a[i - 1].v) * (u - a[i - 1].t)) / (a[i].t - a[i - 1].t || 1); return a.at(-1).v; }; return { x: 0.5 + k('x', c.x), y: 0.5 + k('y', c.y), s: k('scale', c.scale), rot: k('rotation', c.rotation), o: k('opacity', 1) }; };
/** Ours is drawn four times as large and made smaller by averaging, as ffmpeg does with the video. Drawn small at once it would have hard edges that nobody sees. */
const FINE = 4, smaller = (d) => { const o = Buffer.alloc(W * H * 4, 255); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) s += d[((y * FINE + v) * W * FINE + x * FINE + u) * 4 + c]; o[(y * W + x) * 4 + c] = Math.round(s / FINE / FINE); } return o; };
const wordsIn = (ts) => ts.flatMap((t) => String(t.text).toLowerCase().split(/\s+/).filter(Boolean));
try {
  for (const n of names) {
    const truth = JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`))), t = await open(env, { editor: false }), t0 = Date.now();
    const s = await studyIn(t, n), tpl = templateFrom(s, n, 'k'), took = (Date.now() - t0) / 1000, p = project([]); p.tracks = p.tracks.slice(0, 1);
    applyTemplate(p, tpl, []);
    const files = [...new Set(truth.pics.map((q) => q.file))], clips = p.tracks.flatMap((k, z) => k.clips.filter((c) => c.place).map((c) => ({ c, z }))), votes = new Map();
    // Which photo stands in which place: at 40 times and 9 by 16 points of the screen, the picture on top in the video and the place on top in ours, both only once they show by half.
    const aspect = p.width / p.height, sure = !!truth.pics[0].path, drawn = p.tracks.flatMap((k) => k.clips).filter((c) => c.kind === 'image' && !(c.mask?.invert && !c.crop.l && !c.crop.t));
    const holds = (b, rot, x, y) => { const a = (rot * Math.PI) / 180, dx = (x - b.x) * aspect, dy = y - b.y; return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= (b.w * aspect) / 2 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= b.h / 2; };
    if (sure) for (let i = 0; i < 40; i++) {
      const frame = Math.floor(((truth.dur * (i + 0.5)) / 40) * truth.fps), at = (frame + 0.5) / truth.fps, ours = drawn.filter((c) => at >= c.start + (c.animIn === 'fade' ? c.animInDur / 2 : 0) && at < c.start + c.dur).map((c) => { const b = boxAt(c, at), r = c.place?.aspect, a = r ?? (c.solid ? (1 - c.crop.l - c.crop.r) / (1 - c.crop.t - c.crop.b) : aspect), full = c.solid && !(c.crop.l || c.crop.t); return { c, o: b.o, rot: b.rot, w: full ? 9 : Math.max(1, a / aspect) * b.s, h: full ? 9 : Math.max(1, aspect / a) * b.s, x: b.x, y: b.y }; }).filter((o) => o.o > 0.5), theirs = truth.pics.flatMap((q) => { const k = q.path.find((r) => r[0] === frame); return k && k[6] > 0.5 ? [{ q, x: k[1], y: k[2], w: k[3], h: k[4], rot: k[5] }] : []; });
      for (let gy = 0; gy < 16; gy++) for (let gx = 0; gx < 9; gx++) {
        const x = (gx + 0.5) / 9, y = (gy + 0.5) / 16, m = ours.findLast((o) => holds(o, o.rot, x, y)); if (!m?.c.place) continue;
        const v = votes.get(m.c.place.n) ?? votes.set(m.c.place.n, new Map()).get(m.c.place.n), f = theirs.findLast((o) => holds(o, o.rot, x, y) && (!o.q.clip || (y * truth.h >= o.q.clip[1] && y * truth.h < o.q.clip[3])))?.q.file ?? ''; if (tpl.frame && !f) continue; v.set(f, (v.get(f) ?? 0) + 1);
      }
    }
    const places = template.placesOf(p), pick = new Map(), clean = new Map();
    for (const r of places) { const v = [...(votes.get(r.n) ?? [])].filter(([f]) => f).sort((a, b) => b[1] - a[1]); const f = sure ? v[0]?.[0] : files[r.n - 1]; if (f) { pick.set(r.n, f); clean.set(r.n, !sure || v[0][1] > 0.8 * v.reduce((q, x) => q + x[1], 0)); } }
    if (process.env.EPIC_VOTES) for (const [k, v] of votes) console.log(k, [...v].map(([f, x]) => f.slice(0, 14) + " " + x.toFixed(2)).join(", "));
    const good = files.filter((f) => [...pick].filter(([k, g]) => g === f && clean.get(k)).length >= 1).length, photos = (200 * good) / (files.length + places.length);
    const idx = (f) => truth.pics.findLastIndex((q) => q.file === f), as = await t.ev((x) => T.imp(...x), files.map((f) => truth.pics[idx(f)].photo ?? `${n}-p${idx(f)}.jpg`));
    for (const a of as) if (!p.assets.some((x) => x.id === a.id)) p.assets.push(a);
    for (const [k, f] of pick) fillPlace(p, k, as[files.indexOf(f)]);
    await load(t, p);
    const N = 60, times = Array.from({ length: N }, (_, i) => (truth.dur * (i + 0.5)) / N), fr = truth.fps, want = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(dir, `${n}.mp4`), '-vf', `scale=${W}:${H}:flags=area,format=rgba`, '-f', 'rawvideo', '-'], { maxBuffer: 4e9 }), back = truth.back;
    let look = 0, seen = 0; const rows = [];
    for (const at of times) {
      const k = Math.min(want.length / (W * H * 4) - 1, Math.floor(at * fr)), q = want.subarray(k * W * H * 4, (k + 1) * W * H * 4), o = smaller(Buffer.from(await t.ev((x, w, h) => T.pixels(x, w, h).then((d) => { let s = ''; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(s); }), (k + 0.1) / fr, W * FINE, H * FINE), 'base64'));
      let ok = 0, m = 0; for (let i = 0; i < W * H * 4; i += 4) { const plain = (d) => back && Math.abs(d[i] - back[0]) < 9 && Math.abs(d[i + 1] - back[1]) < 9 && Math.abs(d[i + 2] - back[2]) < 9; if (plain(q) && plain(o)) continue; m++; if (Math.abs(q[i] - o[i]) <= 32 && Math.abs(q[i + 1] - o[i + 1]) <= 32 && Math.abs(q[i + 2] - o[i + 2]) <= 32) ok++; }
      if (m > W * H * 0.002) { look += ok / m; seen++; } if (sheet) rows.push(Buffer.from(q), Buffer.from(o));
    }
    const r = { look: +((100 * look) / seen).toFixed(1), photos: +photos.toFixed(1), places: places.length, of: files.length, clips: clips.length, took: +took.toFixed(1) };
    if (!fast && truth.texts?.length) { const a = wordsIn(truth.texts), b = wordsIn(tpl.texts ?? []), left = [...b]; let hit = 0; for (const w of a) { const i = left.indexOf(w); if (i >= 0) { left.splice(i, 1); hit++; } } r.words = +((200 * hit) / (a.length + b.length || 1)).toFixed(1); }
    const parts = [r.look, r.photos, ...(r.words === undefined ? [] : [r.words])]; r.all = +(parts.reduce((x, y) => x + y, 0) / parts.length).toFixed(1); all[n] = r; fs.writeFileSync(out, JSON.stringify(all, null, 1));
    console.log(n.padEnd(22), JSON.stringify(r));
    if (process.env.EPIC_KEEP_STUDY) { fs.mkdirSync(process.env.EPIC_KEEP_STUDY, { recursive: true }); fs.writeFileSync(path.join(process.env.EPIC_KEEP_STUDY, `${n}.json`), JSON.stringify({ s, tpl })); }
    if (sheet) { fs.mkdirSync(sheet, { recursive: true }); const each = 3, cols = N / each, buf = Buffer.alloc(cols * W * 2 * H * 4); for (let c = 0; c < cols; c++) for (const e of [0, 1]) { const g = rows[c * each * 2 + e]; for (let y = 0; y < H; y++) g.copy(buf, ((e * H + y) * cols * W + c * W) * 4, y * W * 4, (y + 1) * W * 4); } execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${cols * W}x${2 * H}`, '-i', '-', path.join(sheet, `${n}.png`)], { input: buf, maxBuffer: 4e9 }); }
    if (t.errors.length) console.log(t.errors.slice(0, 3)); await t.close();
  }
} finally { await env.stop(); }
const v = names.map((n) => all[n]).filter(Boolean), mean = (k) => (v.filter((r) => r[k] !== undefined).reduce((a, r) => a + r[k], 0) / v.filter((r) => r[k] !== undefined).length).toFixed(1); console.log('MEAN look', mean('look'), 'photos', mean('photos'), ...(fast ? [] : ['words', mean('words')]), 'all', mean('all'));
