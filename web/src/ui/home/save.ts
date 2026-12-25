// Hands a finished file to the person: through the phone app's own bridge, the page viewer, or a normal download.
import { toast } from '../store.ts';

interface Native { begin(name: string, mime: string, size: number): unknown; chunk(base64: string): unknown; end(): unknown }
declare global { interface Window { EpicNative?: Native; claude?: { use?(name: 'downloads'): Promise<{ save(o: { filename: string; data: Blob }): Promise<unknown> } | null | undefined> } } }

const base64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',', 2)[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });

/** Used first when the phone app wraps this page. Pieces are a multiple of three bytes, so their base64 can be joined. */
export const nativeSave = async (blob: Blob, name: string, progress?: (v: number) => void) => {
  const n = window.EpicNative!, step = 3 * 2 ** 18;
  await n.begin(name, blob.type || 'application/octet-stream', blob.size);
  for (let at = 0; at < blob.size; at += step) { await n.chunk(await base64(blob.slice(at, at + step))); progress?.(Math.min(1, (at + step) / blob.size)); }
  await n.end();
};

export const saveFile = async (blob: Blob, name: string, progress?: (v: number) => void): Promise<'app' | 'viewer' | 'download' | 'asked'> => {
  if (window.EpicNative) { await nativeSave(blob, name, progress); return 'app'; }
  const d = typeof window.claude?.use === 'function' ? await Promise.race([window.claude.use('downloads').catch(() => null), new Promise<null>((r) => setTimeout(r, 8000, null))]) : null;
  // Inside a claude.ai page an ordinary download is ignored without a word, so a refusal must be said out loud.
  if (d) try { await d.save({ filename: name, data: blob }); return 'viewer'; } catch (e) { console.warn('viewer download', e); throw new Error(`Not saved yet. ${/declin|denied|cancel|abort/i.test(String((e as { code?: string }).code ?? e)) ? 'Press Save again and allow the download.' : 'This page could not hand over the file. Try a smaller size, or Share if it is offered.'}`); }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
  return window.top === window ? 'download' : 'asked'; // a page around this one may refuse downloads, and nobody tells us
};

/** A small file made on the spot, like subtitles. Only the phone app has to be told where it went, a browser shows its downloads. */
export const saveSmall = (blob: Blob, name: string) => { void saveFile(blob, name).then((how) => { if (how === 'app' || how === 'viewer') toast(`Saved ${name}`); }, (e: Error) => toast(e.message, { bad: true })); };

export const canShare = (f: File) => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
/** Must be called straight from a tap. Returns false when the person closed the share sheet. */
export const shareFile = async (f: File) => { try { await navigator.share({ files: [f] }); return true; } catch (e) { if ((e as Error).name === 'AbortError') return false; throw e; } };
