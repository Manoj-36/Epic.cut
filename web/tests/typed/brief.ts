import type { Op, Plan, Which } from '../../src/ai/commands/plan.ts';

const on = (w: Which) => (w.who === 'it' && !w.kind ? '' : `@${w.who}${w.n ? w.n.join(',') : ''}${w.kind ? `:${w.kind}` : ''}${w.but ? `-${w.but}` : ''}`);
const val = (v: unknown): string => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : typeof v === 'object' && v ? (Array.isArray(v) ? `[${v.map(val).join(',')}]` : `{${Object.entries(v).map(([k, x]) => `${k}:${val(x)}`).join(' ')}}`) : String(v));
export const op = (o: Op): string => { const { do: d, on: w, near: _n, why, name: _m, ...rest } = o as Op & { on?: Which; near?: unknown; why?: string; name?: string }; return [d + (w ? on(w) : ''), ...Object.entries(rest).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${val(v)}`), ...(why ? [why.slice(10, 40)] : []), ...(d === 'name' ? [_m] : [])].join(' '); };
/** A plan in one short line. A question mark in front: it is asked before anything is done. */
export const brief = (p: Plan): string => (p.ask ? `? ${p.ask.choices.map((c) => c.say).join(' / ') || p.ask.question}` : [...p.steps.map((s) => (s.sure < 0.6 ? '~' : '') + op(s.op) + (s.part ? ` part=${val(s.part)}` : '')), ...(p.left.length ? [`left: ${p.left.join(', ')}`] : [])].join(' + '));
