// The window of Auto motion graphics: how much, which colours, go.
import { useEffect, useState } from 'react';
import { langOf, LANGS } from '../../ai/speech/languages.ts';
import { COLOURS } from '../../core/motion/scenes.ts';
import { saidIn } from '../../core/transcript.ts';
import { Icon } from '../icons.tsx';
import { Btn, Chips, Section } from '../kit.tsx';
import { player, set, toast, undo, useStore } from '../store.ts';
import { capsOf } from '../panels/inspect/captions.ts';
import { lastLang } from '../panels/inspect/SpeechMaker.tsx';
import { lookUp, useSpeech } from '../panels/inspect/speech.ts';
import { type Amount, addMotion, dropMotion, madeIn } from './run.ts';
import './motion.css';

const KEEP = 'epic.motion', kept = (): { amount: Amount; look: string } => { try { return { amount: 'some', look: COLOURS[0].id, ...JSON.parse(localStorage.getItem(KEEP) ?? '{}') }; } catch { return { amount: 'some', look: COLOURS[0].id }; } };
export const Motion = () => {
  const p = useStore((s) => s.project), timed = saidIn(capsOf(p)).length > 0, there = madeIn(p).length > 0, { langs } = useSpeech();
  const [o, setO] = useState(kept), [lang, setLang] = useState(lastLang), [wrong, setWrong] = useState('');
  const change = (v: Partial<typeof o>) => { const n = { ...o, ...v }; setO(n); try { localStorage.setItem(KEEP, JSON.stringify(n)); } catch { /* private window */ } };
  useEffect(() => { if (!timed) lookUp(); }, [timed]);
  const go = async () => {
    setWrong('');
    try {
      const r = await addMotion({ lang, ...o }); if (!r) return; player.seek(Math.max(0, r.kinds[0].a - 0.4)); set({ sheet: null });
      toast(`Added ${r.made} ${r.made === 1 ? 'graphic' : 'graphics'}${r.captions ? ' and the captions' : ''}. Tap one to change it.`, { action: { label: 'Undo', run: undo } });
    } catch (e) { setWrong((e as Error).message); }
  };
  const can = LANGS.filter((l) => !langs || langs.find((x) => x.lang === l.id)?.model);
  return (
    <div className="mg">
      <p className="mg-say">Titles, pictures and small moving clips appear on the words that matter. Each one is a layer you can change.</p>
      {!timed && <Section title="Language you speak"><Chips items={can.map((l) => ({ id: l.id, name: langOf(l.id).own }))} value={lang} onChange={(v) => { setLang(v); try { localStorage.setItem('epic.captions.lang', v); } catch { /* private window */ } }} /></Section>}
      <Section title="How many"><Chips items={[{ id: 'few', name: 'A few' }, { id: 'some', name: 'Some' }, { id: 'many', name: 'Many' }]} value={o.amount} onChange={(amount) => change({ amount: amount as Amount })} /></Section>
      <Section title="Colors"><div className="mg-looks" role="radiogroup" aria-label="Colors">{COLOURS.map((c) => <button type="button" key={c.id} role="radio" aria-checked={c.id === o.look} className={c.id === o.look ? 'on' : ''} onClick={() => change({ look: c.id })}><i>{[...c.ground, c.accent].map((x) => <i key={x} style={{ background: x }} />)}</i>{c.name}</button>)}</div></Section>
      {wrong && <p className="px-note" role="alert"><Icon n="info" s={18} /><span>{wrong}</span></p>}
      <div className="mg-go"><Btn kind="primary" icon="motion" onClick={() => void go()}>{there ? 'Make them again' : 'Add motion graphics'}</Btn>{there && <Btn icon="trash" onClick={() => { dropMotion(); toast('All motion graphics are out.', { action: { label: 'Undo', run: undo } }); }}>Remove all</Btn>}</div>
    </div>
  );
};
