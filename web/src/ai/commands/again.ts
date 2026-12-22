// "A bit less", "only on this clip", "again": sentences that only make sense after another one.
// The answer is the same order once more, changed. The screen takes the old one back first, so nothing adds up.
import { type Facts, type Op, type Plan, type Step, type Which } from './plan.ts';
import { read, when, which } from './read.ts';
import { FILLER } from './words.ts';

const LESS = new Set(['down', 'soft']), MORE = new Set(['up', 'loud']);
/** The ideas a follow-up may be made of. Anything else is an order of its own. */
const AMOUNT = new Set(['bit', 'lot', 'too', 'down', 'up', 'no', 'half', 'double', 'please', 'it', 'make', 'this', 'at']);
const SCOPE = new Set(['only', 'clip', 'this', 'all', 'at', 'to', 'from', 'after', 'before', 'per', 'first', 'last', 'nextc', 'prevc', 'video', 'it', 'please', 'make', 'add', 'here', 'start_', 'end_', 'middle', 'sec', 'min', 'and', 'half', 'photo', 'second_', 'third_', 'here', 'from_post', 'to_post', 'other', 'copy']);
const r2 = (n: number) => Math.round(n * 100) / 100, cap = (n: number, a: number, b: number) => r2(Math.min(b, Math.max(a, n)));

/** The same order, `k` times as strong. Null when it has no strength. */
export const scaled = (op: Op, k: number): Op | null => {
  const x = (t: number) => r2(1 + (t - 1) * k), inv = (t: number) => (t >= 1 ? x(t) : r2(1 / (1 + (1 / t - 1) * k)));
  const all = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, cap((v as number) * k, -1, 1)]));
  switch (op.do) {
    case 'adjust': return { ...op, ...(op.by ? { by: all(op.by) } : {}), ...(op.to ? { to: all(op.to) } : {}) };
    case 'volume': return op.times !== undefined ? { ...op, times: inv(op.times) } : { ...op, to: cap(op.to! * k, 0, 8) };
    case 'speed': return op.curve ? null : op.times !== undefined ? { ...op, times: inv(op.times) } : { ...op, to: inv(op.to!) };
    case 'size': return op.times !== undefined ? { ...op, times: inv(op.times) } : { ...op, to: r2(op.to! * k) };
    case 'opacity': return op.times !== undefined ? { ...op, times: inv(op.times) } : { ...op, to: cap(1 - (1 - op.to!) * k, 0, 1) };
    case 'textEdit': case 'captionStyle': return op.big ? { ...op, big: inv(op.big) } : null;
    case 'text': case 'sticker': return { ...op, big: r2((op.big ?? 1) * (k > 1 ? 1.25 : 0.8)) };
    case 'zoom': return { ...op, amount: cap((op.amount ?? 0.2) * k, 0.03, 1.5) };
    case 'rotate': return op.by !== undefined ? { ...op, by: r2(op.by * k) } : null;
    case 'filter': return { ...op, amount: cap((op.amount ?? (k < 1 ? 1 : 0.7)) * k, 0.05, 1) };
    case 'mood': return { ...op, amount: cap((op.amount ?? 1) * k, 0.1, 1.6) };
    case 'effect': return { ...op, amount: cap((op.amount ?? 0.6) * k, 0.05, 1) };
    case 'motionBlur': return { ...op, amount: cap(op.amount * k, 0.05, 1) };
    case 'fade': return { ...op, ...(op.in ? { in: r2(op.in * k) } : {}), ...(op.out ? { out: r2(op.out * k) } : {}) };
    case 'transition': return { ...op, dur: cap((op.dur ?? 0.6) * k, 0.1, 3) };
    case 'freeze': return { ...op, dur: r2((op.dur ?? 2) * k) };
    case 'crop': return { ...op, ...Object.fromEntries((['l', 'r', 't', 'b'] as const).filter((s) => op[s]).map((s) => [s, cap(op[s]! * k, 0.01, 0.8)])) };
    case 'trim': return op.by ? { ...op, by: r2(op.by * k) } : null;
    case 'place': return op.dx !== undefined || op.dy !== undefined ? { ...op, ...(op.dx ? { dx: r2(op.dx * k) } : {}), ...(op.dy ? { dy: r2(op.dy * k) } : {}) } : null;
    case 'duck': return { ...op, to: cap((op.to ?? 0.3) / k, 0, 1) };
    // Less of a cut leaves more pauses in.
    case 'cutSilence': return { ...op, longer: r2((op.longer ?? 0.4) / k) };
    case 'reframe': return op.zoom ? { ...op, zoom: inv(op.zoom) } : null;
    default: return null;
  }
};
const aimed = (s: Step, on: Which | null, part: Step['part'] | undefined): Step | null => {
  const op = s.op as Op & { on?: Which; at?: unknown }, out = { ...op } as Op & { on?: Which };
  if (on) { if (!op.on && !['cutWords'].includes(op.do)) return null; out.on = op.on?.kind && !on.kind ? { ...on, ...(on.who === 'all' ? { kind: op.on.kind } : {}) } : on; }
  return { ...s, op: out, ...(part ? { part } : {}) };
};

/** Null when the sentence is not a follow-up, or there is nothing it could follow. */
export const followUp = (sentence: string, last: Step[] | null, facts: Facts): Plan | null => {
  if (!last?.length) return null;
  const { toks } = read(sentence), ts = toks.filter((t) => !t.stop); if (!ts.length || ts.length > 12 || ts.some((t) => t.quote !== undefined || t.emoji || t.ratio || t.p || t.hex)) return null;
  const said = sentence.trim(), low = ` ${ts.map((t) => t.w).join(' ')} `, ideas = new Set(ts.flatMap((t) => [...t.c])), odd = ts.some((t) => t.unknown);
  const known = (set: Set<string>) => !odd && ts.every((t) => FILLER.has(t.w) || t.n !== undefined || t.ord !== undefined || [...t.c].some((c) => set.has(c)) || /^(on|for|in|even|still|not|that|so|the|same|much|enough|now|less|more|also|clip|thing|then|onwards|onward)$/.test(t.w));
  const done = (steps: (Step | null)[]): Plan | null => { const ok = steps.filter((s): s is Step => !!s); return ok.length ? { steps: ok.map((s) => ({ ...s, said, sure: 0.92 })), left: [], instead: true } : null; };
  // Once more, on top of what is there.
  if (/^ (please )?(again|once more|one more time|do that again|same again|repeat that|repeat it|phir se|fir se|matte|innomme|ಮತ್ತೊಮ್ಮೆ|फिर से)( please)? $/.test(low)) return { steps: last.map((s) => ({ ...s, said })), left: [] };
  // Stronger or weaker.
  if (known(AMOUNT) && !/ (bigger|smaller|larger|higher|lower|up|enlarge|shrink|increase|decrease|raise|reduce) /.test(low) && (ideas.has('down') || ideas.has('up') || ideas.has('too') || / not (so|that|too) | not enough | half /.test(low) || (ideas.has('no') && / much | strong | so /.test(low)))) {
    const much = / too (much|strong|heavy|high) | not (so|that|too) (much|strong|heavy)? ?|too much/.test(low), little = / not enough | too (little|weak|less) /.test(low);
    const less = little ? false : much || [...ideas].some((c) => LESS.has(c)) || / half /.test(low) || (ideas.has('no') && / much | strong | so /.test(low)), more = little || (!less && [...ideas].some((c) => MORE.has(c)));
    if (less || more) { const k = / half /.test(low) ? 0.5 : / double |twice/.test(low) ? 2 : ideas.has('bit') ? (less ? 0.7 : 1.35) : ideas.has('lot') && !much && !little ? (less ? 0.35 : 2.4) : less ? 0.55 : 1.7; return done(last.map((s) => { const op = scaled(s.op, k); return op ? { ...s, op } : null; })); }
  }
  // Somewhere else, or only there.
  if (known(SCOPE) && (ideas.has('only') || / (on|for|in|to|from|after|before|until|same|everywhere) | [ಅ-ಹ]|clip | pe $| par $| mein $/.test(low) || ideas.has('all')) && !['remove', 'cut', 'split', 'move', 'keep', 'mute', 'zoom', 'go', 'delete'].some((v) => ideas.has(v))) {
    const w = when(ts), span = w.span, who = which(ts, false), on: Which | null = who.who === 'it' ? null : who, same = / (same|also|copy) /.test(low);
    if (!on && !span) return null;
    const plan = done(last.map((s) => aimed(s, on, span))); if (plan && same) delete plan.instead;
    return plan && (on || span) ? plan : null;
  }
  void facts; return null;
};
