// What Epic Cut took from the person's corrections, to look through, take out or forget.
import { useEffect } from 'react';
import { TRANSITIONS } from '../../../core/catalog.ts';
import type { Lesson } from '../../../core/learned.ts';
import { Btn, Section, Toggle } from '../../kit.tsx';
import { get, toast } from '../../store.ts';
import { dropLesson, forgetAll, learnFrom, setLearning, useLearning, useLessons } from './lessons.ts';

const cut = (id: string) => (id ? TRANSITIONS.find((t) => t.id === id)?.name ?? id : 'Plain cut');
const said = (l: Lesson) => (l.kind === 'cut' ? [cut(l.from), cut(l.to)] : [l.from, l.to]);
const why = (l: Lesson) => (l.on ? (l.kind === 'word' && l.n < 2 ? 'Used where the reading is unsure' : 'Used') : l.kind === 'word' ? 'Not used: it was also right as read' : 'Not used until you correct it in 3 videos');
export const Learned = () => {
  const all = useLessons(), on = useLearning();
  useEffect(() => { learnFrom(get().project, false); }, []);
  return (
    <Section title="Learned from your corrections">
      <Toggle label="Learn from my corrections" value={on} onChange={setLearning} />
      <p className="fx-small">When you correct a word, a font or a transition in a template made from a video, Epic Cut remembers it for your next video. It stays on this device.</p>
      {all.length > 0 && <ul className="fx-learned">{all.map((l) => { const [a, b] = said(l); return <li key={`${l.kind}${l.from}${l.to}`}><span><b>{a}</b> is <b>{b}</b><small>{why(l)}</small></span><Btn icon="trash" title={`Forget that ${a} is ${b}`} onClick={() => dropLesson(l)} /></li>; })}</ul>}
      {all.length > 0 && <Btn onClick={() => { const back = forgetAll(); toast('All corrections forgotten.', { action: { label: 'Undo', run: back } }); }}>Forget all</Btn>}
    </Section>
  );
};
