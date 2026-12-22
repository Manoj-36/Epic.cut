// Asks for hundreds of moments in random order, at random speed, and checks the frame number drawn into the picture.
//   PUPPETEER=... CHROME=... URL=http://127.0.0.1:5186 node tests/browser/frames.mjs [seed]
import { open } from './lib.mjs';
const { b, p, T, finish } = await open();
const seed = +(process.argv[2] ?? 1), part = process.argv[3] ?? 'all';
await p.evaluate(async (seed) => {
  let s = seed * 7919 + 1; window.rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  window.imp = async (n, id = n) => { const bl = await (await fetch('/tests/media/' + n)).blob(); return player.importFile(id, new File([bl], n, { type: 'video/mp4' }), n); };
  window.show = (pr) => { ops.normalize(pr); player.setProject(pr, model.projectDuration(pr)); };
  window.read = (d, W) => { let n = 0; for (let i = 0; i < 10; i++) { const o = (20 * W + i * 64 + 32) * 4; if (d[o + 1] > 120) n += 2 ** i; } return n; };
  window.code = async (t) => read(await player.remote.call('pixels', [t, 640, 360]), 640);
  window.A = await imp('code.mp4');
  window.fresh = () => { const q = model.newProject('t', '16:9'); q.width = 640; q.height = 360; q.assets.push(A); return q; };
  window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
}, seed);
const run = (n, f) => (part === 'all' || part === n ? T(n, f) : null);

await run('random seeks while others pile up', async () => {
  const q = fresh(); ops.addAsset(q, A, 0); show(q);
  const bad = []; let n = 0;
  for (let i = 0; i < 60; i++) {
    for (let k = Math.floor(rnd() * 6); k > 0; k--) { player.seek(rnd() * 10); if (rnd() < 0.4) await sleep(rnd() * 40); }
    const f = Math.floor(rnd() * 300), got = await code((f + 0.5) / 30); n++;
    if (got !== f) bad.push([f, got]);
  }
  return { n, bad };
});
await run('steps back and forth', async () => {
  const q = fresh(); ops.addAsset(q, A, 0); show(q); const bad = []; let f = 150;
  for (let i = 0; i < 50; i++) { f = Math.min(299, Math.max(0, f + Math.floor(rnd() * 7) - 3)); const got = await code((f + 0.5) / 30); if (got !== f) bad.push([f, got]); }
  for (const e of [299, 298, 0, 299, 1, 297]) { const got = await code((e + 0.5) / 30); if (got !== e) bad.push(['edge', e, got]); }
  return { bad };
});
await run('many pieces of one file, some reversed, some sped up', async () => {
  const q = fresh(), m = model.mainTrack(q), clips = [];
  for (let i = 0; i < 9; i++) { const c = ops.clipFromAsset(A); c.in = Math.floor(rnd() * 240) / 30; c.span = 0.5 + Math.floor(rnd() * 30) / 30; c.speed = [1, 1, 2, 0.5][Math.floor(rnd() * 4)]; c.reverse = rnd() < 0.3; model.retime(c); m.clips.push(c); clips.push(c); }
  show(q); const bad = [], D = model.projectDuration(q);
  for (let i = 0; i < 45; i++) {
    const t = rnd() * D * 0.999, c = m.clips.find((x) => t >= x.start && t < model.clipEnd(x)), st = model.sourceTime(c, t), k = (st * 30) % 1;
    if (k < 0.03 || k > 0.97) continue; // too close to a frame's edge to say which is right
    if (rnd() < 0.3) player.seek(rnd() * D);
    const want = Math.min(299, Math.floor(st * 30)), got = await code(t); if (got !== want) bad.push([+t.toFixed(3), want, got, c.reverse, c.speed]);
  }
  return { bad };
});
await run('playing across cuts shows the right frames', async () => {
  const q = fresh(), m = model.mainTrack(q); ops.addAsset(q, A, 0); ops.split(q, m.clips[0].id, 1); ops.split(q, m.clips[1].id, 1.6); ops.split(q, m.clips[2].id, 5); // 0-1, 1-1.6, 1.6-5, 5-10
  ops.remove(q, [m.clips[2].id]); show(q); // jumps from 1.6 to 5
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d', { willReadFrequently: true });
  player.resize(640, 360); await code(0.01); player.play(0);
  const seen = []; const t0 = performance.now();
  while (player.now() < 3.2 && performance.now() - t0 < 15000) { await new Promise(requestAnimationFrame); const t = player.now(); if (t < 0.05) continue; x.drawImage(player.canvas, 0, 0, 640, 360); const n = read(x.getImageData(0, 0, 640, 21).data, 640); seen.push([t, n]); }
  player.pause();
  const off = seen.map(([t, n]) => { const w = (t < 1.6 ? t : t + 3.4) * 30; return Math.abs(n - w) > 60 ? Math.min(Math.abs(n - (t + 3.4) * 30), Math.abs(n - t * 30)) : w - n; });
  const back = seen.filter(([, n], i) => i && n < seen[i - 1][1]).length, i = await player.remote.call('inside');
  return { looked: seen.length, worst: Math.round(Math.max(...off.map(Math.abs))), wentBack: back, different: new Set(seen.map((s) => s[1])).size, scale: i.scale, bad: back ? ['back'] : [] };
});
await run('mix between two parts of one file', async () => {
  const q = fresh(), m = model.mainTrack(q); ops.addAsset(q, A, 0); ops.split(q, m.clips[0].id, 3); ops.split(q, m.clips[1].id, 6); ops.remove(q, [m.clips[1].id]); m.clips[1].trans = { id: 'wipe', dur: 1 }; show(q);
  const out = []; for (const t of [2.2, 2.51, 3.49, 3.6]) out.push(await code(t));
  const i = await player.remote.call('inside'); const want = [66, null, null, 198]; // the wipe hides which side the code comes from
  return { out, sources: i.sources, bad: out.filter((v, k) => want[k] !== null && v !== want[k]) };
});
await run('graphics chip reset', async () => {
  const q = fresh(); ops.addAsset(q, A, 0); show(q); await code(1.01); await player.remote.call('loseContext'); const a = await code(2.01), c = await code(1.01);
  return { bad: a === 60 && c === 30 ? [] : [a, c] };
});
await run('play, pause and seek at random', async () => {
  const q = fresh(), m = model.mainTrack(q); ops.addAsset(q, A, 0); ops.split(q, m.clips[0].id, 4); m.clips[1].trans = { id: 'mix', dur: 0.6 }; m.clips[1].reverse = true; show(q); const bad = [];
  for (let i = 0; i < 25; i++) { const r = rnd(); if (r < 0.4) player.play(rnd() * 9); else if (r < 0.6) player.pause(); else player.seek(rnd() * 9.9); await sleep(rnd() * 180); }
  player.pause(); for (const f of [10, 60, 100]) { const got = await code((f + 0.5) / 30); if (got !== f) bad.push([f, got]); }
  return { bad };
});
await finish();
