/// <reference lib="webworker" />
// What this device can encode. Browsers take up to a tenth of a second for each answer and stand still meanwhile, so the page does not ask itself.
import { canEncode, inTurn } from './sizes.ts';

declare const self: DedicatedWorkerGlobalScope;
self.onmessage = async (e: MessageEvent<{ n: number; q: Parameters<typeof canEncode> }>) => { self.postMessage({ n: e.data.n, ok: await inTurn(() => canEncode(...e.data.q)) }); };
