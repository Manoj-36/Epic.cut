// The screens say what to do, not how it works; names and licences are in one place, out of the way.
import fs from 'node:fs';
import { sleep } from '../lib.mjs';
import { imp, load, project, put } from '../build.mjs';
const HOW = /\b(models?|webgpu|webgl|graphics chip|processor|precision|\d+ ?px|segment anything|edgetam|mediapipe|yunet|vittrack|whisper|omnilingual|openai|google|onnx|tesseract)\b/i;
/** Everything that can be read or heard on the screen now. */
const all = (t) => t.ev(() => [...document.querySelectorAll('body, body *')].flatMap((e) => [...[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data), e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('placeholder')]).filter((x) => x?.trim()));
const shot = async (t, name) => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await t.page.screenshot({ path: `${process.env.SHOTS}/${name}-${t.env.device}.png` }); } };
export default {
  async about(t) {
    await t.ev(() => epic.set({ view: 'home' })); await sleep(500); t.check('Home names nothing technical', !(await all(t)).some((x) => HOW.test(x)));
    await t.ui.press(/^More$/); await sleep(200); await t.ui.press(/^About and licences$/); await sleep(400); const said = (await all(t)).join('\n'); t.check('lists models, libraries and fonts with their licences', ['EdgeTAM', 'YuNet', 'VitTrack', 'Whisper', 'AI4Bharat', 'Mediabunny', 'ONNX Runtime', 'Apache 2.0', 'MIT', 'MPL 2.0', 'CC BY 4.0', 'Open Font License'].every((x) => said.includes(x)));
    const r = await t.ev(() => { const e = document.querySelector('.about'), b = e.getBoundingClientRect(), i = e.querySelector('.fx-over-in'); return { in: b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth + 1, wide: i.scrollWidth - i.clientWidth, more: i.scrollHeight > i.clientHeight }; }); t.check('fits the screen and scrolls', r.in && r.wide <= 1 && r.more, r); await shot(t, 'about');
    await t.ui.press(/^Show the full licence texts$/); await sleep(700); const full = await t.ev(() => document.querySelector('.about pre')?.textContent ?? ''); t.check('the full texts open', full.length > 50000 && /Apache License/.test(full) && /SIL OPEN FONT LICENSE/i.test(full) && /Mozilla Public License/.test(full) && /Shiqi Yu/.test(full), full.slice(0, 80));
    await t.page.keyboard.press('Escape'); await sleep(200); t.check('Escape closes it', await t.ev(() => !document.querySelector('.about')));
  },
  async tools(t) {
    const [a] = await imp(t, 'hd.mp4'), p = project([a]), c = put(p, a); await load(t, p); await t.ev((id) => epic.select(id), c.id); const found = [];
    const see = async (name) => { await sleep(700); found.push(...(await all(t)).filter((x) => HOW.test(x)).map((x) => `${name}: ${x.trim().slice(0, 90)}`)); };
    for (const s of ['captions', 'templates', 'effects', 'text', 'audio', 'adjust']) { await t.ev((x) => epic.set({ sel: [], panel: x, sheet: x }), s); await see(s); if (s === 'captions') await shot(t, 'captions'); }
    for (const n of ['Remove BG', 'Tracking']) { await t.ev((id) => { epic.set({ sheet: null }); epic.select(id); }, c.id); await sleep(300); const b = await t.ui.box(new RegExp(`^${n}`, 'i')); if (!b) { t.measure(n, 'not found'); continue; } await t.ui.tap(b.x, b.y); await see(n); await shot(t, n.replace(' ?', '')); }
    t.check('no tool talks about how it works', !found.length, found);
  },
};
