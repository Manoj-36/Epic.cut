// "From the speech": pick the language, press Generate, watch the captions arrive.
import { useEffect, useRef, useState } from 'react';
import { LANGS, langOf } from '../../../ai/speech/languages.ts';
import type { LangState } from '../../../ai/speech/protocol.ts';
import { FIT, type Fit } from '../../../core/words.ts';
import { fmtTime } from '../../../core/model.ts';
import { Icon } from '../../icons.tsx';
import { Btn, Chips, Section, Toggle } from '../../kit.tsx';
import { get, toast, undo, useStore } from '../../store.ts';
import { CapLooks } from './CapLooks.tsx';
import { capsOf, lookFirst, spotsFirst, spotsOf } from './captions.ts';
import { PlaceChips, SpotRow, whereOf } from './SpotRow.tsx';
import { type SpotLook, keepSpots, lastSpots } from './spots.ts';
import { Hint } from './shared.tsx';
import { type Scope, generate, lookUp, stopSpeech, talking, useSpeech, wholeNow } from './speech.ts';

const LAST = 'epic.captions.lang';
/** The language used last, else the first one of this device that is on the list, else Kannada. */
export const lastLang = (): string => {
  try { const l = localStorage.getItem(LAST); if (l) return l; } catch { /* private window */ }
  return (navigator.languages ?? []).map((x) => x.slice(0, 2)).find((x) => x !== 'en' && LANGS.some((l) => l.id === x)) ?? 'kn';
};
const FITS: Record<string, Fit> = { short: { ...FIT, chars: 18, min: 0.6, max: 3 }, normal: FIT, long: { ...FIT, chars: 74 } };

/** Only what cannot be done is said on the button of a language. What still has to be brought in is part of making captions, and is listed in About. */
const short = (s?: LangState) => (!s || s.model ? '' : s.why === 'none' ? 'Not yet' : 'Not on this device');
/** What stands in the way, in full. */
const whyNot = (s: LangState, name: string) =>
  s.why === 'none' ? `Epic Cut cannot write ${name} captions by itself yet.`
    : s.why === 'webgpu' ? `${name} captions do not work in this browser. A newer browser may do it.` : `${name} captions need a stronger device than this one.`;
/** Says how far to trust the result, only from what was measured. */
const trust = (s: LangState) => {
  const m = s.model?.score, all = 'Read every line before you export.'; if (!m) return all;
  const e = Math.round((m.cer ?? m.wer) * 100), unit = m.cer === undefined ? 'words' : 'letters';
  return `Even with clear speech ${e < 1 ? 'a few' : `about ${e} of 100`} ${unit} come out wrong, more with noise or music. ${all}`;
};

export const SpeechMaker = ({ made }: { made: () => void }) => {
  const { langs, job } = useSpeech(), sel = useStore((s) => s.sel), p = useStore((s) => s.project);
  const [lang, setLang] = useState(lastLang), [want, setScope] = useState<Scope>('sel'), [fit, setFit] = useState('normal'), [replace, setReplace] = useState(true), [wrong, setWrong] = useState(''), [look, setLook] = useState(() => lookFirst()), [spots, setSpots] = useState<SpotLook | null>(() => spotsFirst(capsOf(get().project).length ? spotsOf(get().project) : undefined));
  const place = (v: SpotLook | null) => { setSpots(spotsFirst(v)); if (v) keepSpots(v); };
  useEffect(lookUp, []);
  const count = { sel: talking(p, 'sel', sel).length, main: talking(p, 'main', sel).length, all: talking(p, 'all', sel).length };
  const scopes = ([['sel', count.sel === 1 ? 'Selected clip' : 'Selected clips'], ['main', 'Main track'], ['all', 'Everything']] as [Scope, string][]).filter(([id]) => count[id] && !(id === 'all' && count.all === count.main));
  const scope = scopes.some(([id]) => id === want) ? want : scopes[0]?.[0], state = langs?.find((x) => x.lang === lang), L = langOf(lang), caps = capsOf(p).length;
  const shown = [...LANGS, ...(langs ?? []).filter((x) => x.model && !LANGS.some((l) => l.id === x.lang)).map((x) => langOf(x.lang))];
  const choose = (id: string) => { setLang(id); setWrong(''); try { localStorage.setItem(LAST, id); } catch { /* private window */ } };
  const go = async () => {
    if (!scope) return; setWrong('');
    try {
      const r = await generate({ lang, scope, fit: FITS[fit], replace });
      const n = `${r.made} ${r.made === 1 ? 'caption' : 'captions'}`;
      // With the panel open the finished list says it all, and a message would lie over the words to be read.
      if (r.made) { if (!r.finished || !top.current) toast(r.finished ? `Made ${n}. Tap a word to correct it.` : `Stopped. Kept the ${n} made so far.`, { action: { label: 'Undo', run: undo } }); made(); } else if (r.finished) toast(r.heard ? 'Those moments already have captions.' : `No ${L.name} was heard. Check that the right language is chosen.`);
    } catch (e) { const m = (e as Error).message; setWrong(m); if (!top.current) toast(m, { bad: true }); if (capsOf(get().project).length > caps) made(); }
  };
  // The screen changes its height when work begins and ends. Without this, progress or the button could end up scrolled out of sight.
  const top = useRef<HTMLDivElement>(null), busy = !!job && !job.one, was = useRef(busy);
  useEffect(() => { if (was.current !== busy) top.current?.scrollIntoView({ block: 'start' }); was.current = busy; }, [busy]);
  return <div ref={top} className="px-from">{busy ? <Working /> : (
    <Section title="Captions from speech">
      <div className="px-langs" data-known={!!langs} role="radiogroup" aria-label="Language spoken in the video">
        {shown.map((l) => { const s = langs?.find((x) => x.lang === l.id); return (
          <button type="button" key={l.id} role="radio" aria-checked={l.id === lang} className={`${l.id === lang ? 'on' : ''}${s && !s.model ? ' off' : ''}`} onClick={() => choose(l.id)}>
            <b lang={l.id}>{l.own}</b><span>{[l.own === l.name ? '' : l.name, short(s)].filter(Boolean).join(' · ')}</span>
          </button>
        ); })}
      </div>
      <PlaceChips value={whereOf(spots)} onChange={(v) => place(v === 'one' ? null : lastSpots(v === 'ready'))} />
      {spots ? <SpotRow value={spots} lang={lang} onChange={place} /> : !caps && <CapLooks row value={look} onPick={(id) => setLook(lookFirst(id))} />}
      {state && !state.model && <p className="px-note" role="status"><Icon n="info" s={18} /><span>{whyNot(state, L.name)} You can type along below, or open a subtitle file.</span></p>}
      {state?.model && <>
        {scopes.length > 1 && <div className="px-wrap px-gap"><Chips items={scopes.map(([id, name]) => ({ id, name }))} value={scope!} onChange={setScope} /></div>}
        {!spots && <div className="px-wrap px-gap"><Chips items={[{ id: 'short', name: 'Few words' }, { id: 'normal', name: 'Two lines' }, { id: 'long', name: 'Long lines' }]} value={fit} onChange={setFit} /></div>}
        {caps > 0 && <Toggle label="Replace the captions that are there" hint="Only where speech is listened to" value={replace} onChange={setReplace} />}
        {wrong && <p className="px-note" role="alert"><Icon n="info" s={18} /><span>{wrong}</span></p>}
        <div className="px-stack px-gap"><Btn kind="primary" icon="captions" disabled={!scope || !!job} onClick={() => void go()}>{wrong ? 'Try again' : 'Generate captions'}</Btn></div>
        {!scope && <Hint>Add a clip with speech to the timeline first.</Hint>}
        <Hint>{trust(state)}</Hint>
      </>}
    </Section>
  )}</div>;
};

const Working = () => {
  const { job } = useSpeech(), end = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), num = useRef<HTMLElement>(null), n = job?.lines.length ?? 0;
  useEffect(() => { const e = end.current; if (e) e.scrollTop = e.scrollHeight; }, [n]);
  // One bar for all of it, drawn without asking the rest of the screen to draw again.
  useEffect(() => {
    let h = 0, said = -1; const f = () => { const k = wholeNow(), p = Math.floor(k * 100), b = bar.current; if (b) (b.firstElementChild as HTMLElement).style.transform = `scaleX(${k})`; if (p !== said) { said = p; if (num.current) num.current.textContent = `${p}%`; b?.setAttribute('aria-valuenow', String(p)); } h = requestAnimationFrame(f); }; f();
    return () => cancelAnimationFrame(h);
  }, []);
  // How long it still takes, once there is enough to go by.
  const began = useRef(0);
  if (!job) return null;
  const { stage, done, total, lines } = job, name = langOf(job.lang).name;
  if (stage === 'hear' && !began.current) began.current = Date.now();
  const spent = (Date.now() - began.current) / 1000, left = stage === 'hear' && done > 0 && spent > 8 ? (spent * (total - done)) / done : 0, wait = left > 90 ? `, about ${Math.round(left / 60)} min left` : left > 20 ? ', about a minute left' : '';
  return (
    <Section title={`Captions in ${name}`} right={<Btn small icon="close" onClick={stopSpeech}>Cancel</Btn>}>
      <p className="px-num px-whole"><span role="status">{stage === 'hear' ? `Writing ${name} captions${wait}` : `Preparing ${name} captions`}</span><b ref={num}>0%</b></p>
      <div ref={bar} className="px-bar px-smooth" role="progressbar" aria-label={`Making ${name} captions`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}><i /></div>
      <div className="px-live" ref={end}>{lines.slice(-60).map((l) => <p key={`${l.start}`} dir="auto"><small>{fmtTime(l.start)}</small>{l.text}</p>)}</div>
      <Hint>{lines.length ? 'You can go on editing. The captions appear when all is heard.' : 'You can go on editing meanwhile.'}</Hint>
    </Section>
  );
};
