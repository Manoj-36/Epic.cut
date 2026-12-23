// Everything in a sheet or dialog can be reached with a finger: it fits the screen, it scrolls, and what lies behind stands still.
import path from 'node:path';
import { imp, load, project, put } from '../build.mjs';
import { MEDIA, skip, sleep } from '../lib.mjs';
const SIZES = [[320, 480], [375, 553], [390, 716], [430, 800]]; // small and large phones, less the bars of an app that shows the page inside itself
const until = (t, f) => t.page.waitForFunction(f, { timeout: 60000, polling: 200 });
const size = async (t, [w, h]) => { await t.page.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await sleep(900); };
/** Swipes the list to its end and says what is wrong. `go`: the button that must be in sight all the time. */
const tryOut = async (t, box, list, go) => {
  const look = () => t.ev((b, l, g) => {
    const e = document.querySelector(b), i = document.querySelector(l), r = e.getBoundingClientRect(), q = i.getBoundingClientRect(), x = g && document.querySelector(g), p = x?.getBoundingClientRect(), hit = p && document.elementFromPoint(p.x + p.width / 2, p.y + p.height / 2);
    return { in: r.top >= -0.5 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5, box: [r.top, r.bottom, innerHeight].map(Math.round), left: Math.round(i.scrollHeight - i.clientHeight - i.scrollTop), wide: i.scrollWidth > i.clientWidth + 1, x: q.x + q.width / 2, y: q.y, h: Math.min(q.bottom, innerHeight) - q.y, go: !g || (!!hit && (x === hit || x.contains(hit)) && p.bottom <= innerHeight), behind: [document.querySelector('.home')?.scrollTop ?? 0, scrollY, document.querySelector('#root').scrollTop] };
  }, box, list, go);
  const bad = [], a = await look(); let s = a; if (!a.in) bad.push(`does not fit ${a.box}`); if (a.wide) bad.push('scrolls sideways');
  if (!a.go) bad.push('its button is out of sight at the start');
  for (let n = 0, was = 1e9; n < 70 && s.left > 1 && s.left < was; n++) { was = s.left; await t.ui.drag(s.x, s.y + s.h * 0.72, s.x, s.y + s.h * 0.2, { steps: 8, wait: 12 }); await sleep(260); s = await look(); if (!s.go) bad.push('its button left the screen'); }
  if (s.left > 1) bad.push(`${s.left} px cannot be reached`);
  for (let n = 0; n < 2; n++) await t.ui.drag(s.x, s.y + s.h * 0.72, s.x, s.y + s.h * 0.2, { steps: 8, wait: 12 }); // on past the end
  await sleep(200); s = await look(); if (JSON.stringify(s.behind) !== JSON.stringify(a.behind)) bad.push(`the page behind moved ${a.behind} to ${s.behind}`);
  return [...new Set(bad)];
};
const all = async (t, what, run) => { const bad = {}; for (const z of SIZES) { await size(t, z); const b = await run(z); if (b.length) bad[z.join('x')] = b; } t.check(what, !Object.keys(bad).length, bad); };
const reel = async (t, press) => { const [c] = await Promise.all([t.page.waitForFileChooser({ timeout: 20000 }), press()]); await c.accept([path.join(MEDIA, 'reel.mp4')]); await until(t, () => document.querySelector('.fx-found')); await sleep(500); };
const long = (t) => t.ev(() => { const u = document.querySelector('.fx-found ul'); for (let i = 0; i < 8; i++) u.append(u.children[i % 3].cloneNode(true)); }); // a busy reel finds more

const finger = (t) => { if (!t.d.touch) skip('touch screens only'); };
export default {
  found: Object.assign(async (t) => { finger(t);
    await until(t, () => /Make a template/.test(document.body.textContent)); await size(t, SIZES[2]); await t.ui.press(/^Make a template/); await sleep(400);
    await all(t, 'the first screen', () => tryOut(t, '.fx-over', '.fx-over-in'));
    await reel(t, () => t.ui.press(/^Choose a video/)); await long(t);
    await all(t, 'the result, with Use it now in sight', async (z) => { const b = await tryOut(t, '.fx-over', '.fx-over-in', '.fx-found .btn.primary, .fx-found .btn.accent'); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}-found-${z[0]}.png` }); await t.ev(() => { document.querySelector('.fx-over-in').scrollTop = 0; }); return b; });
  }, { open: { editor: false } }),
  inEditor: async (t) => { finger(t);
    await size(t, SIZES[2]); await t.ev(() => epic.set({ view: 'editor', panel: 'templates', sheet: 'templates' })); await sleep(2500);
    await reel(t, () => t.ui.press(/^Choose a video/)); await long(t);
    await all(t, 'the result in the Templates sheet', async () => { await t.ev(() => { document.querySelector('.sheet-body').scrollTop = 0; }); return tryOut(t, '.sheet', '.sheet-body'); });
  },
  sheets: async (t) => { finger(t);
    const [a, m] = await imp(t, 'hd.mp4', 'tone.mp3'), p = project([a, m]), c = put(p, a, { span: 3 }); put(p, m, { span: 3 }, 'audio', 0); await load(t, p); const bad = {};
    await size(t, SIZES[1]);
    const names = [...new Set(await t.ev(() => [...document.querySelectorAll('.dock-row button')].map((b) => b.textContent.trim())))];
    const open = async (label) => { for (const n of await t.ev(() => [...document.querySelectorAll('.dock-row button')].map((b) => b.textContent.trim()))) { if (!label(n)) continue; await t.ev((x) => [...document.querySelectorAll('.dock-row button')].find((b) => b.textContent.trim() === x)?.click(), n); await sleep(350); if (!(await t.ev(() => !!document.querySelector('.sheet .sheet-body')))) continue; const b = await tryOut(t, '.sheet', '.sheet .sheet-body'); if (b.length) bad[n] = b; seen.push(n); await t.ev(() => epic.set({ sheet: null })); await sleep(150); } }, seen = [];
    await open(() => true);
    await t.ev((id) => epic.set({ sel: [id] }), c.id); await sleep(300); await open((n) => !/split|delete|duplicate|detach|overlay|main|mute|off|copy|paste|select|keyframe|freeze|replace/i.test(n));
    t.measure('looked at', seen); t.check('every sheet can be scrolled to its end', !Object.keys(bad).length && seen.length > 8, bad); void names;
  },
  exportDialog: async (t) => { finger(t);
    const [a] = await imp(t, 'hd.mp4'), p = project([a]); put(p, a, { span: 3 }); await load(t, p); await t.ev(() => epic.set({ exportOpen: true })); await sleep(500);
    await all(t, 'the export dialog', async ([innerWidthOf]) => { await t.ev(() => { document.querySelector('.xopts').scrollTop = 0; }); if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}-export-${innerWidthOf}.png` }); return tryOut(t, '.xport', '.xopts', '.xgo .btn'); });
  },
};
