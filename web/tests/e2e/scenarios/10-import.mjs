import { imp, load, project, put } from '../build.mjs';
const good = [
  ['hd.mp4', 'video'], ['code.mp4', 'video'], ['rot.mp4', 'video'], ['mute.mp4', 'video'], ['clip.mov', 'video'], ['clip.mkv', 'video'], ['vp9.webm', 'video'], ['fps1.mp4', 'video'], ['fps120.mp4', 'video'], ['vfr.mp4', 'video'],
  ['odd.mp4', 'video'], ['tiny.mp4', 'video'], ['one.mp4', 'video'], ['offset.mp4', 'video'], ['surround.mp4', 'video'], ['longgop.mp4', 'video'],
  ['pic.jpg', 'image'], ['alpha.png', 'image'], ['pic.webp', 'image'], ['anim.gif', 'image'], ['big.jpg', 'image'], ['tone.mp3', 'audio'], ['tone.m4a', 'audio'], ['beat.wav', 'audio'],
];
const broken = ['cut.mp4', 'noise.mp4', 'empty.mp4', 'renamed.mp4', 'bad.jpg'];
const timed = (t, n, ms = 12000) => t.ev(async (f, lim) => { const t0 = performance.now(); const r = await Promise.race([T.imp(f).catch(() => []), new Promise((ok) => setTimeout(() => ok('hang'), lim))]); return { r, ms: Math.round(performance.now() - t0), toasts: T.toasts(), rows: epic.get().importing.length }; }, n, ms);
export default {
  async everyKind(t) {
    const slow = {};
    for (const [n, kind] of good) {
      const { r, ms, toasts } = await timed(t, n);
      slow[n] = ms;
      if (!t.check(`${n} imports as ${kind}`, r !== 'hang' && r[0]?.kind === kind, r === 'hang' ? 'never finished' : r[0] ?? toasts.at(-1))) continue;
      if (kind === 'audio') continue;
      const p = project(r); put(p, r[0]); await load(t, p);
      const s = await t.ev((at) => T.look(at, 160, 90), kind === 'image' ? 1 : r[0].duration / 2);
      t.check(`${n} draws`, s.sd > 4, s);
    }
    t.measure('importMs', slow);
  },
  async hevcOrClearWords(t) {
    const { r, toasts } = await timed(t, 'hevc.mp4');
    if (r[0]) return;
    t.check('says which format is the problem', /HEVC|H\.265/i.test(toasts.at(-1) ?? ''), toasts);
  },
  async brokenFiles(t) {
    for (const n of broken) {
      const { r, ms, toasts, rows } = await timed(t, n);
      t.check(`${n} is refused, not left hanging`, r !== 'hang' && r.length === 0, r === 'hang' ? 'never finished' : r);
      const last = toasts.at(-1) ?? '';
      t.check(`${n} gets a message a person can read, with the file name`, last.includes(n), last);
      t.check(`${n} leaves no import row behind`, rows === 0); t.measure(n, ms);
    }
  },
  /** Files dragged from some Android file managers arrive with no type. */
  async noType(t) {
    for (const n of ['pic.jpg', 'pic.webp', 'code.mp4', 'tone.mp3']) {
      const r = await t.ev(async (f) => { const x = await T.file(f); const a = await epic.importFiles([new File([x], f)]); return { a, toast: T.toasts().at(-1) }; }, n);
      t.check(`${n} without a type still imports`, r.a.length === 1, r.toast);
    }
  },
  /** Picture data is damaged half way: the rest should still play and nothing should freeze. */
  async damagedMiddle(t) {
    const { r, toasts } = await timed(t, 'damaged.mp4');
    if (!t.check('imports', r !== 'hang' && r.length, toasts.at(-1))) return;
    const p = project(r); put(p, r[0]); await load(t, p);
    await t.ev(() => T.look(0.2, 160, 90)); // the first picture also pays for the shaders
    const waits = [];
    for (const at of [1, 4.9, 5.2, 6.5, 9]) { const q = await t.ev(async (x) => { const t0 = performance.now(); const s = await Promise.race([T.look(x, 160, 90), new Promise((ok) => setTimeout(() => ok(null), 20000))]); return { ms: Math.round(performance.now() - t0), sd: s?.sd ?? null }; }, at); waits.push([at, q.ms, q.sd && Math.round(q.sd)]); if (q.ms >= 20000) break; }
    t.measure('at,ms,spread', waits);
    t.check('no frame takes over 3 s', waits.every((w) => w[1] < 3000), waits);
    t.check('the good part after the damage shows', waits.at(-1)[0] === 9 && waits.at(-1)[2] > 4, waits.at(-1));
  },
  /** Many big photos on the timeline: how much uncompressed picture does the engine hold? */
  async manyPhotos(t) {
    const as = await t.ev(async () => { const f = await T.file('big.jpg'); return epic.importFiles(Array.from({ length: 12 }, (_, i) => new File([f], `p${i}.jpg`, { type: f.type }))); });
    const p = project(as); for (const a of as) put(p, a, { dur: 1 }); await load(t, p); await t.ev(async () => { for (let i = 0; i < 12; i++) await T.look(i + 0.5, 160, 90); });
    const q = await t.probe(); t.measure('photos', as.length); t.measure('heldMB', q.heldMB); t.check('12 photos stay under 200 MB uncompressed', as.length === 12 && q.heldMB < 200, `${q.heldMB} MB`);
  },
};
void imp;
