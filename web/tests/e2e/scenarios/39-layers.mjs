// What stands in front of what: several 3D texts with people before some of them, moving a layer above or below the others, and the exported file.
// The figure is drawn (tests/track/figure.mjs), so its true outline is known and nothing has to be found.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import * as space from '../../../src/core/space.ts';
import { OUT, exportTo, sleep } from '../lib.mjs';
import { add, imp, load, model, ops, project, put } from '../build.mjs';
import { inside, outline, pose } from '../../track/figure.mjs';
const W = 180, H = 320, PW = 720, PH = 1280, AT = 1;
/** The figure before gravel with its true outline, and a camera that stands still. */
const scene = { v: 1, w: PW, h: PH, from: 0, to: 3, shots: [{ kind: 'still', lens: 0.8, w: PW, h: PH, t: Array.from({ length: 31 }, (_, i) => i / 10), cam: Array.from({ length: 31 }, () => [0, 0, 0, 1, 0, 0, 0]).flat(), whole: [[0, 3]], left: 0, sure: new Array(31).fill(1), points: [], up: [0, -1, 0] }] };
const figure = async (t) => {
  const [a] = await imp(t, 'figure.mp4'), b = (await outline(3)).toString('base64');
  const [x, s] = await t.ev(async (m, s) => [await epic.addExtra('matte', new File([Uint8Array.from(atob(m), (c) => c.charCodeAt(0))], 'true')), await epic.addExtra('scene', new File([s], 'still'))], b, JSON.stringify(scene));
  return { a, make: () => { const p = project([a], PW, PH); p.files = [x, s]; put(p, a, { id: 'foot', fit: 'cover', span: 2.8, matte: x.id, scene: s.id }); return p; } /* the same clip each time, as when somebody goes on editing: its video stays open */, x, s };
};
const lean = (deg) => { const a = (deg * Math.PI) / 360; return [Math.sin(a), 0, 0, Math.cos(a)]; };
/** Places for texts: facing the viewer behind the figure, lying on the ground to its right, and small above. */
const SEATS = [{ at: [0, -0.05, 1.6], turn: [0, 0, 0, 1], size: 1 }, { at: [0.12, 0.62, 1.5], turn: lean(-55), size: 0.9 }, { at: [0, -0.8, 1.7], turn: lean(20), size: 0.8 }];
const clean = (t) => { const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no errors', !own.length, own.slice(0, 3)); };
const text = (F, p, n, behind) => add(p, 'text', { start: 0, dur: 2.8, space: { scene: F.s.id, shot: 0, t: AT, stand: 'free', ...SEATS[n], ...(behind ? { behind: true } : {}) }, text: { ...model.DEFAULT_TEXT, text: ['MOUNTAIN', 'On the ground', 'Above'][n], color: ['#ffffff', '#ffe000', '#00e0ff'][n] } });
/** The picture once it no longer changes. Says where it was when a phone gives no answer. */
const pixels = async (t, p, at = AT, what = '') => {
  await load(t, p); const r = await Promise.race([t.ev(async (s, w, h) => { let was = ''; for (let k = 0; k < 40; k++) { const d = await T.pixels(s, w, h); let x = ''; for (let i = 0; i < d.length; i += 8192) x += String.fromCharCode(...d.subarray(i, i + 8192)); x = btoa(x); if (x === was) break; was = x; await new Promise((r) => setTimeout(r, 120)); } return was; }, at, W, H), sleep(100000)]);
  if (!r) throw new Error(`no picture for ${what}`); return Buffer.from(r, 'base64');
};
const changed = (a, b, by = 30) => { const out = []; for (let i = 0; i < W * H; i++) if (Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2]) > by) out.push(i); return out; };
/** How many of these places lie away from the line of a text on its sheet. */
const astray = (p, c, l) => { const m = space.undoM(space.sheetOf(p, scene, c.space, model.mainTrack(p).clips[0], AT)); return l.filter((i) => { const q = space.mapM(m, ((i % W) + 0.5) / W, (Math.floor(i / W) + 0.5) / H); return Math.abs(q[1] - 0.5) > 0.09 || Math.abs(q[0] - 0.5) > 0.6; }).length; };
const film = async (t, p, name, at) => { const r = await exportTo(t, p, { height: 1280, fps: 30, format: 'mp4', codec: 'avc', quality: 0.9 }, name); return at.map((s) => execFileSync('ffmpeg', ['-v', 'error', '-ss', String(s), '-i', r.file, '-frames:v', '1', '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 })); };
const far = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i + 1] - b[i + 1]); return +(d / (a.length / 4)).toFixed(1); };

export default {
  /** A further text changes the picture only where it stands, whoever walks in front of the others. */
  async repeat(t) {
    const F = await figure(t), bad = [], few = []; let n = 0;
    for (const over of ['none', 'below', 'above']) for (const how of [[1, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 1]]) {
      const build = (k) => { const p = F.make(), cut = () => put(p, F.a, { id: 'over', fit: 'cover', span: 2.8, cutout: true, matte: F.x.id, scale: 0.5, x: -0.2, y: -0.25 }, 'overlay', 0); if (over === 'below') cut(); const cs = how.slice(0, k).map((b, i) => text(F, p, i, b)); if (over === 'above') { const c = cut(); for (let i = 0; i < 9 && ops.restack(p, c.id, 'up'); i++); } ops.normalize(p); return { p, cs }; };
      let was = await pixels(t, build(1).p, AT, `${over} ${how} 1`); for (let k = 2; k <= how.length; k++) { const { p, cs } = build(k), now = await pixels(t, p, AT, `${over} ${how} ${k}`), l = changed(was, now), away = astray(p, cs[k - 1], l); n++; if (away > 12) bad.push(`${over} ${how.slice(0, k)}: ${away} of ${l.length}`); if (l.length < 30) few.push(`${over} ${how.slice(0, k)}: ${l.length}`); was = now; }
    }
    t.check(`a further text brings nothing but itself: ${n} ways`, !bad.length, bad); t.check('and it is seen', !few.length, few);
    const q = F.make(); text(F, q, 0, true);
    if (!t.phone) {
      const p = F.make(), at = [0.5, 1, 2]; text(F, p, 0, true); const c = text(F, p, 1, false), one = await film(t, q, 'layers-one.mp4', at), two = await film(t, p, 'layers-two.mp4', at), away = at.map((_, i) => astray(p, c, changed(one[i], two[i], 90)));
      t.measure('exported: places changed away from the second text', away); t.check('the exported file has no second person', Math.max(...away) <= 12, away);
    }
    // the person is really in front of the first and behind nothing
    const bare = await pixels(t, F.make()), q1 = pose(AT), body = []; for (let i = 0; i < W * H; i++) if (inside(q1, ((i % W) + 0.5) * 4, (Math.floor(i / W) + 0.5) * 4) < -12) body.push(i); const s1 = await pixels(t, q), over = new Set(changed(bare, s1)); t.check('the person stays in front of the text', body.filter((i) => over.has(i)).length <= body.length * 0.01, body.filter((i) => over.has(i)).length);
    clean(t);
  },
  /** The Layer button: a normal text goes behind the cut-out person and back, by the buttons, by the grip and on the timeline; seen in the picture and in the file. */
  async order(t) {
    const F = await figure(t), p = F.make(), phone = t.d.w <= 860; delete model.mainTrack(p).clips[0].matte; delete model.mainTrack(p).clips[0].scene;
    const over = put(p, F.a, { fit: 'cover', span: 2.8, cutout: true, matte: F.x.id, scale: 1 }, 'overlay', 0), word = add(p, 'text', { start: 0, dur: 2.8, y: -0.05, text: { ...model.DEFAULT_TEXT, text: 'MOUNTAIN', color: '#ffe000' }, scale: 1.4 }), star = add(p, 'sticker', { start: 0, dur: 2.8, sticker: 'shape:heart:#ff0050', scale: 0.4, x: 0.3, y: 0.35 });
    ops.normalize(p); await load(t, p); await t.ev((s) => { epic.player.seek(s); }, AT); const q1 = pose(AT), body = []; for (let i = 0; i < W * H; i++) if (inside(q1, ((i % W) + 0.5) * 4, (Math.floor(i / W) + 0.5) * 4) < -12) body.push(i);
    const now = () => t.ev(() => epic.get().project), pic = async () => t.ev(async (s, w, h) => { await T.flush(); await T.pixels(s, w, h); await new Promise((r) => setTimeout(r, 80)); return Array.from(await T.pixels(s, w, h)); }, AT, W, H), yellow = (a) => body.filter((i) => a[i * 4] > 200 && a[i * 4 + 1] > 170 && a[i * 4 + 2] < 90).length, names = (q) => ops.layersWith(q, model.findClip(q, word.id).clip).map((l) => (l.clip.id === word.id ? 'text' : l.clip.id === over.id ? 'person' : l.clip.id === star.id ? 'heart' : 'video')).join(' ');
    const first = yellow(await pic()); t.check('the text is in front at first', first > 40 && names(await now()) === 'heart text person video', [first, names(await now())]);
    await t.ev((id) => epic.set({ sel: [id] }), word.id); await sleep(400); if (phone) { t.check('Layer shows without scrolling', await t.ev(() => { const b = [...document.querySelectorAll('.dock-row button')].find((x) => x.innerText.trim() === 'Layers'), r = b?.getBoundingClientRect(); return !!r && r.right <= innerWidth; })); await t.ui.press(/^Layers$/); } else await t.ui.press(/^Layers$/, 'tab'); await sleep(500);
    if (process.env.EPIC_SHOT) await t.page.screenshot({ path: path.join(OUT, `layer-${t.d.w}-1.png`) }); t.check('four rows, the video last', await t.ev(() => { const r = [...document.querySelectorAll('.ly-row')]; return r.length === 4 && r[3].textContent.includes('Main video') && !r[3].querySelector('.ly-grip') && r[1].classList.contains('on'); }));
    await t.ui.press(/^Down$/); await sleep(400); t.check('Down puts it behind the person', names(await now()) === 'heart person text video', names(await now())); const behind = yellow(await pic()); t.check('the person covers it in the picture', behind === 0, behind); if (process.env.EPIC_SHOT) await t.page.screenshot({ path: path.join(OUT, `layer-${t.d.w}-2.png`) });
    if (!t.phone) { const [f] = await film(t, null, `layer-${t.d.w}.mp4`, [AT]); t.check('and in the exported file', body.filter((i) => f[i * 4] > 200 && f[i * 4 + 1] > 170 && f[i * 4 + 2] < 90).length === 0); t.measure('export against preview, steps of 255', far(await pic(), f)); }
    await t.ui.press(/^To front$/); await sleep(300); t.check('to the front of all', names(await now()) === 'text heart person video', names(await now())); await t.ui.press(/^To back$/); await sleep(300); t.check('to the back, over the video', names(await now()) === 'heart person text video', names(await now()));
    const grip = await t.ev(() => { const r = [...document.querySelectorAll('.ly-row')][2].querySelector('.ly-grip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await t.ui.drag(grip.x, grip.y, grip.x, grip.y - 52); await sleep(500); t.check('its grip drags it one up', names(await now()) === 'heart text person video', names(await now()));
    await t.ev(() => epic.set({ sheet: null })); for (let i = 0; i < 4; i++) await t.ui.press(/^undo/i); await sleep(300); t.check('undo brings the order back', names(await now()) === 'heart text person video', names(await now()));
    if (phone) { await t.ui.press(/^Layers$/); await sleep(400); const small = await t.ev(() => [...document.querySelectorAll('.ly button, .ly-grip')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.right > innerWidth + 0.5 || r.left < -0.5; }).length); t.check('large enough for a finger, nothing past the edge', !small, small); }
    await t.ev(() => epic.set({ sheet: null })); clean(t);
  },
  /** A layer dragged on the timeline above or below one of another kind stays there. */
  async drag(t) {
    const F = await figure(t), p = F.make(), over = put(p, F.a, { fit: 'cover', span: 2.8, cutout: true, matte: F.x.id }, 'overlay', 0), word = add(p, 'text', { start: 0, dur: 2.8, text: { ...model.DEFAULT_TEXT, text: 'MOUNTAIN' } }); ops.normalize(p); await load(t, p); await t.ev((id) => { epic.player.seek(0.8); epic.set({ sel: [id] }); }, over.id); await sleep(900);
    const order = () => t.ev((a, b) => { const l = epic.get().project.tracks, i = (id) => l.findIndex((k) => k.clips.some((c) => c.id === id)); return i(a) > i(b) ? 'person over text' : 'text over person'; }, over.id, word.id), where = async (id) => { const [r, h] = await t.ev((i) => { const b = document.querySelector('.tl').getBoundingClientRect(); return [epic.timeline.rect(i), { x: b.x, y: b.y }]; }, id); return { x: h.x + Math.max(20, r.x + Math.min(90, r.w / 2)), y: h.y + r.y + r.h / 2, h: r.h }; };
    /** On a slow phone the rows are still gliding to their places after a drag. */
    const calm = async () => { let was = ''; for (let i = 0; i < 20; i++) { const now = JSON.stringify([await where(over.id), await where(word.id)]); if (now === was) return JSON.parse(now); was = now; await sleep(250); } return JSON.parse(was); };
    const [a, b] = await calm();
    t.check('at first the text is over the person', (await order()) === 'text over person'); await t.ui.drag(a.x, a.y, a.x, b.y - b.h * 0.6, { hold: t.d.touch ? 700 : 0, steps: 20 }); await sleep(600); t.check('dragged above the text it stays there', (await order()) === 'person over text');
    const [c, d] = await calm(), aim = d.y + d.h * 0.32; await t.ev(() => { globalThis.__way = []; for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(n, (e) => __way.push([n.slice(7), Math.round(e.clientX), Math.round(e.clientY), Math.round(performance.now())]), true); });
    await t.ui.drag(c.x, c.y, c.x, aim, { hold: t.d.touch ? 700 : 0, steps: 20 }); await sleep(600); const way = await t.ev(() => [__way.length, ...__way.slice(0, 3), ...__way.slice(-3)]); t.check('and back below it', (await order()) === 'text over person', { from: c, text: d, aim, way, now: [await where(over.id), await where(word.id)] }); clean(t);
  },
};
