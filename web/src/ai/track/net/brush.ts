// The reading and drawing of a clip's pictures, done by a worker of its own (brush.worker.ts). For the cut-out with two at work.
import type { Asset } from '../../../core/model.ts';
import type { Grey } from '../flow.ts';
import type { Moved, View, Walk } from '../reader.ts';
import type { FromBrush, ToBrush } from './brush.worker.ts';

/** Said when it fails: then all is read and drawn in the cut-out's own worker. */
export const NO_BRUSH = 'the drawing part stopped';
type R = readonly number[];
export class Brush {
  private w: Worker; private n = 0; private ids = 0; private wait = new Map<number, { ok: (m: never) => void; no: (e: Error) => void }>(); private wheres = new Map<number, (n: number) => R>();
  private bad: Error | null = null; private lost: (e: Error) => void;
  private constructor(w: Worker, lost: (e: Error) => void) { this.w = w; this.lost = lost; }
  /** `eyes`: where the pictures for the second part go. `lost`: told when none of them will come any more. */
  static open(file: Blob, info: Asset, id: string, t: number[], eyes: MessagePort, lost: (e: Error) => void): Promise<Brush> {
    return new Promise((ok, no) => {
      const w = new Worker(new URL('./brush.worker.ts', import.meta.url), { type: 'module' }), b = new Brush(w, lost), late = setTimeout(() => b.fail('it did not start'), 20000); b.wait.set(0, { ok: () => { clearTimeout(late); ok(b); }, no });
      w.onerror = (e) => { e.preventDefault(); b.fail(e.message); };
      w.onmessage = (e: MessageEvent<FromBrush>) => {
        const m = e.data; if (m.type === 'bad') b.fail(m.message); else if (m.type === 'where') b.say({ type: 'where', q: m.q, r: b.wheres.get(m.w)?.(m.n) ?? [0, 0, info.width, info.height] });
        else { const q = m.type === 'ready' ? 0 : m.q; b.wait.get(q)?.ok(m as never); b.wait.delete(q); }
      };
      b.say({ type: 'open', file, info, id, t, eyes }, [eyes]);
    });
  }
  private say(m: ToBrush, move: Transferable[] = []) { if (!this.bad) this.w.postMessage(m, move); }
  private fail(why: string) { if (this.bad) return; this.bad = new Error(/^(This (video|picture)|Only a)/.test(why) ? why : `${NO_BRUSH}: ${why}`); this.w.terminate(); for (const q of this.wait.values()) q.no(this.bad); this.wait.clear(); this.lost(this.bad); }
  private ask<T extends FromBrush['type']>(m: (q: number) => ToBrush): Promise<Extract<FromBrush, { type: T }>> { const p = new Promise<Extract<FromBrush, { type: T }>>((ok, no) => { if (this.bad) { no(this.bad); return; } const q = ++this.n; this.wait.set(q, { ok: ok as (m: never) => void, no }); this.say(m(q)); }); p.catch(() => {}); return p; }
  /** Pictures drawn for the shape of a person, by its worker number `to`, go here. */
  link(to: number, port: MessagePort) { this.say({ type: 'link', to: to + 1, port }, [port]); }
  close() { this.bad ??= new Error('cancelled'); this.w.terminate(); for (const q of this.wait.values()) q.no(this.bad); this.wait.clear(); }
  private view(i: number, id: number): View {
    let used = true; const own = (rect: R): R => [...rect];
    return {
      i, free: () => { if (used) { used = false; this.say({ type: 'free', id }); } }, grab: () => { throw new Error('This picture is drawn elsewhere.'); }, copy: () => Promise.reject(new Error('This picture is drawn elsewhere.')),
      px: async (rect, n) => (await this.ask<'px'>((q) => ({ type: 'px', q, id, rect: own(rect), n }))).px, grey: async (rect, n): Promise<Grey[]> => (await this.ask<'grey'>((q) => ({ type: 'grey', q, id, rect: own(rect), n }))).grey,
      moved: async (rect, n, to, where): Promise<Moved> => (await this.ask<'moved'>((q) => ({ type: 'moved', q, id, rect: own(rect), n, to, where }))).r,
      eyes: (rect, n) => { const ticket = ++this.ids; this.say({ type: 'eyes', ticket, id, rect: own(rect), n, to: 0 }); return ticket; }, send: (rect, n) => (to) => { const ticket = ++this.ids; this.say({ type: 'eyes', ticket, id, rect: own(rect), n, to: to + 1 }); return ticket; },
      keep: (rect, n) => { const to = (this.ids += 1); this.say({ type: 'keep', from: id, id: to, rect: own(rect), n }); return this.view(i, to); },
    };
  }
  private walk(a: number, b: number, where?: (n: number) => R): Walk {
    const w = ++this.ids; let last: View | null = null, begun = false, over = false; const begin = () => { if (begun) return; begun = true; if (where) this.wheres.set(w, where); this.say({ type: 'walk', w, a, b, back: !!where }); };
    const on = async (goal: number | null, thin: number | null, rect: R, n: number) => {
      begin(); const id = ++this.ids; this.ids += goal === null ? 0 : b - a + 1; const m = await this.ask<'on'>((q) => ({ type: 'on', q, w, goal, thin, rect: [...rect], n, id }));
      return { v: m.last === null ? null : this.view(m.last, id), wait: m.kept.map((i, k) => this.view(i, id + 1 + k)), left: m.left };
    };
    const done = async () => { last?.free(); last = null; if (!over && begun) this.say({ type: 'over', w }); over = true; this.wheres.delete(w); return { value: undefined, done: true as const }; };
    const it: Walk = {
      on, next: async () => { last?.free(); last = null; if (over) return { value: undefined, done: true }; const { v } = await on(null, null, [0, 0, 1, 1], 1); if (!v) return done(); last = v; return { value: { ...v, hold: () => { last = null; return v; } }, done: false }; },
      return: done, throw: async (e) => { await done(); throw e; }, [Symbol.asyncIterator]: () => it, [Symbol.asyncDispose]: async () => { await done(); },
    };
    return it;
  }
  forward(a: number, b: number): Walk { return this.walk(a, b); }
  backward(a: number, b: number, where: (n: number) => R): Walk { return this.walk(a, b, where); }
}
