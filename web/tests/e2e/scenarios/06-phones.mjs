// Faults seen on virtual phones, acted out here: a video decoder that goes silent (Chrome on Android), and a browser that
// refuses files in its database and in its private folder (Safari on iOS 18, private tabs).
import { model, ops, project, put, imp, load } from '../build.mjs';

/** Reset before its first picture has come out, a decoder never gives one again. First pictures take their time, as on a cheap phone. */
const silent = () => {
  const D = globalThis.VideoDecoder; if (!D) return;
  globalThis.__silenced = 0;
  globalThis.VideoDecoder = class extends D {
    constructor(o) { const own = {}; super({ output: (f) => own.me.pass(f), error: (e) => o.error(e) }); own.me = this; this.o = o; this.held = []; this.given = 0; this.came = 0; }
    pass(f) { if (this.mute) { f.close(); return; } if (this.came) { this.came++; this.o.output(f); return; } this.held.push(f); this.wait ||= setTimeout(() => { this.wait = 0; const l = this.held; this.held = []; this.came += l.length; for (const x of l) this.o.output(x); }, 350); }
    drop() { clearTimeout(this.wait); this.wait = 0; for (const f of this.held) f.close(); this.held = []; }
    decode(k) { this.given++; return super.decode(k); }
    reset() { this.drop(); if (this.given && !this.came) { this.mute = true; globalThis.__silenced++; } this.given = this.came = 0; return super.reset(); }
    close() { this.drop(); return super.close(); }
  };
};

const jump = async (t) => {
  const [a] = await imp(t, 'code.mp4'), p = project([a]); put(p, a, {}); await load(t, p);
  const q = structuredClone(p), c = model.mainTrack(q).clips[0]; c.in = 5; c.span = c.dur = 3; ops.normalize(q); await load(t, q); // trimmed before anything was shown
  const r = await t.ev(async () => { const t0 = performance.now(), n = T.code(await T.pixels(0.01, 640, 360)); return { n, ms: Math.round(performance.now() - t0) }; });
  t.check('the picture is there without Play', r.n === 150, r); t.measure('ms', r.ms);
  const more = await t.ev(async () => { const o = []; for (const x of [2.5, 0.2, 1.8]) { epic.player.seek(x); await new Promise((ok) => setTimeout(ok, 60)); o.push(T.code(await T.pixels(x + 0.005, 640, 360))); } return o; });
  t.check('and after jumps in a row', String(more) === '225,156,204', more);
  const n = await t.probe(); t.check('no decoders pile up', n.maxDecoders <= 4 && !n.decodeErrors, { most: n.maxDecoders, errors: n.decodeErrors });
};
jump.open = { before: silent };
export default { jump };
