// Thumbnail cache. Pictures come from the engine at source time i * 2^level. A missing one is covered by
// a coarser or finer neighbour until it arrives, so clips are never blank while zooming.
import { player } from '../store.ts';

interface Entry { img: ImageBitmap; used: number }
type Level = Map<number, Entry>;
export const MIN_LEVEL = -5, MAX_LEVEL = 9;

export class Thumbs {
  private all = new Map<string, Map<number, Level>>();
  private n = 0;
  private want = new Map<string, { asset: string; step: number; i: number }>();
  private sent = new Set<string>();
  private tries = 0;
  private timer = 0;
  tick = 0;
  constructor(private limit: number, private changed: () => void) {
    player.onThumb = (asset, step, i, img) => {
      const l = Math.round(Math.log2(step));
      let a = this.all.get(asset); if (!a) this.all.set(asset, (a = new Map()));
      let m = a.get(l); if (!m) a.set(l, (m = new Map()));
      const old = m.get(i); if (old) { old.img.close(); this.n--; }
      m.set(i, { img, used: this.tick }); this.n++;
      this.tries = 0;
      if (this.n > this.limit) this.sweep();
      this.changed();
    };
  }

  /** Best picture for a cell now, noting the exact one as wanted when it is missing. */
  get(asset: string, level: number, i: number, ask = true): ImageBitmap | null {
    const a = this.all.get(asset), e = a?.get(level)?.get(i);
    if (e) { e.used = this.tick; return e.img; }
    if (ask) { const k = `${asset}|${level}|${i}`; if (!this.want.has(k)) this.want.set(k, { asset, step: 2 ** level, i }); }
    if (!a) return null;
    for (let u = 1; u < 7; u++) { const m = a.get(level + u); if (!m) continue; const b = i >> u, q = m.get(b) ?? m.get(b + 1); if (q) { q.used = this.tick; return q.img; } }
    for (let u = 1; u < 6; u++) { const m = a.get(level - u); if (!m) continue; const b = i << u; for (let j = 0; j < 1 << u; j++) { const q = m.get(b + j); if (q) { q.used = this.tick; return q.img; } } }
    const m = a.get(level); if (m) for (let d = 1; d < 5; d++) { const q = m.get(i - d) ?? m.get(i + d); if (q) return q.img; }
    return null;
  }

  begin() { this.tick++; this.want.clear(); }
  /** Sends what the last paint missed. Waits for the view to rest so a fast zoom does not flood the engine. */
  end(rest: number) {
    clearTimeout(this.timer);
    if (!this.want.size) return;
    this.timer = window.setTimeout(() => {
      if (!this.want.size) return;
      let fresh = false;
      for (const k of this.want.keys()) if (!this.sent.has(k)) { fresh = true; break; }
      if (fresh) this.tries = 0;
      // Everything missing is already on its way. Ask again only after a while: a file may still have been opening.
      if (!fresh && rest >= 0 || this.tries > 12) { this.timer = window.setTimeout(() => this.end(-1), 1500); return; }
      this.tries++;
      this.sent = new Set(this.want.keys());
      if (!player.playing) player.remote.send({ type: 'thumbs', want: [...this.want.values()] });
      this.timer = window.setTimeout(() => this.end(-1), 1500);
    }, Math.max(0, rest));
  }

  private sweep() {
    const es: { m: Level; i: number; e: Entry }[] = [];
    for (const a of this.all.values()) for (const m of a.values()) for (const [i, e] of m) if (e.used < this.tick) es.push({ m, i, e });
    es.sort((x, y) => x.e.used - y.e.used);
    for (const { m, i, e } of es.slice(0, Math.max(0, this.n - Math.round(this.limit * 0.75)))) { e.img.close(); m.delete(i); this.n--; }
  }
  close() { clearTimeout(this.timer); for (const a of this.all.values()) for (const m of a.values()) for (const e of m.values()) e.img.close(); this.all.clear(); player.onThumb = (_a, _s, _i, img) => img.close(); }
}
