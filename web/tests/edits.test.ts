// Harder tests of the edit functions: random edit sequences that must keep the project sound, and exact edge cases.
import { describe, expect, it } from 'vitest';
import { type Asset, type Clip, type Project, clipEnd, findClip, isTimed, keyed, mainTrack, newClip, newProject, projectDuration, sourceTime } from '../src/core/model.ts';
import * as ops from '../src/core/ops.ts';
import { SPEED_CURVES, TRANSITIONS } from '../src/core/catalog.ts';
import { applyTemplate, templateOf } from '../src/core/template.ts';
import { bug } from './known.ts';

const asset = (id: string, duration = 10, kind: Asset['kind'] = 'video'): Asset => ({ id, kind, name: id, size: 1, duration, width: 1920, height: 1080, rotation: 0, fps: 30, hasAudio: true, codec: 'avc' });
const one = (dur = 10) => { const p = newProject(); const id = ops.addAsset(p, asset('a', dur), 0); ops.normalize(p); return { p, id, c: findClip(p, id)!.clip }; };

/** Everything that must be true of any project after any edit. */
const problems = (p: Project): string[] => {
  const out: string[] = [], ids = new Set<string>();
  if (p.tracks.filter((t) => t.kind === 'main').length !== 1) out.push('not exactly one main track');
  for (const t of p.tracks) {
    let end = 0;
    if (t.kind !== 'main' && !t.clips.length) out.push('empty track kept');
    for (const c of t.clips) {
      if (ids.has(c.id)) out.push(`id used twice ${c.id}`); ids.add(c.id);
      for (const [k, v] of Object.entries({ start: c.start, dur: c.dur, in: c.in, span: c.span, speed: c.speed })) if (!Number.isFinite(v)) out.push(`${k} is ${v}`);
      if (c.dur <= 0) out.push(`length ${c.dur}`);
      if (c.start < -1e-6) out.push(`starts at ${c.start}`);
      if (c.start < end - 5e-3) out.push(`${t.kind}: overlap of ${(end - c.start).toFixed(4)}`);
      if (t.kind === 'main' && Math.abs(c.start - end) > 1e-3) out.push(`main: gap of ${(c.start - end).toFixed(4)}`);
      end = clipEnd(c);
      const a = p.assets.find((x) => x.id === c.assetId);
      if (a && isTimed(c)) { if (c.in < -1e-3) out.push(`starts before the file: ${c.in}`); if (c.in + c.span > a.duration + 1e-3) out.push(`runs past the file by ${(c.in + c.span - a.duration).toFixed(4)}`); }
      for (const ks of Object.values(c.kf)) for (let i = 1; i < ks.length; i++) if (ks[i].t < ks[i - 1].t) out.push('keyframes out of order');
    }
  }
  return [...new Set(out)];
};

const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
/** Plays `n` random edits and reports the first one after which the project is broken. */
const fuzz = (seed: number, n = 60, leave: string[] = [], tiny = false) => {
  const r = rng(seed), p = newProject(), lib = [asset('v1', 10), asset('v2', 0.4), asset('v3', 2 / 30), asset('s', 30, 'audio'), asset('i', 0, 'image')];
  const log: string[] = [], any = () => { const cs = p.tracks.flatMap((t) => t.clips); return cs.length ? cs[Math.floor(r() * cs.length)] : null; };
  const does: Record<string, () => void> = {
    add: () => { const a = lib[Math.floor(r() * lib.length)]; ops.addAsset(p, a, r() * 12, a.kind === 'audio' ? 'audio' : r() < 0.5 ? 'main' : 'overlay'); },
    text: () => ops.place(p, newClip('text', { start: r() * 8, dur: 0.2 + r() * 3 })),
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
    key: () => { const c = any(); if (c) ops.setKey(c, 'x', r() * c.dur, r()); },
  };
  const names = Object.keys(does).filter((k) => !leave.includes(k));
  for (let i = 0; i < n; i++) {
    const k = i < 3 ? 'add' : names[Math.floor(r() * names.length)];
    log.push(k); does[k](); ops.normalize(p);
    const bad = problems(p);
    if (bad.length) return `seed ${seed}, step ${i} (${log.slice(-4).join(' > ')}): ${bad.join('; ')}`;
  }
  return '';
};
const tally = (leave: string[] = [], tiny = false) => { const out: string[] = []; for (let s = 1; s <= 400 && out.length < 5; s++) { const e = fuzz(s, 60, leave, tiny); if (e) out.push(e); } return out; };

describe('random edits keep the project sound', () => {
  it('400 runs of 60 edits', () => { expect(tally(['freeze'])).toEqual([]); });
  bug('B-TRIM-SHORT', 'also when clips shorter than a tenth of a second are trimmed', () => { expect(tally(['freeze'], true)).toEqual([]); });
  bug('B-FREEZE-EDGE', 'also when a frame is frozen close to the end of an overlay', () => { expect(tally()).toEqual([]); });
});

describe('keyframes under edits', () => {
  bug('B-KEYS-TRIM', 'trimming the left edge keeps the motion', () => {
    const { p, id, c } = one();
    c.kf.x = [{ t: 0, v: 0, e: 'linear' }, { t: 10, v: 1, e: 'linear' }];
    ops.trim(p, id, 'l', 4);
    expect(keyed(c, 'x', 0)).toBeCloseTo(0.4);
    expect(keyed(c, 'x', 3)).toBeCloseTo(0.7);
  });
  bug('B-KEYS-SPLIT', 'splitting between eased keyframes keeps the motion', () => {
    const { p, id, c } = one();
    c.kf.x = [{ t: 0, v: 0, e: 'ease' }, { t: 10, v: 1, e: 'ease' }];
    const before = [1, 2.5, 4, 6, 8].map((t) => keyed(c, 'x', t));
    const b = findClip(p, ops.split(p, id, 5)!)!.clip;
    [1, 2.5, 4].forEach((t, i) => expect(keyed(c, 'x', t)).toBeCloseTo(before[i], 1));
    [6, 8].forEach((t, i) => expect(keyed(b, 'x', t - 5)).toBeCloseTo(before[3 + i], 1));
  });
});

describe('subtitles', () => {
  bug('B-SRT-ROUND', 'never writes 1000 milliseconds', () => {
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
