// From tapping Add until the first picture shows, one box says that the clips are being imported and how far it is. It counts what is
// really done: how much of them is kept on this device, whether they are in, and whether their picture is there.
import { get, player } from '../store.ts';
import { keptShare } from '../home/storage.ts';
import { endWork, showWork } from '../work.tsx';

const ID = 'opening', MOST = 90000; let turn = 0;
export const isOpening = () => !!turn && busy; let busy = false;
/** Call before the clips go in. `ready` once they are on the timeline. */
export const opening = (ids: string[], videos: boolean, atOnce = false) => {
  const mine = ++turn, t0 = performance.now(); let inside = false, seen = 0, shown = false; busy = true;
  const at = () => 0.05 + 0.6 * keptShare(ids) + (inside ? 0.2 : 0) + (seen ? 0.15 : 0), end = () => { if (mine !== turn) return; busy = false; endWork(ID); }; let since = 0; // whoever waited for it sees that it is in, and not only a flicker
  const look = () => {
    if (mine !== turn) return; const now = performance.now(); if (inside && !seen && !player.waits) seen = now; if (seen && shown && now - since < 900 && get().view !== 'home') { setTimeout(look, 80); return; }
    if ((inside && (seen || get().view === 'home')) || now - t0 > MOST) { end(); return; }
    if (!shown && (atOnce || now - t0 > 120)) { shown = true; since = now; showWork({ id: ID, say: ids.length > 1 ? 'Importing your clips' : videos ? 'Importing your video' : 'Importing', note: 'You can go on editing meanwhile.', at: 0, live: at, hide: true }); }
    setTimeout(look, 80);
  };
  look(); return { ready: () => { inside = true; }, stop: end };
};
