// Reads a text aloud, away from the page. A new text calls off the one before it.
import { fetchFile, runtimeOf } from '../text/files.ts';
import { Latin } from './latin.ts';
import { SAY_RATE, Speaker } from './net.ts';
import type { FromSay, SaidWord, ToSay } from './protocol.ts';
import { kindOf, linesOf } from './read.ts';
import file from './say.bin?url';

const post = (m: FromSay, tr: Transferable[] = []) => self.postMessage(m, tr), GAP = 0.16; // seconds between two sentences
let speaker: Speaker | null = null, latin = new Latin(), line: Promise<void> = Promise.resolve(), last = 0;
const work = async (q: ToSay) => {
  if (q.type === 'begin') { const ort = await runtimeOf(q.base); speaker = await Speaker.open(ort, new Uint8Array(await fetchFile(q.base, file))); latin = new Latin(speaker.english); speaker.english = ''; post({ type: 'ready' }); return; }
  const { id } = q, on = () => id === last, lang = kindOf(q.text), l = linesOf(q.text, lang, latin), all = l.reduce((n, x) => n + x.line.ids.length, 0), parts: Float32Array[] = [], words: SaidWord[] = []; let done = 0, at = 0;
  for (const [i, x] of l.entries()) {
    if (!on()) return; if (i) { parts.push(new Float32Array(Math.round(GAP * SAY_RATE))); at += Math.round(GAP * SAY_RATE); }
    const r = await speaker!.say(x.line, { lang, voice: q.voice, speed: q.speed, seed: 1 + i }, on); if (!r) return;
    x.shown.forEach((w, k) => { const s = at / SAY_RATE + r.words[k], e = at / SAY_RATE + (r.words[k + 1] ?? r.sound.length / SAY_RATE - 0.05); if (w) words.push({ text: w, start: s, end: e }); else if (words.length) words.at(-1)!.end = e; });
    parts.push(r.sound); at += r.sound.length; post({ type: 'part', id, at: (done += x.line.ids.length) / all });
  }
  const sound = new Float32Array(at); at = 0; for (const p of parts) { sound.set(p, at); at += p.length; } post({ type: 'said', id, sound, rate: SAY_RATE, words, lang }, [sound.buffer]);
};
self.onmessage = (e: MessageEvent<ToSay>) => { const q = e.data; if (q.type === 'say') last = q.id; line = line.then(() => work(q)).catch((x) => { console.warn('say', x); post({ type: 'failed', id: q.type === 'say' ? q.id : undefined, message: String((x as Error)?.message ?? x) }); }); };
