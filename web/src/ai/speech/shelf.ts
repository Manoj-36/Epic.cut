// Keeps model files on the device. They come from the app's own folder, part by part, are checked, and stay until a
// newer version of the app no longer lists them. A broken download goes on where it stopped.
import { type Manifest, type ModelFile, type Part, partsOf } from './manifest.ts';
import { unpack } from '../pack.ts';
import { unwrap } from './wrap.ts';

const NAME = 'epic-speech-1'; // not "epic-cut-…", or the service worker would clear it with each new version
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export class NoRoom extends Error {}
/** `gone`: the server answered, but does not have it, so asking again helps nobody. */
export class NoNetwork extends Error { gone = false; }

export class Shelf {
  private cache: Promise<Cache | null>;
  /** Where the browser gives no lasting storage, files live as long as this worker. */
  private loose = new Map<string, Blob>();
  private base: string;
  /** Another tool keeps its files under its own name, so that tidying one never touches the other. */
  constructor(base: string, name = NAME, private dir = 'models/speech') { this.base = base; this.cache = (async () => { try { return await caches.open(name); } catch { return null; } })(); }
  private key = (id: string) => new URL(`${this.dir}/kept/${id}`, this.base).href;

  private async find(id: string): Promise<Blob | null> { const l = this.loose.get(id); if (l) return l; const r = await (await this.cache)?.match(this.key(id)); return r ? r.blob() : null; }
  async has(id: string) { return this.loose.has(id) || !!(await (await this.cache)?.match(this.key(id))); }
  async missing(parts: Part[]) { const out: Part[] = []; for (const p of parts) if (!(await this.has(p.sha256))) out.push(p); return out; }

  private async keep(id: string, b: Blob) {
    const c = await this.cache;
    if (!c) { this.loose.set(id, b); return; }
    try { await c.put(this.key(id), new Response(b)); } catch (e) { if ((e as Error).name === 'QuotaExceededError') throw new NoRoom(); this.loose.set(id, b); }
  }
  /** A connection that drops for a moment is no reason to give up: the same part is asked for again, a little later each time. */
  private async load(url: string, got: (bytes: number) => void): Promise<Blob> {
    for (let n = 0; ; n++) { let had = 0; try { return await this.bring(url, (b) => { had += b; got(b); }); } catch (e) { if (n >= 3 || !(e instanceof NoNetwork) || e.gone) throw e; got(-had); await new Promise((r) => setTimeout(r, 800 * 3 ** n)); } }
  }
  private async bring(url: string, got: (bytes: number) => void): Promise<Blob> {
    let r: Response;
    try { r = await fetch(url, { credentials: 'same-origin' }); } catch { throw new NoNetwork(); }
    if (!r.ok || !r.body) { const e = new NoNetwork(); e.gone = r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429; throw e; }
    const rd = r.body.getReader(), bits: Uint8Array<ArrayBuffer>[] = [];
    try { for (;;) { const { done, value } = await rd.read(); if (done) break; bits.push(value); got(value.length); } } catch { throw new NoNetwork(); }
    return new Blob(bits);
  }
  /** Brings in what is missing. `progress` gets the bytes that have arrived so far. */
  async fetch(parts: Part[], progress: (bytes: number) => void) {
    let done = 0;
    for (const p of await this.missing(parts)) {
      let part = 0; const w = p.wrapped;
      let b = await this.load(new URL(w ? w.url : `${this.dir}/${p.path}`, this.base).href, (n) => { part += n; progress(done + (w ? Math.min(1, part / w.size) * p.size : part)); });
      if (w) b = await unwrap(b).catch(() => { throw new NoNetwork(); });
      if (b.size !== p.size) throw new NoNetwork();
      if (globalThis.crypto?.subtle && hex(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())) !== p.sha256) throw new Error('Some files arrived damaged. Try again.');
      await this.keep(p.sha256, b); done += p.size;
    }
  }
  /** One of the app's own built files, kept under its fingerprinted name. */
  async file(url: string, got: (bytes: number) => void): Promise<Uint8Array> {
    const id = new URL(url, this.base).pathname.split('/').pop()!;
    let b = await this.find(id);
    if (!b) { b = await this.load(new URL(url, this.base).href, got); await this.keep(id, b); }
    return unpack(new Uint8Array(await b.arrayBuffer())); // the runtimes travel zipped
  }
  /** A whole file, put together from its parts with only one part extra in memory. */
  async read(f: ModelFile): Promise<Uint8Array> {
    const out = new Uint8Array(f.parts.reduce((n, p) => n + p.size, 0)); let at = 0;
    for (const p of f.parts) { const b = await this.find(p.sha256); if (!b || b.size !== p.size) throw new Error('Some caption files are gone. Try again to bring them back.'); out.set(new Uint8Array(await b.arrayBuffer()), at); at += p.size; }
    return out;
  }
  async remove(ids: string[]) { const c = await this.cache; for (const i of ids) { this.loose.delete(i); await c?.delete(this.key(i)); } }
  /** Throws out what no model of this version needs. */
  async tidy(m: Manifest, own: string[]) {
    const c = await this.cache; if (!c) return;
    const want = new Set([...m.models.flatMap((x) => partsOf(x).map((p) => p.sha256)), ...own.map((u) => new URL(u, this.base).pathname.split('/').pop()!)].map(this.key));
    for (const r of await c.keys()) if (!want.has(r.url)) await c.delete(r);
  }
}
