// Builds projects in Node from the app's own model, to load into the page.
import * as model from '../../src/core/model.ts';
import * as ops from '../../src/core/ops.ts';
import * as catalog from '../../src/core/catalog.ts';
import * as template from '../../src/core/template.ts';
export { model, ops, catalog, template };

/** An empty project of a given size holding these assets. */
export const project = (assets, w = 640, h = 360, fps = 30) => Object.assign(model.newProject('Test', '16:9'), { width: w, height: h, fps, assets: [...assets] });
/** Adds an asset, or part of it, and returns the clip. */
export const put = (p, a, o = {}, to = 'main', at = 0) => {
  const id = ops.addAsset(p, a, to === 'main' ? 1e9 : at, to, to === 'main' ? model.mainTrack(p).clips.length : undefined), c = model.findClip(p, id).clip;
  Object.assign(c, o); if (o.curve !== undefined || o.speed !== undefined || o.span !== undefined) model.retime(c);
  ops.normalize(p); return c;
};
export const add = (p, kind, o = {}) => { const c = model.newClip(kind, o); ops.place(p, c); ops.normalize(p); return c; };
export const text = (p, s, o = {}, style = {}) => add(p, 'text', { ...o, text: { ...model.DEFAULT_TEXT, text: s, ...style } });
/** The tools of a phone's bottom bar: those in the row, and everything in More. */
export const tools = async (t) => {
  const row = await t.ev(() => [...document.querySelectorAll('.dock-row button')].map((b) => b.innerText.trim())); await t.ev(() => document.querySelector('.dock-row [aria-label=More]')?.click()); await t.page.waitForSelector('.more-sheet', { timeout: 5000 });
  const more = await t.ev(() => [...document.querySelectorAll('.more-sheet section button')].map((b) => b.innerText.trim())); await t.ev(() => epic.set({ sheet: null })); await t.page.waitForFunction(() => !document.querySelector('.more-sheet')); return { row, more, all: [...row.filter((n) => n !== 'More'), ...more] };
};
/** Opens one of them by its name, wherever it is. */
export const tool = (t, name) => t.ev(async (n) => { const find = (q) => [...document.querySelectorAll(q)].find((b) => b.innerText.trim() === n); let b = find('.dock-row button'); if (!b) { document.querySelector('.dock-row [aria-label=More]').click(); for (let i = 0; i < 40 && !(b = find('.more-sheet section button')); i++) await new Promise((r) => setTimeout(r, 50)); } if (!b) throw new Error(`no tool ${n}`); b.click(); }, name);
export const load = (t, p) => t.ev((q) => T.load(q), p);
export const imp = (t, ...n) => t.ev((x) => T.imp(...x), n);
