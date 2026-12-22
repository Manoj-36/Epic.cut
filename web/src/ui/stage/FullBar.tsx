// Controls over the full-screen preview.
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { projectDuration } from '../../core/model.ts';
import { Btn } from '../kit.tsx';
import { get, player, usePlaying } from '../store.ts';
import { short, useHead } from './ticker.ts';
import { openFull } from './ui.ts';

export const FullBar = () => {
  const playing = usePlaying(), [idle, setIdle] = useState(false), [loop, setLoop] = useState(player.loop), bar = useRef<HTMLInputElement>(null), now = useRef<HTMLSpanElement>(null), dur = projectDuration(get().project);
  useHead((t) => { const b = bar.current; if (!b) return; const k = dur ? t / dur : 0; if (document.activeElement !== b || player.playing) b.value = String(k); b.style.setProperty('--b', `${k * 100}%`); const s = `${short(t)} / ${short(dur)}`; if (now.current!.textContent !== s) now.current!.textContent = s; }, [dur]);
  useEffect(() => {
    let t = 0; const wake = () => { setIdle(false); clearTimeout(t); t = window.setTimeout(() => setIdle(player.playing), 2400); };
    wake(); addEventListener('pointermove', wake); addEventListener('pointerdown', wake);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); openFull(false); } }; addEventListener('keydown', esc, true);
    return () => { clearTimeout(t); removeEventListener('pointermove', wake); removeEventListener('pointerdown', wake); removeEventListener('keydown', esc, true); };
  }, [playing]);
  return (
    <div className={`fullbar${idle && playing ? ' idle' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <Btn icon={playing ? 'pause' : 'play'} title={playing ? 'Pause' : 'Play'} onClick={() => player.toggle()} />
      <input ref={bar} type="range" min={0} max={1} step={0.0005} defaultValue={0} aria-label="Position" style={{ '--a': '0%' } as CSSProperties} onPointerDown={() => player.pause()} onChange={(e) => player.seek(+e.target.value * dur)} />
      <span ref={now} />
      <Btn icon="loop" title="Loop" on={loop} onClick={() => { player.loop = !loop; setLoop(!loop); }} />
      <Btn icon="close" title="Close full screen" onClick={() => openFull(false)} />
    </div>
  );
};
