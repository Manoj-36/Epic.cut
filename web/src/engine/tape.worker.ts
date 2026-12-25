/// <reference lib="webworker" />
// Small things on the disk beside a live recording: the note of what it is, and taking a recording away again.
import { place } from './files.ts';
declare const self: DedicatedWorkerGlobalScope;
export type TapeJob = { id: number; path: string } & ({ text: string } | { drop: true });
const run = async (m: TapeJob) => {
  const { dir, name } = await place(m.path, 'text' in m); if (!('text' in m)) { await dir.removeEntry(name, { recursive: true }); return; }
  // Twice, one after the other: when the computer goes out in the middle of one, the other is whole.
  for (const n of [name.replace('.json', '.bak.json'), name]) { const h = await (await dir.getFileHandle(n, { create: true })).createSyncAccessHandle(); h.truncate(0); h.write(new TextEncoder().encode(m.text), { at: 0 }); h.flush(); h.close(); }
};
let line: Promise<unknown> = Promise.resolve(); // one after the other: a file can be open for writing only once
self.onmessage = (e: MessageEvent<TapeJob>) => { const m = e.data; line = line.then(() => run(m)).then(() => self.postMessage({ id: m.id }), (x: Error) => self.postMessage({ id: m.id, bad: x.name })); };
