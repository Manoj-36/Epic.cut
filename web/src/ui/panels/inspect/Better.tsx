// Makes the picture itself better: Video quality, Stabilize, Retouch and Relight.
import { useState } from 'react';
import { LIGHTS, type Mend } from '../../../core/relight.ts';
import { type Blend, type Clip, assetOf, mainTrack } from '../../../core/model.ts';
import { LEVELS } from '../../../core/steady.ts';
import { Btn, Chips, Section, Slider, Toggle } from '../../kit.tsx';
import { Icon } from '../../icons.tsx';
import { get, toast, useStore } from '../../store.ts';
import { setSteady } from '../../track/steady.ts';
import { learnFace } from '../../track/wear.ts';
import { autoColour } from '../fx/auto.ts';
import { AssetPic } from './AssetPic.tsx';
import { Hint, change, once } from './shared.tsx';

const pic = (c: Clip) => c.kind === 'video' || c.kind === 'image', film = (c: Clip) => c.kind === 'video' && !c.still;
/** Sets one thing; what is at nothing is left out, so that projects stay small. */
const put = (v: Partial<Mend>) => (q: Clip) => { const m = { ...q.mend, ...v }; for (const k of Object.keys(m) as (keyof Mend)[]) if (!m[k]) delete m[k]; if (Object.keys(m).length) q.mend = m; else delete q.mend; };

export const SteadyTab = ({ c }: { c: Clip }) => {
  const now = c.steady?.level ?? 0;
  if (!film(c)) return <Hint>This works with videos.</Hint>;
  return <div className="px-levels" role="radiogroup" aria-label="Stabilize">{LEVELS.map((l) => <button type="button" key={l.id} role="radio" aria-checked={now === l.id} className={now === l.id ? 'on' : ''} onClick={() => void setSteady([...get().sel], { level: l.id })}><Icon n={l.id ? 'steady' : 'ban'} s={22} /><span>{l.name}</span></button>)}</div>;
};
export const QualityTab = ({ c }: { c: Clip }) => {
  const m = c.mend ?? {}, [busy, setBusy] = useState(false);
  const auto = async (on: boolean) => {
    if (!on) { once((q) => { put({ auto: undefined })(q); if (q.auto) { delete q.auto.all; if (q.auto.color === undefined) delete q.auto; } }, pic); return; }
    setBusy(true); try { if (!(await autoColour([...get().sel]))) toast('This picture could not be read yet. Try again in a moment.'); once(put({ auto: 1 }), pic); } finally { setBusy(false); }
  };
  return (
    <>
      <Toggle label="Auto enhance" hint={busy ? 'Looking at the picture' : 'Light, color, sharpness and cleaning in one'} value={!!m.auto} disabled={busy} onChange={(v) => void auto(v)} />
      {!!m.auto && <Slider label="Strength" value={m.auto} min={0.01} max={1} reset={1} onChange={(v) => change((q) => { put({ auto: v })(q); if (q.auto?.all !== undefined) q.auto = { ...q.auto, all: v }; }, 'mauto', pic)} />}
      <Toggle label="Reduce image noise" hint="For videos taken in the dark" value={!!m.noise} onChange={(v) => once(put({ noise: v ? 0.5 : undefined }), pic)} />
      {!!m.noise && <Slider label="Strength" value={m.noise} min={0.01} max={1} reset={0.5} onChange={(v) => change(put({ noise: v }), 'mnoise', pic)} />}
      {film(c) && <>
        <Section title="Stabilize"><SteadyTab c={c} /></Section>
        <Toggle label="Remove flickers" hint="Keeps the light even under lamps and screens" value={!!c.steady?.calm} onChange={(v) => void setSteady([...get().sel], { calm: v ? 1 : undefined })} />
        {!!c.steady?.calm && <Slider label="Strength" value={c.steady.calm} min={0.01} max={1} reset={1} onChange={(v) => void setSteady([...get().sel], { calm: v })} />}
      </>}
    </>
  );
};
const FACE = [['smooth', 'Smooth'], ['glow', 'Brighten'], ['eyes', 'Bright eyes'], ['slim', 'Slim face']] as const;
export const RetouchTab = ({ c }: { c: Clip }) => {
  const m = c.mend ?? {}, knows = !!c.worn?.face, any = FACE.some(([k]) => m[k]), [busy, setBusy] = useState(false);
  const find = async () => { setBusy(true); try { if (await learnFace(c)) once(put({ smooth: 0.5, glow: 0.25 }), film); } finally { setBusy(false); } };
  if (!film(c)) return <Hint>Retouch works on faces in videos.</Hint>;
  if (!knows) return <div className="px-line"><Btn kind="primary" icon="retouch" disabled={busy} onClick={() => void find()}>{busy ? 'Analyzing the video' : 'Retouch the face'}</Btn></div>;
  return (
    <>
      {FACE.map(([k, name]) => <Slider key={k} label={name} value={m[k] ?? 0} min={0} max={1} reset={0} onChange={(v) => change(put({ [k]: v || undefined }), `m${k}`, film)} />)}
      <div className="px-line"><Btn icon="undo" disabled={!any} onClick={() => once(put({ smooth: undefined, glow: undefined, eyes: undefined, slim: undefined }), film)}>Reset</Btn></div>
    </>
  );
};
const GROUPS = ['Facial', 'Ambient', 'Creative'] as const;
export const RelightTab = ({ c }: { c: Clip }) => {
  const m = c.mend ?? {}, now = LIGHTS.find((l) => l.id === m.light), [g, setG] = useState<(typeof GROUPS)[number]>(now?.group ?? 'Facial'), a = useStore((s) => assetOf(s.project, c)), css = (v: [number, number, number], k = 1) => `rgb(${v.map((x) => Math.round(Math.min(1, x * k) * 255)).join(' ')})`;
  // On faces it follows them where the clip knows them; it looks good without, so nothing has to be found first.
  return (
    <>
      <Chips items={GROUPS.map((x) => ({ id: x, name: x }))} value={g} onChange={setG} />
      <div className="px-lights">
        <button type="button" className={now ? '' : 'on'} aria-pressed={!now} onClick={() => once(put({ light: undefined, lit: undefined }), pic)}><span className="px-lamp"><Icon n="ban" s={24} /></span><b>None</b></button>
        {LIGHTS.filter((l) => l.group === g).map((l) => { const [p, q] = l.lamps, at = (v: [number, number]) => `${50 + v[0] * 90}% ${50 + v[1] * 90}%`; return <button type="button" key={l.id} className={now === l ? 'on' : ''} aria-pressed={now === l} onClick={() => once(put({ light: l.id, lit: now === l ? m.lit : l.start }), pic)}><span className="px-lamp">{a && <AssetPic a={a} />}<i style={{ background: css(l.shade), mixBlendMode: 'multiply' }} /><i style={{ background: `radial-gradient(circle at ${at(p.at)}, ${css(p.color)}, transparent ${40 + p.power * 25}%), radial-gradient(circle at ${at(q.at)}, ${css(q.color)}, transparent ${25 + q.power * 40}%)`, mixBlendMode: 'soft-light' }} /><i style={{ background: `radial-gradient(circle at ${at(p.at)}, ${css(p.color)}, transparent ${40 + p.power * 25}%), radial-gradient(circle at ${at(q.at)}, ${css(q.color)}, transparent ${25 + q.power * 40}%)`, mixBlendMode: 'screen', opacity: 0.35 }} /></span><b>{l.name}</b></button>; })}
      </div>
      {now && <Slider label="Strength" value={m.lit ?? now.start} min={0} max={1} reset={now.start} onChange={(v) => change(put({ lit: v || 0.001 }), 'mlit', pic)} />}
    </>
  );
};
const BLENDS: { id: Blend; name: string; css: string }[] = [['normal', 'Normal', 'normal'], ['multiply', 'Multiply', 'multiply'], ['screen', 'Screen', 'screen'], ['overlay', 'Overlay', 'overlay'], ['darken', 'Darken', 'darken'], ['lighten', 'Lighten', 'lighten'], ['dodge', 'Color dodge', 'color-dodge'], ['burn', 'Color burn', 'color-burn'], ['linearburn', 'Linear burn', 'color-burn'], ['add', 'Add', 'plus-lighter'], ['hardlight', 'Hard light', 'hard-light'], ['softlight', 'Soft light', 'soft-light'], ['difference', 'Difference', 'difference'], ['exclusion', 'Exclusion', 'exclusion']].map(([id, name, css]) => ({ id: id as Blend, name, css }));
/** How a layer goes together with what is under it, each way shown with the layer's own picture on the main video. */
export const BlendTab = ({ c }: { c: Clip }) => {
  const own = useStore((s) => assetOf(s.project, c)), under = useStore((s) => { const t = c.start + c.dur / 2, m = mainTrack(s.project).clips.find((x) => t >= x.start && t < x.start + x.dur && x.id !== c.id); return m && assetOf(s.project, m); });
  return <div className="px-lights px-blends">{BLENDS.map((b) => <button type="button" key={b.id} className={c.blend === b.id ? 'on' : ''} aria-pressed={c.blend === b.id} onClick={() => once((q) => { q.blend = b.id; }, (q) => q.kind !== 'audio' && q.kind !== 'fx')}><span className="px-lamp">{under ? <AssetPic a={under} /> : <i className="px-under" />}<em style={{ mixBlendMode: b.css as 'multiply' }}>{own ? <AssetPic a={own} /> : <i className="px-over-it" />}</em></span><b>{b.name}</b></button>)}</div>;
};
