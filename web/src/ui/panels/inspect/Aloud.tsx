// Text to speech: under Audio for a text of its own, and on a text or caption for the words that stand there.
import { useEffect, useState } from 'react';
import type { Clip } from '../../../core/model.ts';
import { Icon } from '../../icons.tsx';
import { Btn, Slider, Toggle } from '../../kit.tsx';
import { MOST, SPEAKERS, captionsLike, keepWay, keptWay, listenAloud, putAloud, putEach, stopAloud, useAloud, warmAloud } from '../../say/aloud.ts';
import { set, toast } from '../../store.ts';
import { Glyph, Hint } from './shared.tsx';

let draft = '';
export const Aloud = ({ c }: { c?: Clip }) => {
  const [text, setText] = useState(c?.text?.text ?? draft), [way, setWay] = useState(keptWay), now = useAloud(), own = !c, all = c ? captionsLike(c) : [], said = (c ? c.text?.text ?? '' : text).trim();
  useEffect(() => () => stopAloud(), []); useEffect(() => { if (said) warmAloud(); }, [!said]); // eslint-disable-line
  const change = (o: Partial<typeof way>) => { const v = { ...way, ...o }; setWay(v); keepWay(v); }, busy = now.step === 'making';
  const add = async (each = false) => { if (each) { const n = await putEach(all, way.voice, way.speed); if (n) toast(`${n} captions are read aloud now.`); return; } if (await putAloud(said, way.voice, way.speed, { at: c?.start, caps: own && way.caps })) { if (own) { draft = ''; setText(''); } set({ sheet: null }); } };
  return (
    <div className="px-aloud">
      {own ? <label className="px-aloudbox"><textarea className="px-say" rows={3} maxLength={MOST} value={text} placeholder="Type or paste what should be said" aria-label="Text to read aloud" onChange={(e) => { setText(e.target.value); draft = e.target.value; }} /><small>{text.length} of {MOST}</small></label> : <p className="px-aloudsaid">{said || 'This text is empty.'}</p>}
      <div className="px-who" role="radiogroup" aria-label="Voice">{SPEAKERS.map((s) => <button type="button" key={s.id} role="radio" aria-checked={way.voice === s.id} className={way.voice === s.id ? 'on' : ''} onClick={() => { stopAloud(); change({ voice: s.id }); }}><Icon n="voice" s={20} /><span><b>{s.name}</b><small>{s.sub}</small></span></button>)}</div>
      <div className="px-line"><Btn disabled={!said} onClick={() => void listenAloud(said, way.voice, way.speed)}>{busy ? <span className="px-spin" /> : now.step === 'playing' ? <Glyph n="stop" s={18} solid /> : <Icon n="play" s={18} />}{busy ? 'One moment' : now.step === 'playing' ? 'Stop' : 'Listen'}</Btn><Btn kind="primary" icon="plus" disabled={!said || busy} onClick={() => void add()}>{own ? 'Add to the timeline' : 'Add voice'}</Btn></div>
      {all.length > 1 && <Btn icon="captions" disabled={busy} onClick={() => void add(true)}>Read all {all.length} captions</Btn>}
      <Slider label="Speed" value={way.speed} min={0.6} max={1.6} step={0.05} reset={1} fmt={(v) => `${v.toFixed(2)}x`} parse={parseFloat} onChange={(speed) => change({ speed })} />
      {own && <Toggle label="Show the words as captions" value={way.caps} onChange={(caps) => change({ caps })} />}
      <Hint>Reads Kannada, Tamil, Telugu, Malayalam, Hindi and English, also mixed. Nothing leaves this device.</Hint>
    </div>
  );
};
export const AloudTab = ({ c }: { c: Clip }) => <Aloud key={c.id} c={c} />;
