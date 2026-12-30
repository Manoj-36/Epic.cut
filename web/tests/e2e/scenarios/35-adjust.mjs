// Adjust and the filters as a person meets them: what the light sliders do to a run of greys, what Auto adjust, presets and search do on screen.
import { imp, load, model, project, put } from '../build.mjs';
import { exportTo, sleep } from '../lib.mjs';
const Z = model.ZERO_ADJUST;
/** Black at the top to white at the bottom, seen through an adjustment layer: the grey of 180 rows, 0 to 1. */
const ramp = (t, a) => t.ev(async (a) => { epic.edit((p) => { const c = p.tracks.flatMap((k) => k.clips)[0]; Object.assign(c.adjust, a); }); await T.flush(); const d = await T.pixels(1, 32, 180); return Array.from({ length: 180 }, (_, y) => { let s = 0; for (let x = 8; x < 24; x++) { const i = (y * 32 + x) * 4; s += d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722; } return s / 16 / 255; }); }, { ...Z, ...a });
const phonePic = async (t) => { const [a] = await imp(t, 'pic.jpg'), p = project([a], 1080, 1920); const c = put(p, a, { dur: 3, fit: 'cover' }), d = put(p, a, { dur: 3, fit: 'cover' }); await load(t, p); await sleep(500); return { c, d }; };
const clip = (t, id) => t.ev((id) => epic.get().project.tracks.flatMap((k) => k.clips).find((c) => c.id === id), id);
const open = async (t, id, tab) => { await t.ev((id) => epic.set({ sel: [id] }), id); await sleep(200); await t.ev((tab, small) => epic.set(small ? { sheet: `i:${tab}`, inspect: tab } : { inspect: tab }), tab, t.d.touch); await sleep(500); };
const tap = (t, re, sel = 'button') => t.ev((s, f, sel) => { const r = new RegExp(s, f), e = [...document.querySelectorAll(sel)].filter((b) => b.getClientRects().length).find((b) => r.test((b.getAttribute('aria-label') ?? b.title ?? '') || b.innerText) || r.test(b.innerText)); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.click(); return true; }, re.source, re.flags, sel);
const until = async (f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await f()) return true; return false; };

export default {
  async ends(t) {
    const p = project([], 640, 360); Object.assign(p.bg, { type: 'gradient', color: '#000000', color2: '#ffffff' }); const k = model.newTrack('fx'); k.clips.push(model.newClip('fx', { start: 0, dur: 3 })); p.tracks.push(k); await load(t, p);
    const was = await ramp(t, {}), off = (now, lo, hi) => Math.max(0, ...was.map((v, i) => (v >= lo && v < hi ? Math.abs(now[i] - v) : 0))), r = (v) => +v.toFixed(3), said = {}, bad = [];
    t.check('the run goes from dark to light', was.at(-1) - was[0] > 0.75, [was[0], was.at(-1)]);
    for (const [id, own, rest] of [['whites', [0.75, 1], [0, 0.58]], ['blacks', [0, 0.2], [0.38, 1.01]]]) for (const v of [1, -1]) {
      const now = await ramp(t, { [id]: v }), a = off(now, ...own), b = off(now, ...rest); said[`${id} ${v}`] = { ownEnd: r(a), rest: r(b) }; if (a < 0.05 || b > 0.006) bad.push(`${id} ${v}: ${r(a)} / ${r(b)}`);
      if (now.some((x, i) => i && x < now[i - 1] - 0.006)) bad.push(`${id} ${v}: greys change places`);
    }
    for (const v of [1, -1]) { const now = await ramp(t, { bright: v }), mid = was.findIndex((x) => x > 0.5); said[`brightness ${v}`] = { middle: r(now[mid] - was[mid]) }; if (Math.sign(now[mid] - was[mid]) !== v || Math.abs(now[mid] - was[mid]) < 0.1) bad.push(`brightness ${v}`); }
    { const now = await ramp(t, { brilliance: 1 }); said.brilliance = { third: r(now[60] - was[60]), light: r(now[170] - was[170]) }; if (now[60] - was[60] < 0.06 || Math.abs(now[170] - was[170]) > 0.02) bad.push('brilliance'); }
    { const now = await ramp(t, { clarity: 1 }); said.clarity = r(off(now, 0.1, 0.9)); if (off(now, 0.1, 0.9) > 0.03) bad.push('clarity on a smooth run'); }
    for (const ink of ['#000000', '#ffffff']) for (const v of [1, -1]) { await t.ev((ink) => epic.edit((p) => { p.bg.type = 'color'; p.bg.color = ink; }), ink); const now = await ramp(t, { bright: v }), want = ink === '#ffffff' ? 1 : 0; if (now.some((x) => Math.abs(x - want) > 0.006)) bad.push(`brightness ${v} moves ${ink} to ${now[90]}`); }
    await t.ev(() => epic.edit((p) => { p.bg.type = 'gradient'; p.bg.color = '#000000'; }));
    { const now = await ramp(t, {}); said.nothing = r(off(now, 0, 1.01)); if (off(now, 0, 1.01) > 0.002) bad.push('0 changes something'); }
    t.measure('the light sliders at both ends', said); t.check('each light slider moves its own part of the greys only', !bad.length, bad);
  },
  /** What is seen while editing is what the file holds, with everything new switched on. */
  async exported(t) {
    if (t.phone) return; const [a] = await imp(t, 'pic.jpg'), p = project([a], 640, 360); put(p, a, { dur: 1, fit: 'cover', filter: 'tealfire', filterAmount: 0.8, auto: { by: { exposure: 0.2, contrast: 0.1, temp: -0.2 }, all: 0.7 }, adjust: { ...Z, bright: 0.3, whites: 0.4, blacks: -0.3, brilliance: 0.5, clarity: 0.6 } }); await load(t, p);
    await t.ev(async () => { globalThis.__seen = await T.pixels(0.5, 320, 180); }); const x = await exportTo(t, null, { height: 360, fps: 30, codec: 'avc', format: 'mp4', quality: 1, audioOnly: false }, 'adjust.mp4');
    const f = x.file, { execFileSync } = await import('node:child_process'), b = execFileSync('ffmpeg', ['-v', 'error', '-ss', '0.5', '-i', f, '-frames:v', '1', '-vf', 'scale=320:180:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 });
    const d = await t.ev((s) => T.diff(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), __seen), b.toString('base64')); t.measure('file against preview, of 255', d); t.check('the file looks like the preview', d < 8, d);
  },
  async auto(t) {
    const { c } = await phonePic(t); await open(t, c.id, 'adjust'); await tap(t, /^Basic$/, '.chips button'); await sleep(150);
    const names = await t.ev(() => [...document.querySelectorAll('.sheet, .insp')].flatMap((b) => [...b.querySelectorAll('.slider input[type=range]')].map((e) => e.getAttribute('aria-label'))));
    t.check('the sliders are there in the known order', names.join().startsWith('Brightness,Contrast,Saturation,Exposure,Sharpen,Highlights,Shadows,Whites,Blacks,Brilliance,Temp,Hue,Fade,Vignette,Grain,Clarity'), names);
    const draw = (n) => t.ev(async (n) => { await T.flush(); globalThis[n] = await T.pixels(1, 90, 160); }, n), diff = (a, b) => t.ev((a, b) => T.diff(globalThis[a], globalThis[b]), a, b);
    await draw('__a'); t.check('Auto adjust can be tapped', await tap(t, /^Auto adjust$/)); t.check('it works out light and colour', await until(async () => (await clip(t, c.id)).auto?.all === 1), (await clip(t, c.id)).auto);
    const got = (await clip(t, c.id)).auto; t.check('the sliders stay where they were', Object.values((await clip(t, c.id)).adjust).every((v) => !v)); await draw('__b'); await sleep(200);
    t.check('its strength shows at once', await t.ev(() => !!document.querySelector('.slider input[aria-label="Auto adjust"]')));
    await t.ev((id) => epic.editClip(id, (q) => { q.auto = { ...q.auto, all: 0.5 }; }), c.id); await draw('__m'); await t.ev((id) => epic.editClip(id, (q) => { q.auto = { ...q.auto, all: 0 }; }), c.id); await draw('__z');
    const full = await diff('__a', '__b'), half = await diff('__a', '__m'), none = await diff('__a', '__z'); t.measure('Auto adjust: full, half, none', { full, half, none, got }); t.check('half is between, 0 changes nothing', none < 0.3 && half < full && half > none, [none, half, full]);
    await tap(t, /^Auto adjust$/); await sleep(200); t.check('a second tap takes it off', !(await clip(t, c.id)).auto);
    await tap(t, /^Color correction$/); await until(async () => (await clip(t, c.id)).auto?.color === 1); await t.ev((id) => epic.editClip(id, (q) => { Object.assign(q.adjust, { whites: 0.5, blacks: -0.4 }); }), c.id); await sleep(150);
    t.check('one slider goes back by its own sign', await tap(t, /^Reset whites$/) && (await clip(t, c.id)).adjust.whites === 0 && (await clip(t, c.id)).adjust.blacks === -0.4);
    await tap(t, /^Reset$/); await sleep(150); const q = await clip(t, c.id); t.check('Reset clears all of it', !q.auto && Object.values(q.adjust).every((v) => !v), q.adjust); t.check('no complaints', !t.errors.length, t.errors);
  },
  async presets(t) {
    const { c, d } = await phonePic(t); await t.ev((id) => epic.editClip(id, (q) => { Object.assign(q.adjust, { bright: 0.3, clarity: 0.4 }); q.filter = 'film90'; q.filterAmount = 0.6; }), c.id); await open(t, c.id, 'adjust'); await tap(t, /^Presets$/); await sleep(200);
    t.check('it can be saved', await tap(t, /^Save preset$/)); await sleep(200); await open(t, d.id, 'adjust'); await tap(t, /^Presets$/); await sleep(200);
    t.check('and is there for another clip', await tap(t, /^Preset 1/, '.px-preset > button')); await sleep(200); const q = await clip(t, d.id); t.check('which then looks the same', q.adjust.bright === 0.3 && q.adjust.clarity === 0.4 && q.filter === 'film90' && q.filterAmount === 0.6, [q.adjust, q.filter]);
    t.check('it is kept on the device', await t.ev(() => JSON.parse(localStorage.getItem('epic-adjust-presets')).length === 1)); await tap(t, /^Delete Preset 1$/); await sleep(150); t.check('and can be deleted', await t.ev(() => !document.querySelector('.px-preset') && JSON.parse(localStorage.getItem('epic-adjust-presets')).length === 0)); await tap(t, /^Basic$/, '.chips button');
  },
  /** Filters are found by the name known from elsewhere, by their own and by their old one, and a tap shows the strength at once. */
  async found(t) {
    const { c } = await phonePic(t); await t.ev((id) => epic.set({ sel: [id], panel: 'filters', sheet: 'filters' }), c.id); await sleep(600);
    const tabs = await t.ev(() => [...document.querySelectorAll('.fx-tabs button')].map((b) => b.innerText)); t.check('Trending is the first tab', tabs[0] === 'Trending', tabs);
    if (t.d.touch) await tap(t, /^Search$/); await sleep(200); const bad = [], find = async (w) => { await t.ev((w) => { const e = document.querySelector('.fx-find input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, w); e.dispatchEvent(new Event('input', { bubbles: true })); }, w); await sleep(150); return t.ev(() => [...document.querySelectorAll('.fx-grid .fx-tile .tile-name')].slice(0, 3).map((e) => e.textContent)); };
    for (const [w, n] of [['polaroid', 'Instant print'], ['kind light', 'Fair'], ['cyberpunk', 'Cyberpunk'], ['teal and orange', 'Teal & orange'], ['vhs', '90s tape'], ['classic chrome', 'Chrome film'], ['sakura', 'Cherry blossom'], ['matcha', 'Matcha'], ['super 8', '8 mm film'], ['cinematic', 'Cinematic']]) { const got = await find(w); if (!got.includes(n)) bad.push(`${w}: ${got}`); }
    t.check('known, new and old names lead to the filter', !bad.length, bad); await find('matcha'); await t.ev(() => document.querySelector('.fx-grid .fx-tile').click()); await sleep(400); t.check('the tap puts it on', (await clip(t, c.id)).filter === 'matcha');
    t.check('its strength is there at once', await t.ev(() => !!document.querySelector('.fx-bar .slider input[aria-label="Strength"], .insp .slider input[aria-label^="Strength"]'))); t.check('it goes on every clip', await tap(t, /^Apply to all$/) && await t.ev(() => epic.get().project.tracks.flatMap((k) => k.clips).every((x) => x.filter === 'matcha')));
  },
};
