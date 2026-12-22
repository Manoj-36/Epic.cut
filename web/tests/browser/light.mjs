// Light copies: made while idle, dropped while busy, right to the frame, used for moving pictures only, back next time.
import { open } from './lib.mjs';
const { p, T, finish } = await open();
await p.evaluate(() => {
  window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  window.told = []; player.remote.w.addEventListener('message', (e) => { if (e.data.type === 'proxy') told.push(e.data.done); });
  window.load = async (id) => { const f = await (await fetch('/tests/media/f-heavy.mp4')).blob(), a = await player.importFile(id, new File([f], 'h.mp4', { type: 'video/mp4' }), 'h.mp4'); const q = model.newProject('t', '16:9'); q.width = 640; q.height = 360; q.assets.push(a); ops.addAsset(q, a, 0); ops.normalize(q); player.resize(640, 360); player.setProject(q, model.projectDuration(q)); return a; };
  window.read = (d) => { let n = 0; for (let i = 0; i < 10; i++) if (d[(20 * 640 + i * 64 + 32) * 4 + 1] > 120) n += 2 ** i; return n; };
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d', { willReadFrequently: true });
  window.onScreen = () => { x.drawImage(player.canvas, 0, 0, 640, 360); return read(x.getImageData(0, 0, 640, 21).data); };
});
await T('is made when nothing else happens, and stops for the person', async () => {
  await load('heavy'); await player.remote.call('lighten', ['heavy']); await sleep(3500); const a = told.length;
  player.play(0); await sleep(1500); const during = told.length; await sleep(900); const still = told.length - during; player.pause();
  for (let i = 0; i < 400 && told.at(-1) !== 1; i++) await sleep(100);
  return { started: a > 0, grewWhilePlaying: still, last: told.at(-1), bad: told.at(-1) === 1 && still <= 1 ? [] : [1] };
});
await T('is used for dragging, and gives the right frames', async () => {
  const bad = [], ms = []; await sleep(300);
  for (const f of [150, 20, 90, 91, 89, 170, 3]) { const t0 = performance.now(); player.seek((f + 0.5) / 30); let got = -1; while (performance.now() - t0 < 4000) { got = onScreen(); if (got === f) break; await sleep(5); } ms.push(Math.round(performance.now() - t0)); if (got !== f) bad.push([f, got]); }
  const i = await player.remote.call('inside'); return { ms, proxies: i.proxies, bad: i.proxies.length ? bad : ['no copy'] };
});
await T('a paused picture comes from the original', async () => { const bad = []; for (const f of [100, 7, 160]) { const got = read(await player.remote.call('pixels', [(f + 0.5) / 30, 640, 360])); if (got !== f) bad.push([f, got]); } return { bad }; });
await T('is found again next time', async () => {
  await player.clear(); told.length = 0; await load('heavy'); for (let i = 0; i < 40 && told.at(-1) !== 1; i++) await sleep(50);
  return { told: told.slice(-2), bad: told.at(-1) === 1 ? [] : [1] };
});
await T('goes away with its file', async () => { await player.forget('heavy'); const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('light'), left = []; for await (const k of d.keys()) left.push(k); return { bad: left }; });
await finish();
