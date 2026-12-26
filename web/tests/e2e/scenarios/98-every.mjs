// Every button of the editor, pressed by a finger, one after the other, the way somebody finds out what a new app can do.
// For every kind of clip each tool of the bottom row is opened, then all that can be pressed in what opens is pressed, tab by tab. After
// each press the app must still stand: no error, nothing that sticks out of the screen, no broken words, a picture in the preview.
// What changes nothing at all is written down, because a button that does nothing is a fault too, unless it was on already.
import { imp, load, project, put, add, text, tools, tool } from '../build.mjs';
import { sleep } from '../lib.mjs';

const MINUTES = +(process.env.EVERY_MIN || 60), MOST = 14; // of one kind in one grid: there are hundreds of effects, and each has a test of its own
/** Runs in the page: what lies on top, and what can be pressed there. */
export const KIT = () => {
  if (globalThis.E) return; const shown = (e) => { if (e.closest('[inert],[aria-hidden=true]') && !e.closest('.sheet')) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 3 && r.height > 3 && c.visibility !== 'hidden' && c.pointerEvents !== 'none'; };
  const name = (e) => (e.getAttribute('aria-label') || e.title || e.innerText || e.getAttribute('placeholder') || e.type || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 46);
  const tops = () => [...document.querySelectorAll('[role=alertdialog],[role=dialog],[role=menu],[role=listbox],.menu-list,.sheet,.insp,aside.panel,.pk,.fx-over,.sp')].filter(shown), top = () => { const l = tops(); return l.length ? l.sort((a, b) => (a.contains(b) ? -1 : b.contains(a) ? 1 : (+getComputedStyle(b).zIndex || 0) - (+getComputedStyle(a).zIndex || 0) || 1)).find((x) => !l.some((y) => y !== x && x.contains(y))) ?? l[0] : null; };
  const from = HTMLInputElement.prototype.click; globalThis.__files = 0; HTMLInputElement.prototype.click = function () { if (this.type === 'file') { globalThis.__files++; return; } from.call(this); }; addEventListener('click', (e) => { const i = e.target.closest?.('input[type=file]'), a = e.target.closest?.('a[href]'); if (i) { globalThis.__files++; e.preventDefault(); } if (a && a.target === '_blank') { globalThis.__files++; e.preventDefault(); } }, true); globalThis.open = () => { globalThis.__files++; return null; };
  const kind = (e) => `${e.tagName}|${e.className.toString().split(' ')[0]}|${e.parentElement?.className.toString().split(' ')[0]}`;
  const hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
  globalThis.E = {
    list: (root) => { const r = root ? document.querySelector(root) : top(); if (!r) return []; const by = new Map(), seen = new Map(); return [...r.querySelectorAll('button,[role=tab],[role=radio],[role=switch],[role=option],input:not([type=file]):not([type=hidden]),select,summary,textarea')].filter((e) => shown(e) && !e.disabled).flatMap((e) => { const k = kind(e), n = (by.get(k) ?? 0) + 1; by.set(k, n); const w = `${e.tagName}:${name(e)}`, j = (seen.get(w) ?? 0) + 1; seen.set(w, j); return n > 14 ? [] : [{ id: `${w}#${j}`, tag: e.tagName, type: e.type, tab: e.getAttribute('role') === 'tab', on: e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true' || e.classList.contains('on') }]; }); },
    where: async (id, root) => { const r = root ? document.querySelector(root) : globalThis.E.topOr?.() ?? top() ?? document.body, m = id.match(/^(\w+):([\s\S]*)#(\d+)$/); if (!r) return null; const e = [...r.querySelectorAll(m[1])].filter((x) => shown(x) && !x.disabled && name(x) === m[2])[+m[3] - 1]; if (!e) return null; const p = e.getBoundingClientRect(); if (p.top < 60 || p.bottom > innerHeight - 40 || p.left < 0 || p.right > innerWidth) { e.scrollIntoView({ block: 'center', inline: 'center' }); await new Promise((ok) => setTimeout(ok, 220)); } const q = e.getBoundingClientRect(), x = q.x + q.width / 2, y = q.y + q.height / 2, h = document.elementFromPoint(x, y); return { x, y, in: x > 0 && y > 0 && x < innerWidth && y < innerHeight, over: h && !e.contains(h) && !h.contains(e) && !h.closest('label')?.contains(e) ? `${h.tagName}.${h.className}`.slice(0, 60) : '', w: q.width, h: q.height }; },
    find: (re) => { const x = new RegExp(re, 'i'), r = top() ?? document.body; return [...r.querySelectorAll('button,[role=tab],[role=radio],[role=switch],input:not([type=file]),select,textarea')].filter((e) => shown(e) && !e.disabled).find((e) => x.test(name(e))) ? E.idOf(re, r) : null; },
    idOf: (re, r) => { const x = new RegExp(re, 'i'), seen = new Map(); for (const e of r.querySelectorAll('button,[role=tab],[role=radio],[role=switch],[role=option],input:not([type=file]):not([type=hidden]),select,summary,textarea')) { if (!shown(e) || e.disabled) continue; const w = `${e.tagName}:${name(e)}`, j = (seen.get(w) ?? 0) + 1; seen.set(w, j); if (x.test(name(e))) return `${w}#${j}`; } return null; },
    state: () => { const s = epic.get(), b = document.body.cloneNode(true); b.querySelectorAll('.px-rate,time,.tc,canvas').forEach((e) => e.remove()); return { sum: hash(b.innerHTML.replace(/(style|d|points)="[^"]*"/g, '')) + '|' + hash(JSON.stringify(s.project)) + '|' + s.sel.join() + '|' + epic.player.now?.() + '|' + [...document.querySelectorAll('.sheet-body,.dock-row')].map((e) => `${e.scrollTop},${e.scrollLeft}`) + '|' + globalThis.__files + '|' + [...document.querySelectorAll('input,textarea,select')].map((e) => `${e.value}${e.checked ?? ''}`).join('¦') + '|' + (document.activeElement?.tagName ?? ''), view: s.view, id: s.project.id, full: !!document.querySelector('.fullbar'), clips: s.project.tracks.reduce((n, k) => n + k.clips.length, 0) }; },
    wrong: () => { const o = [], W = innerWidth, d = document.scrollingElement; if (d.scrollWidth > W + 1) o.push(`the page is ${d.scrollWidth} wide on ${W}`); const t = document.body.innerText; for (const w of ['undefined', 'NaN', '[object', 'Infinity', 'null%', 'Something went wrong']) if (t.includes(w)) o.push(`says ${w}: ${t.slice(Math.max(0, t.indexOf(w) - 40), t.indexOf(w) + 30).replace(/\s+/g, ' ')}`);
      for (const e of document.querySelectorAll('button,[role=tab],input,h1,h2,h3')) { if (!shown(e)) continue; const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue; if (r.right <= W + 1 && r.left >= -1) continue; let p = e.parentElement, ok = false; while (p && p !== document.body) { const c = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(c.overflowX) && p.scrollWidth > p.clientWidth + 1) { ok = true; break; } p = p.parentElement; } if (!ok) o.push(`${name(e)} sticks out: ${Math.round(r.left)} to ${Math.round(r.right)} of ${W}`); } return o.slice(0, 4); },
    toasts: () => epic.get().toasts.map((x) => x.text),
    home: async () => { for (let i = 0; i < 6 && top(); i++) { const r = top(), b = [...r.querySelectorAll('button')].filter(shown), c = b.find((e) => /^(Cancel|Close|Not now|No|Back|Done|Keep|Stop)\b/i.test(name(e)) || /close/i.test(e.title)); if (c) c.click(); else document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((ok) => setTimeout(ok, 160)); if (top() === r) { epic.set({ sheet: null, dialog: null, sel: epic.get().sel }); await new Promise((ok) => setTimeout(ok, 160)); } } },
    clear: async () => { for (let i = 0; i < 5; i++) { const b = document.querySelector('.pk header button') ?? [...document.querySelectorAll('.fx-over button')].find((e) => /^(close|back|cancel|done)/i.test(name(e))) ?? [...document.querySelectorAll('.fullbar button')].find((e) => /exit|leave|close|small|back/i.test(e.title + (e.getAttribute('aria-label') ?? ''))); if (!b) return; b.click(); await new Promise((ok) => setTimeout(ok, 250)); } },
    busy: () => !!document.querySelector('.tk-job,.wk,.wk-chip'), top: () => { const e = top(); return e ? `${e.getAttribute('role') ?? ''}.${e.className}`.slice(0, 50) : ''; },
  };
};
/** One film with some of everything in it. */
const film = async (t) => { const [v, c, i, s] = await imp(t, 'code.mp4', 'figure.mp4', 'pic.jpg', 'beat.wav'); const p = project([v, c, i, s], 1080, 1920); const ids = { video: put(p, v, { fit: 'cover' }).id }; put(p, c, { fit: 'cover' }); ids.overlay = put(p, c, { scale: 0.4, x: -0.2 }, 'over', 0.3)?.id; ids.photo = put(p, i, { scale: 0.4, x: 0.2 }, 'over', 0.5)?.id; ids.sound = put(p, s, {}, 'audio', 0)?.id; ids.text = text(p, 'Hello there', { start: 0.5 }).id; ids.sticker = add(p, 'sticker', { sticker: 'shape:heart', start: 0.8 }).id; return { p, ids }; };

const crawl = async (t, who, { p, ids }, only) => {
  const log = { pressed: 0, dead: [], wrong: [], covered: [], small: [], files: 0, none: [], late: [] }, t0 = Date.now(), seenErr = () => t.errors.length;
  const fresh = async () => { await t.ev(KIT); await t.ev(() => E.clear()); await load(t, p); await t.ev((id) => { epic.player.seek(1); epic.set({ sheet: null, sel: id ? [id] : [] }); }, who ? ids[who] : null); await sleep(500); };
  await fresh(); const all = (await tools(t)).all.filter((n) => n && (!only || only(n)));
  const check = async (what, e0) => { for (const e of t.errors.slice(e0)) log.wrong.push(`${what}: ${String(e).slice(0, 260)}`); for (const w of await t.ev(() => E.wrong())) if (!log.wrong.some((x) => x.endsWith(w))) log.wrong.push(`${what}: ${w}`); };
  for (const n of all) {
    if (Date.now() - t0 > MINUTES * 60000) { log.late.push(n); continue; } await fresh(); let e0 = seenErr(); try { await tool(t, n); } catch (e) { log.wrong.push(`${n}: ${e.message}`); continue; } let path0 = ''; for (let i = 0; i < 16 && !path0; i++) { await sleep(200); path0 = await t.ev(() => E.top()); } await sleep(300); await check(n, e0); if (!path0) { log.pressed++; log.none.push(n); continue; }
    const tabs = await t.ev(() => E.list().filter((x) => x.tab).map((x) => x.id)), rounds = tabs.length ? tabs : [null], done = new Set(tabs);
    for (const tab of rounds) {
      const reopen = async () => { await fresh(); await tool(t, n).catch(() => {}); for (let i = 0; i < 16 && !(await t.ev(() => E.top())); i++) await sleep(200); await sleep(300); if (tab) { const w = await t.ev((id) => E.where(id), tab); if (w) { await t.ui.tap(w.x, w.y); await sleep(350); } } };
      if (tab) await reopen(); const l = await t.ev(() => E.list()); 
      for (const b of l) {
        if (done.has(b.id)) continue; done.add(b.id); if (/^BUTTON:(Record|Start recording)/i.test(b.id)) continue; /* the phone asks for the microphone, over everything */ const what = `${n}${tab ? ` / ${tab.replace(/^\w+:|#\d+$/g, '')}` : ''} / ${b.id.replace(/^\w+:|#1$/g, '')}`;
        for (let i = 0; i < 200 && (await t.ev(() => E.busy())); i++) await sleep(400); /* the app is at work and says so in its box */ let w = await t.ev((id) => E.where(id), b.id); if (!w) { await reopen(); w = await t.ev((id) => E.where(id), b.id); if (!w) continue; }
        if (!w.in) { log.covered.push(`${what}: outside the screen`); continue; } if (w.over) { log.covered.push(`${what}: under ${w.over}`); continue; }
        const was = await t.ev(() => E.state()); e0 = seenErr(); log.pressed++;
        if (b.type === 'range') await t.ui.tap(w.x + w.w * 0.3, w.y); else await t.ui.tap(w.x, w.y); await sleep(230);
        let now = await t.ev(() => E.state()); if (now.sum === was.sum && !b.on) { await sleep(450); now = await t.ev(() => E.state()); if (now.sum === was.sum) log.dead.push(what); }
        await t.ev(() => { const e = document.activeElement; if (/INPUT|TEXTAREA|SELECT/.test(e?.tagName ?? '')) e.blur(); }); /* the keyboard goes */ await check(what, e0); if (process.env.EVERY_LOG) console.log('  ', what);
        if (await t.ev(() => E.busy())) { await sleep(700); await t.ev(() => { const c = [...document.querySelectorAll('button')].find((e) => /^(Cancel|Stop)$/.test(e.innerText.trim())); c?.click(); }); await sleep(300); await reopen(); continue; }
        const at = await t.ev(() => E.top()); if (now.view !== was.view || now.id !== was.id || now.full || at !== path0 || now.clips !== was.clips) { // it led somewhere else: a look at that, then back
          if (at && at !== path0) { await check(`${what} > ${at}`, e0); for (const c of (await t.ev(() => E.list())).slice(0, 10)) { if (done.has(c.id) || c.tag === 'TEXTAREA') continue; done.add(c.id); const q = await t.ev((id) => E.where(id), c.id); if (!q?.in || q.over) continue; const e1 = seenErr(); await t.ui.tap(q.x, q.y); log.pressed++; await sleep(260); await check(`${what} > ${c.id.replace(/^\w+:|#1$/g, '')}`, e1); if ((await t.ev(() => E.top())) !== at) break; } }
          await reopen();
        }
      }
    }
    await t.ev(() => E.home()); await sleep(150);
  }
  // At the end the film must still be drawn.
  await fresh(); const lit = await t.ev(async () => { const d = await T.pixels(1, 60, 100); let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return n; }); t.check('the preview still shows the film', lit > 600, lit);
  if (log.late.length) t.measure('no time left for', log.late); t.measure('opens nothing', log.none); t.measure(`${who ?? 'nothing chosen'}`, { tools: all, pressed: log.pressed, seconds: Math.round((Date.now() - t0) / 1000) }); if (log.dead.length) t.measure('nothing happened', log.dead); if (log.covered.length) t.measure('could not be pressed', log.covered);
  t.check('everything shown can be pressed', !log.covered.length, log.covered.slice(0, 25)); t.check('nothing went wrong', !log.wrong.length, log.wrong.slice(0, 25));
};
const of = (who, only) => async (t) => { if (!t.d.touch) return; await crawl(t, who, await film(t), only); };
const half = (k) => { let i = 0; return () => i++ % 2 === k; };
export default {
  none: of(null, half(0)), noneMore: of(null, half(1)), video: of('video', half(0)), videoMore: of('video', half(1)), overlay: of('overlay', half(0)), overlayMore: of('overlay', half(1)), photo: of('photo'), text: of('text'), sticker: of('sticker'), sound: of('sound'),
};
