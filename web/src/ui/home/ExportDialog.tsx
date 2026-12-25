// Export: choose, wait, then save or share. The work happens in its own worker, so this window stays quick.
import { learnFrom } from '../panels/fx/lessons.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Project, fmtTime, projectDuration } from '../../core/model.ts';
import type { ExportOptions } from '../../engine/protocol.ts';
import type { ExportResult } from '../../engine/export.ts';
import { AUDIO_RATE, askEncode, bitrateFor, frameSize } from '../../engine/sizes.ts';
import { Icon } from '../icons.tsx';
import { Btn, Chips, Slider, Tabs, Toggle } from '../kit.tsx';
import { edit, get, player, set, useStore } from '../store.ts';
import { endWithFilm, filmEnd, soundOver } from '../../core/ops.ts';
import { Menu } from './Menu.tsx';
import { isApple } from './offline.ts';
import { canShare, saveFile, shareFile } from './save.ts';
import { sizeText } from './storage.ts';

type What = 'video' | 'sound' | 'picture';
type Kind = 'avc' | 'hevc' | 'av1' | 'vp9';
const KINDS: { id: Kind; name: string; hint: string }[] = [
  { id: 'avc', name: 'MP4', hint: 'Plays everywhere: WhatsApp, Instagram, YouTube, any phone or TV.' },
  { id: 'hevc', name: 'MP4 HEVC', hint: 'About a third smaller. For newer phones and computers.' },
  { id: 'av1', name: 'MP4 AV1', hint: 'Smallest file. Slow to make, and older devices cannot play it.' },
  { id: 'vp9', name: 'WebM', hint: 'For websites and Android. iPhones may not play it.' },
];
const SHORT = [{ v: 480, name: '480p' }, { v: 720, name: '720p' }, { v: 1080, name: '1080p' }, { v: 1440, name: '2K' }, { v: 2160, name: '4K' }];
const SIZE_HINT: Record<number, string> = { 480: 'Smallest file', 720: 'Quick to send', 1080: 'Best for social', 1440: 'Sharper', 2160: 'Largest file' };
const RATES = [24, 25, 30, 50, 60];
const KEY = 'epic.export';
type Choice = Partial<{ height: number; quality: number; kind: Kind; fps: number }>;
let chosen: Choice | null = null; // also holds them where the browser refuses to store anything
/** The last export choices. The size can also be set from the editor's top bar. */
const saved = (): Choice => { if (!chosen) { try { chosen = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Choice; } catch { chosen = {}; } } return chosen; };
/** Settings for the next time the window opens; `what` is only for that one time. */
export const nextExport: { what: What } = { what: 'video' };
export const keepExport = (c: { height?: number }) => keep(c);
const keep = (c: Choice) => { chosen = { ...saved(), ...c }; try { localStorage.setItem(KEY, JSON.stringify(chosen)); } catch { /* blocked */ } };

export const SizeMenu = () => {
  const [v, setV] = useState(() => saved().height ?? 1080), open = useStore((s) => s.exportOpen);
  useEffect(() => { if (!open) setV(saved().height ?? 1080); }, [open]);
  return <Menu label="Export size" className="size" items={SHORT.map((s) => ({ name: s.name, hint: SIZE_HINT[s.v], icon: s.v === v ? 'check' : 'none', on: s.v === v, run: () => { keep({ height: s.v }); setV(s.v); } }))}><span>{SHORT.find((s) => s.v === v)?.name ?? `${v}p`}</span><Icon n="down" s={14} /></Menu>;
};
const left = (s: number) => (s < 5 ? 'A few seconds left' : s < 55 ? `About ${Math.ceil(s / 5) * 5} seconds left` : s < 90 ? 'About a minute left' : `About ${Math.round(s / 60)} minutes left`);

/** The finished file, wherever the engine put it. */
const fileOf = async (r: ExportResult): Promise<File> => {
  let b = r.blob;
  if (!b) { const [d, n] = r.path!.split('/'); b = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle(d)).getFileHandle(n)).getFile(); }
  return new File([b], r.name, { type: r.mime });
};
const forget = (r: ExportResult) => { if (r.path) setTimeout(() => { const [d, n] = r.path!.split('/'); void navigator.storage.getDirectory().then((x) => x.getDirectoryHandle(d)).then((x) => x.removeEntry(n)).catch(() => {}); }, 120000); };

/** Keeps the screen on, and asks again when the page comes back, because hiding it ends the wish. */
const stayAwake = () => {
  type Lock = { release(): Promise<void> };
  const n = navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<Lock> } };
  let lock: Lock | null = null, over = false;
  const ask = () => { if (!document.hidden && !over) n.wakeLock?.request('screen').then((l) => { if (over) void l.release(); else lock = l; }, () => {}); };
  ask(); document.addEventListener('visibilitychange', ask);
  return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}); };
};

export const ExportDialog = () => {
  const [p, setP] = useState<Project>(() => get().project), total = projectDuration(p), was = useMemo(saved, []);
  const [what, setWhat] = useState<What>(() => { const w = nextExport.what; nextExport.what = 'video'; return w; });
  const [height, setHeight] = useState(was.height ?? 1080), [fps, setFps] = useState(was.fps ?? p.fps), [quality, setQuality] = useState(was.quality ?? 0.5), [kind, setKind] = useState<Kind>(was.kind ?? 'avc');
  const [part, setPart] = useState(false), [from, setFrom] = useState(0), [to, setTo] = useState(total);
  const [can, setCan] = useState<Record<string, boolean> | null>(null);
  const [run, setRun] = useState<{ at: number; fps: number; began: number; now: number } | null>(null), job = useRef<{ cancel: () => void } | null>(null);
  const [done, setDone] = useState<{ file: File; url: string; r: ExportResult | null } | null>(null), [error, setError] = useState(''), [saving, setSaving] = useState(''), [slept, setSlept] = useState(false);
  const [cover, setCover] = useState(''), box = useRef<HTMLDivElement>(null);

  useEffect(() => { set({ toasts: get().toasts.filter((x) => x.bad) }); /* an older message must not lie on the buttons here */ player.pause(); let u = '', gone = false; player.remote.call<Blob>('snapshot', [player.time, 360]).then((b) => { if (gone) return; u = URL.createObjectURL(b); setCover(u); }, () => {}); return () => { gone = true; if (u) URL.revokeObjectURL(u); }; }, []);
  // What this device can encode, asked once per rate.
  useEffect(() => { let off = false; void (async () => { const o: Record<string, boolean> = {}; await Promise.all(SHORT.flatMap(({ v }) => KINDS.map(async (k) => { const [w, h] = frameSize(p.width, p.height, v); o[`${k.id}${v}`] = await askEncode(k.id, w, h, fps, quality); }))); if (!off) setCan(o); })(); return () => { off = true; }; }, [fps]); // eslint-disable-line
  const kinds = KINDS.filter((k) => !can || SHORT.some((s) => can[`${k.id}${s.v}`])), sizes = SHORT.filter((s) => !can || can[`${kind}${s.v}`]);
  useEffect(() => { if (!can) return; if (kinds.length && !kinds.some((k) => k.id === kind)) setKind(kinds[0].id); else if (sizes.length && !sizes.some((s) => s.v === height)) setHeight((sizes.filter((s) => s.v <= height).at(-1) ?? sizes[0]).v); }, [can, kind]); // eslint-disable-line

  const secs = Math.max(0, (part ? to - from : total)), [w, h] = frameSize(p.width, p.height, height);
  const bytes = what === 'sound' ? secs * 48000 * 4 : ((bitrateFor(w, h, fps, kind, quality) * 0.92 + AUDIO_RATE) / 8) * secs;
  const big = p.assets.reduce((m, a) => Math.max(m, Math.min(a.width, a.height)), 0);

  /** Only sound after the last picture: the video would end in black. Offered, never done by itself. */
  const over = what === 'video' && !part ? soundOver(p) : 0, endIt = () => { edit(endWithFilm); const q = get().project; setP(q); setTo(projectDuration(q)); };

  const close = () => { job.current?.cancel(); job.current = null; if (done) { URL.revokeObjectURL(done.url); if (done.r) forget(done.r); } set({ exportOpen: false }); };
  const start = async () => {
    setError(''); setSlept(false);
    if (what === 'picture') {
      setRun({ at: 0, fps: 0, began: performance.now(), now: performance.now() });
      try { const b = await player.remote.call<Blob>('snapshot', [player.time, Math.max(480, height)]), f = new File([b], `${p.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Epic Cut'} ${fmtTime(player.time, p.fps).replace(/[:.]/g, '-')}.png`, { type: 'image/png' }); setDone({ file: f, url: URL.createObjectURL(f), r: null }); } catch (e) { setError((e as Error).message); }
      setRun(null); return;
    }
    keep({ height, quality, kind, fps });
    const o: ExportOptions = { height, fps, format: kind === 'vp9' ? 'webm' : 'mp4', codec: kind, quality, audioOnly: what === 'sound', ...(part ? { from, to } : {}) };
    const began = performance.now(), sleep = stayAwake(), hid = () => { if (document.hidden) setSlept(true); };
    document.addEventListener('visibilitychange', hid);
    setRun({ at: 0, fps: 0, began, now: began });
    const j = player.export(p, o, true, (v) => setRun({ at: v.done, fps: v.fps, began, now: performance.now() }));
    job.current = j;
    try { const r = await j.done, file = await fileOf(r); setDone({ file, url: URL.createObjectURL(file), r }); if (!part) learnFrom(p, true); } catch (e) {
      const x = e as Error;
      if (x.message !== 'cancelled') setError(/quota|storage is full/i.test(`${x.name} ${x.message}`) ? `There is not enough free space for this video. It needs about ${sizeText(bytes)}. Free up space or choose a smaller size.` : document.hidden || slept ? 'The export stopped because Epic Cut was not on screen. Keep it open until it is done.' : x.message);
    } finally { sleep(); document.removeEventListener('visibilitychange', hid); job.current = null; setRun(null); }
  };
  const cancel = () => { job.current?.cancel(); };
  const save = async () => { if (!done) return; setSaving('Saving'); try { const how = await saveFile(done.file, done.file.name, (v) => setSaving(`Saving ${Math.round(v * 100)}%`)); setSaving(how === 'app' ? 'Saved' : how === 'viewer' ? 'Saved' : how === 'asked' ? 'Look in your downloads. Nothing there? Hold or right-click the video and choose Save.' : isApple() ? 'Saved to Files, in Downloads' : 'Saved to your downloads'); } catch (e) { setSaving(''); setError((e as Error).message); } };
  const share = async () => { if (!done) return; try { if (await shareFile(done.file)) setSaving('Shared'); } catch { setError('This browser could not open the share sheet. Use Save instead.'); } };

  useEffect(() => { const was = document.activeElement as HTMLElement | null; box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !job.current) close(); }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); was?.focus?.(); }; }); // eslint-disable-line
  const eta = run && run.at > 0.02 ? ((run.now - run.began) / 1000) * (1 / run.at - 1) : 0, sharable = done && canShare(done.file), shareFirst = sharable && isApple();

  return (
    <div className="xback" onPointerDown={(e) => { if (e.target === e.currentTarget && !run) close(); }}>
      <div className={`xport${done ? ' is-done' : ''}`} role="dialog" aria-modal="true" aria-labelledby="x-h" tabIndex={-1} ref={box}>
        <header><h2 id="x-h">{done ? 'Ready' : run ? 'Exporting' : 'Export'}</h2><Btn icon="close" title={run ? 'Stop and close' : 'Close'} onClick={close} /></header>
        <div className="xshow" style={{ '--ar': `${p.width} / ${p.height}`, '--wide': p.width / p.height } as React.CSSProperties}>
          {done ? done.file.type.startsWith('video') ? <video src={done.url} controls playsInline preload="metadata" /> : done.file.type.startsWith('audio') ? <div className="xsound"><Icon n="audio" s={40} /><audio src={done.url} controls /></div> : <img src={done.url} alt="The exported frame" />
            : <div className="xcover">{cover && <img src={cover} alt="" />}{run && <div className="xprog"><b>{Math.floor(run.at * 100)}<i>%</i></b></div>}</div>}
        </div>

        {done ? (
          <div className="xside">
            <p className="xname">{done.file.name}</p>
            <p className="xfacts">{[done.r && done.r.width && done.r.codec ? `${done.r.width} by ${done.r.height}` : '', done.r?.codec ? `${fps} frames a second` : '', sizeText(done.file.size)].filter(Boolean).join(', ')}</p>
            {done.r && !done.r.audio && what === 'video' && p.assets.some((a) => a.hasAudio) && <p className="xnote">This video has no sound.</p>}
            <div className="xgo">
              {shareFirst && <Btn kind="primary" icon="export" onClick={() => void share()}>Save to Photos or share</Btn>}
              <Btn kind={shareFirst ? 'plain' : 'primary'} icon="download" onClick={() => void save()}>{shareFirst ? 'Save to Files' : 'Save'}</Btn>
              {sharable && !shareFirst && <Btn icon="export" onClick={() => void share()}>Share</Btn>}
              <Btn kind="ghost" onClick={() => { URL.revokeObjectURL(done.url); if (done.r) forget(done.r); setDone(null); setSaving(''); setError(''); }}>Export again</Btn>
            </div>
            <p className="xnote" role="status">{saving}</p>{error && <p className="xerr" role="alert">{error}</p>}
          </div>
        ) : run ? (
          <div className="xside">
            <div className="xbar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(run.at * 100)}><i style={{ transform: `scaleX(${run.at})` }} /></div>
            <p className="xname">{run.at > 0.02 ? left(eta) : 'Getting ready'}</p>
            <p className="xnote">{isApple() ? 'Keep Epic Cut open and on screen. iPhone stops the export if you switch apps or lock the phone.' : 'Keep this page open. You can use other windows meanwhile.'}</p>
            {slept && <p className="xerr">Epic Cut was in the background for a moment. If the number stands still, stop and start again.</p>}
            <div className="xgo"><Btn kind="ghost" onClick={cancel}>Stop</Btn></div>
          </div>
        ) : (
          <div className="xside">
            <Tabs items={[{ id: 'video', name: 'Video', icon: 'media' }, { id: 'sound', name: 'Sound only', icon: 'audio' }, { id: 'picture', name: 'This frame', icon: 'camera' }]} value={what} onChange={(v) => { setWhat(v as What); setError(''); }} />
            <div className="xopts">
              {what !== 'sound' && <div className="xrow"><h3>Size</h3><Chips items={sizes.map((s) => ({ id: String(s.v), name: s.name }))} value={String(height)} onChange={(v) => setHeight(+v)} /></div>}
              {what !== 'sound' && big > 0 && height > big * 1.4 && <p className="xnote">Your clips are smaller than this. A bigger file will not look sharper.</p>}
              {what === 'video' && <>
                <div className="xrow"><h3>Frames a second</h3><Chips items={RATES.map((r) => ({ id: String(r), name: String(r) }))} value={String(fps)} onChange={(v) => setFps(+v)} /></div>
                <Slider label="Quality" value={quality} min={0} max={1} step={0.05} reset={0.5} onChange={setQuality} />
                <div className="xrow"><h3>File type</h3><Chips items={kinds} value={kind} onChange={(v) => setKind(v as Kind)} /></div>
                <p className="xnote">{KINDS.find((k) => k.id === kind)!.hint}</p>
              </>}
              {what === 'sound' && <p className="xnote">A WAV file with everything you hear: clips, music, fades and voice effects.</p>}
              {what === 'picture' && <p className="xnote">A PNG picture of the frame at {fmtTime(player.time, p.fps)}.</p>}
              {what !== 'picture' && total > 0.3 && <Toggle label="Only a part" value={part} onChange={(v) => { setPart(v); if (!v) { setFrom(0); setTo(total); } }} />}
              {what !== 'picture' && part && <>
                <Slider label="From" value={from} min={0} max={total} step={0.05} fmt={(v) => fmtTime(v, p.fps)} parse={parseTime(p.fps)} onChange={(v) => { setFrom(Math.min(v, total - 0.1)); if (v > to - 0.1) setTo(Math.min(total, v + 0.1)); }} />
                <Slider label="To" value={to} min={0} max={total} step={0.05} fmt={(v) => fmtTime(v, p.fps)} parse={parseTime(p.fps)} onChange={(v) => { setTo(Math.max(0.1, v)); if (v < from + 0.1) setFrom(Math.max(0, v - 0.1)); }} />
              </>}
            </div>
            {over > 0.3 && <div className="xover"><p>{`The sound goes on for ${over < 9.95 ? over.toFixed(1) : Math.round(over)} seconds after your last picture. The screen is black there.`}</p><Btn onClick={endIt}>{`End at ${fmtTime(filmEnd(p), p.fps)}`}</Btn></div>}
            {error && <p className="xerr" role="alert">{error}</p>}
            <div className="xgo">
              <Btn kind="accent" icon={what === 'picture' ? 'camera' : 'export'} disabled={total <= 0 || (what === 'video' && !!can && !sizes.length)} onClick={() => void start()}>{what === 'picture' ? 'Make the picture' : 'Export'}</Btn>
              <span className="xfacts">{total <= 0 ? 'Add a clip first.' : what === 'video' && can && !kinds.length ? 'This browser cannot make videos. Try Chrome, Edge or Safari.' : what === 'picture' ? `${w} by ${h}` : `${fmtTime(secs)}, about ${sizeText(bytes)}`}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
/** Reads 1:05.12 (minutes, seconds, frames) or plain seconds. */
const parseTime = (fps: number) => (s: string) => { const m = /^(?:(\d+):)?(\d+)(?:\.(\d+))?$/.exec(s.trim()); return m ? +(m[1] ?? 0) * 60 + +m[2] + (m[3] ? +m[3] / fps : 0) : NaN; };
