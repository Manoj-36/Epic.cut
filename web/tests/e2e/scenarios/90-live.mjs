// Podcast live, from the plugged-in cameras to the timeline. The cameras and microphones are played by the page from the small
// made folder (tests/e2e/make-podcast.mjs): the sound of its microphones, and pictures whose colour tells the time.
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA, OUT, skip, sleep } from '../lib.mjs';
const DIR = path.join(MEDIA, 'podcast'), need = () => { if (!fs.existsSync(path.join(DIR, 'truth.json'))) skip('no test folder: run tests/e2e/make-media.sh'); return JSON.parse(fs.readFileSync(path.join(DIR, 'truth.json'), 'utf8')); };
const until = (t, f, ms = 60000, ...a) => t.page.waitForFunction(f, { timeout: ms, polling: 250 }, ...a), shot = (t, n) => t.page.screenshot({ path: path.join(OUT, `live-${n}.png`) });
import { score } from '../../podcast/switch-run.ts';
const KILL = Number(process.env.EPIC_KILL) || 55 + Math.random() * 30 /* second of the made talk at which the tab is ended */, FROM = 20; // second of the made talk at which the recording begins
/** Three cameras and two microphones on one clock. `plug` starts them; they begin at second `from` of the made talk. */
const plug = (t, truth, stretch) => t.ev(async (devs, from, stretch) => {
  localStorage.setItem('epic-try-live', '1'); localStorage.setItem('epic-live-stretch', String(stretch));
  // Like a real device: everything says when it was taken, also when a busy computer hands it over late.
  const T = (globalThis.__talk = { t0: 0, now: () => (T.t0 ? (performance.now() - T.t0) / 1000 + from : 0), wav: {} }), c = new OfflineAudioContext(1, 1, 48000), out = {}, cams = [], make = (kind) => { const g = new MediaStreamTrackGenerator({ kind }); return { g, w: g.writable.getWriter() }; };
  for (const n of ['mic-asha.wav', 'mic-ravi.wav']) { const b = await c.decodeAudioData(await (await fetch(`/__media/podcast/${n}`)).arrayBuffer()), d = devs.find((x) => x.name === n); T.wav[n] = { x: b.getChannelData(0), rate: b.sampleRate, at: d.at, k: d.k }; out[n] = make('audio'); }
  for (let i = 0; i < 3; i++) { const v = new OffscreenCanvas(320, 180); cams.push({ v, x: v.getContext('2d'), ...make('video') }); }
  const N = 960; let heard = Math.floor(performance.now() / 20), seen = Math.floor((performance.now() * 15) / 1000);
  let tick = performance.now(); T.still = []; // when the page itself, and with it the made devices, stood still
  setInterval(() => {
    const now = performance.now(), talk = (ms) => (T.t0 && ms >= T.t0 ? (ms - T.t0) / 1000 + from : -1);
    if (T.t0 && now - tick > 150) T.still.push([+talk(now).toFixed(2), Math.round(now - tick)]); tick = now;
    for (; (heard + 1) * 20 <= now; heard++) for (const [n, o] of Object.entries(out)) { const w = T.wav[n], data = new Float32Array(N), t = talk(heard * 20); for (let i = 0; i < N; i++) { const p = ((t + i / 48000 - w.at) / w.k) * w.rate, j = Math.floor(p); data[i] = t < 0 ? (Math.random() - 0.5) * 0.002 : (w.x[j] ?? 0) * (1 - p + j) + (w.x[j + 1] ?? 0) * (p - j); } void o.w.write(new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: N, numberOfChannels: 1, timestamp: heard * 20000, data })).catch(() => {}); }
    for (; ((seen + 1) * 1000) / 15 <= now; seen++) { const ms = ((seen + 1) * 1000) / 15 /* handed over when it was taken, not a picture later */, t = Math.max(0, talk(ms)), a = Math.floor(t) % 16, b = Math.floor((t % 1) * 16); cams.forEach((k, i) => { k.x.fillStyle = `rgb(${a * 16 + 8},${b * 16 + 8},${40 + i * 80})`; k.x.fillRect(0, 0, 320, 180); void k.w.write(new VideoFrame(k.v, { timestamp: ms * 1000 })).catch(() => {}); }); }
  }, 10);
  T.go = () => { T.t0 = performance.now() + 100; };
  const list = [['videoinput', 'Desk camera'], ['videoinput', 'Side camera'], ['videoinput', 'Room camera'], ['audioinput', 'Microphone A'], ['audioinput', 'Microphone B']].map(([kind, label], i) => ({ kind, label, deviceId: `d${i}`, groupId: '' }));
  navigator.mediaDevices.enumerateDevices = async () => list;
  navigator.mediaDevices.getUserMedia = async (o) => { const l = []; if (o.video) l.push(cams[+(o.video.deviceId?.exact.slice(1) ?? 0)].g.clone()); if (o.audio) l.push(Object.values(out)[+(o.audio.deviceId?.exact.slice(1) ?? 3) - 3].g.clone()); return new MediaStream(l); };
}, truth.devices, FROM, stretch);
const toRecording = async (t) => {
  await until(t, () => /Podcast/.test(document.body.innerText)); await t.ui.press(/^Podcast/); await sleep(300); await t.ui.press(/^Record now/); await sleep(300); await shot(t, '0-say'); await t.ui.press(/^Find cameras/); await until(t, () => document.querySelectorAll('.pod-rows li').length === 5); await sleep(900); await shot(t, '1-table');
  await t.ev(() => globalThis.__talk.go()); await t.ui.press(/^Start recording/); await until(t, () => document.querySelector('.live-now'), 30000);
};
/** What every clip of the programme really shows and lets hear, in seconds of the made talk. */
const truthOf = (t) => t.ev(async () => {
  const p = epic.get().project, main = p.tracks.find((x) => x.kind === 'main').clips, T = globalThis.__talk, out = [];
  for (const c of main) {
    const x = c.start + c.dur / 2, q = await globalThis.T.pixels(x, 32, 18), d = q.data ?? q, i = 4 * (9 * 32 + 16), a = Math.round((d[i] - 8) / 16), b = Math.round((d[i + 1] - 8) / 16), cam = Math.round((d[i + 2] - 40) / 80), pic = a + (b + 0.5) / 16, heard = [];
    for (const tr of p.tracks) if (tr.kind === 'audio') for (const s of tr.clips) if (s.start <= x && s.start + s.dur > x) {
      const name = /mic4/.test(p.assets.find((y) => y.id === s.assetId).name) ? 'mic-asha.wav' : 'mic-ravi.wav', w = T.wav[name], r = await epic.player.piece(s.assetId, s.in + x - s.start - 0.5, s.in + x - s.start + 0.5); if (!r) continue;
      // Where in the made sound this second lies: loudness first, then the samples, 4000 a second.
      const R = 4000, f = (y, rate, from, n) => { const o = new Float32Array(n), step = rate / R; for (let j = 0; j < n; j++) { let v = 0; const e = Math.floor((from + j / R) * rate); for (let k = 0; k < step; k++) v += y[e + k] ?? 0; o[j] = v; } return o; }, m = f(r.x, r.rate, r.skip, R * 0.9);
      let best = 0, at = 0; const guess = []; for (let g = Math.floor(24 / 16) * 16 + pic - 16; g < 200; g += 16) if (g > 15) guess.push(g);
      let em = 0; for (const v of m) em += v * v; for (const g of guess) { const l = f(w.x, w.rate, (g - 0.5 - 0.3 - w.at) / w.k, R * 1.5); for (let o2 = 0; o2 < R * 0.6; o2++) { let u = 0, e = 0; for (let j = 0; j < m.length; j += 3) { u += m[j] * l[o2 + j]; e += l[o2 + j] ** 2; } const v = u / Math.sqrt((em / 3) * e + 1e-9); if (v > best) { best = v; at = g - 0.3 + o2 / R; } } }
      out.tried = [...(out.tried ?? []), [name, em, best, at, r.x.length, r.rate, r.skip]];
      if (em > 0.5 && best > 0.5) { heard.push([name, at, best]); }
    }
    out.push({ start: c.start, dur: c.dur, cam, pic, heard, tried: out.tried }); out.tried = [];
  }
  return out;
});

/** The desk itself: which camera the programme really shows, by the colour of its picture, and the switches made so far. */
const watch = (t) => t.ev(async () => {
  const { mixer } = await import('/src/ui/podcast/tape.ts'), T = globalThis.__talk; globalThis.__seen = []; globalThis.__shift = T.now() - mixer.now();
  setInterval(() => { const c = document.querySelector('.mixer-air canvas'); if (!c) return; const d = c.getContext('2d').getImageData(240, 135, 1, 1).data, now = T.now(), pic = Math.round((d[0] - 8) / 16) + (Math.round((d[1] - 8) / 16) + 0.5) / 16; globalThis.__seen.push([now, Math.round((d[2] - 40) / 80), (((now - pic) % 16) + 16) % 16]); }, 200);
});
const switches = (t) => t.ev(async () => { const top = await (await navigator.storage.getDirectory()).getDirectoryHandle('live'); for await (const h of top.values()) { try { return { shift: globalThis.__shift, seen: globalThis.__seen, log: JSON.parse(await (await (await h.getFileHandle('switches.json')).getFile()).text()) }; } catch { /* another one */ } } return null; });

export default {
  wholeWay: Object.assign(async (t) => {
    if (t.d.w < 860) skip('made for laptops'); const truth = need(); fs.mkdirSync(OUT, { recursive: true }); await plug(t, truth, 20); await toRecording(t); await watch(t); await sleep(9000); await shot(t, '2-recording');
    await until(t, () => /are edited/.test(document.querySelector('.live-now')?.innerText ?? ''), 160000); t.measure('firstEditAt', await t.ev(() => globalThis.__talk.now())); t.check('edited while it still records', await t.ev(() => /^Recording/.test(document.querySelector('.pod h2').innerText))); await shot(t, '3-edited');
    await until(t, () => globalThis.__talk.now() > 112, 200000);
    const w = await switches(t), c3 = (s) => (s === 'camera:2' ? 'wide' : s), log = w.log.map((x) => ({ ...x, t: x.t + w.shift, source: c3(x.source) })), S = score({ ...truth, start: Math.max(truth.start ?? 0, FROM) }, log, 109, FROM + 1); t.measure('live', JSON.stringify({ person: S.person, wide: S.wide, changes: S.want, inTime: S.inTime, off: S.off.join(' '), cuts: S.cuts, clean: S.clean, short: S.short }));
    t.check('live: the right person', S.person > 0.9, S.person); t.check('live: in time', S.inTime >= S.want * 0.9, `${S.inTime} of ${S.want}`); t.check('live: no short shot', S.short === 0);
    const lag = w.seen.map((x) => x[2]).sort((a, b) => a - b), mid1 = lag[lag.length >> 1], at1 = (x) => { let r = 0; log.forEach((y) => { if (y.t <= x) r = y.source === 'wide' ? 2 : Number(y.source.split(':')[1]); }); return r; }, same = w.seen.filter(([now, cam, l]) => cam === at1(now - l) || cam === at1(now - l - 0.15) || cam === at1(now - l + 0.15)).length / w.seen.length; t.measure('programme', JSON.stringify({ behind: mid1, most: lag.at(-1), sameAsLog: same })); t.check('the programme shows what the switches say', same > 0.95, same);
    await t.ui.press(/^Stop recording/); const at = Date.now(); await until(t, () => document.querySelector('.pod-done'), 120000); t.measure('finishMs', Date.now() - at); await sleep(300); await shot(t, '4-done'); t.measure('said', await t.ev(() => document.querySelector('.pod').innerText.replace(/\n+/g, ' | '))); await t.ui.press(/^Open the timeline/); await sleep(1500); await shot(t, '5-timeline');
    const p = await t.ev(() => { const p = epic.get().project; return { files: p.assets.map((a) => [a.name, a.duration]), angles: p.angles, main: p.tracks.find((x) => x.kind === 'main').clips.map((c) => [c.assetId, c.in, c.span, c.start]), tracks: p.tracks.map((x) => [x.kind, x.clips.length]) }; }); t.measure('files', p.files.map(([n, d]) => `${n} ${d.toFixed(1)}`).join(', ')); t.measure('tracks', JSON.stringify(p.tracks));
    const real = await truthOf(t); fs.writeFileSync(path.join(OUT, 'live-truth.json'), JSON.stringify({ real, p })); const off = real.flatMap((c) => c.heard.map(([, at]) => ((at - c.pic + 8 + 160) % 16) - 8)).map((x) => x * 1000).sort((a, b) => a - b), mid = off[off.length >> 1];
    t.measure('pageStoodStill', JSON.stringify((await t.ev(() => globalThis.__talk.still)).sort((a, b) => b[1] - a[1]).slice(0, 12))); t.measure('farShots', JSON.stringify(real.filter((c) => !c.heard.length || c.heard.some(([, at]) => Math.abs(((at - c.pic + 8 + 160) % 16) - 8) > 0.25)).map((c) => [c.start, c.dur, c.cam, c.pic, c.heard]))); t.measure('pictureToSoundMs', off.map((x) => Math.round(x)).join(' ')); t.check('found the sound of most shots', off.length > real.length * 0.7, `${off.length} of ${real.length}`); t.check('picture and sound together', Math.abs(mid) < 80 && off.every((x) => Math.abs(x - mid) < 120), mid);
    // From the sound: which seconds of the talk are in, who is seen, and whether anything is there twice or missing.
    const shots = real.filter((c) => c.heard.length).map((c) => ({ a: c.heard[0][1] - c.dur / 2, b: c.heard[0][1] + c.dur / 2, cam: c.cam })), talk = truth.says.filter((x) => x.kind === 'talk'); let one = 0, good = 0, twice = 0; shots.sort((a, b) => a.a - b.a).forEach((s, i) => { if (i) twice += Math.max(0, shots[i - 1].b - s.a); for (let x = s.a; x < s.b; x += 0.1) { const on = new Set(talk.filter((y) => y.a <= x && y.b > x).map((y) => y.who)); if (on.size === 1) { one++; if (s.cam === 2 || on.has(s.cam)) good++; } } });
    const all = talk.filter((x) => x.b < Math.min(truth.end, 110)), over = (a, b) => shots.reduce((q, s) => q + Math.max(0, Math.min(b, s.b) - Math.max(a, s.a)), 0), miss = all.filter((x) => x.b - x.a - over(x.a, x.b) > 0.3); t.measure('rightPerson', good / one); t.check('the right person', good / one > 0.9, good / one); t.measure('twiceSeconds', twice); t.check('nothing twice', twice < 0.5, twice); t.measure('missing', `${miss.length} of ${all.length}: ${miss.map((x) => `${x.a.toFixed(0)}`).join(' ')}`); t.check('nothing lost', miss.length <= all.length * 0.02, miss.length);
    t.check('the recording is no longer marked as cut off', (await t.ev(async () => { let n = 0; const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('live'); for await (const h of d.values()) { try { await h.getFileHandle('about.json'); n++; } catch { /* finished */ } } return n; })) === 0);
  }, { open: { editor: false } }),
  /** A tap takes over, a key hands back; the project keeps it. */
  byHand: Object.assign(async (t) => {
    if (t.d.w < 860) skip('made for laptops'); const truth = need(); await plug(t, truth, 20); await toRecording(t); await watch(t); await sleep(9000); const shown = () => t.ev(async () => { const { mixer } = await import('/src/ui/podcast/tape.ts'); return [mixer.shown(), mixer.now() - mixer.shown()]; }), [a, late] = await shown(); await t.page.click('.mixer-cams button:nth-child(3)'); await sleep(1200); await shot(t, '2b-hand'); t.check('says who chose', await t.ev(() => /chosen by you/.test(document.querySelector('.mixer-air').innerText))); await sleep(9000); const [b] = await shown(); await t.page.keyboard.press('0'); t.measure('behindLife', late); await sleep(14000);
    const w = await switches(t), i = w.log.findIndex((x) => x.hand), on = w.log[i], off = w.log[i + 1]; t.measure('switches', w.log.map((x) => `${x.t} ${x.source}${x.hand ? ' hand' : ''}`).join(', ')); t.check('on until handed back', on?.source === 'camera:2' && on.t >= a - 0.1 && on.t < a + 1.2 && off && off.t >= b - 0.1, `${on?.t} to ${off?.t}, tapped at ${a.toFixed(1)}, back at ${b.toFixed(1)}`);
    await t.ui.press(/^Stop recording/); await until(t, () => document.querySelector('.pod-done'), 120000); const cams = await t.ev((x, y) => { const p = epic.get().project; return p.tracks.find((q) => q.kind === 'main').clips.flatMap((c) => { const g = p.angles.find((q) => q.assetId === c.assetId), s = g ? g.at + c.in * g.k : 0, e = s + c.dur; return !g ? [[c.kind, c.start, c.dur]] : e > x + 0.3 && s < y - 0.3 ? [[+s.toFixed(1), +e.toFixed(1), g.source]] : []; }); }, on.t, off.t); t.measure('inProject', JSON.stringify(cams)); t.check('the project keeps the camera', cams.length > 0 && cams.every((c) => c[2] === 'camera:2'));
  }, { open: { editor: false } }),
  /** The tab is gone in the middle: what was recorded is still there, and becomes a cut. */
  closedTab: Object.assign(async (t) => {
    if (t.d.w < 860) skip('made for laptops'); const truth = need(); await plug(t, truth, 25); await toRecording(t); const begun = await t.ev(() => globalThis.__talk.now()); await until(t, (s) => globalThis.__talk.now() > s, 120000, KILL); await sleep(Math.random() * 1000); const at = await t.ev(() => globalThis.__talk.now()), w = await switches(t);
    const c = await t.page.createCDPSession(); void c.send('Page.crash').catch(() => {}); /* a page that is gone does not answer */ await sleep(1500); const url = t.page.url(); void url;
    t.measure('recorded', at - begun); t.note = 'opened again';
    const page = await t.page.browserContext().newPage(); await page.goto(url); await page.waitForFunction(() => /Podcast/.test(document.body.innerText), { timeout: 60000 }); const press = (r) => page.evaluate((s) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(s).test(x.innerText.trim())); b?.click(); return !!b; }, r);
    await press('^Podcast'); await sleep(400); await press('^Record now'); await page.waitForFunction(() => document.querySelector('.live-back'), { timeout: 10000 }).catch(async (e) => { t.measure('onTheDisk', await page.evaluate(async () => { const o = [], d = await (await navigator.storage.getDirectory()).getDirectoryHandle('live'); for await (const h of d.values()) for await (const f of h.values()) { const x = await f.getFile(); o.push(`${f.name} ${x.size}${/json/.test(f.name) ? ` ${(await x.text()).slice(0, 60)}` : ''}`); } return `${o.join(' | ')} locks ${(await navigator.locks.query()).held.map((l) => l.name)} able ${'MediaStreamTrackProcessor' in globalThis} ${document.body.innerText.slice(0, 300)}`; }).catch((x) => String(x))); throw e; }); await page.screenshot({ path: path.join(OUT, 'live-6-back.png') }); t.measure('says', await page.evaluate(() => document.querySelector('.live-back').innerText)); await press('^Bring it back'); await page.waitForFunction(() => document.querySelector('.pod-done'), { timeout: 120000 }); await page.screenshot({ path: path.join(OUT, 'live-7-again.png') });
    const p = await page.evaluate(() => { const p = epic.get().project; return { files: p.assets.map((a) => [a.name, a.duration]), clips: p.tracks.find((x) => x.kind === 'main').clips.length }; }); t.measure('files', p.files.map(([n, d]) => `${n} ${d.toFixed(1)}`).join(', '));
    const sums = {}; for (const [n, d] of p.files) { const k = n.slice(0, 4); sums[k] = (sums[k] ?? 0) + d; } const parts = new Set(p.files.map(([n]) => n.match(/(\d{3})\./)[1])).size; for (const [k, d] of Object.entries(sums)) t.check(`${k}: all but the last second (and half a second the test needs to end the tab)`, d - (parts - 1) * 3 > at - begun - 1.5, d - (parts - 1) * 3 - (at - begun)); t.check('and it is a cut', p.clips > 1, p.clips);
    const same = await page.evaluate((log) => { const p = epic.get().project; let all = 0, ok = 0; for (const c of p.tracks.find((x) => x.kind === 'main').clips) { const g = p.angles.find((q) => q.assetId === c.assetId); if (!g) continue; const m = g.at + c.in * g.k + c.dur / 2, on = log.findLast((x) => x.t <= m)?.source; all += c.dur; if (on === g.source) ok += c.dur; } return ok / all; }, w.log); t.measure('switches', w.log.length); t.check('the cameras chosen before the tab was gone are in it', same > 0.9, same);
  }, { open: { editor: false } }),
  /** With the cameras and microphones Chrome makes up itself, through the browser's own way: EPIC_ARGS="--use-fake-ui-for-media-stream --use-fake-device-for-media-stream=device-count=2". */
  ownDevices: Object.assign(async (t) => {
    if (t.d.w < 860) skip('made for laptops'); if (!/use-fake-device/.test(process.env.EPIC_ARGS ?? '')) skip('needs EPIC_ARGS, see above'); fs.mkdirSync(OUT, { recursive: true });
    await t.ev(() => { localStorage.setItem('epic-try-live', '1'); localStorage.setItem('epic-live-stretch', '20'); }); await until(t, () => /Podcast/.test(document.body.innerText)); await t.ui.press(/^Podcast/); await sleep(300); await t.ui.press(/^Record now/); await sleep(300); await t.ui.press(/^Find cameras/); await until(t, () => document.querySelectorAll('.pod-rows li').length >= 2); await sleep(1500); await shot(t, '8-own'); t.measure('found', await t.ev(() => [...document.querySelectorAll('.pod-rows b')].map((b) => b.innerText).join(', ')));
    await t.ui.press(/^Start recording/); await until(t, () => document.querySelector('.live-now'), 30000); await sleep(47000); await t.ui.press(/^Stop recording/); await until(t, () => document.querySelector('.pod-done'), 120000); await shot(t, '9-own-done');
    const files = await t.ev(() => epic.get().project.assets.map((a) => [a.name, a.duration, a.width])); t.measure('files', files.map(([n, d, w]) => `${n} ${d.toFixed(1)} ${w}`).join(', ')); const n = new Set(files.map(([x]) => x.split('-')[0])).size; t.check('three files for each device', files.length === n * 3 && n >= 2, files.length); t.check('of the right length', files.filter(([x]) => /00[12]\./.test(x)).every(([, d]) => Math.abs(d - 23) < 1), true);
  }, { open: { editor: false } }),
};
