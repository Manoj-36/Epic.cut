// A worker that never says it is ready gets company; what was said meanwhile is not lost (see Sure in ui/player.ts).
import { afterEach, expect, test, vi } from 'vitest';
import type { ToWorker } from '../src/engine/protocol.ts';

class Fake extends EventTarget {
  got: string[] = []; dead = false;
  constructor(public alive: boolean) { super(); }
  postMessage(m: { type: string; id?: number }) { if (!this.alive || this.dead) return; this.got.push(m.type); if (m.type === 'init') this.say({ type: 'ready' }); if (m.type === 'rpc') this.say({ type: 'reply', id: m.id, ok: true, value: 'here' }); }
  say(data: unknown) { queueMicrotask(() => this.dispatchEvent(new MessageEvent('message', { data }))); }
  terminate() { this.dead = true; }
}
const load = async () => { vi.stubGlobal('document', { createElement: () => ({}), addEventListener() {}, baseURI: 'http://x/' }); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} }); vi.stubGlobal('location', { search: '' }); vi.stubGlobal('Worker', class extends Fake { constructor() { super(true); } }); vi.stubGlobal('addEventListener', () => {}); return (await import('../src/ui/player.ts')).Sure; };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const make = async (alive: boolean[]) => { const Sure = await load(); vi.useFakeTimers(); const all: Fake[] = [], s = new Sure(() => { const f = new Fake(alive[all.length] ?? false); all.push(f); return f as unknown as Worker; }, () => ({ type: 'init' }) as unknown as ToWorker, () => {}); return { s, all }; };

test('one that starts stays alone', async () => {
  const { s, all } = await make([true]); expect(await s.call('piece')).toBe('here'); await vi.advanceTimersByTimeAsync(60000); expect(all.length).toBe(1); expect(all[0].got).toEqual(['init', 'rpc']);
});
test('one that never starts is replaced, and nothing said is lost', async () => {
  const { s, all } = await make([false, true]), r = s.call('piece'); await vi.advanceTimersByTimeAsync(2600); expect(await r).toBe('here'); expect(all.map((f) => f.dead)).toEqual([true, false]); expect(all[1].got).toEqual(['init', 'rpc']);
  expect(await s.call('piece')).toBe('here'); await vi.advanceTimersByTimeAsync(60000); expect(all.length).toBe(2);
});
test('gives up after a few', async () => { const { all } = await make([]); await vi.advanceTimersByTimeAsync(200000); expect(all.length).toBe(4); });
