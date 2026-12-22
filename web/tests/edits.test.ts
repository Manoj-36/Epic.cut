// Harder tests of the edit functions: random edit sequences that must keep the project sound, and exact edge cases.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXT, type Asset, type Clip, type Project, clipEnd, findClip, isTimed, keyed, mainTrack, newClip, newProject, projectDuration, sourceTime } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';
import { SPEED_CURVES, TRANSITIONS } from '../src/core/catalog.ts';
import { attached, relink } from '../src/core/link.ts';
import * as groups from '../src/core/groups.ts';
import { duck, speech } from '../src/core/duck.ts';
import { partsFor, pasteLook } from '../src/core/look.ts';
import { applyTemplate, readTemplate, templateOf } from '../src/core/template.ts';

const asset = (id: string, duration = 10, kind: Asset['kind'] = 'video'): Asset => ({ id, kind, name: id, size: 1, duration, width: 1920, height: 1080, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' });
const one = (dur = 10) => { const p = newProject(); const id = ops.addAsset(p, asset('a', dur), 0); ops.normalize(p); return { p, id, c: findClip(p, id)!.clip }; };

/** Everything that must be true of any project after any edit. */
const problems = (p: Project): string[] => {
  const out: string[] = [], ids = new Set<string>();
  if (p.tracks.filter((t) => t.kind === 'main').length !== 1) out.push('not exactly one main track');
  for (const t of p.tracks) {
    let end = 0;
    if (t.kind !== 'main' && !t.clips.length) out.push('empty track kept');
    for (const [i, c] of t.clips.entries()) {
      if (ids.has(c.id)) out.push(`id used twice ${c.id}`); ids.add(c.id);
      for (const [k, v] of Object.entries({ start: c.start, dur: c.dur, in: c.in, span: c.span, speed: c.speed })) if (!Number.isFinite(v)) out.push(`${k} is ${v}`);
      if (c.dur <= 0) out.push(`length ${c.dur}`);
      if (c.start < -1e-6) out.push(`starts at ${c.start}`);
      if (c.start < end - 5e-3) out.push(`${t.kind}: overlap of ${(end - c.start).toFixed(4)}`);
      if (t.kind === 'main' && !p.gaps && Math.abs(c.start - end) > 1e-3) out.push(`main: gap of ${(c.start - end).toFixed(4)}`);
      end = clipEnd(c);
      const a = p.assets.find((x) => x.id === c.assetId);
      if (a && isTimed(c)) { if (c.in < -1e-3) out.push(`starts before the file: ${c.in}`); if (c.in + c.span > a.duration + 1e-3) out.push(`runs past the file by ${(c.in + c.span - a.duration).toFixed(4)}`); }
      if (i && c.trans && t.kind === 'main' && (c.trans.dur > Math.max(0.1, Math.min(c.dur, t.clips[i - 1].dur)) + 1e-3 || c.start - clipEnd(t.clips[i - 1]) > 2e-3)) out.push('transition longer than its clips, or out of nothing');
      if (c.group && p.tracks.every((x) => x.clips.every((y) => y === c || y.group !== c.group))) out.push('a group of one');
      for (const ks of Object.values(c.kf)) for (let i = 1; i < ks.length; i++) if (ks[i].t < ks[i - 1].t) out.push('keyframes out of order');
    }
  }
  return [...new Set(out)];
};

const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
/** Plays `n` random edits and reports the first one after which the project is broken. */
const fuzz = (seed: number, n = 60, leave: string[] = [], tiny = false) => {
  const r = rng(seed), p = newProject(), lib = [asset('v1', 10), asset('v2', 0.4), asset('v3', 2 / 30), asset('s', 30, 'audio'), asset('i', 0, 'image')];
  if (leave.includes('linked')) p.linked = false;
  const some = () => p.tracks.flatMap((t) => t.clips).filter(() => r() < 0.3).map((c) => c.id);
  const log: string[] = [], any = () => { const cs = p.tracks.flatMap((t) => t.clips); return cs.length ? cs[Math.floor(r() * cs.length)] : null; };
  const does: Record<string, () => void> = {
    add: () => { const a = lib[Math.floor(r() * lib.length)]; ops.addAsset(p, a, r() * 12, a.kind === 'audio' ? 'audio' : r() < 0.5 ? 'main' : 'overlay'); },
    text: () => ops.place(p, newClip('text', { start: r() * 8, dur: 0.2 + r() * 3, text: { ...DEFAULT_TEXT } })),
    split: () => { const c = any(); if (c) ops.split(p, c.id, c.start + r() * c.dur); },
    trim: () => { const c = any(); if (c && (tiny || c.dur >= ops.MIN)) ops.trim(p, c.id, r() < 0.5 ? 'l' : 'r', (r() - 0.5) * 8); },
    move: () => { const c = any(); if (c) ops.move(p, c.id, r() * 15 - 1, r() < 0.2 ? 'new' : r() < 0.3 ? 'main' : undefined); },
    dup: () => { const c = any(); if (c) ops.duplicate(p, c.id); },
    remove: () => { const c = any(); if (c && r() < 0.5) ops.remove(p, [c.id]); },
    speed: () => { const c = any(); if (c) ops.setSpeed(p, c.id, 0.1 + r() * 8, r() < 0.4 ? SPEED_CURVES[Math.floor(r() * SPEED_CURVES.length)].pts : null); },
    reverse: () => { const c = any(); if (c) c.reverse = !c.reverse; },
    freeze: () => { const c = any(); if (c) { const t = c.start + r() * c.dur; ops.freeze(p, c.id, t, sourceTime(c, t)); } },
    detach: () => { const c = any(); if (c) ops.detachAudio(p, c.id); },
    trans: () => { const c = any(); if (c) c.trans = { id: TRANSITIONS[0].id, dur: r() * 3 }; },
    group: () => { groups.group(p, some()); },
    ungroup: () => { const c = any(); if (c) groups.ungroup(p, [c.id]); },
    trimGroup: () => { const c = any(); if (c) groups.trimAll(p, groups.withGroups(p, [c.id]), r() < 0.5 ? 'l' : 'r', (r() - 0.5) * 8); },
    moveGroup: () => { const c = any(); if (c) groups.moveAll(p, groups.withGroups(p, [c.id]), (r() - 0.5) * 8); },
    orderGroup: () => { const c = any(); if (c) groups.reorder(p, groups.withGroups(p, [c.id]), Math.floor(r() * 5)); },
    dupMany: () => { groups.duplicateAll(p, some().slice(0, 2)); },
    gaps: () => { if (r() < 0.3) p.gaps = !p.gaps; },
    caption: () => ops.place(p, newClip('text', { start: r() * 8, dur: 0.2 + r(), caption: true, text: { ...DEFAULT_TEXT } })),
    key: () => { const c = any(); if (c) ops.setKey(c, (['x', 'effectAmount', 'adjustAmount', 'maskX', 'maskF'] as const)[Math.floor(r() * 5)], r() * c.dur, r()); },
    off: () => { const c = any(); if (c) { if (c.off) delete c.off; else c.off = true; } },
    restack: () => { const c = any(); if (c) ops.restack(p, c.id, (['up', 'down', 'top', 'bottom'] as const)[Math.floor(r() * 4)]); },
    scenes: () => { const c = any(); if (c) ops.splitAt(p, c.id, [r(), r(), r()].map((x) => c.start + x * c.dur)); },
    look: () => { const a = any(); if (a) { a.grade = { curves: { m: [[0, 0], [r(), r()], [1, 1]] } }; a.adjustAmount = r(); const from = structuredClone(a); for (const id of some()) { const c = findClip(p, id)?.clip; if (c && c.id !== a.id) pasteLook(from, c, partsFor(from, [c])); } } },
    allCuts: () => { const q = { id: TRANSITIONS[Math.floor(r() * TRANSITIONS.length)].id, dur: r() * 2 }; mainTrack(p).clips.forEach((x, i) => { if (i) x.trans = { ...q }; }); },
    template: () => { if (r() < 0.15) { const t = templateOf(p, 'x', 'x'); if (t.slots.length) applyTemplate(p, readTemplate(JSON.stringify(t)), [lib[0], lib[4]]); } },
  };
  const names = Object.keys(does).filter((k) => !leave.includes(k));
  for (let i = 0; i < n; i++) {
    const k = i < 3 ? 'add' : names[Math.floor(r() * names.length)];
    const before = structuredClone(p);
    log.push(k); does[k](); ops.normalize(p); if (relink(before, before, p)) ops.normalize(p);
    const bad = problems(p);
    if (bad.length) return `seed ${seed}, step ${i} (${log.slice(-4).join(' > ')}): ${bad.join('; ')}`;
  }
  return '';
};
const tally = (leave: string[] = [], tiny = false) => { const out: string[] = []; for (let s = 1; s <= 200 && out.length < 5; s++) { const e = fuzz(s, 60, leave, tiny); if (e) out.push(e); } return out; };

describe('random edits keep the project sound', () => {
  it('200 runs of 60 edits', () => { expect(tally(['freeze'])).toEqual([]); });
  it('also with clips not linked', () => { expect(tally(['linked'])).toEqual([]); });
  it('also when clips shorter than a tenth of a second are trimmed', () => { expect(tally(['freeze'], true)).toEqual([]); });
  it('also when a frame is frozen close to the end of an overlay', () => { expect(tally()).toEqual([]); });
}, 60000);

/** What the store does with an edit. `base` is the project before a longer gesture. */
const doing = (p: Project, f: (p: Project) => void, base = p) => { const n = structuredClone(p), was = JSON.stringify(p); f(n); ops.normalize(n); if (relink(base, p, n)) ops.normalize(n); expect(JSON.stringify(p)).toBe(was); expect(problems(n)).toEqual([]); return n; };
const three = () => { const p = newProject(), a = asset('a', 30); const ids = [0, 10, 20].map((s) => { const id = ops.addAsset(p, a, 1e9, 'main', 99); Object.assign(findClip(p, id)!.clip, { in: s, span: 5, dur: 5 }); return id; }); ops.normalize(p); return { p, ids }; };
const lay = (p: Project, start: number, dur = 1, o: Partial<Clip> = {}) => { const c = newClip(o.kind ?? 'text', { start, dur, ...o }); ops.place(p, c); return c.id; };
const startOf = (p: Project, id: string) => { const f = findClip(p, id); return f ? +f.clip.start.toFixed(4) : null; };

describe('clips linked to the main track', () => {
  it('follow a trim, a new order, a speed change and a clip put in before them', () => {
    const { p, ids } = three(), t = lay(p, 6), s = lay(p, 12, 0.5, { kind: 'sticker', sticker: 'x' });
    let q = doing(p, (d) => { ops.trim(d, ids[0], 'r', -2); }); expect([startOf(q, t), startOf(q, s)]).toEqual([4, 10]);
    q = doing(p, (d) => { ops.trim(d, ids[1], 'l', 0.5); }); expect([startOf(q, t), startOf(q, s)]).toEqual([5.5, 11.5]);
    q = doing(p, (d) => ops.move(d, ids[1], 0, 'main', 0)); expect([startOf(q, t), startOf(q, s)]).toEqual([1, 12]);
    q = doing(p, (d) => ops.setSpeed(d, ids[1], 2)); expect([startOf(q, t), startOf(q, s)]).toEqual([5.5, 9.5]);
    q = doing(p, (d) => { ops.addAsset(d, asset('b', 3), 0, 'main', 0); }); expect([startOf(q, t), startOf(q, s)]).toEqual([9, 15]);
  });
  it('stay where they are when the switch is off or their track is locked', () => {
    const { p, ids } = three(), t = lay(p, 6), cut = (d: Project) => { ops.trim(d, ids[0], 'r', -2); };
    p.linked = false; expect(startOf(doing(p, cut), t)).toBe(6);
    p.linked = true; p.tracks[1].locked = true; expect(startOf(doing(p, cut), t)).toBe(6);
  });
  it('stay over the same picture after a split, whichever half moves', () => {
    const { p, ids } = three(), t = lay(p, 8.5);
    let half = ''; const q = doing(p, (d) => { half = ops.split(d, ids[1], 8)!; });
    expect(startOf(q, t)).toBe(8.5);
    expect(startOf(doing(q, (d) => ops.move(d, half, 0, 'main', 0)), t)).toBe(0.5);
    expect(startOf(doing(q, (d) => ops.move(d, ids[1], 0, 'main', 0)), t)).toBe(8.5);
  });
  it('go with a deleted clip, but music under the whole video does not', () => {
    const { p, ids } = three(), t = lay(p, 6), m = lay(p, 0, 15, { kind: 'audio', assetId: 'a', span: 15 }), e = lay(p, 9, 3);
    expect(attached(p, [ids[1]])).toEqual([t]);
    const q = doing(p, (d) => ops.remove(d, [ids[1]]));
    expect([startOf(q, t), startOf(q, m), startOf(q, e)]).toEqual([null, 0, 5]);
    expect(startOf(doing(p, (d) => ops.move(d, ids[0], 0, 'main', 2)), m)).toBe(0);
  });
  it('dragging an edge there and back puts everything back', () => {
    const { p, ids } = three(), t = lay(p, 8), c = lay(p, 8.6, 1, { caption: true }), far = lay(p, 11);
    const from = structuredClone(findClip(p, ids[1])!.clip), step = (cur: Project, d: number) => doing(cur, (n) => { const f = findClip(n, ids[1])!; f.track.clips[f.index] = structuredClone(from); if (d) ops.trim(n, ids[1], 'r', d); }, p);
    let q = step(p, -1); q = step(q, -3); expect([startOf(q, c), startOf(q, far)]).toEqual([null, 8]);
    expect(startOf(q, t)).toBeLessThan(7);
    q = step(q, -0.2); q = step(q, 0);
    expect([startOf(q, t), startOf(q, c), startOf(q, far)]).toEqual([8, 8.6, 11]); expect(findClip(q, c)!.clip.dur).toBe(1);
  });
  it('captions shrink with the words when silence is taken out', () => {
    const p = newProject(), id = ops.addAsset(p, asset('a', 10), 0); ops.normalize(p);
    const a = lay(p, 1, 3, { caption: true }), b = lay(p, 4.2, 0.6, { caption: true }), c = lay(p, 7, 2, { caption: true });
    const peaks = Array.from({ length: 500 }, (_, i) => { const t = i / 50; return (t > 1 && t < 2) || (t > 3 && t < 4) || (t > 7 && t < 9) ? 200 : 0; });
    const q = doing(p, (d) => { ops.removeSilence(d, id, peaks, 50); }), of = (x: string) => findClip(q, x)?.clip;
    expect(of(a)!.start).toBeCloseTo(0.08, 1); expect(of(a)!.dur).toBeCloseTo(2.16, 1); expect(of(b)).toBeUndefined(); expect(of(c)!.dur).toBeCloseTo(2, 1);
  });
  it('speeding up a clip speeds up its captions', () => {
    const { p, ids } = three(), c = lay(p, 6, 2, { caption: true });
    const q = findClip(doing(p, (d) => ops.setSpeed(d, ids[1], 2)), c)!.clip; expect([q.start, q.dur].map((x) => +x.toFixed(3))).toEqual([5.5, 1]);
  });
  it('keeps clips that are swapped for others in place', () => {
    const { p, ids } = three(), t = lay(p, 6, 2, { caption: true });
    const q = doing(p, (d) => { const m = mainTrack(d); m.clips[1] = newClip('image', { assetId: 'z', dur: 5 }); }); void ids;
    expect([startOf(q, t), findClip(q, t)!.clip.dur]).toEqual([6, 2]);
  });
});

describe('a main track with gaps', () => {
  it('keeps the gap of a deleted clip and closes it when switched back', () => {
    const { p, ids } = three(), t = lay(p, 11); p.gaps = true;
    const q = doing(p, (d) => ops.remove(d, [ids[1]]));
    expect([startOf(q, ids[0]), startOf(q, ids[2]), startOf(q, t)]).toEqual([0, 10, 11]);
    const z = doing(q, (d) => { d.gaps = false; }); expect([startOf(z, ids[2]), startOf(z, t)]).toEqual([5, 6]);
  });
  it('moves and trims main clips in time, takes their texts along, and drops a transition out of nothing', () => {
    const { p, ids } = three(), t = lay(p, 11); p.gaps = true; findClip(p, ids[2])!.clip.trans = { id: 'fade', dur: 1 };
    let q = doing(p, (d) => ops.move(d, ids[2], 20)); expect([startOf(q, ids[2]), startOf(q, t)]).toEqual([20, 21]); expect(findClip(q, ids[2])!.clip.trans).toBeNull();
    q = doing(p, (d) => { ops.trim(d, ids[1], 'l', 1); }); expect([startOf(q, ids[1]), startOf(q, ids[2])]).toEqual([6, 10]);
    q = doing(q, (d) => { ops.trim(d, ids[1], 'l', -9); }); expect(startOf(q, ids[1])).toBe(5);
  });
});

describe('groups', () => {
  const setup = () => { const { p, ids } = three(), a = lay(p, 5.5, 1), b = lay(p, 7, 2); groups.group(p, [ids[1], a, b]); return { p, ids, a, b, g: groups.withGroups(p, [a]) }; };
  it('are found from any member and end when one is left', () => {
    const { p, ids, a, b, g } = setup(); expect(new Set(g)).toEqual(new Set([ids[1], a, b])); expect(groups.groupOf(p, g)).toBeTruthy();
    const q = doing(p, (d) => ops.remove(d, [a, b])); expect(findClip(q, ids[1])!.clip.group).toBeUndefined();
  });
  it('move together along the order of the main track', () => { const { p, ids, a, b, g } = setup(); const q = doing(p, (d) => groups.reorder(d, g, 0)); expect([startOf(q, ids[1]), startOf(q, a), startOf(q, b)]).toEqual([0, 0.5, 2]); });
  it('trim their ends like one clip', () => {
    const { p, ids, a, b, g } = setup();
    let q = doing(p, (d) => { groups.trimAll(d, g, 'r', -2.5); }); expect(findClip(q, ids[1])!.clip.dur).toBeCloseTo(2.5); expect(findClip(q, b)!.clip.dur).toBeCloseTo(0.5); expect(findClip(q, a)!.clip.dur).toBe(1);
    q = doing(p, (d) => { groups.trimAll(d, g, 'l', 1); }); expect([startOf(q, ids[1]), startOf(q, a), startOf(q, b)]).toEqual([5, 5, 6]); expect(findClip(q, a)!.clip.dur).toBeCloseTo(0.5);
    p.linked = false; q = doing(p, (d) => { groups.trimAll(d, g, 'l', 1); }); expect([startOf(q, a), startOf(q, b)]).toEqual([5, 6]);
  });
  it('copies are a group of their own', () => {
    const { p, ids, g, a } = setup(); let made: string[] = []; const q = doing(p, (d) => { made = groups.duplicateAll(d, g); });
    expect(made.length).toBe(3); const m = findClip(q, made[0])!.clip.group; expect(m).not.toBe(findClip(q, a)!.clip.group); expect(made.every((id) => findClip(q, id)!.clip.group === m)).toBe(true);
    expect(startOf(q, ids[2])).toBe(15); expect(made.map((id) => startOf(q, id)).sort((x, y) => x! - y!)).toEqual([10, 10.5, 12]);
  });
});

describe('music under speech', () => {
  const setup = () => { const { p } = three(), m = lay(p, 0, 15, { kind: 'audio', assetId: 'm', span: 15, volume: 0.8 }); return { p, m, c: findClip(p, m)!.clip }; };
  it('goes down in time, stays down over short pauses, and comes back up', () => {
    const { p, m, c } = setup(), v = Array.from({ length: 1500 }, (_, i) => { const t = i / 50; return (t >= 2 && t < 3) || (t >= 3.4 && t < 4) || (t > 4.5 && t < 4.54) ? 200 : 3; });
    const parts = speech(p, m, (a) => (a === 'a' ? v : undefined)); expect(parts.map((x) => x.map((y) => +y.toFixed(1)))).toEqual([[2, 4]]); // the clips show seconds 0-5, 10-15 and 20-25
    expect(duck(p, m, parts, 0.25)).toBe(1);
    expect([1.5, 2, 3.2, 4, 5].map((t) => +keyed(c, 'volume', t).toFixed(3))).toEqual([0.8, 0.2, 0.2, 0.2, 0.8]); expect(c.volume).toBe(0.8);
    duck(p, m, parts, 0.5); expect(keyed(c, 'volume', 3)).toBeCloseTo(0.4); duck(p, m, parts, 1); expect(c.kf.volume).toBeUndefined();
  });
  it('goes by the captions when there are any, and copes with speech at both ends', () => {
    const { p, m, c } = setup(); lay(p, 0, 1, { caption: true }); lay(p, 1.5, 1, { caption: true }); lay(p, 14, 1, { caption: true });
    const parts = speech(p, m, () => undefined); expect(parts).toEqual([[0, 2.5], [14, 15]]); duck(p, m, parts, 0.5);
    expect([0, 1.2, 2.5, 8, 14, 15].map((t) => +keyed(c, 'volume', t).toFixed(3))).toEqual([0.4, 0.4, 0.4, 0.8, 0.4, 0.4]); expect(problems(p)).toEqual([]);
  });
  it('keeps keyframes in order for any speech', () => {
    const r = rng(5); for (let k = 0; k < 300; k++) { const { p, m, c } = setup(); let t = -1; const parts: [number, number][] = []; while (t < 16) { t += r() * 1.2; const e = t + r() * 2; parts.push([t, e]); t = e; } duck(p, m, parts, 0.3); expect(problems(p)).toEqual([]); for (const [a, b] of parts) for (const q of [a, (a + b) / 2, b]) if (q >= 0 && q <= c.dur) expect(keyed(c, 'volume', q)).toBeLessThan(0.25); for (const q of c.kf.volume ?? []) { expect(q.t).toBeGreaterThanOrEqual(0); expect(q.t).toBeLessThanOrEqual(c.dur); } }
  });
});

describe('keyframes under edits', () => {
  it('trimming the left edge keeps the motion', () => {
    const { p, id, c } = one();
    c.kf.x = [{ t: 0, v: 0, e: 'linear' }, { t: 10, v: 1, e: 'linear' }];
    ops.trim(p, id, 'l', 4);
    expect(keyed(c, 'x', 0)).toBeCloseTo(0.4);
    expect(keyed(c, 'x', 3)).toBeCloseTo(0.7);
  });
  it('splitting between eased keyframes keeps the motion', () => {
    const { p, id, c } = one();
    c.kf.x = [{ t: 0, v: 0, e: 'ease' }, { t: 10, v: 1, e: 'ease' }];
    const before = [1, 2.5, 4, 6, 8].map((t) => keyed(c, 'x', t));
    const b = findClip(p, ops.split(p, id, 5)!)!.clip;
    [1, 2.5, 4].forEach((t, i) => expect(keyed(c, 'x', t)).toBeCloseTo(before[i], 1));
    [6, 8].forEach((t, i) => expect(keyed(b, 'x', t - 5)).toBeCloseTo(before[3 + i], 1));
  });
});

describe('subtitles', () => {
  it('never writes 1000 milliseconds', () => {
    const p = newProject();
    ops.place(p, newClip('text', { start: 1.9997, dur: 1, text: { text: 'a' } as never }));
    expect(ops.toSrt(p)).not.toMatch(/,\d{4}/);
  });
  it('reads files with a byte mark, Windows line ends and hours missing', () => {
    expect(ops.parseSrt('\ufeff1\r\n00:01.500 --> 00:02.000 align:start\r\n<i>Hi</i>\r\n\r\n')).toEqual([{ start: 1.5, end: 2, text: 'Hi' }]);
  });
});

describe('templates', () => {
  it('survives an empty project and no clips', () => {
    const p = newProject(); const t = templateOf(p, 'x', 'x');
    applyTemplate(p, t, []); applyTemplate(p, t, [asset('a')]); ops.normalize(p);
    expect(problems(p)).toEqual([]);
  });
  it('fills slots from very short footage', () => {
    const p = newProject(); for (let i = 0; i < 4; i++) ops.addAsset(p, asset('a' + i, 3), 1e9); ops.normalize(p);
    const t = templateOf(p, 'x', 'x'), q = newProject(), s = asset('s', 0.2); q.assets.push(s);
    applyTemplate(q, t, [s]); ops.normalize(q);
    expect(problems(q)).toEqual([]);
    expect(projectDuration(q)).toBeGreaterThan(0);
  });
});

it('keeps a two-frame clip usable', () => {
  const { p, id, c } = one(2 / 30);
  expect(ops.split(p, id, 1 / 30)).not.toBeNull();
  ops.trim(p, id, 'r', -1); ops.normalize(p);
  expect(c.dur).toBeGreaterThan(0);
  expect(problems(p)).toEqual([]);
});
export type { Clip }; void mainTrack;
