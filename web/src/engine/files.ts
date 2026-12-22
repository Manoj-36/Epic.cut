// Copies files into the browser's private storage from inside the worker. Older Safari can only write there from a
// worker, through a sync access handle, and doing it here keeps the page free.
const PIECE = 4 * 2 ** 20;
export const place = async (path: string, create: boolean) => {
  const parts = path.split('/'), name = parts.pop()!;
  let d = await navigator.storage.getDirectory();
  for (const p of parts) d = await d.getDirectoryHandle(p, { create });
  return { dir: d, name };
};

/** Writes a file piece by piece. Leaves nothing behind when it fails. Returns the stored file. */
export const keepFile = async (path: string, blob: Blob, progress: (v: number) => void): Promise<File> => {
  const { dir, name } = await place(path, true);
  const f = await dir.getFileHandle(name, { create: true });
  let done = false;
  try {
    const h = await f.createSyncAccessHandle();
    try {
      h.truncate(0);
      for (let at = 0; at < blob.size; at += PIECE) {
        const n = h.write(new Uint8Array(await blob.slice(at, at + PIECE).arrayBuffer()), { at });
        if (n < Math.min(PIECE, blob.size - at)) throw new DOMException('Storage is full', 'QuotaExceededError');
        progress(Math.min(1, (at + n) / blob.size));
      }
      h.flush();
      done = h.getSize() === blob.size;
    } finally { h.close(); }
    if (!done) throw new Error('The copy is not complete.');
    return await f.getFile();
  } catch (e) { await dir.removeEntry(name).catch(() => {}); throw e; }
};
