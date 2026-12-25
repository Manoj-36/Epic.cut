// How a drawn picture gets into a video file on this browser: each way tried by itself, in a worker as the app does it.
export default {
  async intoAFrame(t) {
    const r = await t.ev(async () => {
      const work = async () => {
        const out = {}, say = (k, f) => { try { out[k] = f() ?? 'fine'; } catch (e) { out[k] = `${e.name}: ${e.message}`; } }, W = 640, H = 360, at = { timestamp: 0, duration: 33333 };
        const g = new OffscreenCanvas(W, H), gl = g.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }), draw = () => { gl.clearColor(1, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }, flat = new OffscreenCanvas(W, H), x = flat.getContext('2d'); x.fillStyle = 'red'; x.fillRect(0, 0, W, H);
        const px = (f) => { const c = new OffscreenCanvas(8, 8), q = c.getContext('2d'); q.drawImage(f, 0, 0, 8, 8); f.close?.(); return [...q.getImageData(4, 4, 1, 1).data].join(); };
        say('webgl canvas', () => { draw(); return px(new VideoFrame(g, at)); }); say('webgl canvas, flushed', () => { draw(); gl.finish(); return px(new VideoFrame(g, at)); }); say('flat canvas', () => px(new VideoFrame(flat, at)));
        say('webgl canvas, handed over as a picture', () => { draw(); const b = g.transferToImageBitmap(); return px(new VideoFrame(b, at)); }); say('webgl canvas drawn on a flat one', () => { draw(); x.fillStyle = 'blue'; x.fillRect(0, 0, W, H); x.drawImage(g, 0, 0); return px(new VideoFrame(flat, at)); });
        say('read back', () => { draw(); const d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d); return px(new VideoFrame(d, { ...at, format: 'RGBA', codedWidth: W, codedHeight: H })); });
        try { draw(); const b = await createImageBitmap(g); out['webgl canvas, made a picture'] = px(new VideoFrame(b, at)); } catch (e) { out['webgl canvas, made a picture'] = `${e.name}: ${e.message}`; }
        out.can = {}; for (const c of ['avc1.640028', 'avc1.42001f', 'hvc1.1.6.L93.B0', 'vp09.00.31.08']) out.can[c] = (await VideoEncoder.isConfigSupported({ codec: c, width: W, height: H, bitrate: 2e6 }).catch((e) => ({ supported: e.message }))).supported; const x2 = gl.getExtension('WEBGL_debug_renderer_info'); out.chip = x2 && gl.getParameter(x2.UNMASKED_RENDERER_WEBGL); return out;
      };
      const w = new Worker(URL.createObjectURL(new Blob([`(${work})().then((v)=>postMessage(v),(e)=>postMessage(String(e)))`], { type: 'text/javascript' }))); const v = await new Promise((ok) => { w.onmessage = (m) => ok(m.data); w.onerror = (e) => ok(e.message); setTimeout(() => ok('no answer'), 20000); }); w.terminate(); return v;
    });
    t.measure('ways', r); t.check('at least one way works', typeof r === 'object' && Object.values(r).some((x) => /^2[45]\d,/.test(x)), r);
  },
  /** Every look at a video begins with small copies of its pictures. A copy that only takes a point here and there flickers on gravel, leaves or hair, and cuts drown in that. */
  async smallCopies(t) {
    const r = await t.ev(async () => {
      const W = 720, H = 1280, S = 48, big = new OffscreenCanvas(W, H), x = big.getContext('2d'), d = x.createImageData(W, H), out = {}; let n = 1; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
      for (let j = 0; j < H; j += 5) for (let i = 0; i < W; i += 5) { const v = 60 + rnd() * 140; for (let b = 0; b < 5; b++) for (let a = 0; a < 5; a++) { const k = ((j + b) * W + i + a) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255; } } x.putImageData(d, 0, 0);
      const grey = new Uint8Array(W * H * 1.5).fill(128); for (let i = 0; i < W * H; i++) grey[i] = 16 + d.data[i * 4] * 0.859; const yuv = new VideoFrame(grey, { format: 'I420', codedWidth: W, codedHeight: H, timestamp: 0 }); // as a decoder hands it over
      const sd = (c) => { const q = c.getImageData(0, 0, S, S).data; let a = 0, b = 0; for (let i = 0; i < q.length; i += 4) { a += q[i]; b += q[i] * q[i]; } a /= S * S; return +Math.sqrt(b / S / S - a * a).toFixed(1); };
      for (const [name, src] of [['a canvas', big], ['a picture', await createImageBitmap(big)], ['a drawn video picture', new VideoFrame(big, { timestamp: 0 })], ['a video picture', yuv]]) for (const often of [false, true]) for (const q of ['low', 'medium', 'high']) { const c = new OffscreenCanvas(S, S).getContext('2d', { alpha: false, willReadFrequently: often }); c.imageSmoothingQuality = q; c.drawImage(src, 0, 0, S, S); out[`${name}, ${q}${often ? ', read often' : ''}`] = sd(c); }
      return out; // the pattern itself has a spread of 40; its true small copy one of about 10
    });
    t.measure('spread of the small copy', r); const [a] = await t.ev(() => T.imp('track-thing.mp4')), cuts = await t.ev((a) => epic.player.remote.call('cuts', [a.id, 0, a.duration]), a); t.measure('takes ordinary memory for that', await t.ev(() => import('/src/engine/shrinks.ts').then((m) => m.shrinks().willReadFrequently, () => 'not told by the built page'))); t.check('the cut on gravel is found', cuts.length === 1 && Math.abs(cuts[0] - 2.5) < 0.05, cuts);
  },
};
