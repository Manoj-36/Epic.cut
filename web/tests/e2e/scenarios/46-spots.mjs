// Captions in random places: words find places of their own inside the picture and off faces, in letters that have them, and can be
// shuffled, dressed anew, moved by hand and put back into one place.
import fs from 'node:fs';
import path from 'node:path';
import { imp } from '../build.mjs';
import { skip, sleep } from '../lib.mjs';
const web = path.resolve(import.meta.dirname, '../../..'), NAME = { kn: 'ಕನ್ನಡ', ta: 'தமிழ்', te: 'తెలుగు', ml: 'മലയാളം', hi: 'हिन्दी', en: 'English' };
const caps = (t) => t.ev(async () => { const p = epic.get().project; return p.tracks.flatMap((x, k) => x.clips.map((c) => [c, k])).filter(([c]) => c.caption).sort(([a], [b]) => a.start - b.start).map(([c, k]) => { const [w, h, lines] = epic.sizeOf(c.text); return { id: c.id, k, start: c.start, end: c.start + c.dur, text: c.text.text, font: c.text.font, color: c.text.color, size: c.text.size, x: c.x, y: c.y, spot: c.spot, in: c.animIn, move: c.animInDur, n: c.words?.length ?? 0, w, h, lines }; }); });
const open = async (t, l, f = process.env.EPIC_FILE ?? `spots-${l}.mp4`) => {
  if (!fs.existsSync(path.join(web, 'tests/media', f))) skip(`needs tests/media/${f}`);
  await t.ev(() => { const p = epic.get().project; if (p.tracks.some((x) => x.clips.length)) epic.edit((q) => epic.ops.remove(q, q.tracks.flatMap((x) => x.clips.map((c) => c.id)))); });
  const [a] = await imp(t, f); await t.ev((x) => epic.addAssets([x]), a); if (process.env.EPIC_SIZE) await t.ev(([w, h]) => epic.edit((p) => { p.width = w; p.height = h; }), process.env.EPIC_SIZE.split('x').map(Number)); await t.ev(() => epic.set({ sel: [], panel: 'captions', sheet: 'captions' })); await t.page.waitForFunction(() => document.querySelector('.px-langs')?.dataset.known === 'true', { timeout: 15000 }); await sleep(900); await t.ui.press(new RegExp(NAME[l]), '[role=radio]'); await sleep(200);
};
const done = (t) => t.page.waitForFunction(() => !document.querySelector('.px-live') && !document.querySelector('.wk-box, .wk-chip') && epic.get().project.tracks.some((x) => x.clips.some((c) => c.caption)), { timeout: 300000, polling: 200 });
/** What must hold wherever the words went. */
const good = (t, l, cs) => {
  const out = cs.filter((c) => c.x + 0.5 - c.w / 2 < 0.03 || c.x + 0.5 + c.w / 2 > 0.97 || c.y + 0.5 - c.h / 2 < 0.04 || c.y + 0.5 + c.h / 2 > 0.9), pairs = cs.flatMap((a, i) => cs.slice(i + 1).filter((b) => b.start < a.end - 0.02).map((b) => [a, b])), over = pairs.filter(([a, b]) => Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) > 0.01 && Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2) > 0.012);
  t.check(`${l}: every word is inside the picture`, !out.length, out.slice(0, 3)); t.check(`${l}: none lies on another`, !over.length, over.slice(0, 2)); t.check(`${l}: each stays in one line`, cs.every((c) => c.lines === 1), cs.filter((c) => c.lines > 1).slice(0, 2));
  t.measure(`${l} shortest s`, Math.min(...cs.map((c) => c.end - c.start))); t.check(`${l}: two show together, on two tracks`, pairs.length >= 2 && pairs.every(([a, b]) => a.k !== b.k), pairs.length); t.check(`${l}: several fonts and colours`, new Set(cs.map((c) => c.font)).size >= 3 && new Set(cs.map((c) => c.color)).size >= 3, [...new Set(cs.map((c) => c.font))]);
  const spread = (k) => Math.max(...cs.map((c) => c[k])) - Math.min(...cs.map((c) => c[k])); t.check(`${l}: all over the picture`, spread('x') > 0.25 && spread('y') > 0.35, [spread('x'), spread('y')]);
  t.check(`${l}: words type on as they are spoken`, cs.every((c) => c.in === 'type' && c.move > 0.1 && c.move < c.end - c.start)); t.check(`${l}: every word keeps its time`, cs.every((c) => c.n === c.text.split(/\s+/).length), cs.find((c) => c.n !== c.text.split(/\s+/).length));
};
const shots = async (t, name, cs, many = Number(process.env.MANY ?? 8)) => { if (!process.env.SHOTS) return; const pick = cs.filter((c, i) => !cs[i + 1] || cs[i + 1].start >= c.end - 0.05).map((c) => c.end - 0.3), some = pick.filter((_, i) => i % Math.max(1, Math.ceil(pick.length / many)) === 0); for (const [i, at] of some.entries()) { const b = await t.ev(async (at) => { const b = await epic.player.remote.call('snapshot', [at, 640]), r = new FileReader(); return new Promise((ok) => { r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); }); }, at); fs.writeFileSync(`${process.env.SHOTS}-${name}-${i}.png`, Buffer.from(b, 'base64')); } };

const all = {
  async fromSpeech(t, only) {
    const few = only ?? process.env.EPIC_SPEAK?.split(',') ?? Object.keys(NAME);
    for (const l of few) {
      await open(t, l); await t.ui.press(/^random places$/i); await sleep(600); if (l === few[0]) { t.check('font styles and colours are there before anything is made', await t.ev(() => document.querySelectorAll('.px-spots button').length === 5 && /Colourful/.test(document.querySelector('.px-from').textContent))); if (process.env.SHOTS) { await t.ev(() => document.querySelector('.px-places').scrollIntoView({ block: 'start' })); await sleep(900); await t.page.screenshot({ path: `${process.env.SHOTS}-before.png` }); } }
      const t0 = Date.now(); await t.ui.press(/generate/i); await done(t); await sleep(300); t.measure(`${l} s`, (Date.now() - t0) / 1000); const cs = await caps(t); t.measure(`${l}`, `${cs.length} pieces, ${new Set(cs.map((c) => c.font)).size} fonts`); good(t, l, cs); await shots(t, l, cs); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}-${l}.json`, JSON.stringify(cs));
    }
    t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
  async changeAfter(t) {
    await open(t, 'kn'); await t.ui.press(/^one place$/i); await sleep(200); await t.ui.press(/generate/i); await done(t); await sleep(300); const plain = await caps(t), said = plain.map((c) => c.text).join(' '); t.check('one place: as always', plain.every((c) => !c.spot && Math.abs(c.y - 0.3) < 0.01), plain[0]);
    await t.ui.press(/^style$/i); await sleep(300); await t.ui.press(/^random places$/i); await t.page.waitForFunction(() => epic.get().project.tracks.some((x) => x.clips.some((c) => c.spot)), { timeout: 60000 }); await sleep(300); const a = await caps(t); good(t, 'after', a); t.check('no word is lost', a.map((c) => c.text).join(' ') === said, a.map((c) => c.text).join(' ')); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}-style.png` });
    await t.ui.press(/^shuffle places$/i); await t.page.waitForFunction((id) => !epic.get().project.tracks.some((x) => x.clips.some((c) => c.id === id)), { timeout: 60000 }, a[0].id); await sleep(300); const b = await caps(t); good(t, 'shuffled', b); t.check('shuffling moves them', b.some((c, i) => !a[i] || Math.hypot(c.x - a[i].x, c.y - a[i].y) > 0.1));
    // One that was moved by hand stays there when the letters change.
    await t.ev((id) => { epic.edit((p) => { const c = p.tracks.flatMap((x) => x.clips).find((c) => c.id === id); c.x = 0.123; c.y = -0.2; }); epic.settle?.(); }, b[1].id); await t.ui.press(/^handwritten fonts$/i); await t.page.waitForFunction(() => epic.get().project.tracks.flatMap((x) => x.clips).filter((c) => c.caption).every((c) => c.spot.set === 'hand'), { timeout: 60000 }); await sleep(200);
    const c = await caps(t); t.check('handwritten letters everywhere', c.every((q) => /Akaya|Marker|Brush|Rock/.test(q.font)), c.map((q) => q.font)); t.check('places stay, also one chosen by hand', c.every((q, i) => i === 1 ? q.x === 0.123 : q.x === b[i].x && q.y === b[i].y)); t.check('no word gets much wider', c.every((q, i) => q.w < b[i].w * 1.08), c.map((q, i) => q.w / b[i].w));
    await t.ui.press(/^lines/i); await sleep(300); await t.ev((id) => epic.select(id), c[2].id); await sleep(200); await t.ui.press(/^another place for this caption$/i); await t.page.waitForFunction(([id, x]) => epic.get().project.tracks.flatMap((q) => q.clips).find((q) => q.id === id).x !== x, { timeout: 30000 }, [c[2].id, c[2].x]); const d = await caps(t); t.check('only that one moves', d.every((q, i) => i === 2 ? q.x !== c[i].x : q.x === c[i].x));
    await t.ev(() => { epic.set({ sel: [] }); document.querySelector('.px-tabs, [role=tablist]')?.scrollIntoView(); }); await sleep(200); await t.ui.press(/^style$/i); await sleep(300); await t.ui.press(/^one place$/i); await sleep(400); const e = await caps(t); t.check('back in one place with every word', e.map((q) => q.text).join(' ') === said && e.every((q) => !q.spot && q.k === e[0].k && Math.abs(q.y - 0.3) < 0.01) && e.length === plain.length, [e.length, plain.length, e.map((q) => q.text).join(' ')]);
    t.check('each line at its time', e.every((q, i) => Math.abs(q.start - plain[i].start) < 0.05), e.map((q, i) => q.start - plain[i]?.start)); await t.ui.press(/^undo/i); await sleep(300); t.check('undo brings the places back', (await caps(t)).every((q) => q.spot)); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
  },
};
const STYLES = { stack: /^handwritten and bold style$/i, steps: /^scattered style$/i, cinema: /^cinema style$/i };
/** Ready styles: made from speech, one after the other, in one language. */
all.ready = async (t, only) => {
  const few = only ?? process.env.EPIC_SPEAK?.split(',') ?? ['kn', 'en'], some = process.env.STYLE?.split(',') ?? Object.keys(STYLES);
  for (const l of few) {
    await open(t, l); await t.ui.press(/^ready styles$/i); await sleep(500); await t.ui.press(STYLES[some[0]]); await sleep(300); if (process.env.SHOTS && l === few[0]) { await t.ev(() => document.querySelector('.px-places').scrollIntoView({ block: 'start' })); await sleep(1500); await t.page.screenshot({ path: `${process.env.SHOTS}-ready.png` }); }
    await t.ui.press(/generate/i); await done(t); await sleep(300); let said = '';
    for (const [i, id] of some.entries()) {
      if (i) { if (i === 1) { await t.ui.press(/^style$/i); await sleep(400); } await t.ui.press(STYLES[id]); await t.page.waitForFunction((q) => epic.get().project.tracks.flatMap((x) => x.clips).filter((c) => c.caption).every((c) => c.spot?.set === q), { timeout: 60000 }, id); await sleep(300); }
      const cs = await caps(t), at = cs.filter((c) => c.x + 0.5 - c.w / 2 < 0.02 || c.x + 0.5 + c.w / 2 > 0.98 || c.y + 0.5 - c.h / 2 < 0.02 || c.y + 0.5 + c.h / 2 > 0.95), words = cs.map((c) => c.text).join(' '), parts = new Set(cs.map((c) => c.spot.part)), pairs = cs.flatMap((a, k) => cs.slice(k + 1).filter((b) => b.start < a.end - 0.02).map((b) => [a, b]));
      t.measure(`${l} ${id}`, `${cs.length} pieces`); t.check(`${l} ${id}: inside the picture, each in one line`, !at.length && cs.every((c) => c.lines === 1), at.slice(0, 2)); said ||= words; t.check(`${l} ${id}: no word is lost`, words === said, words.slice(0, 120));
      if (id === 'stack') t.check(`${l}: thin lines and heavy words, stacked`, parts.has('thin') && parts.has('block') && pairs.length > 2 && pairs.every(([a, b]) => b.y > a.y), [...parts]);
      if (id === 'steps') t.check(`${l}: all in one colour, stepping across`, pairs.length > 4 && cs.filter((c) => /^#ffdc00$/.test(c.color)).length === cs.length && pairs.every(([a, b]) => b.x > a.x - 0.03), pairs.filter(([a, b]) => b.x <= a.x - 0.03).slice(0, 2).map((q) => q.map((c) => [c.text, c.x])));
      if (id === 'cinema') t.check(`${l}: small lines one at a time`, !pairs.length && parts.has('tiny') && cs.filter((c) => c.spot.part === 'tiny').every((c) => c.size < 60), [...parts]);
      await shots(t, `${l}-${id}`, cs); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}-${l}-${id}.json`, JSON.stringify(cs));
    }
  }
  t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
};
/** The panel itself, on a screen of this size; only for a look. */
all.panel = async (t) => {
  if (!process.env.SHOTS) skip('only for a look'); await open(t, 'kn'); await t.ui.press(/^ready styles$/i); await sleep(600); await t.ev(() => document.querySelector('.px-places').scrollIntoView({ block: 'start' })); for (const k of [0, 1, 2]) { await sleep(900); await t.page.screenshot({ path: `${process.env.SHOTS}-${t.device ?? 'x'}-${k}.png` }); }
  await t.ui.press(/^random places$/i); await sleep(1500); await t.page.screenshot({ path: `${process.env.SHOTS}-${t.device ?? 'x'}-3.png` });
};
/** People in front of the words: what lies on a person is hidden by them, what lies beside them stays. */
all.front = async (t) => {
  await open(t, 'kn', fs.existsSync(path.join(web, 'tests/media/ready-square.mp4')) ? 'ready-square.mp4' : undefined); await t.ui.press(/^ready styles$/i); await sleep(300); await t.ui.press(STYLES.stack); await t.ui.press(/generate/i); await done(t); await sleep(300); await t.ui.press(/^style$/i); await sleep(300);
  // One wide word across the whole picture, over a person in the middle.
  const at = await t.ev(() => { epic.edit((p) => { const cs = p.tracks.flatMap((x) => x.clips).filter((c) => c.caption); for (const c of cs) { c.animIn = c.animOut = ''; } const c = cs.find((q) => q.start < 9.6 && q.start + q.dur > 9.4) ?? cs[0]; c.start = 9; c.dur = 2; c.x = 0; c.y = 0.05; c.text.text = 'ಮೈಸೂರು'; delete c.words; c.text.font = 'Baloo Tamma 2'; c.text.weight = 800; c.text.size = 330; c.text.worn = 0; c.text.color = '#ff0000'; for (const q of cs) if (q !== c && q.start < 11.2 && q.start + q.dur > 8.8) q.off = true; }); return 10; });
  const look = () => t.ev(async (at) => { const b = await epic.player.remote.call('snapshot', [at, 480]), i = await createImageBitmap(b), c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, i.width, i.height).data, n = [0, 0, 0]; for (let k = 0, p = 0; k < d.length; k += 4, p++) if (d[k] > 170 && d[k + 1] < 70 && d[k + 2] < 70) n[Math.min(2, Math.floor(((p % i.width) / i.width) * 3))]++; return n; }, at);
  let a = await look(); for (let i = 0, was = [0, -1, 0]; i < 30 && (a[1] < 500 || a[1] !== was[1]); i++) { await sleep(700); was = a; a = await look(); } await t.ui.press(/people in front of the words/i, '[role=switch]'); await sleep(400); t.check('all captions stand behind now', await t.ev(() => epic.get().project.tracks.flatMap((x) => x.clips).filter((c) => c.caption).every((c) => c.behind)));
  let b = await look(); for (let i = 0; i < 40 && b[1] > a[1] * 0.75; i++) { await sleep(500); b = await look(); } t.measure('red left, middle, right', [a, b]); t.check('the person hides the middle of the word', b[1] < a[1] * 0.6, [a, b]); t.check('what is beside them stays', b[0] + b[2] > (a[0] + a[2]) * 0.22, [a, b]); await shots(t, 'front', [{ start: 9, end: 10.3 }]);
  await t.ui.press(/people in front of the words/i, '[role=switch]'); await sleep(300); const c = await look(); t.check('and off again', Math.abs(c[1] - a[1]) < a[1] * 0.05 + 5, [a, c]); t.check('no errors', !t.errors.length, t.errors.slice(0, 3));
};
for (const l of Object.keys(NAME)) all[`spots_${l}`] = async (t) => { if (!t.phone) skip('together in fromSpeech'); await all.fromSpeech(t, [l]); };
export default all;
