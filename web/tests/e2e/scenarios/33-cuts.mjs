// The transitions and clip moves people know by name: each starts on the first picture and ends on the second, shows clearly in between,
// is no double of an older one, does what its settings say; and the Animations panel with its four tabs, search and favorites.
import { skip, sleep } from '../lib.mjs';
import { catalog, imp, load as put_, project, put } from '../build.mjs';
import { MOVES_7, TRANSITIONS_7 } from '../../fresh.ts';
const W = 180, H = 320, S = { dur: 3, fit: 'cover' };
const load = async (t, p) => { await t.ev(() => epic.player.resize(100, 100)); await put_(t, p); };
const clean = async (t) => { const q = await t.probe(); t.check('no WebGL errors', !q.glErrors.length && q.lost === false, q.glErrors); const own = t.errors.filter((e) => !/WebSocket.*token=/.test(e)); t.check('no script errors', !own.length, own.slice(0, 3)); };
const keep = async (t, name, p, at) => { await load(t, p); await t.ev(async (n, a, w, h) => { (globalThis.__k ??= {})[n] = []; for (const x of a) __k[n].push(await T.pixels(x, w, h)); }, name, at, W, H); };
const off = (t, a, b) => t.ev((x, y) => __k[x].map((d, i) => T.diff(d, __k[y][i % __k[y].length])), a, b);
const setup = async (t) => { const as = await imp(t, 'astro.png', 'big.jpg'); return (trans) => { const p = project(as, 720, 1280); put(p, as[0], S); put(p, as[1], trans ? { ...S, trans: { dur: 1, ...trans } } : S); return p; }; };
const low = (o, n = 4) => Object.entries(o).sort((a, b) => a[1] - b[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '), high = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ');
const third = (l, n) => l.filter((_, i) => i % 3 === n);
/** Which other settings are tried for one, and what each is called. */
const changed = (id) => { const s = catalog.TRANS_SETS[id] ?? {}; return [...(s.amount !== undefined ? [['strength', { amount: s.amount > 0.5 ? 0.1 : 1 }]] : []), ...(s.size ? [['size', { size: 2 }]] : []), ...(s.ways ?? []).slice(1).map((n, i) => [`way ${n}`, { way: i + 1 }]), ...(s.names ? [['color', { tones: ['#00c853', '#6200ea'] }]] : [])]; };

export default {
  ...Object.fromEntries([0, 1, 2].map((n) => [`known${n + 1}`, async (t) => {
    const make = await setup(t), ends = {}, shows = {}, near = {}, bad = [], mids = [2.7, 2.9, 3.1, 3.3]; await keep(t, 'rest', make(), [1, 5]); await keep(t, 'a', make(), [1]); await keep(t, 'b', make(), [5]);
    for (const [id, old] of third(TRANSITIONS_7, n)) {
      await keep(t, 'ends', make({ id }), [2.5005, 3.4995]); ends[id] = Math.max(...await off(t, 'ends', 'rest')); if (ends[id] >= 1) bad.push(`${id} ends ${ends[id].toFixed(2)}`);
      await keep(t, 'new', make({ id }), mids); const x = await off(t, 'new', 'a'), y = await off(t, 'new', 'b'); shows[id] = Math.max(...x.map((v, i) => Math.min(v, y[i]))); if (shows[id] < 15) bad.push(`${id} hardly shows ${shows[id].toFixed(1)}`);
      await keep(t, 'old', make({ id: old }), mids); near[id] = Math.max(...await off(t, 'new', 'old')); if (near[id] < 12) bad.push(`${id} is too like ${old} ${near[id].toFixed(1)}`);
    }
    t.measure('farthest from a picture at an end', high(ends)); t.measure('shows least', low(shows)); t.measure('closest to an older one', low(near)); t.check(`${Object.keys(ends).length} transitions begin and end on the pictures, show, and are new`, !bad.length, bad); await clean(t);
  }])),
  ...Object.fromEntries([0, 1, 2].map((n) => [`settings${n + 1}`, async (t) => {
    const make = await setup(t), bad = [], least = {}, at = [2.65, 2.8, 2.95, 3.05, 3.2, 3.35]; let count = 0; await keep(t, 'rest', make(), [1, 5]);
    for (const { id } of third(catalog.TRANSITIONS.filter((x) => catalog.TRANS_SETS[x.id]), n)) {
      const l = changed(id); if (!l.length) continue; await keep(t, 'as', make({ id }), at);
      for (const [name, o] of l) { count++; await keep(t, 'set', make({ id, ...o }), at); const d = Math.max(...await off(t, 'as', 'set')); least[`${id} ${name}`] = d; if (d < 0.6) bad.push(`${id} ${name} does nothing ${d.toFixed(2)}`); await keep(t, 'ends', make({ id, ...o }), [2.5005, 3.4995]); const e = Math.max(...await off(t, 'ends', 'rest')); if (e >= 1.5 && !['hardflash', 'negcut', 'colourblock', 'blocksin', 'coloursmash', 'groundflip'].includes(id) /* these begin with a cut */) bad.push(`${id} ${name} ends ${e.toFixed(2)}`); }
    }
    t.measure('smallest change by a setting', low(least)); t.check(`${count} settings do something and leave the ends alone`, !bad.length, bad); await clean(t);
  }])),
  async moves(t) {
    const as = await imp(t, 'astro.png'), make = (o) => { const p = project(as, 720, 1280); p.bg.color = '#304060'; put(p, as[0], { dur: 4, fit: 'contain', animInDur: 1, animOutDur: 1, ...o }); return p; }, bad = [], shows = {}; await keep(t, 'rest', make({}), [2]);
    for (const [slot, id] of MOVES_7) for (const key of slot === 'in' ? ['animIn', 'animOut'] : ['animLoop']) {
      const at = key === 'animIn' ? [0.1, 0.25, 0.4] : key === 'animOut' ? [3.6, 3.75, 3.9] : [0.15, 0.5, 1.2, 1.9, 2.8, 3.85]; await keep(t, 'new', make({ [key]: id }), at); const d = Math.max(...await off(t, 'new', 'rest')); shows[`${key} ${id}`] = d; if (d < 4) bad.push(`${key} ${id} ${d.toFixed(1)}`);
      if (key !== 'animLoop') { await keep(t, 'end', make({ [key]: id }), [key === 'animIn' ? 0.9995 : 3.0005]); const e = (await off(t, 'end', 'rest'))[0]; if (e > 1) bad.push(`${key} ${id} rests ${e.toFixed(2)} away`); }
    }
    t.measure('shows least', low(shows)); t.check(`${Object.keys(shows).length} clip moves show and come to rest`, !bad.length, bad); await clean(t);
  },
  /** Every kind of tab, the search by an old name, a favorite that stays, and a combo that takes the place of ways in and out. */
  async panel(t) {
    const as = await imp(t, 'astro.png'), p = project(as, 720, 1280), c = put(p, as[0], { dur: 4, fit: 'cover', animIn: 'fade', animOut: 'fade' }); await load(t, p); await t.ev((id) => epic.set({ sel: [id], sheet: innerWidth < 900 ? 'i:anim' : null, inspect: 'anim' }), c.id); await t.page.waitForSelector('.px-anims .tile', { timeout: 30000 }); await sleep(500);
    const clip = () => t.ev(() => epic.get().project.tracks[0].clips[0]), names = () => t.ev(() => [...document.querySelectorAll('.px-anims .tile-name')].map((e) => e.innerText)), tap = (sel, text) => t.ev((s, x) => { const e = [...document.querySelectorAll(s)].find((b) => !x || b.innerText.trim() === x || b.title === x || b.getAttribute('aria-label') === x); e?.click(); return !!e; }, sel, text);
    const tabs = await t.ev(() => [...document.querySelectorAll('.px-stick .chips button')].map((b) => b.innerText)); t.check('four tabs: In, Out, Combo, Loop', tabs.map((x) => x.replace(/\W/g, '')).join() === 'In,Out,Combo,Loop', tabs);
    const wide = await t.ev(() => { const r = document.querySelector('.px-stick').getBoundingClientRect(), l = [...document.querySelectorAll('.px-stick .chips button')].at(-1).getBoundingClientRect(); return [l.right, r.right + 1, innerWidth]; }); t.check('all four are in sight', wide[0] <= Math.min(wide[1], wide[2]), wide);
    const kinds = await t.ev(() => [...document.querySelectorAll('[aria-label="Kinds of moves"] button')].map((b) => b.innerText)); t.check('kinds: All and Basic first', kinds[0] === 'All' && kinds[1] === 'Basic' && kinds.length >= 6, kinds);
    await tap('.px-anims button', 'Swipe in'); await sleep(400); t.check('a tap puts the way in on', (await clip()).animIn === 'swipe'); await tap('button', 'Favorite'); await sleep(250); await tap('button', 'Favorites'); await sleep(350); t.check('the favorite is kept on its own page', (await names()).join() === 'Swipe in', await names());
    await tap('.px-stick .chips button', 'Out ·'); await sleep(350); t.check('ways out have names of their own', (await names()).includes('Fade out') && (await names()).includes('Swipe out'), (await names()).slice(0, 6));
    await tap('button', 'Search animations'); await sleep(250); await t.ev(() => { const i = document.querySelector('input[aria-label="Search animations"]'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'soft drop'); i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(350); t.check('an old name finds the new one', (await names()).join() === 'Float down', await names()); await tap('button', 'Close search'); await sleep(250);
    await tap('.px-stick .chips button', 'Combo'); await sleep(400); const l = await names(); t.check('combos have a page of their own', l.includes('Spin through') && l.includes('Slow zoom in') && l.length === 19, l); await tap('.px-anims button', 'Spin through'); await sleep(400); let q = await clip(); t.check('a combo that comes and goes takes the place of both', q.animLoop === 'c-spin' && !q.animIn && !q.animOut, [q.animIn, q.animOut, q.animLoop]);
    await tap('.px-stick .chips button', 'In'); await sleep(350); await tap('.px-anims button', 'Pop'); await sleep(400); q = await clip(); t.check('and a way in takes its place again', q.animIn === 'pop' && q.animLoop === '', [q.animIn, q.animLoop]);
    const cut = await t.ev(() => [...document.querySelectorAll('.px-anims .tile-name')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map((e) => e.innerText)); t.check('every name is whole', !cut.length, cut); await clean(t);
  },
  /** The wall of transitions: its tabs, a picture for each, whole names, and old names in the search. */
  async wall(t) {
    if (t.phone) skip('looks at the page from outside');
    const make = await setup(t); await load(t, make()); await t.ev(() => epic.set({ sheet: 'transitions', panel: 'transitions' })); await sleep(900); await t.ev(() => { const e = document.createElement('style'); e.textContent = '.fx-tile { content-visibility: visible !important; }'; document.head.append(e); }); const tabs = await t.ev(() => [...document.querySelectorAll('.fx-tabs button')].map((b) => b.innerText)), cut = [], live = [], seen = new Set();
    t.check('fourteen tabs, Trending and Basic first', tabs.length === 14 && tabs[0] === 'Trending' && tabs[1] === 'Basic', tabs);
    for (const n of tabs) { await t.ev((n) => [...document.querySelectorAll('.fx-tabs button')].find((b) => b.innerText === n).click(), n); await t.page.waitForFunction((n) => document.querySelector('.fx-tabs .on')?.innerText === n, { timeout: 20000 }, n); await sleep(150); for (const [name, whole, canvas] of await t.ev(() => [...document.querySelectorAll('.fx-tile')].map((e) => { const l = e.querySelector('.tile-name'); return [l.textContent, l.scrollWidth <= l.clientWidth + 1 && l.scrollHeight <= l.clientHeight + 1, !!e.querySelector('canvas')]; }))) { seen.add(name); if (!whole) cut.push(name); if (canvas) live.push(name); } }
    t.check(`all ${catalog.TRANSITIONS.length} are there`, seen.size === catalog.TRANSITIONS.length, seen.size); t.check('every name is whole', !cut.length, [...new Set(cut)]); t.check('each has a finished picture', !live.length, [...new Set(live)].slice(0, 5)); await clean(t);
  },
};
