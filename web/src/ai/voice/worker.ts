// Finds the voice in a sound, piece after piece, away from the page. Stopping it is ending the worker.
import { runtimeOf, fetchFile } from '../text/files.ts';
import { whole } from '../../engine/parts.ts';
import { begin, sessionOf } from './net.ts';
import { Parter } from './part.ts';
import type { FromVoice, ToVoice } from './protocol.ts';
import file from './voice.onnx?url';

const post = (m: FromVoice, tr: Transferable[] = []) => self.postMessage(m, tr);
let part: Parter | null = null, line: Promise<void> = Promise.resolve();
const work = async (q: ToVoice) => {
  if (q.type === 'begin') { const ort = await runtimeOf(q.base), s = await sessionOf(ort, new Uint8Array(await fetchFile(q.base, file))); part = new Parter(begin(ort, s)); post({ type: 'ready' }); return; }
  const [l, r] = q.type === 'end' ? await part!.end() : await part!.feed(q.l, q.r), a = whole(l), b = whole(r); post({ type: 'voice', l: a, r: b }, [a.buffer, b.buffer]);
};
self.onmessage = (e: MessageEvent<ToVoice>) => { line = line.then(() => work(e.data)).catch((x) => { console.warn('voice', x); post({ type: 'failed', message: String((x as Error)?.message ?? x) }); }); };
