// Captions as a list: made from the speech, brought in from a file, or typed along with the video.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { type Clip, type Project, clipEnd, findClip, fmtTime } from '../../core/model.ts';
import { parseSrt, remove } from '../../core/ops.ts';
import { Btn, Chips, Empty, Section, Slider, Toggle } from '../kit.tsx';
import { edit, editClip, get, listen, player, select, set, settle, toast, usePlaying, useStore, useTime } from '../store.ts';
import { FilePick } from './inspect/FilePick.tsx';
import { openWrite } from '../type/WritePage.tsx';
import { GBtn, Hint } from './inspect/shared.tsx';
import { CapLooks } from './inspect/CapLooks.tsx';
import { PlaceChips, SpotRow, whereOf } from './inspect/SpotRow.tsx';
import { type SpotLook, keepSpots, lastSpots, redress, reroll, scatter, isReady } from './inspect/spots.ts';
import { type Line, addCaps, capsOf, mergeCap, oneplace, setEdge, spotsFirst, spotsOf, splitCap, srtOf, styleCaps, txtOf, vttOf } from './inspect/captions.ts';
import { CapWords } from './inspect/CapWords.tsx';
import { SpeechMaker, lastLang } from './inspect/SpeechMaker.tsx';
import { again, lookUp, stopSpeech, talking, useSpeech } from './inspect/speech.ts';
import { speechRuns, timelineOf } from './inspect/timing.ts';
import { offsets, sameWords, spokenAt, wordsOf } from '../../core/words.ts';
import { saveSmall } from '../home/save.ts';

const clock = (t: number) => `${fmtTime(t)}.${Math.floor((t % 1) * 10)}`;

/** Clips whose speech should be captioned: the selected one, or everything audible that is not library sound. */
const spoken = (p: Project): Clip[] => { const sel = talking(p, 'sel', get().sel); return sel.length ? sel : talking(p, 'all', []); };

/** Puts the cursor in a line, waiting a few frames for one that is still being drawn. */
const focusLine = (id: string, end = true, tries = 12): void => {
  const el = document.getElementById(`cap-${id}`) as HTMLTextAreaElement | null;
  if (!el) { if (tries) requestAnimationFrame(() => focusLine(id, end, tries - 1)); return; }
  el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' });
  const n = end ? el.value.length : 0; el.setSelectionRange(n, n);
};
const go = (c: Clip) => { select(c.id); player.seek(c.start + 0.01); };

const Row = memo(({ c, next, now, on, hear }: { c: Clip; next: string | null; now: boolean; on: boolean; hear: '' | 'can' | 'busy' }) => {
  // Typing shows at once and reaches the project a moment later, so a long list never holds up the keyboard.
  const [draft, setDraft] = useState<string | null>(null), typed = useRef<string | null>(null), timer = useRef(0);
  const flush = () => { clearTimeout(timer.current); const v = typed.current; typed.current = null; if (v !== null) { editClip(c.id, (q) => { q.text!.text = v; }, 'cap'); setDraft(null); } };
  const type = (v: string) => { typed.current = v; setDraft(v); clearTimeout(timer.current); timer.current = window.setTimeout(flush, 160); };
  const last = useRef(flush); last.current = flush;
  useEffect(() => () => last.current(), []);
  // Words with times are shown one by one. The whole line can still be typed anew; the times then follow the words that stayed.
  const [whole, setWhole] = useState(false), byWord = !whole && !!wordsOf(c)?.length;
  const area = useRef<HTMLTextAreaElement>(null), text = draft ?? c.text!.text, r = useRef<HTMLDivElement>(null), stop = useRef(0);
  useEffect(() => { const a = area.current; if (!a) return; a.style.height = '0'; a.style.height = `${a.scrollHeight}px`; }, [text, byWord]);
  useEffect(() => { if (now && player.playing) r.current!.scrollIntoView({ block: 'nearest' }); }, [now]);
  useEffect(() => () => cancelAnimationFrame(stop.current), []);
  const cut = (at?: number) => { flush(); let id: string | null = null; edit((p) => { id = splitCap(p, c.id, at); }); settle(); if (!id) toast('This caption is too short to split.'); else if (byWord) select(id); else focusLine(id, false); };
  /** Where the split button cuts: at the cursor, or before the word at the playhead. */
  const place = () => { if (!byWord) { const el = area.current!; return el.selectionStart === text.length ? undefined : el.selectionStart; } const t = player.now() - c.start, i = t < c.dur ? spokenAt(wordsOf(c)!, t) : 0; return i > 0 ? offsets(text)[i] : undefined; };
  const hearAgain = async () => { try { const r = await again(c.id, lastLang()); if (r !== 'stopped') toast({ changed: 'Heard it again and changed the words.', same: 'Heard the same words again.', nothing: 'No words were heard here.' }[r]); } catch (e) { toast((e as Error).message, { bad: true }); } };
  const listenTo = () => { player.play(c.start); const w = () => { if (!player.playing) return; if (player.now() >= clipEnd(c)) player.pause(); else stop.current = requestAnimationFrame(w); }; stop.current = requestAnimationFrame(w); };
  return (
    <div ref={r} className={`px-cap${now ? ' now' : ''}${on ? ' on' : ''}`}>
      <button type="button" className="px-time" onClick={() => go(c)} aria-label={`Go to ${clock(c.start)}`}>{clock(c.start)}<small>{clock(clipEnd(c))}</small></button>
      {byWord ? <CapWords c={c} now={now} pick={() => { if (!get().sel.includes(c.id)) select(c.id); }} /> : <textarea id={`cap-${c.id}`} ref={area} rows={1} dir="auto" value={text} placeholder="Type what is said" aria-label={`Caption at ${clock(c.start)}`} onFocus={() => { if (!player.playing && !get().sel.includes(c.id)) go(c); }} onBlur={() => { flush(); settle(); setWhole(false); }}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          const el = e.currentTarget, at = el.selectionStart;
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (at > 0 && at < text.length) cut(at); else if (next && document.getElementById(`cap-${next}`)) focusLine(next); else el.blur(); }
          else if (e.key === 'Backspace' && !text) { e.preventDefault(); typed.current = null; edit((p) => remove(p, [c.id])); settle(); }
        }} />}
      {on && <div className="px-capbar">
        <Btn small icon="play" title="Play this caption" onClick={listenTo} />
        <GBtn n="clockin" title="Start at the playhead" onClick={() => { edit((p) => setEdge(p, c.id, 'start', player.now())); settle(); }} />
        <GBtn n="clockout" title="End at the playhead" onClick={() => { edit((p) => setEdge(p, c.id, 'end', player.now())); settle(); }} />
        {byWord && <GBtn n="pen" title="Edit the whole line" onClick={() => { setWhole(true); focusLine(c.id); }} />}
        {c.spot && <Btn small icon="toss" title="Another place for this caption" onClick={() => void reroll(c.id)} />}
        {hear && <GBtn n="again" title="Listen to this caption again" disabled={hear === 'busy'} onClick={() => void hearAgain()} />}
        <span className="grow" />
        <Btn small icon="split" title="Split in two" onClick={() => cut(place())} />
        <GBtn n="merge" title="Join with the next caption" disabled={!next} onClick={() => { flush(); edit((p) => { mergeCap(p, c.id); }); settle(); }} />
        <Btn small icon="trash" title="Delete this caption" onClick={() => { typed.current = null; edit((p) => remove(p, [c.id])); settle(); }} />
      </div>}
    </div>
  );
}, (a, b) => a.now === b.now && a.on === b.on && a.next === b.next && a.c.id === b.c.id && a.c.start === b.c.start && a.c.dur === b.c.dur && a.c.text!.text === b.c.text!.text && !a.c.spot === !b.c.spot && sameWords(a.c.words, b.c.words) && a.hear === b.hear);

/** The caption under the playhead. Watches closely while playing but only redraws when it changes. */
const useNow = (caps: Clip[]) => {
  const playing = usePlaying(), t = useTime(), at = (x: number) => caps.findLast((c) => x >= c.start && x < clipEnd(c))?.id ?? '';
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

const EXAMPLE = 'This is my first caption\nEvery line becomes one\nThey follow one another';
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
  return (
    <Section title="Empty captions where people speak">
      <div className="px-stack">
        <Btn icon="voice" disabled={busy || !n} onClick={() => void slots()}>{busy ? 'Listening' : 'Find when people speak'}</Btn>
        <Hint>{n ? 'Makes an empty caption for each stretch of speech. You type the words.' : 'Add a clip with speech to the timeline first.'}</Hint>
      </div>
    </Section>
  );
};

const Styles = ({ caps }: { caps: Clip[] }) => {
  const c = caps[0], all = (f: (q: Clip) => void, merge = '') => { edit((p) => capsOf(p).forEach(f), merge); if (!merge) settle(); };
  const near = (a: number) => Math.abs(c.y - a) < 0.005;
  const spots = spotsOf(get().project), [busy, setBusy] = useState(false), run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { toast((e as Error).message, { bad: true }); } setBusy(false); };
  const keep = (v: SpotLook | null) => { spotsFirst(v); if (v) keepSpots(v); };
  const where = near(-0.36) ? 'top' : near(0) ? 'middle' : near(0.3) ? 'low' : near(0.4) ? 'bottom' : '';
  return (
    <>
      <PlaceChips value={whereOf(spots)} onChange={(w) => { if (busy || w === whereOf(spots)) return; if (w !== 'one') { const v = lastSpots(w === 'ready'); keep(v); void run(() => scatter(v)); } else { keep(null); edit((p) => oneplace(p)); settle(); } }} />
      {spots && <>
        <SpotRow value={spots} lang={lastLang()} onChange={(v) => { if (busy) return; keep(v); void run(() => (isReady(v.set) && v.set !== spots.set ? scatter(v) : redress(v))); }} />
        <div className="row px-gap"><Btn icon="toss" disabled={busy} onClick={() => void run(() => scatter(spots))}>Shuffle places</Btn></div>
        <Hint>Drag any word on the video to where you want it. Its font, size and colour are changed like those of any text.</Hint>
      </>}
      <Toggle label="People in front of the words" hint="Finds the people by itself. Slower to play on a small phone." value={!!caps.length && caps.every((q) => q.behind)} onChange={(v) => all((q) => { if (v) q.behind = true; else delete q.behind; })} />
      {spots && <Section title="One look for all">{null}</Section>}
      <CapLooks onPick={(id) => { edit((p) => styleCaps(p, id)); settle(); }} />
      {!spots && <><div className="px-wrap px-gap"><Chips items={[{ id: 'top', name: 'Top' }, { id: 'middle', name: 'Middle' }, { id: 'low', name: 'Low' }, { id: 'bottom', name: 'Bottom' }]} value={where} onChange={(v) => all((q) => { q.y = { top: -0.36, middle: 0, low: 0.3, bottom: 0.4 }[v as 'top']; delete q.kf.y; })} /></div>
      <Slider label="Height on the picture" value={-c.y} min={-0.48} max={0.48} reset={-0.3} onChange={(v) => all((q) => { q.y = -v; delete q.kf.y; }, 'capy')} /></>}
      <Slider label="Size of all captions" value={c.text!.size} min={20} max={180} step={1} reset={62} fmt={(v) => String(Math.round(v))} parse={parseFloat} onChange={(v) => { const k = v / c.text!.size; all((q) => { q.text!.size = spots ? Math.max(8, Math.round(q.text!.size * k)) : v; }, 'capsize'); }} />
    </>
  );
};

export const Captions = () => {
  const p = useStore((s) => s.project), sel = useStore((s) => s.sel), caps = useMemo(() => capsOf(p), [p]), now = useNow(caps);
  const [view, setView] = useState<'lines' | 'style' | 'make'>(caps.length ? 'lines' : 'make'), had = useRef(caps.length);
  const { langs, job } = useSpeech(), can = !!langs?.find((l) => l.lang === lastLang())?.model, one = !!job?.one, timed = caps.some((c) => c.words);
  useEffect(() => { if (timed) lookUp(); }, [timed]);
  useEffect(() => { if (!had.current && caps.length > 1 && view === 'make' && !player.playing && !job) setView('lines'); if (!caps.length) setView('make'); had.current = caps.length; }, [caps.length]);
  const load = async (fs: File[]) => {
    const lines = parseSrt((await fs[0].text()).replace(/^\ufeff/, ''));
    if (!lines.length) { toast('No captions were found in that file. Choose an SRT or VTT file.', { bad: true }); return; }
    let n = 0; edit((q) => { n = addCaps(q, lines).length; }); settle(); setView('lines'); void spread();
    toast(n === lines.length ? `Added ${n} captions` : `Added ${n} of ${lines.length} captions. The rest overlap ones already here.`);
  };
  /** Every line stands as long as it takes to say it. */
  const spread = async () => { const v = spotsFirst(); if (v) await scatter(v); };
  const write = (v: string) => { let t = player.now(); const l: Line[] = v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((text) => { const d = Math.min(7, Math.max(1.1, 0.5 + text.split(/\s+/).length * 0.34)), start = t; t += d; return { start, end: t, text }; }); let n = 0; edit((q) => { n = addCaps(q, l).length; }); settle(); setView('lines'); void spread(); toast(n === l.length ? `Added ${n} ${n === 1 ? 'caption' : 'captions'}` : `Added ${n} of ${l.length} captions. The rest overlap ones already here.`); };
  const save = (kind: 'srt' | 'vtt' | 'txt') => { const [make, type] = { srt: [srtOf, 'application/x-subrip'], vtt: [vttOf, 'text/vtt'], txt: [txtOf, 'text/plain'] }[kind] as [(p: Project) => string, string]; saveSmall(new Blob([make(get().project)], { type }), `${p.name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'captions'}.${kind}`); };
  const add = () => { const t = player.now(); let id: string | undefined; edit((q) => { [id] = addCaps(q, [{ start: t, end: t + 2, text: '' }]); }); settle(); if (id) { select(id); setView('lines'); focusLine(id); } else toast('There is already a caption here.'); };
  // Another tab begins at its top, however far the last one was scrolled.
  const box = useRef<HTMLDivElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } for (let e = box.current?.parentElement; e; e = e.parentElement) if (e.scrollTop > 0 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { e.scrollTop = 0; break; } }, [view]);
  return (
    <div className="px" ref={box}>
      <div className="px-top px-line">{caps.length ? <><Chips items={[{ id: 'make', name: 'Make' }, { id: 'lines', name: `Lines ${caps.length}` }, { id: 'style', name: 'Style' }]} value={view} onChange={(v) => setView(v as 'lines')} /><span className="grow" /><Btn small icon="plus" title="New caption at the playhead" onClick={add} /></> : <Btn icon="plus" onClick={add}>New caption here</Btn>}</div>
      {view === 'make' && <>
        <SpeechMaker made={() => setView('lines')} />
        <Section title="Your own words"><div className="row"><Btn icon="edit" onClick={() => openWrite({ title: 'Enter captions', text: '', go: 'Add', most: 4000, hint: 'One caption a line, from the playhead on', example: EXAMPLE, done: write })}>Enter captions</Btn></div></Section>
        <TypeAlong />
        <Auto made={() => setView('lines')} />
        <Section title="Subtitle file"><div className="row"><FilePick icon="upload" accept=".srt,.vtt,text/vtt,application/x-subrip,text/plain" onFiles={(f) => void load(f)}>Open a file</FilePick></div></Section>
      </>}
      {view === 'lines' && <>
        {one && <p className="px-row" role="status"><i className="px-spin" /><span className="grow">Listening to one caption again</span><Btn small onClick={stopSpeech}>Stop</Btn></p>}
        <div className="px-caps">{caps.map((c, i) => <Row key={c.id} c={c} next={caps[i + 1]?.id ?? null} now={now === c.id} on={sel.at(-1) === c.id} hear={!can ? '' : job ? 'busy' : 'can'} />)}</div>
        <Hint>{timed ? 'Tap a word to correct it. Its time stays. Dotted words may be wrong.' : 'Enter splits a caption where you are typing, or goes to the next one at the end of a line.'}</Hint>
        <div className="row"><Btn small icon="trim" onClick={() => set({ sheet: 'transcript' })}>Cut the video by its words</Btn></div>
        <div className="row px-save"><span>Save as</span>{(['srt', 'vtt', 'txt'] as const).map((k) => <Btn small key={k} title={`Save the captions as ${k.toUpperCase()}`} onClick={() => save(k)}>{k.toUpperCase()}</Btn>)}<span className="grow" /><Btn small kind="ghost" onClick={() => { edit((q) => remove(q, capsOf(q).map((c) => c.id))); settle(); toast('Removed all captions. Undo brings them back.'); }}><>Remove all</></Btn></div>
      </>}
      {view === 'style' && caps[0] && <Styles caps={caps} />}
      {!caps.length && view !== 'make' && <Empty icon="captions">No captions yet.</Empty>}
    </div>
  );
};
