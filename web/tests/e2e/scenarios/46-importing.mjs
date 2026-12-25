// From tapping "Add files" to the clip on the timeline somebody always sees that something is happening, and never anything after it.
import path from 'node:path';
import { imp } from '../build.mjs';
import { MEDIA, skip, sleep } from '../lib.mjs';
const card = (t) => t.ev(() => { const c = document.querySelector('.wk'); if (!c) return null; const r = c.getBoundingClientRect(); return { text: c.innerText.replace(/\s+/g, ' '), in: r.left >= 0 && r.right <= innerWidth && r.top >= 0, w: r.width }; });
const until = async (t, f, ms = 15000) => { const t0 = Date.now(); while (!(await t.ev(f))) { if (Date.now() - t0 > ms) throw new Error('waited too long'); await sleep(40); } return Date.now() - t0; };
/** Opens the chooser as a finger would, without the real one: the answer is given by the test, when it wants. */
const tapAdd = async (t) => { await t.ev(() => { if (globalThis.__held) return; const was = HTMLInputElement.prototype.click; globalThis.__held = true; HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return was.call(this); globalThis.__field = this; const e = new MouseEvent('click', { bubbles: true, cancelable: true }); this.addEventListener('click', (x) => x.preventDefault(), { once: true }); this.dispatchEvent(e); }; }); let last = -1; for (let i = 0, same = 0; i < 60 && same < 3; i++) { const y = (await t.ui.box(/^add files$/i))?.top; same = y === last ? same + 1 : 0; last = y; await sleep(80); } await t.ui.press(/^add files$/i); };
const answer = (t, ...names) => t.ev(async (ns) => { const d = new DataTransfer(); for (const n of ns) d.items.add(new File([await (await fetch(`/__media/${n}`)).blob()], n, { type: 'video/mp4' })); __field.files = d.files; __field.dispatchEvent(new Event('change', { bubbles: true })); }, names);
const watch = (t) => t.ev(() => { globalThis.__see = []; const t0 = performance.now(), f = () => { const c = document.querySelector('.wk'), b = c?.querySelector('.wk-ring'), n = epic.get().project.tracks.flatMap((k) => k.clips).length; globalThis.__see.push({ t: performance.now() - t0, text: c?.textContent ?? '', w: b && /Importing/.test(c.textContent) ? 1 - parseFloat(b.style.strokeDashoffset) / parseFloat(b.getAttribute('stroke-dasharray')) : null, n }); if (globalThis.__see) requestAnimationFrame(f); }; f(); });
const media = async (t) => { await t.ev(() => epic.set({ sel: [], panel: 'media', sheet: 'media' })); await sleep(500); };

export default {
  /** The phone makes a file out of the video before the page hears of it: the card is there meanwhile, then a bar, then the clip. */
  async slowPhone(t) {
    await media(t); await tapAdd(t); await sleep(1500); t.check('nothing shows while the chooser is open', !(await card(t)), await card(t));
    await t.ev((touch) => (touch ? document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })) : dispatchEvent(new Event('focus'))), t.env.device === 'iphone'); const ms = await until(t, () => !!document.querySelector('.wk')); t.measure('ms until something shows once it closed', ms); t.check('soon', ms < 1200, ms);
    const a = await card(t); t.check('says so, inside the screen', /Preparing your clips/.test(a.text) && a.in, a); t.check('no made-up number', !/%/.test(a.text), a.text); await sleep(4300); t.check('explains when it takes long', /getting them ready/.test((await card(t)).text), await card(t)); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}-${t.env.device}-getting.png` });
    await watch(t); await answer(t, 'uhd.mp4', 'hd.mp4', 'track-face.mp4'); await until(t, () => epic.get().project.tracks.flatMap((k) => k.clips).length >= 3); await sleep(400); const s = await t.ev(() => { const s = globalThis.__see; globalThis.__see = null; return s; }).catch(() => []);
    const from = s.findIndex((x) => /Importing/.test(x.text)), to = s.findIndex((x) => x.n >= 3), mid = s.slice(from, to); t.measure('ms from the answer to the timeline', Math.round(s[to].t - s[from].t)); t.check('there all the way to the timeline', from >= 0 && mid.every((x) => x.text), mid.filter((x) => !x.text).length); t.check('counts the files', /Importing [123] of 3/.test(mid.map((x) => x.text).join())); const w = mid.map((x) => x.w).filter((x) => x !== null); t.check('the bar never goes back', w.length > 0 && w.every((x, i) => !i || x >= w[i - 1] - 1e-6), w.length); t.check('gone when they are there', !(await card(t)));
  },
  /** An iPhone inside an app: not one word to the page between the tap and the files. */
  async silentPhone(t) {
    if (t.env.device !== 'iphone') skip('iPhones only'); await media(t); await tapAdd(t); await sleep(2300); t.check('nothing shows while the small menu may be open', !(await card(t)), await card(t));
    await until(t, () => !!document.querySelector('.wk'), 3000); let a = await card(t); t.check('there before the chooser closes', /Waiting for your clips/.test(a.text) && a.in && !/%/.test(a.text), a); await sleep(5200); a = await card(t); t.check('then says they are made ready', /Preparing your clips/.test(a?.text), a);
    await watch(t); await answer(t, 'hd.mp4', 'track-face.mp4'); await until(t, () => epic.get().project.tracks.flatMap((k) => k.clips).length >= 2); await sleep(400); const s = await t.ev(() => { const s = globalThis.__see; globalThis.__see = null; return s; }), to = s.findIndex((x) => x.n >= 2); t.check('there all the way, with the count', s.slice(0, to).every((x) => x.text) && s.slice(0, to).some((x) => /Importing/.test(x.text) && /%/.test(x.text)), s.slice(0, to).filter((x) => !x.text).length); t.check('gone when they are there', !(await card(t)));
    await media(t); await tapAdd(t); await sleep(3400); t.check('there again', !!(await card(t))); await t.ev(() => __field.dispatchEvent(new Event('cancel', { bubbles: true }))); await sleep(150); t.check('gone after closing the chooser', !(await card(t))); await sleep(5000); t.check('and stays away', !(await card(t)));
  },
  /** Closing the chooser, a file nobody can read, and what the app makes by itself. */
  async noStrayCard(t) {
    await media(t); await tapAdd(t); await t.ev(() => { dispatchEvent(new Event('focus')); }); await until(t, () => !!document.querySelector('.wk')); await t.ev(() => __field.dispatchEvent(new Event('cancel', { bubbles: true }))); await sleep(150); t.check('gone after closing the chooser', !(await card(t)));
    await tapAdd(t); await t.ev(() => { const d = new DataTransfer(); d.items.add(new File(['no video'], 'broken.mp4', { type: 'video/mp4' })); __field.files = d.files; __field.dispatchEvent(new Event('change', { bubbles: true })); }); await until(t, () => epic.get().toasts.length > 0); await sleep(300); t.check('gone after a file that cannot be read, which is said', !(await card(t)), await t.ev(() => T.toasts()));
    await tapAdd(t); await sleep(700); await t.ev(() => { __field.dispatchEvent(new Event('cancel', { bubbles: true })); }); await sleep(900); t.check('nothing comes late', !(await card(t)));
    await imp(t, 'tiny.mp4'); await sleep(200); t.check('and nothing stays after an import', !(await card(t)) && !(await t.ev(() => epic.get().importing.length)));
  },
  /** A real file from the disk through the real field: what is seen between the choice and the clip. */
  async fromDisk(t) {
    await media(t); await watch(t); const h = await t.page.$('.px-first input[type=file]'); await h.uploadFile(path.join(MEDIA, 'long.mp4')); await until(t, () => epic.get().project.tracks.flatMap((k) => k.clips).length > 0); await sleep(400); const s = await t.ev(() => { const s = globalThis.__see; globalThis.__see = null; return s; }).catch((e) => { console.log(e.message); return []; }); const a = s.findIndex((x) => x.text), b = s.findIndex((x) => x.n); const pick = s[0].t; if (a < 0) { t.check('in before a card was due', b >= 0 && s[b].t - pick < 1500, [a, b, s.length]); return; } t.measure('ms from the card to the clip', Math.round(s[b].t - s[a].t)); t.check('the card came first', a < b, [a, b]);
  },
};
