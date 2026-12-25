// Podcast live, from the plugged-in cameras to the timeline. The cameras and microphones are played by the page from the small
// made folder (tests/e2e/make-podcast.mjs): the sound of its microphones, and pictures whose colour tells the time.
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA, OUT, skip, sleep } from '../lib.mjs';
const DIR = path.join(MEDIA, 'podcast'), need = () => { if (!fs.existsSync(path.join(DIR, 'truth.json'))) skip('no test folder: run tests/e2e/make-media.sh'); return JSON.parse(fs.readFileSync(path.join(DIR, 'truth.json'), 'utf8')); };
const until = (t, f, ms = 60000, ...a) => t.page.waitForFunction(f, { timeout: ms, polling: 250 }, ...a), shot = (t, n) => t.page.screenshot({ path: path.join(OUT, `live-${n}.png`) });
const FROM = 24; // second of the made talk at which the recording begins
/** Three cameras and two microphones on one clock. `plug` starts them; they begin at second `from` of the made talk. */
const plug = (t, truth, stretch) => t.ev(async (devs, from, stretch) => {
  localStorage.setItem('epic-try-live', '1'); localStorage.setItem('epic-live-stretch', String(stretch));
  const c = new AudioContext(), T = (globalThis.__talk = { t0: 0, now: () => c.currentTime - T.t0 + from, wav: {} }), out = {}, cams = [];
  for (const n of ['mic-asha.wav', 'mic-ravi.wav']) { const b = await c.decodeAudioData(await (await fetch(`/__media/podcast/${n}`)).arrayBuffer()), d = devs.find((x) => x.name === n); T.wav[n] = { x: b.getChannelData(0), rate: b.sampleRate, at: d.at, k: d.k }; const s = c.createBufferSource(), o = c.createMediaStreamDestination(); s.buffer = b; s.playbackRate.value = 1 / d.k; s.connect(o); out[n] = { s, o, d }; }
  for (let i = 0; i < 3; i++) { const v = document.createElement('canvas'); v.width = 320; v.height = 180; const g = v.getContext('2d'); cams.push({ v, g, s: v.captureStream(15) }); }
  const draw = () => { const n = T.now(), a = Math.floor(n) % 16, b = Math.floor((n % 1) * 16); cams.forEach((k, i) => { k.g.fillStyle = `rgb(${a * 16 + 8},${b * 16 + 8},${40 + i * 80})`; k.g.fillRect(0, 0, 320, 180); }); }; setInterval(draw, 50);
  T.go = () => { T.t0 = c.currentTime + 0.1; for (const { s, d } of Object.values(out)) s.start(T.t0, (from - d.at) / d.k); };
  const list = [['videoinput', 'Desk camera'], ['videoinput', 'Side camera'], ['videoinput', 'Room camera'], ['audioinput', 'Microphone A'], ['audioinput', 'Microphone B']].map(([kind, label], i) => ({ kind, label, deviceId: `d${i}`, groupId: '' }));
  navigator.mediaDevices.enumerateDevices = async () => list;
  navigator.mediaDevices.getUserMedia = async (o) => { const l = []; if (o.video) l.push(cams[+(o.video.deviceId?.exact.slice(1) ?? 0)].s.getVideoTracks()[0].clone()); if (o.audio) l.push(Object.values(out)[+(o.audio.deviceId?.exact.slice(1) ?? 3) - 3].o.stream.getAudioTracks()[0].clone()); return new MediaStream(l); };
}, truth.devices, FROM, stretch);
const toRecording = async (t) => {
  await until(t, () => /Podcast/.test(document.body.innerText)); await t.ui.press(/^Podcast/); await sleep(300); await t.ui.press(/^Record now/); await sleep(300); await shot(t, '0-say'); await t.ui.press(/^Find cameras/); await until(t, () => document.querySelectorAll('.pod-rows li').length === 5); await sleep(900); await shot(t, '1-table');
  await t.ev(() => globalThis.__talk.go()); await t.ui.press(/^Start recording/); await until(t, () => document.querySelector('.live-now'), 20000);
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
      let best = 0, at = 0; const guess = []; for (let g = Math.floor(24 / 16) * 16 + pic - 16; g < 200; g += 16) if (g > 20) guess.push(g);
      let em = 0; for (const v of m) em += v * v; for (const g of guess) { const l = f(w.x, w.rate, (g - 0.5 - 0.3 - w.at) / w.k, R * 1.5); for (let o2 = 0; o2 < R * 0.6; o2++) { let u = 0, e = 0; for (let j = 0; j < m.length; j += 3) { u += m[j] * l[o2 + j]; e += l[o2 + j] ** 2; } const v = u / Math.sqrt((em / 3) * e + 1e-9); if (v > best) { best = v; at = g - 0.3 + o2 / R; } } }
      out.tried = [...(out.tried ?? []), [name, em, best, at, r.x.length, r.rate, r.skip]];
      if (em > 0.5 && best > 0.5) { heard.push([name, at, best]); }
    }
    out.push({ start: c.start, dur: c.dur, cam, pic, heard, tried: out.tried }); out.tried = [];
  }
  return out;
});

export default {
  wholeWay: Object.assign(async (t) => {
    if (t.d.w < 860) skip('made for laptops'); const truth = need(); fs.mkdirSync(OUT, { recursive: true }); await plug(t, truth, 40); await toRecording(t); await sleep(3000); await shot(t, '2-recording');
    await until(t, () => /are edited/.test(document.querySelector('.live-now')?.innerText ?? ''), 160000); t.measure('firstEditAt', await t.ev(() => globalThis.__talk.now())); t.check('edited while it still records', await t.ev(() => /^Recording/.test(document.querySelector('.pod h2').innerText))); await shot(t, '3-edited');
    await until(t, () => globalThis.__talk.now() > 178, 200000); await t.ui.press(/^Stop recording/); const at = Date.now(); await until(t, () => document.querySelector('.pod-done'), 120000); t.measure('finishMs', Date.now() - at); await sleep(300); await shot(t, '4-done'); t.measure('said', await t.ev(() => document.querySelector('.pod').innerText.replace(/\n+/g, ' | '))); await t.ui.press(/^Open the timeline/); await sleep(1500); await shot(t, '5-timeline');
    const p = await t.ev(() => { const p = epic.get().project; return { files: p.assets.map((a) => [a.name, a.duration]), angles: p.angles, main: p.tracks.find((x) => x.kind === 'main').clips.map((c) => [c.assetId, c.in, c.span, c.start]), tracks: p.tracks.map((x) => [x.kind, x.clips.length]) }; }); t.measure('files', p.files.map(([n, d]) => `${n} ${d.toFixed(1)}`).join(', ')); t.measure('tracks', JSON.stringify(p.tracks));
    const real = await truthOf(t); fs.writeFileSync(path.join(OUT, 'live-truth.json'), JSON.stringify({ real, p })); const off = real.flatMap((c) => c.heard.map(([, at]) => ((at - c.pic + 8 + 160) % 16) - 8)).map((x) => x * 1000).sort((a, b) => a - b), mid = off[off.length >> 1];
    t.measure('pictureToSoundMs', off.map((x) => Math.round(x)).join(' ')); t.check('found the sound of most shots', off.length > real.length * 0.7, `${off.length} of ${real.length}`); t.check('picture and sound together', Math.abs(mid) < 80 && off.every((x) => Math.abs(x - mid) < 120), mid);
    // From the sound: which seconds of the talk are in, who is seen, and whether anything is there twice or missing.
    const shots = real.filter((c) => c.heard.length).map((c) => ({ a: c.heard[0][1] - c.dur / 2, b: c.heard[0][1] + c.dur / 2, cam: c.cam })), talk = truth.says.filter((x) => x.kind === 'talk'); let one = 0, good = 0, twice = 0; shots.sort((a, b) => a.a - b.a).forEach((s, i) => { if (i) twice += Math.max(0, shots[i - 1].b - s.a); for (let x = s.a; x < s.b; x += 0.1) { const on = new Set(talk.filter((y) => y.a <= x && y.b > x).map((y) => y.who)); if (on.size === 1) { one++; if (s.cam === 2 || on.has(s.cam)) good++; } } });
    const all = talk.filter((x) => x.b < Math.min(truth.end, 176)), over = (a, b) => shots.reduce((q, s) => q + Math.max(0, Math.min(b, s.b) - Math.max(a, s.a)), 0), miss = all.filter((x) => x.b - x.a - over(x.a, x.b) > 0.3); t.measure('rightPerson', good / one); t.check('the right person', good / one > 0.9, good / one); t.measure('twiceSeconds', twice); t.check('nothing twice', twice < 0.5, twice); t.measure('missing', `${miss.length} of ${all.length}: ${miss.map((x) => `${x.a.toFixed(0)}`).join(' ')}`); t.check('nothing lost', miss.length <= all.length * 0.02, miss.length);
    t.check('the recording is no longer marked as cut off', (await t.ev(async () => { let n = 0; const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('live'); for await (const h of d.values()) { try { await h.getFileHandle('about.json'); n++; } catch { /* finished */ } } return n; })) === 0);
  }, { open: { editor: false } }),
  /** The tab is gone in the middle: what was recorded is still there, and becomes a cut. */
  closedTab: Object.assign(async (t) => {
    if (t.d.w < 860) skip('made for laptops'); const truth = need(); await plug(t, truth, 25); await toRecording(t); const begun = await t.ev(() => globalThis.__talk.now()); await until(t, () => globalThis.__talk.now() > 92, 120000); const at = await t.ev(() => globalThis.__talk.now());
    const c = await t.page.createCDPSession(); await c.send('Page.crash').catch(() => {}); void c; await sleep(500); const url = t.page.url(); void url;
    t.measure('recorded', at - begun); t.note = 'opened again';
    const page = await t.page.browserContext().newPage(); await page.goto(url); await page.waitForFunction(() => /Podcast/.test(document.body.innerText), { timeout: 60000 }); const press = (r) => page.evaluate((s) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(s).test(x.innerText.trim())); b?.click(); return !!b; }, r);
    await press('^Podcast'); await sleep(400); await press('^Record now'); await page.waitForFunction(() => document.querySelector('.live-back'), { timeout: 10000 }); await page.screenshot({ path: path.join(OUT, 'live-6-back.png') }); t.measure('says', await page.evaluate(() => document.querySelector('.live-back').innerText)); await press('^Bring it back'); await page.waitForFunction(() => document.querySelector('.pod-done'), { timeout: 120000 }); await page.screenshot({ path: path.join(OUT, 'live-7-again.png') });
    const p = await page.evaluate(() => { const p = epic.get().project; return { files: p.assets.map((a) => [a.name, a.duration]), clips: p.tracks.find((x) => x.kind === 'main').clips.length }; }); t.measure('files', p.files.map(([n, d]) => `${n} ${d.toFixed(1)}`).join(', '));
    const sums = {}; for (const [n, d] of p.files) { const k = n.slice(0, 4); sums[k] = (sums[k] ?? 0) + d; } const parts = new Set(p.files.map(([n]) => n.match(/(\d{3})\./)[1])).size; for (const [k, d] of Object.entries(sums)) t.check(`${k}: all but the last 5 seconds`, d - (parts - 1) * 3 > at - begun - 5, d - (parts - 1) * 3 - (at - begun)); t.check('and it is a cut', p.clips > 1, p.clips);
  }, { open: { editor: false } }),
};
