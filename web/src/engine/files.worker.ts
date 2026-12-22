/// <reference lib="webworker" />
// Copies picked files into private storage on its own thread, so neither the page nor the preview waits for the disk.
import { keepFile, place } from './files.ts';
declare const self: DedicatedWorkerGlobalScope;
self.onmessage = async (e: MessageEvent<{ id: number; path: string; blob: Blob | null }>) => {
  const { id, path, blob } = e.data;
  try {
    if (blob) { let last = 0; await keepFile(path, blob, (v) => { const n = performance.now(); if (n - last > 150) { last = n; self.postMessage({ id, at: v }); } }); }
    else { const { dir, name } = await place(path, false); await dir.removeEntry(name); }
    self.postMessage({ id, ok: true });
  } catch (x) { self.postMessage({ id, ok: false, name: (x as Error).name, message: String((x as Error).message ?? x) }); }
};
