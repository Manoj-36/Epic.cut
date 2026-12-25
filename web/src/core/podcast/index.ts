// The folder edit from beginning to end, without a screen: files with their loudness in, plan out. See docs/podcast-mode.md.
import type { Stretch } from '../../ai/commands/listen.ts';
import type { Role } from './roles.ts';
import { type Cam, type Cut, type Wish, planPodcast } from './plan.ts';
import { type Read, fineTune } from './fine.ts';
import { type Line, type Placed, lineUp } from './sync.ts';
import { type Lane, type Talk, talkOf } from './talk.ts';

export interface Source { id: string; role: Role; who: string; source: string; dur: number; peaks: ArrayLike<number> | null }
export interface Ready { placed: Map<string, Placed>; lost: string[]; talk: Talk; people: string[] }

/** Who talks between two moments, from files that are in place. */
export const talkIn = (on: Source[], placed: Map<string, Line>, from: number, to: number): Talk => {
  const lanes = (role: Role): Lane[] => { const m = new Map<string, Lane>(); for (const s of on) if (s.role === role && s.peaks?.length) { const key = s.who || s.source, l = m.get(key) ?? { who: s.who || '', files: [] }; l.files.push({ peaks: s.peaks, line: placed.get(s.id)! }); m.set(key, l); } return [...m.values()]; };
  // Best a microphone for each person. With only one, the cameras tell who talks and it is heard for the pauses.
  const M = lanes('mic'), C = lanes('camera'), use = M.length > 1 ? M : C.length > 1 ? C : M.length ? M : C.length ? C : lanes('wide');
  return talkOf(use, from, to, use !== M && M.length ? M : []);
};
/** Lines everything up and finds out who talks when. `lost`: files whose sound fits to none of the others. */
export const hear = async (all: Source[], o: { step?: (v: number) => void; stop?: () => void; read?: Read } = {}): Promise<Ready> => {
  const heard = all.filter((s) => (s.role === 'mic' || s.role === 'camera' || s.role === 'wide') && s.peaks?.length), mics = heard.filter((s) => s.role === 'mic'), lead = [...(mics.length ? mics : heard)].sort((a, b) => b.dur - a.dur)[0];
  if (!lead) throw new Error('None of these files has sound, so they cannot be lined up.');
  const ears = heard.map((s) => ({ id: s.id, dur: s.dur, peaks: s.peaks! })), rough = await lineUp(ears, { first: lead.id, step: (v) => o.step?.(o.read ? v / 2 : v), stop: o.stop }), ps = o.read ? await fineTune(ears, rough, o.read, { step: (v) => o.step?.(0.5 + v / 2) }) : rough, placed = new Map(ps.filter((p) => p.sure > 0).map((p) => [p.id, p]));
  const lost = all.filter((s) => (s.role === 'mic' || s.role === 'camera' || s.role === 'wide') && !placed.has(s.id)).map((s) => s.id), on = heard.filter((s) => placed.has(s.id));
  const talk = talkIn(on, placed, Math.min(...on.map((s) => placed.get(s.id)!.at)), Math.max(...on.map((s) => placed.get(s.id)!.at + s.dur * placed.get(s.id)!.k)));
  return { placed, lost, talk, people: talk.people };
};
export const cutOf = (all: Source[], r: Ready, wish: Wish): Cut => {
  const cams = all.filter((s) => (s.role === 'camera' || s.role === 'wide') && r.placed.has(s.id)).map((s): Cam => { const l = r.placed.get(s.id)!; return { id: s.id, who: s.role === 'wide' ? -1 : s.who && r.people.includes(s.who) ? r.people.indexOf(s.who) : -2, has: [[l.at, l.at + s.dur * l.k] as Stretch] }; });
  return planPodcast(r.talk, cams, wish);
};
