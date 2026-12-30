// Working with keys: finding, setting, moving, copying them, and keeping the motion right when a clip is cut, turned round or sped up.
import { type Clip, type Key, type KfProp, KF_PROPS, clamp, cutKeys, hasProp, isTimed, keyed, putBase, sourceTime, timelineTime } from './model.ts';
import { type EaseId, type Handles, PLAIN_CURVE, mirrorOf } from './ease.ts';

/** Two keys closer than this are the same moment. Less than a frame, so keys on neighbouring frames stay two. */
export const NEAR = 0.012;
const near = (a: number, b: number) => Math.abs(a - b) < NEAR;
/** While this is on, every change of a value sets a key, also for things that do not move yet. */
export const auto = { on: false };

export const keyOf = (c: Clip, prop: KfProp, at: number): Key | undefined => c.kf[prop]?.find((k) => near(k.t, at));
/** Things of a clip that have keys, in a fixed order. */
export const movingProps = (c: Clip): KfProp[] => KF_PROPS.filter((p) => c.kf[p]?.length);
/** Moments inside the clip that have a key, each once. Keys a trim pushed outside are kept but not counted. */
export const keyTimes = (c: Clip, only?: KfProp): number[] => {
  const all: number[] = [];
  for (const p in c.kf) if (!only || p === only) for (const k of c.kf[p as KfProp] ?? []) if (k.t > -NEAR && k.t < c.dur + NEAR) all.push(k.t);
  all.sort((a, b) => a - b);
  return all.filter((t, i) => !i || t - all[i - 1] >= NEAR);
};

const whole = (k: Key) => !k.part || Math.abs(k.part[0] - k.part[1]) > 1 - 1e-6;
/** A movement that was only a stretch of a longer one becomes a full one of its own. */
const own = (k: Key): Key => { if (whole(k)) return k; const { part: _, of: __, ...rest } = k; return rest; };
export const setKey = (c: Clip, prop: KfProp, at: number, v: number) => {
  const ks = (c.kf[prop] ??= []), h = ks.findIndex((k) => near(k.t, at)), same = Math.abs(v - keyed(c, prop, at)) < 1e-6;
  if (h >= 0) { if (same) return; if (h) ks[h - 1] = own(ks[h - 1]); ks[h] = { ...own(ks[h]), v }; return; }
  const i = ks.findIndex((k) => k.t > at), a = ks[i - 1];
  // A key set without changing anything only cuts the movement in two.
  if (a && same) { const [l, r] = cutKeys(ks, at, prop); c.kf[prop] = [...l.slice(0, -1), ...r.map((k) => ({ ...k, t: k.t + at }))]; return; }
  if (a) ks[i - 1] = own(a);
  ks.splice(i < 0 ? ks.length : i, 0, { t: at, v, e: a ? a.e : 'ease', ...(a?.b ? { b: a.b } : {}) });
};
/** Takes keys out. The movement before one goes on to the next, and is whole again when the key had only cut it. The last value stays. */
const without = (c: Clip, prop: KfProp, gone: (k: Key) => boolean) => {
  const ks = c.kf[prop]; if (!ks) return;
  const left: Key[] = [];
  ks.forEach((k, i) => {
    if (!gone(k)) { left.push(k); return; }
    const a = left[left.length - 1], z = ks[i + 1]; if (!a) return;
    if (!z || a.e !== k.e || !a.part || !k.part || Math.abs(a.part[1] - k.part[0]) > 1e-6) { left[left.length - 1] = own(a); return; }
    const part: [number, number] = [a.part[0], k.part[1]], full = part[0] === 0 && part[1] === 1 && a.of?.[0] === a.v && a.of[1] === z.v, { part: _, of: __, ...rest } = a;
    left[left.length - 1] = full ? rest : { ...a, part };
  });
  if (left.length) c.kf[prop] = left; else { if (ks.length) putBase(c, prop, ks[0].v); delete c.kf[prop]; }
};
export const dropKey = (c: Clip, prop: KfProp, at: number) => without(c, prop, (k) => near(k.t, at));
export const removeKeysAt = (c: Clip, at: number) => { for (const p of movingProps(c)) dropKey(c, p, at); };

/** Sets a property: a key when it already moves or keys are set by themselves, else the plain value. */
export const setProp = (c: Clip, prop: KfProp, v: number, local: number) => {
  if (prop === 'volume' && v > 2) c.guard = true;
  if ((c.kf[prop]?.length || auto.on) && hasProp(c, prop)) setKey(c, prop, clamp(local, 0, c.dur), v); else putBase(c, prop, v);
};

// ---------- a choice of keys ----------
/** One key: the property it is for and its time in the clip. */
export interface Pick { prop: KfProp; t: number }
export const picksAt = (c: Clip, at: number, only?: KfProp): Pick[] => movingProps(c).filter((p) => !only || p === only).flatMap((prop) => { const k = keyOf(c, prop, at); return k ? [{ prop, t: k.t }] : []; });
export const allPicks = (c: Clip, only?: KfProp): Pick[] => movingProps(c).filter((p) => !only || p === only).flatMap((prop) => c.kf[prop]!.filter((k) => k.t > -NEAR && k.t < c.dur + NEAR).map((k) => ({ prop, t: k.t })));
const chosen = (picks: Pick[], prop: KfProp) => { const ts = picks.filter((q) => q.prop === prop).map((q) => q.t); return (k: Key) => ts.some((t) => near(t, k.t)); };

/** Moves keys by `d` seconds, as far as the clip allows. A key that lands on another one takes its place. Returns the shift made. */
export const shiftKeys = (c: Clip, picks: Pick[], d: number): number => {
  if (!picks.length) return 0;
  const ts = picks.map((q) => q.t), lo = Math.min(...ts), hi = Math.max(...ts);
  d = clamp(d, Math.min(0, -lo), Math.max(0, c.dur - hi));
  for (const p of new Set(picks.map((q) => q.prop))) {
    const mine = chosen(picks, p), ks = c.kf[p] ?? [], moved = ks.filter(mine).map((k) => ({ ...k, t: k.t + d }));
    c.kf[p] = [...ks.filter((k) => !mine(k) && !moved.some((m) => near(m.t, k.t))), ...moved].sort((a, b) => a.t - b.t);
  }
  return d;
};
export const deleteKeys = (c: Clip, picks: Pick[]) => { for (const p of new Set(picks.map((q) => q.prop))) without(c, p, chosen(picks, p)); };
/** Gives the movements after these keys another shape. */
export const easeKeys = (c: Clip, picks: Pick[], e: EaseId, b?: Handles) => {
  for (const p of new Set(picks.map((q) => q.prop))) { const mine = chosen(picks, p); c.kf[p] = c.kf[p]?.map((k) => (mine(k) ? { t: k.t, v: k.v, e, ...(e === 'curve' ? { b: [...(b ?? PLAIN_CURVE)] as Handles } : {}) } : k)); }
};

export interface KeyClip { keys: { prop: KfProp; k: Key }[]; from: number } // from: where the first key stood in its clip
export const copyKeys = (c: Clip, picks: Pick[]): KeyClip | null => {
  const keys = [...new Set(picks.map((q) => q.prop))].flatMap((prop) => c.kf[prop]?.filter(chosen(picks, prop)).map((k) => ({ prop, k: structuredClone(k) })) ?? []);
  if (!keys.length) return null;
  const from = Math.min(...keys.map((q) => q.k.t));
  for (const q of keys) q.k.t -= from;
  return { keys, from };
};
/** Puts copied keys on a clip, the first one at `at`. Properties the clip does not have are left out. Returns the new keys. */
export const pasteKeys = (c: Clip, from: KeyClip, at: number): Pick[] => {
  const out: Pick[] = [];
  for (const { prop, k } of from.keys) {
    const t = at + k.t;
    if (!hasProp(c, prop) || t > c.dur + NEAR) continue;
    c.kf[prop] = [...(c.kf[prop] ?? []).filter((q) => !near(q.t, t)), { ...structuredClone(k), t }].sort((a, b) => a.t - b.t);
    out.push({ prop, t });
  }
  return out;
};

// ---------- edits of the clip ----------
/** Every key at another time. `turned`: the times now run the other way, so each movement does too. */
const mapTimes = (ks: Key[], f: (t: number) => number, turned: boolean): Key[] => {
  if (!turned) return ks.map((k) => ({ ...k, t: f(k.t) }));
  const out: Key[] = [];
  for (let i = ks.length - 1; i >= 0; i--) {
    const b = ks[i], a = ks[i - 1], at = { t: f(b.t), v: b.v }; // the movement that led to b now starts at b
    if (!a) { out.push({ ...at, e: 'linear' }); continue; }
    const plain = !a.part && mirrorOf(a.e, a.b);
    if (plain) { out.push({ ...at, ...plain }); continue; }
    const [x, y] = a.part ?? [0, 1], of = a.of ?? (a.part || a.e === 'hold' ? undefined : [a.v, b.v] as [number, number]), full = x === 1 && y === 0 && (!of || (of[0] === b.v && of[1] === a.v));
    out.push({ ...at, e: a.e, ...(a.b ? { b: a.b } : {}), ...(full ? {} : { part: [y, x] as [number, number], ...(of ? { of } : {}) }) });
  }
  return out;
};
/** The moment of a clip that shows what another version of it showed at `t`. Also right outside the clip. */
const sameMoment = (was: Clip, now: Clip) => (t: number) => {
  if (!isTimed(was) || !isTimed(now) || !was.span) return (t / was.dur) * now.dur;
  const s = sourceTime(was, was.start + t), a = now.reverse ? now.in + now.span : now.in, b = now.reverse ? now.in : now.in + now.span, u = (s - a) / (b - a || 1);
  return u <= 0 || u >= 1 ? u * now.dur : timelineTime(now, s) - now.start;
};
/** After a change of speed, direction or length: every key goes to where its picture is now. `was` is the clip before. */
export const followPicture = (was: Clip, now: Clip) => {
  const f = sameMoment(was, now), turned = was.reverse !== now.reverse;
  for (const p of KF_PROPS) { const ks = was.kf[p]; if (ks?.length) now.kf[p] = mapTimes(ks, f, turned); }
};
/** The keys for a stretch of a clip, from `a` to `b` seconds. */
export const sliceKeys = (kf: Clip['kf'], a: number, b: number): Clip['kf'] => {
  const out: Clip['kf'] = {};
  for (const p of KF_PROPS) {
    let ks = kf[p]; if (!ks?.length) continue;
    ks = structuredClone(ks);
    ks = ks[0].t < a ? cutKeys(ks, a, p)[1] : ks.map((k) => ({ ...k, t: k.t - a }));
    out[p] = ks[ks.length - 1].t > b - a && ks[0].t < b - a ? cutKeys(ks, b - a, p)[0] : ks;
  }
  return out;
};
/** Holds everything where it is at a moment and takes the keys away. */
export const settleAt = (c: Clip, local: number) => { for (const p of KF_PROPS) if (c.kf[p]?.length) putBase(c, p, keyed(c, p, local)); c.kf = {}; };

