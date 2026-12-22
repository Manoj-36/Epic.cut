// Captions as a list: bring in a file, type along with the video, or fill in slots found from the speech.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { type Clip, type Project, clipEnd, findClip, fmtTime } from '../../core/model.ts';
import { parseSrt, remove } from '../../core/ops.ts';
import { Btn, Chips, Empty, Section, Slider } from '../kit.tsx';
import { edit, editClip, get, listen, player, select, settle, toast, usePlaying, useStore, useTime } from '../store.ts';
import { FilePick } from './inspect/FilePick.tsx';
import { GBtn, Hint } from './inspect/shared.tsx';
import { TextPreview } from './inspect/TextPreview.tsx';
import { CAP_STYLES, type Line, addCaps, capsOf, mergeCap, setEdge, splitCap, srtOf, styleCaps } from './inspect/captions.ts';
import { speechRuns, timelineOf } from './inspect/timing.ts';
import { speech, transcribe } from './inspect/transcribe.ts';

const clock = (t: number) => `${fmtTime(t)}.${Math.floor((t % 1) * 10)}`;

/** Clips whose speech should be captioned: the selected one, or everything audible that is not library sound. */
const spoken = (p: Project): Clip[] => {
  const talks = (c: Clip) => { const a = p.assets.find((x) => x.id === c.assetId); return !!a && !a.builtin && (a.hasAudio || a.kind === 'audio') && !c.muted && !c.still && (c.kind === 'audio' || c.kind === 'video'); };
  const all = p.tracks.flatMap((t) => (t.muted ? [] : t.clips.filter(talks))), sel = all.filter((c) => get().sel.includes(c.id));
  return sel.length ? sel : all;
};

/** Puts the cursor in a line, waiting a few frames for one that is still being drawn. */
const focusLine = (id: string, end = true, tries = 12): void => {
  const el = document.getElementById(`cap-${id}`) as HTMLTextAreaElement | null;
  if (!el) { if (tries) requestAnimationFrame(() => focusLine(id, end, tries - 1)); return; }
  el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' });
  const n = end ? el.value.length : 0; el.setSelectionRange(n, n);
};
const go = (c: Clip) => { select(c.id); player.seek(c.start + 0.01); };

const Row = memo(({ c, next, now, on }: { c: Clip; next: string | null; now: boolean; on: boolean }) => {
  // Typing shows at once and reaches the project a moment later, so a long list never holds up the keyboard.
  const [draft, setDraft] = useState<string | null>(null), typed = useRef<string | null>(null), timer = useRef(0);
  const flush = () => { clearTimeout(timer.current); const v = typed.current; typed.current = null; if (v !== null) { editClip(c.id, (q) => { q.text!.text = v; }, 'cap'); setDraft(null); } };
  const type = (v: string) => { typed.current = v; setDraft(v); clearTimeout(timer.current); timer.current = window.setTimeout(flush, 160); };
  const last = useRef(flush); last.current = flush;
  useEffect(() => () => last.current(), []);
  const area = useRef<HTMLTextAreaElement>(null), text = draft ?? c.text!.text, r = useRef<HTMLDivElement>(null), stop = useRef(0);
  useEffect(() => { const a = area.current!; a.style.height = '0'; a.style.height = `${a.scrollHeight}px`; }, [text]);
  useEffect(() => { if (now && player.playing) r.current!.scrollIntoView({ block: 'nearest' }); }, [now]);
  useEffect(() => () => cancelAnimationFrame(stop.current), []);
  const cut = (at?: number) => { flush(); let id: string | null = null; edit((p) => { id = splitCap(p, c.id, at); }); settle(); if (id) focusLine(id, false); else toast('This caption is too short to split.'); };
  const listenTo = () => { player.play(c.start); const w = () => { if (!player.playing) return; if (player.now() >= clipEnd(c)) player.pause(); else stop.current = requestAnimationFrame(w); }; stop.current = requestAnimationFrame(w); };
  return (
    <div ref={r} className={`px-cap${now ? ' now' : ''}${on ? ' on' : ''}`}>
      <button type="button" className="px-time" onClick={() => go(c)} aria-label={`Go to ${clock(c.start)}`}>{clock(c.start)}<small>{clock(clipEnd(c))}</small></button>
      <textarea id={`cap-${c.id}`} ref={area} rows={1} dir="auto" value={text} placeholder="Type what is said" aria-label={`Caption at ${clock(c.start)}`} onFocus={() => { if (!player.playing && !get().sel.includes(c.id)) go(c); }} onBlur={() => { flush(); settle(); }}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          const el = e.currentTarget, at = el.selectionStart;
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (at > 0 && at < text.length) cut(at); else if (next) focusLine(next); else el.blur(); }
          else if (e.key === 'Backspace' && !text) { e.preventDefault(); typed.current = null; edit((p) => remove(p, [c.id])); settle(); }
        }} />
      {on && <div className="px-capbar">
        <Btn small icon="play" title="Play this caption" onClick={listenTo} />
        <GBtn n="clockin" title="Start at the playhead" onClick={() => { edit((p) => setEdge(p, c.id, 'start', player.now())); settle(); }} />
        <GBtn n="clockout" title="End at the playhead" onClick={() => { edit((p) => setEdge(p, c.id, 'end', player.now())); settle(); }} />
        <span className="grow" />
        <Btn small icon="split" title="Split in two" onClick={() => { const el = area.current!; cut(el.selectionStart === text.length ? undefined : el.selectionStart); }} />
        <GBtn n="merge" title="Join with the next caption" disabled={!next} onClick={() => { flush(); edit((p) => { mergeCap(p, c.id); }); settle(); }} />
        <Btn small icon="trash" title="Delete this caption" onClick={() => { typed.current = null; edit((p) => remove(p, [c.id])); settle(); }} />
      </div>}
    </div>
  );
}, (a, b) => a.now === b.now && a.on === b.on && a.next === b.next && a.c.id === b.c.id && a.c.start === b.c.start && a.c.dur === b.c.dur && a.c.text!.text === b.c.text!.text);

/** The caption under the playhead. Watches closely while playing but only redraws when it changes. */
const useNow = (caps: Clip[]) => {
  const playing = usePlaying(), t = useTime(), at = (x: number) => caps.find((c) => x >= c.start && x < clipEnd(c))?.id ?? '';
  const [live, setLive] = useState(''), list = useRef(at); list.current = at;
  useEffect(() => { if (!playing) return; let h = 0; const f = () => { setLive(list.current(player.now())); h = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(h); }, [playing]);
  return playing ? live : at(t);
};

/** Type while it plays. Each Enter drops a caption that covers the time spent on it.
 *  With several lines pasted in, Enter (or the button) drops the next line at the playhead. */
const TypeAlong = () => {
  const playing = usePlaying(), [v, setV] = useState(''), [queue, setQueue] = useState<string[]>([]);
  const began = useRef<number | null>(null), last = useRef(''), end = useRef(0);
  const drop = () => {
    const now = player.now(), text = v.trim();
    if (text) {
      const s = Math.max(end.current <= now ? end.current : 0, (began.current ?? now) - 0.5), e = Math.max(s + 0.6, now);
      edit((p) => { [last.current] = addCaps(p, [{ start: s, end: e, text }]); }); settle();
      end.current = e; setV(''); began.current = null;
    } else if (queue.length) {
      edit((p) => { if (findClip(p, last.current)) setEdge(p, last.current, 'end', now); [last.current] = addCaps(p, [{ start: now, end: now + 3, text: queue[0] }]); }); settle();
      setQueue(queue.slice(1));
    } else player.toggle();
  };
  return (
    <Section title="Type along">
      {queue.length > 0 && <p className="px-next"><small>{queue.length === 1 ? 'Last line' : `${queue.length} lines left`}</small>{queue[0]}</p>}
      <div className="px-line">
        <input className="px-in" value={v} dir="auto" placeholder={queue.length ? 'Press Enter to drop the line' : 'Type, then press Enter'} aria-label="Type along" enterKeyHint="enter"
          onChange={(e) => { if (!v && e.target.value) began.current = player.now(); setV(e.target.value); }}
          onPaste={(e) => { const ls = e.clipboardData.getData('text').split(/\r?\n/).map((x) => x.trim()).filter(Boolean); if (ls.length > 1) { e.preventDefault(); setQueue([...queue, ...ls]); } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); drop(); } }} />
        <Btn icon={playing ? 'pause' : 'play'} title={playing ? 'Pause' : 'Play'} onClick={() => { end.current = 0; player.toggle(); }} />
        {(queue.length > 0 || v) && <Btn kind="primary" onClick={drop}>Drop</Btn>}
      </div>
      <Hint>Play the video and type what you hear. Paste a script to drop it line by line.</Hint>
      {queue.length > 0 && <Btn small kind="ghost" onClick={() => setQueue([])}>Clear the script</Btn>}
    </Section>
  );
};

const Auto = ({ made }: { made: () => void }) => {
  const n = useStore((s) => spoken(s.project).length), [busy, setBusy] = useState(false);
  const slots = async () => {
    setBusy(true);
    const cs = spoken(get().project), out: Line[] = [];
    for (const c of cs) {
      const a = get().project.assets.find((x) => x.id === c.assetId)!;
      listen(a);
      for (let i = 0; i < 300 && !(get().sound[a.id]?.peaks.length >= Math.min(a.duration, c.in + c.span) * 50 - 12); i++) await new Promise((r) => setTimeout(r, 100));
      const snd = get().sound[a.id];
      for (const [x, y] of snd ? speechRuns(snd.peaks, c.in, c.in + c.span) : []) { const s = timelineOf(c, x), e = timelineOf(c, y); if (s !== null && e !== null) out.push({ start: Math.min(s, e), end: Math.max(s, e), text: '' }); }
    }
    let ids: string[] = [];
    if (out.length) { edit((p) => { ids = addCaps(p, out); }); settle(); }
    setBusy(false);
    if (ids.length) { toast(`Found ${ids.length} stretches of speech. Now type the words.`); made(); focusLine(ids[0]); } else toast(out.length ? 'Those moments already have captions.' : 'No speech was found.');
  };
  const words = async () => {
    setBusy(true);
    try { for (const c of spoken(get().project)) { const ls = await transcribe(c.assetId!); edit((p) => { addCaps(p, ls.flatMap((l) => { const s = timelineOf(c, l.start), e = timelineOf(c, l.end); return s === null || e === null ? [] : [{ start: s, end: e, text: l.text }]; })); }); } settle(); } catch (e) { toast((e as Error).message, { bad: true }); }
    setBusy(false);
  };
  return (
    <Section title="From the speech">
      <div className="px-stack">
        <Btn icon="voice" disabled={busy || !n} onClick={() => void slots()}>{busy ? 'Listening' : 'Find when people speak'}</Btn>
        <Hint>{n ? 'Makes an empty caption for each stretch of speech. You type the words.' : 'Add a clip with speech to the timeline first.'}</Hint>
        <Btn icon="captions" disabled={busy || !n || !speech.ready} onClick={() => void words()}>Write the words for me</Btn>
        {!speech.ready && <Hint>{speech.why}</Hint>}
      </div>
    </Section>
  );
};

const Styles = ({ caps }: { caps: Clip[] }) => {
  const c = caps[0], all = (f: (q: Clip) => void, merge = '') => { edit((p) => capsOf(p).forEach(f), merge); if (!merge) settle(); };
  const near = (a: number) => Math.abs(c.y - a) < 0.005;
  const where = near(-0.36) ? 'top' : near(0) ? 'middle' : near(0.3) ? 'low' : near(0.4) ? 'bottom' : '';
  return (
    <>
      <div className="px-styles">{CAP_STYLES.map((s) => <button type="button" key={s.id} aria-label={`${s.name} captions`} title={s.name} onClick={() => { edit((p) => styleCaps(p, s.id)); settle(); }}><TextPreview style={{ ...s.style, text: s.name }} loop={s.animLoop} w={96} h={54} /></button>)}</div>
      <div className="px-wrap px-gap"><Chips items={[{ id: 'top', name: 'Top' }, { id: 'middle', name: 'Middle' }, { id: 'low', name: 'Low' }, { id: 'bottom', name: 'Bottom' }]} value={where} onChange={(v) => all((q) => { q.y = { top: -0.36, middle: 0, low: 0.3, bottom: 0.4 }[v as 'top']; delete q.kf.y; })} /></div>
      <Slider label="Height on the picture" value={-c.y} min={-0.48} max={0.48} reset={-0.3} onChange={(v) => all((q) => { q.y = -v; delete q.kf.y; }, 'capy')} />
      <Slider label="Size" value={c.text!.size} min={20} max={180} step={1} reset={62} fmt={(v) => String(Math.round(v))} parse={parseFloat} onChange={(v) => all((q) => { q.text!.size = v; }, 'capsize')} />
    </>
  );
};

export const Captions = () => {
  const p = useStore((s) => s.project), sel = useStore((s) => s.sel), caps = useMemo(() => capsOf(p), [p]), now = useNow(caps);
  const [view, setView] = useState<'lines' | 'style' | 'make'>(caps.length ? 'lines' : 'make'), had = useRef(caps.length);
  useEffect(() => { if (!had.current && caps.length > 1 && view === 'make' && !player.playing) setView('lines'); if (!caps.length) setView('make'); had.current = caps.length; }, [caps.length]);
  const load = async (fs: File[]) => {
    const lines = parseSrt((await fs[0].text()).replace(/^\ufeff/, ''));
    if (!lines.length) { toast('No captions were found in that file. Choose an SRT or VTT file.', { bad: true }); return; }
    let n = 0; edit((q) => { n = addCaps(q, lines).length; }); settle(); setView('lines');
    toast(n === lines.length ? `Added ${n} captions` : `Added ${n} of ${lines.length} captions. The rest overlap ones already here.`);
  };
  const save = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([srtOf(get().project)], { type: 'application/x-subrip' })); a.href = u; a.download = `${p.name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'captions'}.srt`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
  const add = () => { const t = player.now(); let id: string | undefined; edit((q) => { [id] = addCaps(q, [{ start: t, end: t + 2, text: '' }]); }); settle(); if (id) { select(id); setView('lines'); focusLine(id); } else toast('There is already a caption here.'); };
  return (
    <div className="px">
      <div className="px-top px-line">{caps.length ? <><Chips items={[{ id: 'make', name: 'Make' }, { id: 'lines', name: `Lines ${caps.length}` }, { id: 'style', name: 'Style' }]} value={view} onChange={(v) => setView(v as 'lines')} /><span className="grow" /><Btn small icon="plus" title="New caption at the playhead" onClick={add} /></> : <Btn icon="plus" onClick={add}>New caption here</Btn>}</div>
      {view === 'make' && <>
        <TypeAlong />
        <Auto made={() => setView('lines')} />
        <Section title="Subtitle file"><div className="row"><FilePick icon="upload" accept=".srt,.vtt,text/vtt,application/x-subrip,text/plain" onFiles={(f) => void load(f)}>Open a file</FilePick>{caps.length > 0 && <Btn icon="download" onClick={save}>Save as SRT</Btn>}</div></Section>
      </>}
      {view === 'lines' && <>
        <div className="px-caps">{caps.map((c, i) => <Row key={c.id} c={c} next={caps[i + 1]?.id ?? null} now={now === c.id} on={sel.at(-1) === c.id} />)}</div>
        <Hint>Enter splits a caption where you are typing, or goes to the next one at the end of a line.</Hint>
        <div className="row"><Btn small icon="download" onClick={save}>Save as SRT</Btn><Btn small kind="ghost" onClick={() => { edit((q) => remove(q, capsOf(q).map((c) => c.id))); settle(); toast('Removed all captions. Undo brings them back.'); }}><>Remove all</></Btn></div>
      </>}
      {view === 'style' && caps[0] && <Styles caps={caps} />}
      {!caps.length && view !== 'make' && <Empty icon="captions">No captions yet.</Empty>}
    </div>
  );
};
