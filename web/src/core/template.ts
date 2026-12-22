// A template is the edit without the footage: slots with lengths, moves, looks and transitions, plus words and effects.
import { type Asset, type Background, type Clip, type Project, type TextStyle, DEFAULT_TEXT, clamp, clipEnd, isTimed, mainTrack, newClip, newTrack, projectDuration, retime, stretch, RATIOS, ZERO_ADJUST } from './model.ts';
import { SPEED_CURVES, TEXT_PRESETS } from './catalog.ts';
import { clipFromAsset, normalize, place } from './ops.ts';
import { type More, type Packed, cleanKeys, cleanMore, cleanTables, keysOf, moreOf, useFiles } from './carry.ts';
import { remark } from './groups.ts';

export interface StudyShot { dur: number; trans: string; transDur: number; zoom: number; dx: number; dy: number; shaky: boolean; still: boolean; flashes: number; flashAt?: number[]; ramp?: string; luma: number; contrast: number; sat: number; warm: number; tint: number }
export interface Study {
  duration: number; full?: number; width: number; height: number; shots: StudyShot[]; bpm: number; beats: number[];
  bars?: { kind: 'none' | 'color' | 'blur'; top: number; left: number };
  words?: { start: number; end: number; x: number; y: number; w: number; h: number }[];
  look?: { filter: string; adjust: Partial<typeof ZERO_ADJUST>; amount?: number };
}

export interface Slot {
  dur: number; trans: Clip['trans']; kf: Clip['kf']; effect: string; effectAmount: number; animLoop: string; flash: boolean;
  curve?: [number, number][] | null; animIn?: string; animOut?: string;
  gap?: number; more?: More; // empty time before it, and everything else about its look (core/carry.ts)
}
/** Words to fill in. x and y are the middle, as shares of the picture. */
export interface TextSlot { start: number; end: number; x: number; y: number; text: string; style?: Partial<TextStyle>; animIn?: string; animOut?: string; animLoop?: string; kf?: Clip['kf']; more?: More; layer?: number }
export interface FxSlot { start: number; dur: number; effect: string; amount: number; kf?: Clip['kf']; more?: More; layer?: number }
export interface Template {
  v: 1; id: string; name: string; ratio: string; duration: number; bpm: number; filter: string; adjust: typeof ZERO_ADJUST; slots: Slot[]; clipCount: number;
  // Added later; templates saved before simply lack them.
  filterAmount?: number; texts?: TextSlot[]; fx?: FxSlot[]; bg?: Background; fit?: 'cover' | 'contain'; group?: string; about?: string; made?: number;
  gaps?: boolean; tables?: Packed[]; levels?: Record<number, number>; // empty stretches allowed; colour tables that travel along; layers moved by hand
}

const near = (w: number, h: number) => [...RATIOS].sort((a, b) => Math.abs(Math.log(a.w / a.h / (w / h))) - Math.abs(Math.log(b.w / b.h / (w / h))))[0];
/** Our transitions ease in and out, so the part that is seen is shorter than the whole. */
const EASED = /^(slide|cover|uncover|wipe|diag|iris|doors|fan|zoom|spin|whip|twist|heart|diamond|star|cube|flip|curl|fold)/;

/** Turns what the study saw into something that can be filled with new clips. */
export const templateFrom = (s: Study, name: string, id: string): Template => {
  const ratio = near(s.width, s.height);
  // Land each cut on the nearest beat when it was already close to one.
  const snap = (t: number) => { let b = t, d = 0.07; for (const x of s.beats) if (Math.abs(x - t) < d) { d = Math.abs(x - t); b = x; } return b; };
  const fx: FxSlot[] = [];
  let t = 0, prev = 0;
  const slots = s.shots.map((q, i): Slot => {
    t += q.dur;
    const start = prev, end = i === s.shots.length - 1 ? t : snap(t), dur = Math.max(0.15, end - prev);
    prev = start + dur;
    const kf: Clip['kf'] = {};
    // Footage usually moves by itself, so only a clear push, pull or pan over the shot is recreated.
    const z = clamp(q.zoom, 0.6, 1.6), slow = q.ramp ? 9 : 1;
    if (Math.abs(z - 1) > 0.055 * slow) kf.scale = z > 1 ? [{ t: 0, v: 1, e: 'linear' }, { t: dur, v: z, e: 'linear' }] : [{ t: 0, v: 1 / z, e: 'linear' }, { t: dur, v: 1, e: 'linear' }];
    const pan = clamp(q.dx, -0.22, 0.22), tilt = clamp(q.dy, -0.22, 0.22), m = Math.max(Math.abs(pan), Math.abs(tilt));
    if (!kf.scale && !q.shaky && m > 0.06 * slow) {
      kf.scale = [{ t: 0, v: 1 + m, e: 'linear' }];
      if (Math.abs(pan) > 0.04) kf.x = [{ t: 0, v: -pan / 2, e: 'linear' }, { t: dur, v: pan / 2, e: 'linear' }];
      if (Math.abs(tilt) > 0.04) kf.y = [{ t: 0, v: -tilt / 2, e: 'linear' }, { t: dur, v: tilt / 2, e: 'linear' }];
    }
    for (const at of (q.flashAt ?? []).slice(0, 6)) fx.push({ start: start + Math.min(at, dur - 0.1), dur: Math.min(0.42, dur), effect: 'beatflash', amount: 0.75 });
    const curve = SPEED_CURVES.find((c) => c.id === q.ramp)?.pts;
    return { dur, trans: q.trans ? { id: q.trans, dur: clamp(q.transDur * (EASED.test(q.trans) ? 1.4 : 1.05), 0.15, 1.5) } : null, kf, effect: q.shaky ? 'shake' : '', effectAmount: 0.4, animLoop: '', flash: false, ...(curve ? { curve } : {}) };
  });
  const duration = slots.reduce((a, q) => a + q.dur, 0), bars = s.bars;
  if (bars?.kind === 'color' && bars.top > 0.02) fx.push({ start: 0, dur: duration, effect: 'bars', amount: clamp(bars.top / 0.17, 0.05, 1) });
  const texts = (s.words ?? []).slice(0, 24).map((w): TextSlot => ({
    start: w.start, end: Math.min(duration, w.end), x: clamp(w.x, 0.1, 0.9), y: clamp(w.y, 0.05, 0.95), text: 'Your words', animIn: w.start > 0.1 ? 'pop' : '',
    style: { font: 'Poppins', weight: 800, stroke: 0.06, size: Math.round(clamp(w.h * ratio.h * 0.62, 44, 190)) },
  }));
  return {
    v: 1, id, name, ratio: ratio.id, duration, bpm: s.bpm, filter: s.look?.filter ?? '', adjust: { ...ZERO_ADJUST, ...s.look?.adjust }, slots, clipCount: slots.length, filterAmount: s.look?.amount ?? 0.85,
    ...(texts.length ? { texts } : {}), ...(fx.length ? { fx } : {}), ...(bars?.kind === 'blur' ? { bg: { type: 'blur', color: '#000000', color2: '#30343c' } as Background, fit: 'contain' as const } : {}), made: Date.now(),
  };
};

/** Saves the current edit's structure as a template. `tables` holds the colour tables it uses. */
export const templateOf = (p: Project, name: string, id: string, tables: Packed[] = []): Template => {
  const cs = mainTrack(p).clips, first = cs[0], duration = cs.length ? clipEnd(cs[cs.length - 1]) : 0;
  const base = { filter: first?.filter ?? '', filterAmount: first?.filterAmount ?? 1, adjust: { ...(first?.adjust ?? ZERO_ADJUST) } };
  const all = p.tracks.flatMap((t, layer) => (t.hidden ? [] : t.clips.filter((c) => c.start < duration && !c.off).map((c) => ({ c, layer })))), levels = Object.fromEntries(p.tracks.flatMap((t, i) => (t.level === undefined ? [] : [[i, t.level]])));
  const extra = (c: Clip, like?: Partial<Clip>, skip?: (keyof More)[]) => { const more = moreOf(c, like, skip); return more ? { more } : {}; }, moving = (c: Clip) => { const kf = keysOf(c); return Object.keys(kf).length ? { kf } : {}; };
  return {
    v: 1, id, name, ratio: near(p.width, p.height).id, duration, bpm: 0, ...base, clipCount: cs.length,
    slots: cs.map((c, i) => { const gap = c.start - (i ? clipEnd(cs[i - 1]) : 0); return { dur: c.dur, trans: c.trans && { ...c.trans }, kf: keysOf(c), effect: c.effect, effectAmount: c.effectAmount, animLoop: c.animLoop, flash: false, curve: c.curve && structuredClone(c.curve), animIn: c.animIn, animOut: c.animOut, ...(p.gaps && gap > 1e-3 ? { gap } : {}), ...extra(c, base) }; }),
    texts: all.filter(({ c }) => c.kind === 'text').map(({ c, layer }) => ({ start: c.start, end: Math.min(duration, clipEnd(c)), x: 0.5 + c.x, y: 0.5 + c.y, text: c.text!.text, style: { ...c.text }, animIn: c.animIn, animOut: c.animOut, animLoop: c.animLoop, layer, ...moving(c), ...extra(c, {}, ['x', 'y']) })),
    fx: all.filter(({ c }) => c.kind === 'fx' && (c.effect || c.filter || c.grade)).map(({ c, layer }) => ({ start: c.start, dur: Math.min(c.dur, duration - c.start), effect: c.effect, amount: c.effectAmount, layer, ...moving(c), ...extra(c) })),
    bg: p.bg.type === 'image' ? { type: 'color', color: p.bg.color, color2: p.bg.color2 } : { ...p.bg }, fit: first?.fit ?? 'cover', made: Date.now(),
    ...(p.gaps ? { gaps: true } : {}), ...(tables.length ? { tables } : {}), ...(Object.keys(levels).length ? { levels } : {}),
  };
};

/** Fills a template with the person's own pictures and videos, repeating them when there are too few. */
export const applyTemplate = (p: Project, t: Template, assets: Asset[], o: { music?: Asset | null; tables?: Map<string, string> } = {}) => {
  const usable = assets.filter((a) => a.kind !== 'audio');
  if (!usable.length || !t.slots.length) return;
  const r = RATIOS.find((x) => x.id === t.ratio);
  if (r) { p.width = r.w; p.height = r.h; }
  if (t.bg) p.bg = { ...t.bg };
  p.gaps = !!t.gaps;
  for (const a of [...usable, ...(o.music ? [o.music] : [])]) if (!p.assets.some((x) => x.id === a.id)) p.assets.push(a);
  const main = mainTrack(p), used = new Map<string, number>();
  let at = 0;
  main.clips = t.slots.map((s, i) => {
    const a = usable[i % usable.length], c = clipFromAsset(a);
    Object.assign(c, { fit: t.fit ?? 'cover', kf: structuredClone(s.kf), trans: s.trans && { ...s.trans }, effect: s.effect, effectAmount: s.effectAmount, animLoop: s.animLoop, animIn: s.animIn ?? '', animOut: s.animOut ?? '', filter: t.filter, filterAmount: t.filterAmount ?? 1, adjust: { ...t.adjust }, muted: true, ...structuredClone(s.more ?? {}) });
    for (const k of Object.keys(c.kf) as (keyof Clip['kf'])[]) if (!c.kf[k]?.length) delete c.kf[k];
    if (isTimed(c)) {
      if (s.curve) c.curve = structuredClone(s.curve);
      let need = s.dur / stretch(c); // source seconds this slot uses
      if (need > a.duration && c.curve) { c.curve = null; need = s.dur; }
      const from = used.get(a.id) ?? Math.min(0.2, Math.max(0, a.duration - need) / 4), left = a.duration - from;
      c.in = left >= need ? from : Math.max(0, a.duration - need);
      c.span = Math.min(need, a.duration);
      if (c.span < need) c.speed = clamp(c.span / s.dur, 0.1, 1);
      used.set(a.id, left >= need * 2 ? from + need : 0);
      retime(c);
      c.dur = s.dur;
    } else c.dur = s.dur;
    c.start = at + (t.gaps ? s.gap ?? 0 : 0); at = clipEnd(c);
    return c;
  });
  p.tracks = p.tracks.filter((k) => k.kind !== 'fx' && k.kind !== 'text');
  normalize(p);
  // Words and effects that were on layers of their own go back to the same layers.
  const layers = new Map<number, Project['tracks'][number]>();
  const put = (c: Clip, layer?: number) => {
    const k = layer === undefined ? undefined : layers.get(layer), free = k?.kind === c.kind && k.clips.every((x) => c.start >= clipEnd(x) - 1e-3 || clipEnd(c) <= x.start + 1e-3);
    if (layer === undefined || (k && !free)) { place(p, c); return; }
    if (k) k.clips.push(c); else { const n = newTrack(c.kind === 'fx' ? 'fx' : 'text'); if (t.levels?.[layer] !== undefined) n.level = t.levels[layer]; n.clips.push(c); p.tracks.push(n); layers.set(layer, n); }
  };
  const end = projectDuration({ ...p, tracks: [main] });
  const old = main.clips.filter((_, i) => t.slots[i].flash).map((c): FxSlot => ({ start: c.start, dur: Math.min(0.42, c.dur), effect: 'beatflash', amount: 0.7 })); // templates saved by the first version
  for (const f of [...(t.fx ?? []), ...old]) if (f.start < end - 0.05) put(newClip('fx', { start: f.start, dur: Math.max(0.1, Math.min(f.dur, end - f.start)), effect: f.effect, effectAmount: f.amount, kf: structuredClone(f.kf ?? {}), ...structuredClone(f.more ?? {}) }), f.layer);
  for (const w of t.texts ?? []) if (w.start < end - 0.1) put(newClip('text', { start: w.start, dur: Math.max(0.3, Math.min(w.end, end) - w.start), x: w.x - 0.5, y: w.y - 0.5, text: { ...DEFAULT_TEXT, ...w.style, text: w.text }, animIn: w.animIn ?? '', animOut: w.animOut ?? '', animLoop: w.animLoop ?? '', kf: structuredClone(w.kf ?? {}), ...structuredClone(w.more ?? {}) }), w.layer);
  if (o.music) {
    p.tracks = p.tracks.filter((k) => k.kind !== 'audio');
    const m = clipFromAsset(o.music); m.kind = 'audio';
    m.span = Math.min(m.span, end); m.fadeOut = Math.min(0.8, end / 6); retime(m);
    const tr = newTrack('audio'); tr.clips.push(m); p.tracks.push(tr);
  }
  remark(p.tracks.flatMap((k) => (k.kind === 'main' || k.kind === 'text' || k.kind === 'fx' ? k.clips : []))); useFiles(p, o.tables ?? new Map());
  normalize(p);
};

/** Reads a template from a file someone shared. Unknown or broken parts are refused rather than guessed. */
export const readTemplate = (s: string): Template => {
  let t: Template;
  try { t = JSON.parse(s); } catch { throw new Error('This is not a template file.'); }
  const num = (v: unknown, a: number, b: number) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
  if (!t || t.v !== 1 || !Array.isArray(t.slots) || !t.slots.length || t.slots.length > 400 || !t.slots.every((q) => q && num(q.dur, 0.001, 600))) throw new Error('This file does not hold an Epic Cut template.');
  return {
    v: 1, id: '', name: String(t.name ?? 'Template').slice(0, 60), ratio: RATIOS.some((r) => r.id === t.ratio) ? t.ratio : '9:16', duration: t.slots.reduce((a, q) => a + q.dur + (t.gaps === true && num(q.gap, 0, 3600) ? q.gap! : 0), 0), bpm: num(t.bpm, 0, 400) ? t.bpm : 0,
    filter: String(t.filter ?? ''), filterAmount: num(t.filterAmount, 0, 1) ? t.filterAmount : 1, adjust: { ...ZERO_ADJUST, ...Object.fromEntries(Object.entries(t.adjust ?? {}).filter(([k, v]) => k in ZERO_ADJUST && num(v, -1, 1))) }, clipCount: t.slots.length,
    slots: t.slots.map((q) => ({ dur: q.dur, trans: q.trans && typeof q.trans.id === 'string' && num(q.trans.dur, 0.05, 5) ? { id: q.trans.id, dur: q.trans.dur } : null, kf: cleanKeys(q.kf), effect: String(q.effect ?? ''), effectAmount: num(q.effectAmount, 0, 1) ? q.effectAmount : 0.6, animLoop: String(q.animLoop ?? ''), animIn: String(q.animIn ?? ''), animOut: String(q.animOut ?? ''), flash: !!q.flash, curve: Array.isArray(q.curve) && q.curve.length > 1 && q.curve.length < 60 && q.curve.every((c) => Array.isArray(c) && num(c[0], 0, 1) && num(c[1], 0.05, 16)) ? q.curve : null, ...(t.gaps === true && num(q.gap, 0, 3600) ? { gap: q.gap } : {}), ...(cleanMore(q.more) ? { more: cleanMore(q.more) } : {}) })),
    texts: (Array.isArray(t.texts) ? t.texts : []).slice(0, 200).filter((w) => w && num(w.start, 0, 7200) && num(w.end, 0, 7200) && num(w.x, -1, 2) && num(w.y, -1, 2)).map((w) => ({ ...w, text: String(w.text ?? '').slice(0, 400), kf: cleanKeys(w.kf), more: cleanMore(w.more), layer: num(w.layer, 0, 400) ? w.layer : undefined })),
    fx: (Array.isArray(t.fx) ? t.fx : []).slice(0, 400).filter((f) => f && num(f.start, 0, 7200) && num(f.dur, 0, 7200) && num(f.amount, 0, 1) && typeof f.effect === 'string').map((f) => ({ start: f.start, dur: f.dur, effect: f.effect, amount: f.amount, kf: cleanKeys(f.kf), more: cleanMore(f.more), layer: num(f.layer, 0, 400) ? f.layer : undefined })),
    ...(t.bg && /^(color|blur|gradient)$/.test(t.bg.type) ? { bg: t.bg } : {}), ...(t.gaps === true ? { gaps: true } : {}), ...(cleanTables(t.tables).length ? { tables: cleanTables(t.tables) } : {}),
    ...(t.levels && typeof t.levels === 'object' ? { levels: Object.fromEntries(Object.entries(t.levels).filter(([k, v]) => /^\d{1,3}$/.test(k) && num(v, 0, 10))) } : {}), fit: t.fit === 'contain' ? 'contain' : 'cover', made: Date.now(),
  };
};

/** The style of a named text preset, for the built-in templates. */
export const preset = (id: string): Partial<TextStyle> => TEXT_PRESETS.find((x) => x.id === id)?.style ?? {};
