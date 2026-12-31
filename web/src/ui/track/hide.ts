// Blur Object is an effect on one thing in the picture, so it starts with pointing at that thing. It is followed, and a
// layer with the effect goes with it (core/follow.ts, `patch`).
import { type Clip, clipEnd } from '../../core/model.ts';
import { get, player, set, toast } from '../store.ts';
import { isPhone } from '../phone.ts';
import { canFollow, put, under } from './track.ts';

export const HIDER = 'blurobject';
/** Opens Tracking with everything set for it, on the chosen video or the one under the playhead. True when there is one. */
export const hideThing = (chosen: Clip | null | undefined): boolean => {
  const t = player.now(), c = canFollow(chosen) ? chosen : under(get().project, t); if (!canFollow(c)) { toast('“Blur Object” needs a video. Put the playhead on one.'); return false; }
  player.pause(); if (t < c.start || t >= clipEnd(c)) player.seek(c.start + 0.01);
  put({ hide: true, what: 'object', part: 'object', mark: null, boxes: null });
  set({ sel: [c.id], inspect: 'track', ...(isPhone() ? { sheet: 'i:track' } : {}) }); return true;
};
