// "Type an edit": one field, suggestions that fit the chosen clip, and a plain answer of what was done.
// On a phone it is a sheet over the timeline, so the picture stays in view. On a computer it is a card over the
// timeline that stays open and lets clicks through beside it, so clips can be chosen between two sentences.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { suggest } from '../../ai/commands/examples.ts';
import { factsOf, say } from '../../ai/commands/pick.ts';
import { Icon } from '../icons.tsx';
import { Btn } from '../kit.tsx';
import { usePhone } from '../phone.ts';
import { player, set, useStore } from '../store.ts';
import { type Offer, canUndo, decide, draftWas, flip, run, stop, takeBack, typed, useTyped } from './run.ts';
import './type.css';

const close = () => { if (typed().busy || typed().check) stop(); set({ sheet: null }); };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The list of what a cut would take out. Each line can be heard and left out. */
const Checking = () => {
  const c = useTyped().check!, n = c.rows.filter((r) => r.on).length, sum = c.rows.reduce((q, r) => q + (r.on ? r.b - r.a : 0), 0), first = useRef<HTMLDivElement>(null);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="ty-check" ref={first} tabIndex={-1} role="group" aria-label={c.title}>
      <p className="ty-text">{c.title}. Untick what should stay.</p>
      <ul>{c.rows.slice(0, 200).map((r, i) => <li key={`${r.id}${r.a}`}>
        <label><input type="checkbox" checked={r.on} onChange={() => flip(i)} aria-label={`Cut ${r.label ?? ''} at ${say(r.a)}`} /><b>{r.label ? `“${r.label}”` : `${say(r.a)} to ${say(r.b)}`}</b><small>{r.label ? `at ${say(r.a)}` : say(r.b - r.a)}</small></label>
        <Btn icon="play" title={`Go to ${say(r.a)}`} onClick={() => { player.pause(); player.seek(Math.max(0, r.a + 0.01)); }} /></li>)}</ul>
      {c.rows.length > 200 && <p className="ty-hint">And {c.rows.length - 200} more.</p>}
      <div className="ty-go"><Btn onClick={() => decide(false)}>Cancel</Btn><Btn kind="primary" disabled={!n} onClick={() => decide(true)}>{`${c.verb} ${n}, ${say(sum)}`}</Btn></div>
    </div>
  );
};

const Field = ({ phone }: { phone: boolean }) => {
  const { busy, check, answer, recent } = useTyped(), [draft, setText] = useState(typed().draft), box = useRef<HTMLInputElement>(null), [at, setAt] = useState(-1);
  const key = useStore((s) => `${s.project.id}|${s.project.modified}|${s.sel.join()}`), facts = useStore((s) => s.project), sel = useStore((s) => s.sel); void key;
  const f = factsOf(facts, sel), list = busy || check ? [] : suggest(draft, f, phone ? 6 : 7, recent), old = !draft && !answer ? recent.slice(0, 3) : [];
  useLayoutEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  // Letters stay in this field and do not go through the store: fast typing on a slow phone must not redraw anything else.
  const setDraft = (v: string) => { setText(v); setAt(-1); draftWas(v); };
  const go = (x: string, o?: Offer) => { if (phone) box.current?.blur(); setDraft(''); void run(x, o?.go).then(() => { if (!phone) box.current?.focus({ preventScroll: true }); }); };
  const take = (o: Offer) => (o.go ? go(o.say, o) : go(o.say));
  const fill = answer?.fill; useEffect(() => { if (fill) { setDraft(fill); box.current?.focus({ preventScroll: true }); requestAnimationFrame(() => box.current?.setSelectionRange(fill.length, fill.length)); } }, [answer, fill]);
  const all = [...old, ...list.filter((x) => !old.includes(x))];
  return (
    <>
      <form className="ty-line" onSubmit={(e) => { e.preventDefault(); if (busy || check) return; const x = at >= 0 && all[at] ? all[at] : draft; if (x.trim()) go(x); }}>
        <input ref={box} value={draft} dir="auto" maxLength={400} enterKeyHint="go" autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={!!check} placeholder="Cut the silent parts" aria-label="Type an edit" aria-describedby="ty-answer"
          role="combobox" aria-expanded={all.length > 0} aria-controls="ty-list" aria-activedescendant={at >= 0 ? `ty-${at}` : undefined} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!all.length) return; e.preventDefault(); const d = e.key === 'ArrowDown' ? 1 : -1; setAt((i) => ((i + d + all.length + 1) % (all.length + 1) + (all.length + 1)) % (all.length + 1) === all.length ? -1 : (i + d + all.length + 1) % (all.length + 1)); } else if (e.key === 'Escape') { e.preventDefault(); if (draft) setDraft(''); else close(); } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); close(); } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !draft && canUndo()) { e.preventDefault(); takeBack(); } }} />
        {draft && !check && <Btn icon="close" title="Clear" onClick={() => { setDraft(''); box.current?.focus({ preventScroll: true }); }} />}
        <button type="submit" className="btn primary square" aria-label="Do it" title="Do it (Enter)" disabled={!draft.trim() || !!busy || !!check}><Icon n="next" s={20} /></button>
      </form>
      <div id="ty-answer" role="status" aria-live="polite">
        {busy && <div className="ty-busy"><div><span>{busy.name}</span>{busy.at !== null && <b>{Math.round(busy.at * 100)}%</b>}</div><i><i className={busy.at === null ? 'any' : ''} style={{ transform: busy.at === null ? undefined : `scaleX(${Math.max(0.02, busy.at)})` }} /></i><Btn onClick={stop}>Stop</Btn></div>}
        {!busy && !check && answer && (
          <div className={`ty-answer ${answer.tone}`}>
            {answer.said && <p className="ty-said" dir="auto">{answer.said}</p>}
            <div className="ty-row"><p className="ty-text" dir="auto">{answer.text}</p>{answer.undo && canUndo() && <Btn icon="undo" onClick={takeBack}>Undo</Btn>}</div>
            {answer.offers.length > 0 && <div className="ty-offers">{answer.offers.map((o) => <button type="button" key={o.label + o.say} onClick={() => take(o)}>{o.label}</button>)}</div>}
          </div>
        )}
      </div>
      {check && <Checking />}
      {!busy && !check && all.length > 0 && !(answer && !draft && answer.offers.length > 0) && (
        <ul className="ty-list" id="ty-list" role="listbox" aria-label={draft ? 'Suggestions' : 'You can type'}>
          {all.map((x, i) => <li key={x} role="presentation"><button type="button" id={`ty-${i}`} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onPointerDown={(e) => { if (e.pointerType === 'mouse') e.preventDefault(); }} onClick={() => (/"[^"]+"/.test(x) && !old.includes(x) ? (setDraft(x), box.current?.focus({ preventScroll: true }), requestAnimationFrame(() => box.current?.setSelectionRange(x.indexOf('"') + 1, x.lastIndexOf('"')))) : go(x))}><Icon n={old.includes(x) ? 'undo' : 'wand'} s={16} /><span dir="auto">{cap(x)}</span></button></li>)}
        </ul>
      )}
    </>
  );
};

export const TypeEdit = () => {
  const phone = usePhone();
  if (phone) return <div className="sheet ed-sheet ty-sheet" role="dialog" aria-label="Type an edit"><header><h2>Type an edit</h2><Btn icon="check" title="Done" onClick={close} /></header><div className="sheet-body"><Field phone /></div></div>;
  return <div className="ty-card" role="dialog" aria-label="Type an edit"><header><h2>Type an edit</h2><kbd>{/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd><span className="grow" /><Btn icon="close" title="Close (Esc)" onClick={close} /></header><div className="ty-body scroll"><Field phone={false} /></div></div>;
};
