// How the pictures of the projects lie in rows: each in its own shape, all of a row equally high, the row filling the width.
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
