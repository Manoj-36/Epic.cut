// Records the microphone while the timeline plays, then lays the take where recording began.
import { type Asset, clamp, findClip } from '../../../core/model.ts';
import { addAssets, edit, importFiles, player, settle, toast } from '../../store.ts';
import { inShell } from '../../home/where.ts';

export type RecState = { step: 'idle' } | { step: 'asking' } | { step: 'count'; n: number } | { step: 'on'; since: number; from: number } | { step: 'saving' };
let state: RecState = { step: 'idle' };
const subs = new Set<() => void>();
const put = (s: RecState) => { state = s; for (const f of subs) f(); };
export const recording = { get: () => state, sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };

let stream: MediaStream | null = null, rec: MediaRecorder | null = null, meter: AnalyserNode | null = null, tap: MediaStreamAudioSourceNode | null = null, stopped = false;
const buf = new Uint8Array(1024);
/** Loudness of the microphone right now, 0 to 1. */
export const level = () => { if (!meter) return 0; meter.getByteTimeDomainData(buf); let p = 0; for (const v of buf) p = Math.max(p, Math.abs(v - 128)); return Math.min(1, p / 100); };

/** iPhones close the microphone when the page is set up for playback only. */
const session = (type: string) => { const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s) s.type = type; };
const close = () => { tap?.disconnect(); tap = null; meter = null; for (const t of stream?.getTracks() ?? []) t.stop(); stream = null; rec = null; session('playback'); player.hush(false); };

const WHY: Record<string, string> = {
  NotAllowedError: 'The microphone is blocked. Allow it for this site in your browser settings, then try again.',
  NotFoundError: 'No microphone was found. Plug one in, then try again.',
  NotReadableError: 'Another app is using the microphone. Close it, then try again.',
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const startTake = async (o: { hear: boolean; clean: boolean; voice?: string }) => {
  if (state.step !== 'idle') return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { toast(inShell() ? 'This phone cannot record.' : 'This browser cannot record. Open Epic Cut over a secure address in Safari or Chrome.', { bad: true }); return; }
  stopped = false; player.pause(); const c = player.unlock();
  put({ step: 'asking' });
  try {
    session('play-and-record');
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: o.clean, noiseSuppression: o.clean, autoGainControl: o.clean } });
  } catch (e) { close(); put({ step: 'idle' }); toast(inShell() && (e as Error).name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for Epic Cut in the settings of your phone, then try again.' : WHY[(e as Error).name] ?? 'The microphone could not be opened.', { bad: true }); return; }
  tap = c.createMediaStreamSource(stream); meter = c.createAnalyser(); meter.fftSize = 1024; tap.connect(meter);
  for (let n = 3; n > 0; n--) { put({ step: 'count', n }); await pause(800); if (stopped) { close(); put({ step: 'idle' }); return; } }

  const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', ''].find((m) => !m || MediaRecorder.isTypeSupported(m))!;
  const parts: Blob[] = [], from = player.now();
  rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 160000 } : {});
  const over = new Promise<void>((ok) => { rec!.onstop = () => ok(); });
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  let began = 0, lead = 0;
  rec.onstart = () => {
    began = performance.now();
    put({ step: 'on', since: began, from });
    player.hush(!o.hear);
    if (from >= player.duration - 0.05) return; // nothing to play past the end
    player.play(from);
    // The timeline needs a moment to start; that much is trimmed from the front so voice and picture agree.
    const wait = () => { if (state.step !== 'on') return; if (player.now() > from + 0.001) lead = (performance.now() - began) / 1000 - (player.now() - from); else if (performance.now() - began < 3000) requestAnimationFrame(wait); };
    wait();
  };
  stream.getAudioTracks()[0].addEventListener('ended', () => stopTake());
  rec.start();
  await over;
  const type = rec?.mimeType || mime || 'audio/webm';
  put({ step: 'saving' }); player.pause(); close();
  const blob = new Blob(parts, { type });
  let made: Asset[] = [];
  if (blob.size > 200) made = await importFiles([{ blob, name: `Voice ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.${type.includes('mp4') ? 'm4a' : 'webm'}` }]);
  if (made.length) {
    const id = addAssets(made, 'audio', from), cut = clamp(lead, 0, Math.max(0, made[0].duration - 0.2));
    if (id && cut > 0.01) edit((p) => { const f = findClip(p, id); if (f) { f.clip.in = cut; f.clip.span -= cut; f.clip.dur = f.clip.span; } });
    if (id && o.voice && o.voice !== 'none') edit((p) => { const f = findClip(p, id); if (f) f.clip.voice = o.voice!; });
    settle();
  } else toast('Nothing was recorded. Try again and speak a little longer.', { bad: true });
  put({ step: 'idle' });
};
export const stopTake = () => { stopped = true; if (rec && rec.state !== 'inactive') rec.stop(); };
