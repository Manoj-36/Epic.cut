// The export settings under the size button: what a slider says is what the file has.
import fs from 'node:fs';
import path from 'node:path';
import { imp, load, project, put } from '../build.mjs';
import { OUT, probeFile, sleep } from '../lib.mjs';
const stop = (t, label, name) => t.ev((l, n) => { const s = [...document.querySelectorAll('.stops')].find((x) => x.querySelector('b').textContent.startsWith(l)); const b = [...s.querySelectorAll('.stops-names button')].find((x) => x.textContent === n); if (!b) throw new Error(`no stop ${n} at ${l}`); b.click(); }, label, name);
const begin = async (t) => { const [a] = await imp(t, 'b_gravel.mp4'), p = project([a], 1080, 1920); put(p, a, { span: 1, fit: 'cover' }); await load(t, p); await t.ev(() => { localStorage.removeItem('epic.export'); }); await t.ui.press(t.d.touch ? /^Export$/ : /^Export settings/); await sleep(1200); };
export default {
  async stopsReachTheFile(t) {
    await begin(t); const said = () => t.ev(() => document.querySelector('.xport').innerText);
    t.check('recommends 10 for 1080P at 30', /Recommended for this video \(10\)/.test(await said()), await said());
    await stop(t, 'Resolution', '720P'); await sleep(500); t.check('and 5 for 720P', /Recommended for this video \(5\)/.test(await said()));
    await stop(t, 'Frame rate', '24'); await sleep(500); await stop(t, 'Bitrate', '10'); await sleep(500);
    const guess = await t.ev(() => +/size: ([\d.]+) MB/.exec(document.querySelector('.xsize').textContent)?.[1]); t.check('the estimate follows', guess >= 1 && guess < 1.6, guess);
    if (!t.d.touch) t.check('the top bar shows the size', /720P/.test(await t.ev(() => document.querySelector('.size').textContent)));
    if (t.d.touch) await t.ui.press(/^Export$/); else await t.ev(() => [...document.querySelectorAll('.xport .xgo button')].find((b) => b.textContent === 'Export').click());
    await t.page.waitForSelector('.xport.is-done, .xport .xerr', { timeout: 100000 });
    const data = await t.ev(async () => { const v = document.querySelector('.xport video'); if (!v) throw new Error(document.querySelector('.xport').innerText); const b = new Uint8Array(await (await fetch(v.src)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); });
    fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, 'sheet.mp4'); fs.writeFileSync(f, Buffer.from(data, 'base64'));
    const i = probeFile(f), v = i.streams.find((s) => s.codec_type === 'video'), mbps = (i.format.size * 8) / i.format.duration / 1e6;
    t.measure('bit rate', { asked: 10, got: +mbps.toFixed(1), rate: v.avg_frame_rate, size: `${v.width}x${v.height}` });
    t.check('720 by 1280', v.width === 720 && v.height === 1280, v); t.check('24 pictures a second, 24 in all', v.avg_frame_rate === '24/1' && +v.nb_read_frames === 24, v);
    t.check('about 10 Mbps', mbps > 7 && mbps < 13, mbps);
  },
  async startsAtOnce(t) {
    if (!t.d.touch) return; await begin(t); await stop(t, 'Resolution', '480P'); await sleep(400); await t.ui.press(/^Back to the timeline/); t.check('the way back closes it', !(await t.ev(() => epic.get().exportOpen)));
    await t.ui.press(/^Export$/); await sleep(1200); await t.ui.press(/^Export$/); await t.page.waitForSelector('.xport.is-done, .xport .xerr', { timeout: 100000 }); const s = await t.ev(() => document.querySelector('.xport').innerText);
    t.check('ready, 480 wide', /480 by 85\d/.test(s), s); t.check('no complaints', !t.errors.length, t.errors);
  },
  async onlyWhatTheDeviceCan(t) {
    await t.ev(() => { const W = Worker; window.Worker = class extends W { constructor(u, o) { if (/sizes/.test(u)) throw new Error('asked on the page, where the answers are set'); super(u, o); } }; const was = VideoEncoder.isConfigSupported.bind(VideoEncoder); VideoEncoder.isConfigSupported = async (c) => (c.width * c.height > 2.2e6 || c.framerate > 30 || c.bitrate > 25e6 ? { supported: false, config: c } : was(c)); });
    await begin(t); const names = await t.ev(() => [...document.querySelectorAll('.stops')].map((s) => [...s.querySelectorAll('.stops-names button')].map((b) => b.textContent).join())); t.check('leaves out the rest', names.join(' ') === '480P,720P,1080P 24,25,30 5,10,20', names);
  },
};
