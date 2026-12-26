// A very small wrapper around IndexedDB. Every call opens nothing twice and rejects cleanly where storage is blocked.
const STORES = ['projects', 'cards', 'files', 'sounds', 'blobs'] as const;
export type StoreName = (typeof STORES)[number];
let db: Promise<IDBDatabase> | null = null;

export const openDb = () => (db ??= new Promise<IDBDatabase>((ok, no) => {
  const q = indexedDB.open('epic-cut', 1); // throws where storage is not allowed, for example in a sandboxed frame
  q.onupgradeneeded = () => { for (const s of STORES) if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s); };
  q.onsuccess = () => {
    const d = q.result;
    d.onversionchange = () => { d.close(); db = null; };
    d.onclose = () => { db = null; }; // Safari drops connections of pages that slept
    ok(d);
  };
  q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked'));
})).catch((e) => { db = null; throw e; });

const SAFARI = typeof navigator !== 'undefined' && /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
const run = async <T,>(s: StoreName, mode: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest<T> | void): Promise<T> => {
  for (let n = 0; ; n++) {
    const d = await openDb();
    try {
      return await new Promise<T>((ok, no) => {
        const t = d.transaction(s, mode), r = f(t.objectStore(s)); let over = false;
        // A page that is left right now may never get to say that it is done: Safari puts it to sleep as it is, and an unfinished one, a
        // read too, kept every later page waiting for the store. Chrome may call a large read complete before its answer is there.
        if (mode === 'readwrite' || SAFARI) t.commit?.();
        const done = () => { if (!r) ok(undefined as T); else if (r.readyState === 'done') ok(r.result); else over = true; };
        t.oncomplete = done; if (r) r.onsuccess = () => { if (over) done(); };
        t.onerror = () => no(t.error); t.onabort = () => no(t.error ?? new Error('stopped'));
      });
    } catch (e) { if (n || (e as DOMException).name !== 'InvalidStateError') throw e; db = null; } // the connection had gone: once more with a new one
  }
};
export const read = <T,>(s: StoreName, k: string) => run<T | undefined>(s, 'readonly', (o) => o.get(k) as IDBRequest<T | undefined>);
export const readAll = <T,>(s: StoreName) => run<T[]>(s, 'readonly', (o) => o.getAll() as IDBRequest<T[]>);
export const keys = (s: StoreName) => run<IDBValidKey[]>(s, 'readonly', (o) => o.getAllKeys()).then((k) => k.map(String));
export const write = (s: StoreName, k: string, v: unknown) => run<void>(s, 'readwrite', (o) => { o.put(v, k); });
export const erase = (s: StoreName, k: string) => run<void>(s, 'readwrite', (o) => { o.delete(k); });
