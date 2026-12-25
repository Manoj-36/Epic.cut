// The note that keeps a phone from trying the graphics chip again after the browser closed the page during a cut-out.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const box = new Map<string, string>(), ears = new Map<string, Set<() => void>>();
const on = (k: string, f: () => void) => { (ears.get(k) ?? ears.set(k, new Set()).get(k)!).add(f); }, off = (k: string, f: () => void) => { ears.get(k)?.delete(f); }, fire = (k: string) => { for (const f of [...(ears.get(k) ?? [])]) f(); };
const doc = { hidden: false, addEventListener: on, removeEventListener: off };
const phone = (gpu: boolean) => vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5, ...(gpu ? { gpu: { requestAdapter: async () => ({ features: { has: (n: string) => n === 'shader-f16' } }) } } : {}) });
const load = async () => { vi.resetModules(); return import('../src/ui/track/chip.ts'); };
beforeEach(() => { box.clear(); ears.clear(); doc.hidden = false; vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) }); vi.stubGlobal('document', doc); vi.stubGlobal('addEventListener', on); vi.stubGlobal('removeEventListener', off); phone(true); });

describe('graphics chip of a phone', () => {
  it('is offered until something speaks against it', async () => { const c = await load(); expect(await c.chipHere()).toEqual({ half: true }); c.said('cpu'); expect(await c.chipHere()).toBeNull(); });
  it('is not there without the browser offering it', async () => { phone(false); expect(await (await load()).chipHere()).toBeNull(); });
  it('is left alone after the page was closed in the middle of a run', async () => { const c = await load(); c.begun(); const again = await load(); expect(again.said()).toBe('cpu'); expect(await again.chipHere()).toBeNull(); });
  it('is not blamed when the person leaves or puts the phone away', async () => {
    let c = await load(); c.said('gpu'); c.begun(); doc.hidden = true; fire('visibilitychange'); c = await load(); expect(c.said()).toBe('gpu');
    doc.hidden = false; ears.clear(); c.begun(); fire('pagehide'); expect((await load()).said()).toBe('gpu');
  });
  it('keeps what was known when a run ends', async () => { const c = await load(); const over = c.begun(); expect(c.said()).toBe('try'); over(); expect(c.said()).toBeNull(); });
  it('remembers the last five times', async () => { const c = await load(); for (let i = 0; i < 7; i++) c.noteTime({ when: i, clip: 3, took: i, fast: false }); expect(c.times().map((x) => x.when)).toEqual([6, 5, 4, 3, 2]); });
});
