// The page's side of the iPhone app without a browser: save, share and ticks on the line, against a stand-in for Phone.swift.
import { expect, test, vi } from 'vitest';
test('the iPhone app gets files for Photos and files for the share sheet apart', async () => {
  const at = '../'.repeat(import.meta.url.split('/web/')[1].split('/').length - 1), heard: ((e: unknown) => void)[] = [], nav: Record<string, unknown> = {}, got: string[] = [];
  vi.doMock(`${at}src/ui/store.ts`, () => ({ get: vi.fn(), player: {}, set: vi.fn(), toast: vi.fn() })); vi.doMock(`${at}src/ui/panels/fx/lessons.ts`, () => ({ learnFrom: vi.fn() }));
  vi.stubGlobal('location', { origin: 'null', protocol: 'epiccut:', host: 'localhost' }); vi.stubGlobal('self', globalThis); vi.stubGlobal('top', globalThis); vi.stubGlobal('window', globalThis); vi.stubGlobal('navigator', nav);
  vi.stubGlobal('epic', {}); // what the parts hang on for tests, set by the store that is left out here
  vi.stubGlobal('addEventListener', (_: string, f: (e: unknown) => void) => heard.push(f));
  vi.stubGlobal('FileReader', class { result = ''; onload = () => {}; readAsDataURL(b: Blob) { void b.arrayBuffer().then((a) => { this.result = `data:;base64,${btoa(String.fromCharCode(...new Uint8Array(a)))}`; this.onload(); }); } });
  await import(/* @vite-ignore */ `${at}src/ui/home/shell.ts`);
  const c = new MessageChannel(); c.port1.onmessage = (e) => { const s = String(e.data), [id, word] = s.split('|'); got.push(s.slice(s.indexOf('|') + 1)); if (id !== '0') c.port1.postMessage(word === 'share' && !got.some((x) => x.startsWith('begin')) ? `${id}|no|nothing` : `${id}|ok|`); };
  heard[0]({ data: 'epic-cut-shell-1', ports: [c.port2], source: null, stopImmediatePropagation() {} });
  const f = new File(['film'], 'a.mp4', { type: 'video/mp4', lastModified: 5 }), n = nav as unknown as Navigator, begins = () => got.filter((x) => x.startsWith('begin')).map((x) => JSON.parse(x.slice(6)).share ?? false);
  await n.share({ files: [f] }); await n.share({ files: [f] }); expect(begins()).toEqual([true]); // the second time it is there already
  const { nativeSave } = await import(/* @vite-ignore */ `${at}src/ui/home/save.ts`); await nativeSave(f, f.name); expect(begins()).toEqual([true, false]);
  await n.share({ files: [f] }); expect(begins()).toEqual([true, false, true]); // the saved one has moved into Photos
  expect(got.filter((x) => x.startsWith('piece')).map((x) => atob(x.slice(6)))).toEqual(['film', 'film', 'film']);
  n.vibrate(8); await vi.waitFor(() => expect(got.at(-1)).toBe('tap|')); c.port1.close(); vi.unstubAllGlobals();
});
