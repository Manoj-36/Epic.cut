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
/** The tools of a phone's bottom bar: every one in the row, and those that show before anyone scrolls. */
export const tools = (t) => t.ev(() => { const r = document.querySelector('.dock-row'), q = r.getBoundingClientRect(), x = r.scrollLeft; r.scrollLeft = 0; const b = [...r.children], n = (e) => e.innerText.trim(), o = { all: b.map(n), row: b.filter((e) => e.getBoundingClientRect().right <= q.right + 1).map(n), half: b.filter((e) => { const g = e.getBoundingClientRect(); return g.left < q.right - 8 && g.right > q.right + 1; }).map(n) }; r.scrollLeft = x; return o; });
/** Opens one of them by its name, wherever it is. */
export const tool = (t, name) => t.ev((n) => { const b = [...document.querySelectorAll('.dock-row button')].find((x) => x.innerText.trim() === n); if (!b) throw new Error(`no tool ${n}`); b.scrollIntoView({ inline: 'center', block: 'nearest' }); b.click(); }, name);
export const load = (t, p) => t.ev((q) => T.load(q), p);
export const imp = (t, ...n) => t.ev((x) => T.imp(...x), n);
