import { add, imp, load, model, ops, project, put, text } from '../build.mjs';
const clips = (t) => t.ev(() => epic.get().project.tracks.map((k) => [k.kind, k.clips.map((c) => [+c.start.toFixed(3), +c.dur.toFixed(3), c.id])]));
const mainOf = async (t) => (await clips(t)).find((k) => k[0] === 'main')[1];
const base = async (t, n = 3) => { const [a] = await imp(t, 'code.mp4'); const p = project([a]); const cs = Array.from({ length: n }, (_, i) => put(p, a, { in: i, span: 2 })); await load(t, p); return { p, a, cs }; };
const seek = (t, s) => t.ev(async (x) => { epic.player.seek(x); await T.flush(); }, s);
export default {
  async splitDeleteUndo(t) {
    await base(t);
    await seek(t, 3); await t.ev(() => epic.act.split()); await t.ev(() => T.flush());
    t.check('split makes four clips', (await mainOf(t)).length === 4);
    const code = await t.ev(async () => T.code(await T.pixels(3.01, 640, 360)));
    t.check('the picture at the cut is unchanged', code === 60, code);
    await t.ev(() => epic.act.remove());
    const m = await mainOf(t); t.check('delete closes the gap', m.length === 3 && m.every((c, i) => !i || Math.abs(c[0] - m[i - 1][0] - m[i - 1][1]) < 1e-6), m);
    await t.ev(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }))); await t.ev(() => T.flush());
    t.check('undo brings it back', (await mainOf(t)).length === 4);
    await t.ev(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true })));
    t.check('redo takes it away again', (await mainOf(t)).length === 3);
  },
  async moveDuplicateReorder(t) {
    const { cs } = await base(t);
    await t.ev((id) => epic.edit((p) => epic.ops.move(p, id, 0, 'main', 2)), cs[0].id);
    t.check('first clip is now last', (await mainOf(t)).at(-1)[2] === cs[0].id);
    await t.ev((id) => { epic.set({ sel: [id] }); epic.act.duplicate(); }, cs[1].id);
    t.check('duplicate sits next to its source', (await mainOf(t)).length === 4 && (await mainOf(t))[0][2] === cs[1].id);
    await t.ev((id) => { epic.set({ sel: [id] }); epic.act.toOverlay(); }, cs[1].id);
    const k = await clips(t); t.check('moves up to an overlay track', k.some((x) => x[0] === 'overlay' && x[1][0][2] === cs[1].id), k);
  },
  async trims(t) {
    const { cs } = await base(t);
    await t.ev((id) => epic.edit((p) => { epic.ops.trim(p, id, 'l', 0.5); epic.ops.trim(p, id, 'r', -0.5); }), cs[1].id);
    const m = await mainOf(t); t.check('length and place follow', Math.abs(m[1][1] - 1) < 1e-6 && Math.abs(m[2][0] - 3) < 1e-6, m);
    const code = await t.ev(async () => T.code(await T.pixels(2.01, 640, 360)));
    t.check('shows the right source frame after the trim', code === 45, code);
  },
  /** A split that cannot happen must not touch the history. */
  async failedSplitKeepsHistory(t) {
    await base(t);
    await seek(t, 3); await t.ev(() => { epic.act.split(); epic.act.remove(); });
    await t.ev(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true })));
    const b = await t.ev(() => [epic.get().past.length, epic.get().future.length]);
    await seek(t, 0); await t.ev(() => epic.act.split());
    const a = await t.ev(() => [epic.get().past.length, epic.get().future.length]);
    const redone = await t.ev(() => { dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true })); return epic.get().project.tracks[0].clips.length; });
    t.check('history is the same length', a[0] === b[0] && a[1] === b[1], { before: b, after: a });
    t.check('redo still redoes the real edit', redone === 3, redone);
  },
  /** Undo, add a file, redo: the file must still be in the library. */
  async importSurvivesRedo(t) {
    await base(t);
    await t.ev(() => { epic.act.duplicate(); dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true })); });
    const r = await t.ev(async () => { const [a] = await T.imp('tone.mp3'); const before = epic.get().project.assets.length; dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true })); return { before, after: epic.get().project.assets.length, there: epic.get().project.assets.some((x) => x.id === a.id) }; });
    t.check('the new file is still in the library after redo', r.there, r);
  },
  async undoStepsPerGesture(t) {
    const { cs } = await base(t);
    const n = await t.ev((id) => { const a = epic.get().past.length; for (let i = 0; i < 40; i++) epic.edit((p) => { p.tracks[0].clips.find((c) => c.id === id).scale = 1 + i / 100; }, 'scale'); return epic.get().past.length - a; }, cs[0].id);
    t.check('one slider drag is one undo step', n === 1, n);
  },
  /** Playhead must come back inside the project when the project gets shorter. */
  async playheadAfterShorter(t) {
    const { cs } = await base(t);
    await seek(t, 5.5);
    const r = await t.ev(async (ids) => { epic.edit((p) => epic.ops.remove(p, ids)); await T.flush(); return { now: epic.player.now(), dur: epic.player.duration }; }, [cs[1].id, cs[2].id]);
    t.check('playhead is not past the end', r.now <= r.dur + 1e-6, r);
  },
  async deleteFileInUse(t) {
    const { a } = await base(t);
    const r = await t.ev(async (id) => { epic.player.play(0); await new Promise((q) => setTimeout(q, 500)); await epic.player.remote.call('forget', [id]); await new Promise((q) => setTimeout(q, 700)); epic.player.pause(); await T.flush(); const s = await Promise.race([T.look(1), new Promise((q) => setTimeout(() => q('hang'), 6000))]); return s; }, a.id);
    t.check('the engine keeps answering', r !== 'hang', r);
    const again = await t.ev(async () => { const [b] = await T.imp('hd.mp4'); epic.edit((p) => { p.tracks[0].clips = []; }); epic.addAssets([b], 'main', 0); await T.flush(); return T.look(0.5); });
    t.check('and works with a new file', again.sd > 5, again);
  },
  async emptyProject(t) {
    await load(t, project([]));
    const r = await t.ev(async () => { epic.player.play(); epic.player.seek(3); epic.act.split(); epic.act.remove(); epic.act.duplicate(); epic.act.freeze(); epic.act.reverse(); epic.act.detach(); epic.act.trimToHead('l'); await T.flush(); return { playing: epic.player.playing, now: epic.player.now(), look: await Promise.race([T.look(0), new Promise((q) => setTimeout(() => q('hang'), 5000))]), past: epic.get().past.length }; });
    t.check('every command is harmless', !r.playing && r.now === 0 && r.look !== 'hang', r);
    t.check('commands that did nothing leave no undo steps', r.past === 0, r.past);
    const e = await t.ev(async () => { try { await epic.player.export(epic.get().project, { height: 360, fps: 30, format: 'mp4', codec: 'avc', quality: 0.5 }, false, () => {}).done; return 'made a file'; } catch (x) { return x.message; } });
    t.check('export says there is nothing to export', /nothing/i.test(e), e);
  },
  /** How long one small edit holds the page up, on a long project. */
  async editCostOnBigProject(t) {
    const [a] = await imp(t, 'code.mp4'); const p = project([a]);
    for (let i = 0; i < 60; i++) put(p, a, { in: i % 8, span: 1.5 });
    for (let i = 0; i < 400; i++) text(p, `Caption line number ${i}`, { start: i * 0.22, dur: 0.2 });
    await load(t, p);
    const r = await t.ev(async () => { const ts = []; for (let i = 0; i < 30; i++) { const t0 = performance.now(); epic.editClip(epic.get().project.tracks[0].clips[3].id, (c) => { c.scale = 1 + i / 100; }, 's'); ts.push(performance.now() - t0); await new Promise(requestAnimationFrame); } ts.sort((x, y) => x - y); return { median: +ts[15].toFixed(1), worst: +ts[29].toFixed(1) }; });
    t.measure('msPerEdit', r);
    t.check('one slider step costs under 8 ms of page time', r.median < 8, r);
  },
};
void add; void model; void ops;
