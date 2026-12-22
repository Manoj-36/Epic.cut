export default {
  async starts(t) {
    t.measure('bootMs', t.boot);
    const r = await t.ev(async () => { const a = await T.imp('code.mp4'); epic.addAssets(a, 'main', 0); await T.flush(); return { a: a[0], n: epic.get().project.tracks[0].clips.length }; });
    t.check('imports a video', r.a?.kind === 'video' && r.a.duration > 9.9, r.a);
    t.check('puts it on the timeline', r.n === 1);
    const s = await t.ev(() => T.look(1));
    t.check('draws a picture', s.sd > 5, s);
    const p = await t.probe();
    t.check('no WebGL errors', p.glErrors.length === 0 && p.lost === false, p);
    t.measure('worker', p);
  },
};
