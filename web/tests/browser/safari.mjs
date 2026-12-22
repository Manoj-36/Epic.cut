// Acts like Safari before 26.4: pictures come out of the decoder in decode order, and its queue always reads empty.
// Also a decoder that breaks now and then, and one that is taken away, as phones do with hidden pages.
import { open } from './lib.mjs';
const { p, T, finish } = await open();
await p.evaluate(async () => {
  const { Media, FrameSource, ReverseSource } = await import('/src/engine/media.ts'), Real = window.VideoDecoder;
  window.mode = {}; window.alive = 0; let made = 0;
  window.VideoDecoder = class {
    static isConfigSupported(c) { return Real.isConfigSupported(c); }
    constructor(o) { this.o = o; this.fed = []; this.out = new Map(); made++; this.no = made; this.d = new Real({ output: (f) => { if (mode.order === false) { o.output(f); return; } this.out.set(f.timestamp, f); while (this.fed.length && this.out.has(this.fed[0])) { const t = this.fed.shift(), g = this.out.get(t); this.out.delete(t); o.output(g); } }, error: o.error }); }
    get decodeQueueSize() { return 0; } get state() { return this.d.state; } set ondequeue(f) { this.d.ondequeue = f; }
    configure(c) { this.fed = []; this.d.configure(c); }
    decode(k) { if (mode.fail && Math.random() < mode.fail) { const e = new DOMException('gone', mode.name); this.d.close(); setTimeout(() => this.o.error(e)); return; } this.fed.push(k.timestamp); this.d.decode(k); }
    async flush() { await this.d.flush(); } reset() { this.drop(); this.d.reset(); } close() { this.drop(); this.d.close(); }
    drop() { for (const f of this.out.values()) f.close(); this.out.clear(); this.fed = []; }
  };
  const c = new OffscreenCanvas(640, 360).getContext('2d', { willReadFrequently: true });
  window.num = (s) => { if (!s) return -1; c.drawImage(s.img, 0, 0, 640, 360); const d = c.getImageData(0, 20, 640, 1).data; let n = 0; for (let i = 0; i < 10; i++) if (d[(i * 64 + 32) * 4 + 1] > 110) n += 2 ** i; return n; };
  window.src = async (n, back) => { const m = await Media.open(new File([await (await fetch('/tests/media/' + n)).blob()], n, { type: 'video/mp4' }), n); return back ? new ReverseSource(m, 640) : new FrameSource(m, 3); };
});
const files = ['f-deepb.mp4', 'code.mp4', 'f-vfr.mp4'];
for (const n of files) await T(`decode order, ${n}`, async (n) => {
  mode = { order: true }; const s = await src(n), bad = [], N = n === 'code.mp4' ? 300 : 178, real = (f) => { if (n === 'f-vfr.mp4') while (f % 7 === 3 || (f >= 60 && f <= 75)) f--; return f; };
  for (let i = 0; i < 40; i++) { const f = Math.floor(Math.random() * N), t = (f + 0.5) / 30; await s.exact(t); const g = num(s.best(t)); if (g !== real(f)) bad.push([f, g]); }
  for (let f = 40; f < 100; f++) { const t = (f + 0.5) / 30; await s.exact(t); const g = num(s.best(t)); if (g !== real(f)) bad.push(['run', f, g]); }
  s.close(); return { bad };
}, n);
await T('decode order, backwards', async () => { const s = await src('f-deepb.mp4', true), bad = []; for (let f = 170; f > 100; f -= 3) { const t = (f + 0.5) / 30; await s.exact(t); const g = num(s.best(t)); if (g !== f) bad.push([f, g]); } s.close(); return { bad }; });
for (const name of ['EncodingError', 'QuotaExceededError']) await T(`decoder lost now and then (${name})`, async (name) => {
  mode = { order: true, fail: 0.004, name }; const s = await src('code.mp4'), bad = []; let odd = 0;
  for (let i = 0; i < 40; i++) { const f = Math.floor(Math.random() * 300), t = (f + 0.5) / 30, a = performance.now(); await s.exact(t); if (performance.now() - a > 4000) bad.push(['slow', f]); const g = num(s.best(t)); if (g !== f) { odd++; if (name[0] === 'Q') bad.push([f, g]); } }
  mode.fail = 0; await s.exact(1.01); await s.exact(8.01); if (num(s.best(8.01)) !== 240) bad.push('did not recover'); s.close(); return { odd, bad };
}, name);
await finish();
