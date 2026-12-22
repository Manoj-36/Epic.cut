// A template is the edit without the footage: slots with lengths, moves, looks and transitions.
import { type Asset, type Clip, type Project, clamp, isTimed, mainTrack, newClip, retime, RATIOS, ZERO_ADJUST } from './model.ts';
import { FILTERS } from './catalog.ts';
import { clipFromAsset, normalize } from './ops.ts';

export interface StudyShot { dur: number; trans: string; transDur: number; zoom: number; dx: number; dy: number; shaky: boolean; still: boolean; flashes: number; luma: number; contrast: number; sat: number; warm: number; tint: number }
export interface Study { duration: number; width: number; height: number; shots: StudyShot[]; bpm: number; beats: number[] }

export interface Slot { dur: number; trans: Clip['trans']; kf: Clip['kf']; effect: string; effectAmount: number; animLoop: string; flash: boolean }
export interface Template { v: 1; id: string; name: string; ratio: string; duration: number; bpm: number; filter: string; adjust: typeof ZERO_ADJUST; slots: Slot[]; clipCount: number }

/** Turns what the study saw into something that can be filled with new clips. */
export const templateFrom = (s: Study, name: string, id: string): Template => {
  const r = s.width / s.height;
  const ratio = [...RATIOS].sort((a, b) => Math.abs(Math.log(a.w / a.h / r)) - Math.abs(Math.log(b.w / b.h / r)))[0].id;
  // Land each cut on the nearest beat when it was already close to one.
  const snap = (t: number) => { let b = t, d = 0.07; for (const x of s.beats) if (Math.abs(x - t) < d) { d = Math.abs(x - t); b = x; } return b; };
  let t = 0, prev = 0;
  const slots = s.shots.map((q, i): Slot => {
    t += q.dur;
    const end = i === s.shots.length - 1 ? t : snap(t);
    const dur = Math.max(0.15, end - prev);
    prev = end;
    const kf: Clip['kf'] = {};
    // Footage usually moves by itself, so only a clear push, pull or pan over the shot is recreated.
    const z = clamp(q.zoom, 0.7, 1.45);
    if (Math.abs(z - 1) > 0.09) kf.scale = z > 1 ? [{ t: 0, v: 1, e: 'ease' }, { t: dur, v: z, e: 'ease' }] : [{ t: 0, v: 1 / z, e: 'ease' }, { t: dur, v: 1, e: 'ease' }];
    const pan = clamp(q.dx, -0.16, 0.16), tilt = clamp(q.dy, -0.16, 0.16);
    if (!kf.scale && Math.max(Math.abs(pan), Math.abs(tilt)) > 0.09) {
      const k = 1 + 2 * Math.max(Math.abs(pan), Math.abs(tilt));
      kf.scale = [{ t: 0, v: k, e: 'linear' }];
      if (Math.abs(pan) > 0.05) kf.x = [{ t: 0, v: -pan / 2, e: 'ease' }, { t: dur, v: pan / 2, e: 'ease' }];
      if (Math.abs(tilt) > 0.05) kf.y = [{ t: 0, v: -tilt / 2, e: 'ease' }, { t: dur, v: tilt / 2, e: 'ease' }];
    }
    return { dur, trans: q.trans ? { id: q.trans, dur: clamp(q.transDur, 0.15, 1.5) } : null, kf, effect: q.shaky ? 'shake' : '', effectAmount: 0.45, animLoop: '', flash: q.flashes > 0 };
  });
  const w = s.shots.reduce((a, q) => a + q.dur, 0) || 1, avg = (k: (q: StudyShot) => number) => s.shots.reduce((a, q) => a + k(q) * q.dur, 0) / w;
  // Name the grade by its nearest filter, then nudge. Neutral footage sits near these middle values.
  const contrast = clamp((avg((q) => q.contrast) - 0.2) * 2.2, -0.35, 0.45), sat = clamp((avg((q) => q.sat) - 0.22) * 1.8, -1, 0.5);
  const warm = clamp((avg((q) => q.warm) - 0.04) * 1.5, -0.4, 0.4), tint = clamp(avg((q) => q.tint) * 1.6, -0.25, 0.25), light = clamp((avg((q) => q.luma) - 0.44) * 0.5, -0.2, 0.2);
  let filter = '';
  if (avg((q) => q.sat) < 0.035) filter = contrast > 0.2 ? 'noir' : 'ink';
  else {
    let best = 0.16;
    for (const f of FILTERS) { if (f.look.mono) continue; const d = Math.hypot((f.look.temp ?? 0) - warm, ((f.look.saturation ?? 0) - sat) * 0.7, ((f.look.contrast ?? 0) - contrast) * 0.7, ((f.look.tint ?? 0) - tint) * 0.8); if (d < best && Math.hypot(warm, sat, contrast) > 0.12) { best = d; filter = f.id; } }
  }
  const adjust = { ...ZERO_ADJUST };
  if (!filter && Math.hypot(warm, sat, contrast) > 0.1) { adjust.temp = warm * 0.7; adjust.saturation = sat * 0.6; adjust.contrast = contrast * 0.6; adjust.tint = tint * 0.6; adjust.exposure = light * 0.5; }
  return { v: 1, id, name, ratio, duration: slots.reduce((a, q) => a + q.dur, 0), bpm: s.bpm, filter, adjust, slots, clipCount: slots.length };
};

/** Saves the current edit's structure as a template. */
export const templateOf = (p: Project, name: string, id: string): Template => {
  const cs = mainTrack(p).clips;
  const ratio = RATIOS.find((r) => r.w === p.width && r.h === p.height)?.id ?? '9:16';
  return { v: 1, id, name, ratio, duration: cs.reduce((a, c) => a + c.dur, 0), bpm: 0, filter: cs[0]?.filter ?? '', adjust: { ...(cs[0]?.adjust ?? ZERO_ADJUST) }, clipCount: cs.length, slots: cs.map((c) => ({ dur: c.dur, trans: c.trans, kf: structuredClone(c.kf), effect: c.effect, effectAmount: c.effectAmount, animLoop: c.animLoop, flash: false })) };
};

/** Fills a template with the person's own pictures and videos, repeating them when there are too few. */
export const applyTemplate = (p: Project, t: Template, assets: Asset[]) => {
  const r = RATIOS.find((x) => x.id === t.ratio);
  if (r) { p.width = r.w; p.height = r.h; }
  const main = mainTrack(p), usable = assets.filter((a) => a.kind !== 'audio');
  if (!usable.length) return;
  const used = new Map<string, number>();
  main.clips = t.slots.map((s, i) => {
    const a = usable[i % usable.length], c = clipFromAsset(a);
    c.fit = 'cover'; c.kf = structuredClone(s.kf); c.trans = s.trans && { ...s.trans }; c.effect = s.effect; c.effectAmount = s.effectAmount; c.animLoop = s.animLoop;
    c.filter = t.filter; c.adjust = { ...t.adjust }; c.muted = true;
    if (isTimed(c)) {
      const from = used.get(a.id) ?? 0, left = a.duration - from;
      c.in = left >= s.dur ? from : Math.max(0, a.duration - s.dur);
      c.span = Math.min(s.dur, a.duration);
      if (c.span < s.dur) c.speed = clamp(c.span / s.dur, 0.1, 1);
      used.set(a.id, left >= s.dur * 2 ? from + s.dur : 0);
      retime(c);
    } else c.dur = s.dur;
    return c;
  });
  p.tracks = p.tracks.filter((k) => k.kind !== 'fx');
  normalize(p);
  const flashes = main.clips.filter((_, i) => t.slots[i].flash).map((c) => newClip('fx', { start: c.start, dur: Math.min(0.5, c.dur), effect: 'strobe', effectAmount: 0.6 }));
  if (flashes.length) p.tracks.push({ id: `fx${Date.now().toString(36)}`, kind: 'fx', muted: false, hidden: false, locked: false, clips: flashes });
  normalize(p);
};
