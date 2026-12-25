// How the pictures of the projects lie in rows: each in its own shape, all of a row equally high, the row filling the width.
// And how lengths and moments are said on Home.
export interface Sized { width: number; height: number }
export interface Line<T> { items: T[]; h: number }
/** Very long shapes are cut a little, so that one of them cannot push a row flat. */
export const shape = (c: Sized) => Math.max(0.5, Math.min(2.2, c.width / c.height || 1));
export const rowsOf = <T extends Sized>(list: T[], width: number, tall: number, gap: number): Line<T>[] => {
  const out: Line<T>[] = []; let now: T[] = [], sum = 0;
  for (const c of list) {
    now.push(c); sum += shape(c);
    const h = (width - gap * (now.length - 1)) / sum;
    if (h <= tall) { out.push({ items: now, h }); now = []; sum = 0; }
  }
  if (now.length) out.push({ items: now, h: Math.min(tall, (width - gap * (now.length - 1)) / sum) });
  return out;
};
/** Today, This week, then months. */
export const groupOf = (t: number, now = Date.now()) => {
  const day = (x: number) => new Date(x).setHours(0, 0, 0, 0), days = Math.round((day(now) - day(t)) / 864e5), d = new Date(t);
  return days < 1 ? 'Today' : days < 7 ? 'This week' : d.toLocaleDateString(undefined, { month: 'long', ...(d.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
};
export const long = (s: number) => { const n = Math.max(0, Math.round(s)), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, z = String(n % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`; };
export const ago = (t: number, now = Date.now()) => {
  const m = Math.floor((now - t) / 6e4), n = (v: number, w: string) => `${v} ${w}${v === 1 ? '' : 's'} ago`, day = (x: number) => new Date(x).setHours(0, 0, 0, 0), days = Math.round((day(now) - day(t)) / 864e5);
  return m < 1 ? 'just now' : m < 60 ? n(m, 'minute') : days < 1 ? n(Math.floor(m / 60), 'hour') : days === 1 ? 'yesterday' : days < 7 ? n(days, 'day') : `on ${new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) })}`;
};
