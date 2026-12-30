// Keeps texts, stickers, overlays, effects and sounds over the picture they were put on.
//
// Nothing is stored for this. After an edit the main track is compared with how it was before. Each clip on another
// track belongs to the main clip its start lies over, and moves to where that same picture is now. So it works for
// every edit, whoever makes it: cuts, trims, speed, a new order, clips put in or taken out.
import { type Clip, type Project, clipEnd, isTimed, mainTrack, newTrack, sourceTime, timelineTime } from './model.ts';

const same = (a: Clip, b: Clip) => a === b || (a.id === b.id && a.start === b.start && a.dur === b.dur && a.in === b.in && a.span === b.span && a.reverse === b.reverse && a.assetId === b.assetId && (a.curve === b.curve || (!!a.curve && !!b.curve && a.curve.join() === b.curve.join())));
const still = (a: Clip[], b: Clip[]) => a.length === b.length && a.every((c, i) => same(c, b[i]));

/** The clip at a time in a list sorted by start, or -1. */
const at = (cs: Clip[], t: number) => { let lo = 0, hi = cs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (cs[m].start <= t) lo = m + 1; else hi = m; } return lo && t < clipEnd(cs[lo - 1]) ? lo - 1 : -1; };

interface Change { was: Clip[]; now: Clip[]; byId: Map<string, Clip>; fresh: Clip[]; elsewhere: Map<string, Clip>; mixed: boolean; gaps: boolean }

/** Where the picture that was at `t` is now. `gone` when that picture was cut away. */
const follow = (q: Change, i: number, t: number): { t: number; gone: boolean; on: Clip | null } => {
  const c = q.was[i], n = q.byId.get(c.id), l = t - c.start;
  const timed = isTimed(c) && (!n || (isTimed(n) && n.assetId === c.assetId && n.reverse === c.reverse)), s = timed ? sourceTime(c, t) : 0;
  const holds = (x: Clip) => isTimed(x) && x.assetId === c.assetId && x.reverse === c.reverse && s >= x.in - 1e-6 && s <= x.in + x.span + 1e-6;
  if (n) {
    if (timed ? holds(n) : l <= n.dur + 1e-6) return { t: timed ? timelineTime(n, s) : n.start + l, gone: false, on: n };
    // Split off, or cut away. The other half of a split is a new clip with the same picture.
    if (timed) { const x = q.fresh.find(holds); if (x) return { t: timelineTime(x, s), gone: false, on: x }; }
    else { let left = l - n.dur, k = q.now.indexOf(n) + 1; for (; k < q.now.length && q.fresh.includes(q.now[k]) && q.now[k].assetId === c.assetId; k++) { const x = q.now[k]; if (left <= x.dur + 1e-6) return { t: x.start + left, gone: false, on: x }; left -= x.dur; } }
    const late = timed ? (s > n.in + n.span) !== c.reverse : true;
    return { t: late ? clipEnd(n) : n.start, gone: true, on: n };
  }
  if (timed) {
    const x = q.fresh.find(holds); if (x) return { t: timelineTime(x, s), gone: false, on: x };
    // Cut into pieces with parts left out: the end of the piece before the hole.
    const pieces = q.fresh.filter((y) => isTimed(y) && y.assetId === c.assetId && y.in >= c.in - 1e-6 && y.in + y.span <= c.in + c.span + 1e-6);
    if (pieces.length) { const before = pieces.filter((y) => (c.reverse ? y.in > s : y.in + y.span < s)).at(-1); return { t: before ? clipEnd(before) : pieces[0].start, gone: true, on: before ?? pieces[0] }; }
  }
  const o = q.elsewhere.get(c.id); // lifted to another track
  if (o) return { t: o.start + Math.min(l, o.dur), gone: false, on: null };
  if (q.gaps) return { t, gone: true, on: null };
  // Taken out or swapped for something else: the same distance into whatever stands there now.
  let a = i, b = i; while (a > 0 && !q.byId.has(q.was[a - 1].id)) a--; while (b < q.was.length && !q.byId.has(q.was[b].id)) b++;
  const from = a ? clipEnd(q.byId.get(q.was[a - 1].id)!) : 0, next = q.was[b] && q.byId.get(q.was[b].id), to = next && next.start >= from ? next.start : from + (q.now.length && !next ? Math.max(0, clipEnd(q.now[q.now.length - 1]) - from) : 0);
  return { t: Math.min(from + t - q.was[a].start, Math.max(from, to)), gone: to - from < 1e-6, on: null };
};

/** Things that belong to the whole video rather than to one clip: background music, a watermark, a look over everything. */
const wide = (c: Clip, main: Clip[]) => {
  let touched = 0, full = 0;
  for (const m of main) { if (Math.min(clipEnd(m), clipEnd(c)) - Math.max(m.start, c.start) > 0.05) touched++; if (c.start <= m.start + 0.05 && clipEnd(c) >= clipEnd(m) - 0.05) full++; }
  return full > 0 && (touched > 1 || c.kind === 'audio' || c.kind === 'fx');
};

/** Clips on other tracks that lie wholly over the main clips `ids`, and so go away with them. */
export const attached = (p: Project, ids: string[]): string[] => {
  if (!p.linked) return [];
  const all = mainTrack(p).clips, gone = all.filter((c) => ids.includes(c.id));
  if (!gone.length || gone.length === all.length) return [];
  return p.tracks.flatMap((t) => (t.kind === 'main' || t.locked ? [] : t.clips.filter((c) => !c.free && !ids.includes(c.id) && gone.some((g) => c.start >= g.start - 0.02 && c.start < clipEnd(g) - 0.02) && all.every((m) => gone.includes(m) || Math.min(clipEnd(m), clipEnd(c)) - Math.max(m.start, c.start) < 0.05)).map((c) => c.id)));
};

/** The clips that follow this one, when it is on the main track, else the clip itself. */
export const followers = (p: Project, id: string): Clip[] => { const m = mainTrack(p).clips.find((c) => c.id === id), l = p.tracks.flatMap((t) => (t.kind === 'main' ? [] : t.clips)); return m ? l.filter((c) => c.start >= m.start - 0.02 && c.start < clipEnd(m) - 0.02) : l.filter((c) => c.id === id); };
/** Unlinks them all, or links them again when none was linked. Returns whether they are linked now. */
export const flipLink = (p: Project, id: string): boolean => { const l = followers(p, id), on = l.every((c) => c.free); for (const c of l) if (on) delete c.free; else c.free = true; return on; };

/**
 * Moves what lies over the main track after an edit. `base` is the project before the gesture, `cur` the one before
 * this step of it: during a drag everything is worked out from `base`, so dragging back puts all of it back.
 * Clips the edit itself moved are left where it put them. Changed clips are replaced, never written to.
 * Returns true when something was moved.
 */
export const relink = (base: Project, cur: Project, next: Project): boolean => {
  if (!next.linked) return false;
  const was = mainTrack(base).clips, now = mainTrack(next).clips;
  if (still(was, now) && (base === cur || still(mainTrack(cur).clips, now))) return false;
  const byId = new Map(now.map((c) => [c.id, c])), old = new Set(was.map((c) => c.id));
  if (!was.some((c) => byId.has(c.id)) && !now.some((n) => was.some((c) => c.assetId === n.assetId && isTimed(n) && isTimed(c) && n.in >= c.in - 1e-6 && n.in + n.span <= c.in + c.span + 1e-6))) return false; // a whole new main track
  const kept = was.filter((c) => byId.has(c.id)).map((c) => byId.get(c.id)!.start);
  const q: Change = { was, now, byId, fresh: now.filter((c) => !old.has(c.id)), elsewhere: new Map(next.tracks.flatMap((t) => (t.kind === 'main' ? [] : t.clips.filter((c) => old.has(c.id)).map((c) => [c.id, c] as const)))), mixed: kept.some((s, i) => i > 0 && s < kept[i - 1]), gaps: next.gaps };
  const curAt = new Map<string, Clip>(); for (const t of cur.tracks) if (t.kind !== 'main') for (const c of t.clips) curAt.set(c.id, c);
  const plan: Plan = new Map();
  for (const bt of base.tracks) {
    if (bt.kind === 'main' || bt.locked) continue;
    for (const b of bt.clips) {
      if (b.free) { plan.set(b.id, { t: b.start, dur: b.dur }); continue; }
      const i = at(was, b.start + 1e-6); if (i < 0) { plan.set(b.id, { t: b.start, dur: b.dur }); continue; }
      // Most clips cover no whole main clip, which is quickly seen.
      const w = !(b.start > was[i].start + 0.05 && (i + 1 >= was.length || clipEnd(b) < clipEnd(was[i + 1]) - 0.05)) && wide(b, was);
      if (w && (b.start < 0.05 || q.mixed)) { plan.set(b.id, { t: b.start, dur: b.dur }); continue; }
      const f = follow(q, i, b.start);
      let t = f.t, dur = b.dur;
      if (b.caption) {
        // A caption belongs to spoken words, so its end follows them too, and without them it goes.
        const j = at(was, clipEnd(b) - 1e-4);
        if (j === i || (j > i && !q.mixed)) dur = follow(q, j, Math.min(clipEnd(b), clipEnd(was[j])) - 1e-7).t + Math.max(0, clipEnd(b) - clipEnd(was[j])) - t;
        else if (j < 0) { const l = follow(q, i, clipEnd(was[i]) - 1e-7).t; dur = Math.max(dur - (clipEnd(was[i]) - b.start) + (l - t), 0); }
        if (Math.abs(dur - b.dur) < 1e-5) dur = b.dur;
        if (dur < 0.06) { plan.set(b.id, null); continue; }
      } else if (f.gone && f.on && !w) t = Math.max(f.on.start, Math.min(t, clipEnd(f.on) - Math.min(b.dur, clipEnd(was[i]) - b.start)));
      plan.set(b.id, { t: Math.abs(t - b.start) < 1e-6 ? b.start : Math.max(0, t), dur });
    }
  }
  return settle(base, cur, next, plan, curAt);
};

/** Where each clip goes, or null when it goes away. */
type Plan = Map<string, { t: number; dur: number } | null>;
const settle = (base: Project, cur: Project, next: Project, plan: Plan, curAt: Map<string, Clip>) => {
  let changed = false;
  for (const tr of next.tracks) {
    if (tr.kind === 'main' || tr.locked) continue;
    const out: Clip[] = []; let touched = false;
    for (const c of tr.clips) {
      const w = plan.get(c.id), was = curAt.get(c.id);
      if (w === undefined || !was || was.start !== c.start) { out.push(c); continue; }
      if (w === null) { touched = true; continue; }
      const dur = c.caption && was.dur === c.dur ? w.dur : c.dur;
      if (w.t === c.start && dur === c.dur) out.push(c); else { touched = true; out.push({ ...c, start: w.t, dur }); }
    }
    if (touched) { tr.clips = out.sort((a, b) => a.start - b.start); changed = true; }
  }
  // Captions an earlier step of the same drag took away come back when their words do.
  if (base !== cur) for (const bt of base.tracks) for (const b of bt.clips) {
    const w = b.caption && !curAt.has(b.id) ? plan.get(b.id) : null;
    if (!w) continue;
    let tr = next.tracks.find((t) => t.id === bt.id);
    if (!tr) { tr = { ...bt, clips: [] }; next.tracks.push(tr); }
    tr.clips = [...tr.clips, { ...b, start: w.t, dur: w.dur }].sort((x, y) => x.start - y.start); changed = true;
  }
  if (changed) unstack(next);
  return changed;
};

/** Two clips that now lie over each other on one track: captions give way in time, others go to a free track. */
const unstack = (p: Project) => {
  for (const t of [...p.tracks]) {
    if (t.kind === 'main') continue;
    let last = -1, bad = false;
    for (const c of t.clips) { if (c.start < last - 1e-4) { bad = true; break; } last = Math.max(last, clipEnd(c)); }
    if (!bad) continue;
    const keep: Clip[] = [], move: Clip[] = [];
    for (const c of t.clips) {
      const l = keep[keep.length - 1];
      if (!l || c.start >= clipEnd(l) - 1e-4) keep.push(c);
      else if (l.caption && c.caption && c.start - l.start > 0.1) { keep[keep.length - 1] = { ...l, dur: c.start - l.start }; keep.push(c); }
      else move.push(c);
    }
    t.clips = keep;
    for (const c of move) {
      const to = p.tracks.find((x) => x !== t && x.kind === t.kind && !x.locked && x.clips.every((y) => c.start >= clipEnd(y) - 1e-4 || clipEnd(c) <= y.start + 1e-4));
      if (to) to.clips = [...to.clips, c].sort((a, b) => a.start - b.start); else { const n = newTrack(t.kind); n.muted = t.muted; n.hidden = t.hidden; n.clips.push(c); p.tracks.splice(p.tracks.indexOf(t) + 1, 0, n); }
    }
  }
};
