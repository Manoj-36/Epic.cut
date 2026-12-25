// How lengths and moments are said on Home.
export const long = (s: number) => { const n = Math.max(0, Math.round(s)), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, z = String(n % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`; };
/** Today, 4:56 PM. Yesterday, 9:53 PM. 21 Dec, 8:40 PM. An earlier year stands instead of the hour. */
export const when = (t: number, now = Date.now()) => {
  const day = (x: number) => new Date(x).setHours(0, 0, 0, 0), days = Math.round((day(now) - day(t)) / 864e5), d = new Date(t), clock = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (d.getFullYear() !== new Date(now).getFullYear() && days > 1) return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${days < 1 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${clock}`;
};
