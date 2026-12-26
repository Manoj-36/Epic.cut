// The engine asks for a memory that may grow to 4 GB, and the browser sets those addresses aside at once. A phone's browser has
// only so many for all pages together: with another page or worker still there it says "out of memory" before a single byte is used
// (iPhone 17 Pro Max). A memory that may grow less far does the same work, so then a smaller one is asked for.
const MOST = 65536; // pages of 64 KB
/** The limits to try, one after the other: on a phone never more than 2 GB, which it would not give anyway. */
export const limits = (most: number, phone: boolean): number[] => { const l = [most, 32768, 16384, 8192].filter((n) => n <= most && (!phone || n <= 32768)); return l.length ? l : [most]; };
let done = false;
/** Once in every worker, before the engine starts. */
export const makeRoom = (phone = /iPhone|iPad|Android|Macintosh.*Mobile/.test(navigator.userAgent)) => {
  if (done) return; done = true; const Real = WebAssembly.Memory;
  const Room = function (d: WebAssembly.MemoryDescriptor) {
    if (d?.maximum !== MOST) return new Real(d); let last: unknown;
    for (const maximum of limits(MOST, phone)) try { return new Real({ ...d, maximum }); } catch (e) { last = e; }
    throw last;
  } as unknown as typeof WebAssembly.Memory;
  Room.prototype = Real.prototype; WebAssembly.Memory = Room;
};
