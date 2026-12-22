// "From the speech": pick the language, press Generate, watch the captions arrive.
import { useEffect, useRef, useState } from 'react';
import { LANGS, langOf } from '../../../ai/speech/languages.ts';
import type { LangState } from '../../../ai/speech/protocol.ts';
import { FIT, type Fit } from '../../../core/words.ts';
import { fmtTime } from '../../../core/model.ts';
import { Icon } from '../../icons.tsx';
import { Btn, Chips, Section, Toggle } from '../../kit.tsx';
import { get, toast, undo, useStore } from '../../store.ts';
import { capsOf } from './captions.ts';
import { Hint } from './shared.tsx';
import { type Scope, forgetModel, generate, lookUp, stopSpeech, talking, useSpeech } from './speech.ts';

const LAST = 'epic.captions.lang';
/** The language used last, else the first one of this device that is on the list, else Kannada. */
export const lastLang = (): string => {
  try { const l = localStorage.getItem(LAST); if (l) return l; } catch { /* private window */ }
  return (navigator.languages ?? []).map((x) => x.slice(0, 2)).find((x) => x !== 'en' && LANGS.some((l) => l.id === x)) ?? 'kn';
};
const FITS: Record<string, Fit> = { short: { ...FIT, chars: 18, min: 0.6, max: 3 }, normal: FIT, long: { ...FIT, chars: 74 } };
const mb = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : n < 1e7 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e6)} MB`);

const short = (s?: LangState) => (!s ? 'Checking' : s.model ? (s.model.left ? `${mb(s.model.left)} once` : 'Ready') : s.why === 'none' ? 'Not in this version' : 'Not on this device');
/** What stands in the way, in full. */
const whyNot = (s: LangState, name: string) =>
  s.why === 'none' ? `Epic Cut cannot write ${name} captions by itself yet. This version has no speech model for ${name}.`
    : s.why === 'webgpu' ? `The ${name} speech model needs a graphics feature (WebGPU) that this browser does not have. A newer browser may have it.`
      : `The ${name} speech model needs more memory than this device can give it.`;
/** Says how far to trust the result, only from what was measured. */
const trust = (s: LangState) => {
  const m = s.model?.score; if (!m) return 'How accurate this language is has not been measured. Read every line before you export.';
  const e = Math.round((m.cer ?? m.wer) * 100), unit = m.cer === undefined ? 'words' : 'letters';
  return `In our test ${e < 1 ? `fewer than 1 of 100 ${unit} was` : `about ${e} of 100 ${unit} were`} wrong${m.set ? ` (${m.set})` : ''}. Noise, music and fast talk make it worse. Read the lines before you export.`;
};

export const SpeechMaker = ({ made }: { made: () => void }) => {
  const { langs, job } = useSpeech(), sel = useStore((s) => s.sel), p = useStore((s) => s.project);
  const [lang, setLang] = useState(lastLang), [want, setScope] = useState<Scope>('sel'), [fit, setFit] = useState('normal'), [replace, setReplace] = useState(true);
  useEffect(lookUp, []);
  const count = { sel: talking(p, 'sel', sel).length, main: talking(p, 'main', sel).length, all: talking(p, 'all', sel).length };
  const scopes = ([['sel', count.sel === 1 ? 'Selected clip' : 'Selected clips'], ['main', 'Main track'], ['all', 'Everything']] as [Scope, string][]).filter(([id]) => count[id] && !(id === 'all' && count.all === count.main));
  const scope = scopes.some(([id]) => id === want) ? want : scopes[0]?.[0], state = langs?.find((x) => x.lang === lang), L = langOf(lang), caps = capsOf(p).length;
  const shown = [...LANGS, ...(langs ?? []).filter((x) => x.model && !LANGS.some((l) => l.id === x.lang)).map((x) => langOf(x.lang))];
  const choose = (id: string) => { setLang(id); try { localStorage.setItem(LAST, id); } catch { /* private window */ } };
  const go = async () => {
    if (!scope) return;
    try {
      const r = await generate({ lang, scope, fit: FITS[fit], replace });
      const n = `${r.made} ${r.made === 1 ? 'caption' : 'captions'}`;
      // With the panel open the finished list says it all, and a message would lie over the words to be read.
      if (r.made) { if (!r.finished || !top.current) toast(r.finished ? `Made ${n}. Tap a word to correct it.` : `Stopped. Kept the ${n} made so far.`, { action: { label: 'Undo', run: undo } }); made(); } else if (r.finished) toast(r.heard ? 'Those moments already have captions.' : `No ${L.name} was heard. Check that the right language is chosen.`);
    } catch (e) { toast((e as Error).message, { bad: true }); if (capsOf(get().project).length > caps) made(); }
  };
  // The screen changes its height when work begins and ends. Without this, progress or the button could end up scrolled out of sight.
  const top = useRef<HTMLDivElement>(null), busy = !!job && !job.one, was = useRef(busy);
  useEffect(() => { if (was.current !== busy) top.current?.scrollIntoView({ block: 'start' }); was.current = busy; }, [busy]);
  return <div ref={top} className="px-from">{busy ? <Working /> : (
    <Section title="Captions from speech">
      <div className="px-langs" role="radiogroup" aria-label="Language spoken in the video">
        {shown.map((l) => { const s = langs?.find((x) => x.lang === l.id); return (
          <button type="button" key={l.id} role="radio" aria-checked={l.id === lang} className={`${l.id === lang ? 'on' : ''}${s && !s.model ? ' off' : ''}`} onClick={() => choose(l.id)}>
            <b lang={l.id}>{l.own}</b><span>{l.own === l.name ? '' : `${l.name} · `}{short(s)}</span>
          </button>
        ); })}
      </div>
      {state && !state.model && <p className="px-note" role="status"><Icon n="info" s={18} /><span>{whyNot(state, L.name)} You can type along below, or open a subtitle file.</span></p>}
      {state?.model && <>
        {scopes.length > 1 && <div className="px-wrap px-gap"><Chips items={scopes.map(([id, name]) => ({ id, name }))} value={scope!} onChange={setScope} /></div>}
        <div className="px-wrap px-gap"><Chips items={[{ id: 'short', name: 'Few words' }, { id: 'normal', name: 'Two lines' }, { id: 'long', name: 'Long lines' }]} value={fit} onChange={setFit} /></div>
        {caps > 0 && <Toggle label="Replace the captions that are there" hint="Only where speech is listened to" value={replace} onChange={setReplace} />}
        <div className="px-stack px-gap"><Btn kind="primary" icon="captions" disabled={!scope || !!job} onClick={() => void go()}>{state.model.left ? `Download ${mb(state.model.left)} and generate` : 'Generate captions'}</Btn></div>
        {!scope && <Hint>Add a clip with speech to the timeline first.</Hint>}
        <Hint>{trust(state)}</Hint>
        <details className="px-about"><summary>About this model</summary><p>{state.model.name}, {mb(state.model.size)}, {state.model.precision}. Licence: {state.model.licence}. It runs on this device; your sound goes nowhere.</p>{!state.model.left && <Btn small kind="ghost" onClick={() => forgetModel(state.model!.id)}>Remove it from this device</Btn>}</details>
      </>}
    </Section>
  )}</div>;
};

const Working = () => {
  const { job } = useSpeech(), end = useRef<HTMLDivElement>(null), n = job?.lines.length ?? 0;
  useEffect(() => { const e = end.current; if (e) e.scrollTop = e.scrollHeight; }, [n]);
  // How long it still takes, once there is enough to go by.
  const began = useRef(0);
  if (!job) return null;
  const { stage, done, total, lines } = job, k = total ? Math.min(1, done / total) : 0;
  if (stage === 'hear' && !began.current) began.current = Date.now();
  const spent = (Date.now() - began.current) / 1000, left = stage === 'hear' && done > 0 && spent > 8 ? (spent * (total - done)) / done : 0, wait = left > 90 ? `, about ${Math.round(left / 60)} min left` : left > 20 ? ', about a minute left' : '';
  const say = stage === 'fetch' ? `Downloading the speech model: ${mb(done)} of ${mb(total)}` : stage === 'open' ? 'Getting the speech model ready' : `Listening: ${fmtTime(done)} of ${fmtTime(total)}${wait}`;
  return (
    <Section title={`Captions in ${langOf(job.lang).name}`} right={<Btn small icon="close" onClick={stopSpeech}>Stop</Btn>}>
      <p className="px-num" role="status">{say}</p>
      <div className={`px-bar${stage === 'open' ? ' px-wait' : ''}`} role="progressbar" aria-label={say} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k * 100)}><i style={{ transform: `scaleX(${stage === 'open' ? 1 : k})` }} /></div>
      <div className="px-live" ref={end}>{lines.slice(-60).map((l) => <p key={`${l.start}`} dir="auto"><small>{fmtTime(l.start)}</small>{l.text}</p>)}</div>
      <Hint>{stage === 'fetch' ? 'This is needed once. Afterwards captions work without a network.' : lines.length ? 'You can go on editing. The captions go onto the timeline when all is heard.' : 'You can go on editing while it listens.'}</Hint>
    </Section>
  );
};
