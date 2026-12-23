import { player } from '../store.ts';

/** What the stage shows right now, as a picture of its own. */
export const grab = () => { const f = document.querySelector<HTMLElement>('.st-frame'), v = player.canvas; if (!f || !v.width) return null; const e = document.createElement('canvas'), r = f.getBoundingClientRect(); e.width = Math.round(r.width * 2); e.height = Math.round(r.height * 2); try { e.getContext('2d')!.drawImage(v, 0, 0, e.width, e.height); } catch { return null; } return e; };
