// Corrections in an edit made from a studied video are remembered on the device, shown, switched off and forgotten.
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { imp, load, project, template } from '../build.mjs';
import { OUT, sleep } from '../lib.mjs';
mkdirSync(OUT, { recursive: true });
const slot = (trans, read) => ({ dur: 2, trans: trans ? { id: trans, dur: 0.4 } : null, kf: {}, effect: '', effectAmount: 0, animLoop: '', flash: false, ...(read === undefined ? {} : { read }) });
const setUp = async (t, from, words = 'HELLO MYSORU') => {
  const [a] = await imp(t, 'hd.mp4'), p = project([a], 1080, 1920);
  template.applyTemplate(p, { v: 1, id: 'x', name: 'x', from, ratio: '9:16', duration: 6, bpm: 0, filter: '', adjust: {}, clipCount: 3, slots: [slot(''), slot('whip', 'whip'), slot('whip', 'whip')], texts: [{ text: words, start: 0.5, end: 2, x: 0.5, y: 0.5, style: { font: 'Poppins', size: 120, weight: 700 }, read: { text: words, font: 'Poppins' } }] }, [a], {}); await load(t, p); await sleep(300);
};
const open = async (t, id) => { await t.ev((id) => epic.set(innerWidth < 900 ? { sheet: id, panel: id } : { panel: id }), id); await sleep(700); };
const rows = (t) => t.ev(() => [...document.querySelectorAll('.fx-learned li span')].map((e) => e.innerText.replace(/\s+/g, ' ')));
const press = (t, re) => t.ev((s) => { const b = [...document.querySelectorAll('button')].find((e) => new RegExp(s).test(e.getAttribute('aria-label') ?? e.title ?? '') || new RegExp(s).test(e.textContent)); b?.scrollIntoView({ block: 'center' }); b?.click(); return !!b; }, re.source);

export default {
  async remembers(t) {
    await setUp(t, 's-one'); await t.ev(() => epic.edit((p) => { for (const k of p.tracks) for (const c of k.clips) if (c.text) c.text.text = 'HELLO MYSURU'; })); await open(t, 'templates');
    let r = await rows(t); t.check('the corrected word is on the list', r.length === 1 && /^mysoru is MYSURU/.test(r[0]), r);
    await t.ev(() => document.querySelector('.fx-learned').scrollIntoView({ block: 'center' })); await sleep(200); await t.page.screenshot({ path: path.join(OUT, `learned-${t.d.w}.png`) });
    const kept = await t.ev(() => JSON.parse(localStorage.getItem('epic-learned'))); t.check('it is kept on the device', kept?.taught?.length === 1 && kept.taught[0].fixes[0].to === 'MYSURU', kept);
    if (t.d.touch) { const small = await t.ev(() => [...document.querySelectorAll('.fx-learned button')].filter((b) => b.getBoundingClientRect().height < 43.5).length); t.check('its buttons are large enough for a finger', small === 0, small); }
    t.check('one lesson is taken out', await press(t, /^Forget that mysoru/)); await sleep(200); r = await rows(t); t.check('and is gone', r.length === 0, r);
    await open(t, 'media'); await open(t, 'templates'); r = await rows(t); t.check('the same edit does not bring it back', r.length === 0, r);
    t.check('no word of it is left in the storage', !/mysuru/i.test(await t.ev(() => localStorage.getItem('epic-learned') ?? '')));
  },
  async forgetsAndStops(t) {
    await setUp(t, 's-two'); await t.ev(() => epic.edit((p) => { for (const k of p.tracks) for (const c of k.clips) { if (c.text) c.text.text = 'HELLO MYSURU'; if (c.trans) c.trans = null; } })); await open(t, 'templates');
    let r = await rows(t); t.check('a transition waits until it was corrected in three videos', r.length === 2 && r.some((x) => /is Plain cut Not used until/.test(x)), r);
    await press(t, /^Forget all$/); await sleep(200); r = await rows(t); t.check('all is forgotten', r.length === 0, r); await t.ev(() => [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Undo').at(-1)?.click()); await sleep(200); r = await rows(t); t.check('and undo brings it back', r.length === 2, r); await press(t, /^Forget all$/);
    await t.ev(() => [...document.querySelectorAll('.toggle')].find((e) => /Learn from/.test(e.textContent)).querySelector('input').click()); await sleep(100);
    await setUp(t, 's-three'); await t.ev(() => epic.edit((p) => { for (const k of p.tracks) for (const c of k.clips) if (c.text) c.text.text = 'HELLO MYSURU'; })); await open(t, 'media'); await open(t, 'templates'); r = await rows(t); t.check('nothing is learned while it is switched off', r.length === 0, r);
    await t.ev(() => localStorage.removeItem('epic-learned'));
  },
};
