// Text that moves in pieces: every move, every script, stand-in fonts, own fonts, and the export against the preview.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { load as put_, model, project, text } from '../build.mjs';
import { exportTo, sleep } from '../lib.mjs';
import { PIECE_IN, PIECE_LOOP } from '../../../src/core/pieces.ts';
const load = async (t, p) => { await t.ev(() => epic.player.resize(120, 120)); await put_(t, p); };
const blank = (w = 540, h = 960) => { const p = project([], w, h); p.bg.color = '#204060'; return p; };
const FONTS = path.join(import.meta.dirname, '..', '..', '..', 'node_modules', '@fontsource');
const SAY = { Kannada: 'ಕ್ಷಮಿಸಿ ಸ್ತ್ರೀ', Hindi: 'प्रार्थना क्षत्रिय', Tamil: 'வணக்கம் ஸ்ரீ', Telugu: 'నమస్కారం స్త్రీ', Malayalam: 'നമസ്കാരം ക്ഷേത്രം', Bengali: 'ক্ষমা বাংলা', Gujarati: 'ગુજરાતી ક્ષમા', Punjabi: 'ਪੰਜਾਬੀ ਸ੍ਰੀ', Odia: 'ଓଡ଼ିଆ କ୍ଷମା', Sinhala: 'ශ්‍රී ලංකා', Arabic: 'السلام iPhone 15 (لا)', Urdu: 'خوش آمدید 25%', Hebrew: 'שלום (טוב) 12:30', Thai: 'สวัสดีครับ', Russian: 'Привет, мир', emoji: '👨‍👩‍👧‍👦🇮🇳 Wow' };
const moves = (key, list) => async (t) => {
  const p0 = blank(), c = text(p0, 'Moving words\nಮೈಸೂರು ದಸರಾ', { dur: 3 }), bad = []; await load(t, p0); await t.ev(async () => { /* the fonts may still be on their way */ for (let n = 0, was = null; n < 40; n++) { globalThis.__r = await T.pixels(1.5, 180, 320); if (was && T.diff(was, __r) === 0 && n > 5) break; was = __r; await new Promise((r) => setTimeout(r, 150)); } });
  for (const m of list) {
    const p = structuredClone(p0); Object.assign(model.findClip(p, c.id).clip, { [key]: m.id, animInDur: 1, animOutDur: 1 }); await load(t, p);
    const d = await t.ev(async (at, rest) => { const o = []; for (const x of at) o.push(T.diff(await T.pixels(x, 180, 320), __r)); return { most: Math.max(...o), rest: rest === null ? 0 : T.diff(await T.pixels(rest, 180, 320), __r) }; }, key === 'animIn' ? [0.15, 0.35, 0.6] : key === 'animOut' ? [2.4, 2.65, 2.85] : [0.3, 0.7, 1.1, 1.6], key === 'animLoop' ? null : 1.5);
    if (d.most < 0.02) bad.push(`${m.id}: nothing moves`); if (d.rest > 0.01) bad.push(`${m.id}: does not come to rest ${d.rest}`);
  }
  t.check(`all ${list.length} moves (${key}) move and settle`, !bad.length, bad); const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length, q.glErrors);
};
export default {
  waysIn: moves('animIn', PIECE_IN), waysOut: moves('animOut', PIECE_IN), loops: moves('animLoop', PIECE_LOOP),
  /** Cut into letters and put together again, every script must look as if it had not been cut. */
  async whole(t) {
    const all = blank(); Object.values(SAY).forEach((s, i) => text(all, s, { dur: 3, start: i * 3 })); await load(t, all); await sleep(2500);
    for (const [name, s] of Object.entries(SAY)) {
      const p = blank(), c = text(p, s, { dur: 3 }, { size: 60 }); await load(t, p); await t.ev(async () => { globalThis.__r = await T.pixels(1, 540, 960); });
      const got = []; for (const by of ['letter', 'word']) { const q = structuredClone(p); Object.assign(model.findClip(q, c.id).clip, { animLoop: 'p-ripple', pieces: { loop: { strength: 0, by } } }); await load(t, q); got.push(await t.ev(async () => +T.diff(await T.pixels(1, 540, 960), __r).toFixed(4))); }
      t.check(`${name} is the same in pieces`, Math.max(...got) < 0.05, got);
    }
  },
  /** A font for another script comes only when a text needs it. */
  async standIns(t) {
    const asked = () => t.ev(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /noto-sans-(arabic|thai).*woff2$/.test(n)).length);
    const p = blank(); text(p, 'Only Latin ಮತ್ತು ಕನ್ನಡ', { dur: 3 }); await load(t, p); await sleep(500); t.check('nothing is fetched for Latin and Kannada', (await asked()) === 0, await asked());
    const q = blank(), c = text(q, 'السلام', { dur: 3 }); await load(t, q); await t.ev((id) => epic.select(id), c.id); await sleep(1500);
    const n = await t.ev(() => document.fonts.check('40px "Noto Sans Arabic"', 'س') && [...document.fonts].some((f) => f.family.includes('Noto Sans Arabic'))); t.check('the Arabic font is here once it is needed', n, n);
  },
  async exportIsPreview(t) {
    const W = 360, H = 640, p = blank(W, H); let at = 0; const O = { height: 360, fps: 30, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false };
    for (const [id, s] of [['p-tumble', SAY.Kannada], ['p-reel', SAY.Hindi], ['p-swarm', SAY.Arabic], ['p-haze', SAY.Tamil]]) { text(p, s, { start: at, dur: 1.5, animIn: id, animInDur: 1 }, { size: 40 }); at += 1.5; }
    await load(t, p); await sleep(800); const f = await exportTo(t, null, O, 'letters.mp4'), off = [];
    for (const s of [0.4, 0.7, 1.9, 2.2, 3.4, 3.7, 4.9, 5.2]) {
      const n = Math.round(s * 30), pic = await t.ev(async (x, w, h) => { const d = await T.pixels(x, w, h), o = []; for (let y = 0; y < h / 4; y++) for (let x2 = 0; x2 < w / 4; x2++) { let v = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) v += d[((y * 4 + j) * w + x2 * 4 + i) * 4 + 1]; o.push(v / 16); } return o; }, n / 30 + 1e-4, W, H);
      const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', `select=eq(n\\,${n}),scale=${W / 4}:${H / 4}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
      let d = 0, on = 0; pic.forEach((v, i) => { const e = Math.abs(v - b[i * 3 + 1]); if (Math.max(v, b[i * 3 + 1]) > 80) { d += e; on++; } }); off.push(+(d / Math.max(1, on)).toFixed(1));
    }
    t.check('the file shows the letters where the preview does', Math.max(...off) < 14, off); t.measure('off', Math.max(...off));
  },
  async ownFonts(t) {
    const send = (name, bytes) => t.ev(async (n, b) => { const x = await epic.addExtra('font', new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], n)); return { id: x?.id, said: T.toasts() }; }, name, Buffer.from(bytes).toString('base64'));
    const p = blank(), c = text(p, 'Hello ಕನ್ನಡ', { dur: 3 }); await load(t, p); const good = fs.readFileSync(path.join(FONTS, 'lobster', 'x').replace(/lobster.x$/, 'pacifico/files/pacifico-latin-400-normal.woff2'));
    for (const [n, b, want] of [['page.ttf', '<html></html>', /not a font/], ['half.woff2', good.subarray(0, 4000), /missing/], ['many.ttc', 'ttcf0000', /several/], ['broken.ttf', Buffer.concat([Buffer.from([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), Buffer.alloc(300, 7)]), /damaged/]]) { const r = await send(n, b); t.check(`${n} is refused with a reason`, !r.id && want.test(JSON.stringify(r.said)), r); }
    const r = await send('Mine.woff2', good); t.check('a good one is taken', !!r.id, r);
    await t.ev((id, f) => { epic.select(id); epic.editClip?.(id, (q) => { q.text.font = `own-${f}`; }); }, c.id, r.id); await sleep(300);
    const s = await t.ev((id) => epic.get().project.tracks.flatMap((k) => k.clips).find((k) => k.id === id).text.font, c.id); t.check('the text uses it', s === `own-${r.id}`, s);
  },
};
