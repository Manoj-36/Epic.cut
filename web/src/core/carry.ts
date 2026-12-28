// What a template keeps of a clip besides its length, move and transition: colour work, mask, place, moving strengths,
// groups and layers. Only what differs from a plain clip is written down, so most templates stay as small as before.
import type { PieceSets } from './pieces.ts';
import { type Auto, DEFAULT_TEXT, ZERO_ADJUST, type Clip, type Grade, type Key, type KfProp, type Project, PROPS, newClip } from './model.ts';
import { isEase } from './ease.ts';
import { type Table, SIZE, bake } from './grade.ts';

/** Fields of a clip that say how it looks and not what it shows. */
const KEEP = ['x', 'y', 'scale', 'rotation', 'opacity', 'flipH', 'flipV', 'blend', 'mask', 'grade', 'adjust', 'auto', 'adjustAmount', 'filter', 'filterAmount', 'animInDur', 'animOutDur', 'effectSpeed', 'effectSize', 'effectWay', 'effectLabel', 'off', 'group', 'motion', 'pieces'] as const;
export type More = Partial<Pick<Clip, (typeof KEEP)[number]>>;
/** A colour table that travels inside a template: 33 steps a side, three bytes a colour, as text. */
export interface Packed { id: string; name: string; rgb: string }

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** What is different about a clip compared with `like`, or with a plain clip. */
export const moreOf = (c: Clip, like: Partial<Clip> = {}, skip: (keyof More)[] = []): More | undefined => {
  const plain = newClip(c.kind, like), o: Record<string, unknown> = {};
  for (const k of KEEP) if (!skip.includes(k) && c[k] !== undefined && !same(c[k], plain[k])) o[k] = structuredClone(c[k]);
  return Object.keys(o).length ? (o as More) : undefined;
};
export const keysOf = (c: Clip): Clip['kf'] => Object.fromEntries(Object.entries(c.kf).filter(([k, v]) => k !== 'volume' && v?.length).map(([k, v]) => [k, structuredClone(v)]));

// ---------- reading a template somebody sent: nothing is taken over that is not what it should be ----------
const num = (v: unknown, a: number, b: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
const word = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,60}$/.test(v);
const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && num(v[0], 0, 1) && num(v[1], 0, 1);
const list = (v: unknown, n: number, lo: number, hi: number) => Array.isArray(v) && v.length === n && v.every((q) => num(q, lo, hi));
const cleanKey = (q: Key, max: number): Key[] => (num(q?.t, 0, 7200) && num(q.v, -max, max) ? [{ t: q.t, v: q.v, e: isEase(q.e) ? q.e : 'ease', ...(list(q.b, 4, -4, 5) && q.b![0] >= 0 && q.b![0] <= 1 && q.b![2] >= 0 && q.b![2] <= 1 ? { b: q.b } : {}), ...(list(q.part, 2, 0, 1) ? { part: q.part, ...(list(q.of, 2, -max, max) ? { of: q.of } : {}) } : {}) }] : []);
export const cleanKeys = (kf: unknown): Clip['kf'] => Object.fromEntries(Object.entries((kf ?? {}) as Record<string, Key[]>).flatMap(([k, v]) => {
  if (k === 'volume' || !Object.hasOwn(PROPS, k) || !Array.isArray(v) || v.length >= 2000) return [];
  const ks = v.flatMap((q) => cleanKey(q, PROPS[k as KfProp].colour ? 0xffffff : 1e4)).sort((a, b) => a.t - b.t);
  return ks.length ? [[k, ks]] : [];
}));
const cleanGrade = (g: Grade | undefined): Grade | undefined => {
  const o: Grade = {};
  if (g?.curves && typeof g.curves === 'object') { const c = Object.entries(g.curves).filter(([k, v]) => 'mrgb'.includes(k) && Array.isArray(v) && v.length > 1 && v.length <= 32 && v.every(pair) && v.every((q, i) => !i || q[0] > v[i - 1][0])); if (c.length) o.curves = Object.fromEntries(c); }
  if (Array.isArray(g?.hsl) && g.hsl.length === 8 && g.hsl.every((r) => Array.isArray(r) && r.length === 3 && r.every((v) => num(v, -1, 1)))) o.hsl = g.hsl;
  if (g?.wheels && typeof g.wheels === 'object') { const w = Object.entries(g.wheels).filter(([k, v]) => ['lo', 'mid', 'hi'].includes(k) && Array.isArray(v) && v.length === 3 && v.every((q) => num(q, -1, 1))); if (w.length) o.wheels = Object.fromEntries(w); }
  if (g?.lut && word(g.lut.id) && num(g.lut.amount, 0, 1)) o.lut = { id: g.lut.id, amount: g.lut.amount };
  return Object.keys(o).length ? o : undefined;
};
const RANGE: Partial<Record<keyof More, [number, number]>> = { x: [-10, 10], y: [-10, 10], scale: [0, 50], rotation: [-36000, 36000], opacity: [0, 1], adjustAmount: [0, 1], filterAmount: [0, 1], animInDur: [0, 60], animOutDur: [0, 60], motion: [0, 1], effectSpeed: [0.05, 10], effectSize: [0.1, 10], effectWay: [0, 9] };
const cleanAuto = (v: unknown): Auto | undefined => {
  const a = v as Auto; if (!a?.by || typeof a.by !== 'object') return undefined;
  return { by: Object.fromEntries(Object.entries(a.by).filter(([k, q]) => k in ZERO_ADJUST && num(q, -1, 1))), ...(num(a.all, 0, 1) ? { all: a.all } : {}), ...(num(a.color, 0, 1) ? { color: a.color } : {}) };
};
const cleanPieces = (v: unknown): PieceSets | undefined => {
  const o: PieceSets = {}; if (!v || typeof v !== 'object') return undefined;
  for (const k of ['in', 'out', 'loop'] as const) {
    const q = (v as PieceSets)[k]; if (!q || typeof q !== 'object') continue;
    o[k] = { ...(['block', 'line', 'word', 'letter'].includes(q.by!) ? { by: q.by } : {}), ...(['forward', 'backward', 'middle', 'ends', 'mixed'].includes(q.order!) ? { order: q.order } : {}), ...(num(q.delay, 0, 1) ? { delay: q.delay } : {}), ...(num(q.strength, 0, 4) ? { strength: q.strength } : {}) };
  }
  return Object.keys(o).length ? o : undefined;
};
export const cleanMore = (m: unknown): More | undefined => {
  if (!m || typeof m !== 'object') return undefined;
  const o: Record<string, unknown> = {}, plain = newClip('video') as unknown as Record<string, unknown>;
  for (const k of KEEP) {
    const v = (m as Record<string, unknown>)[k], r = RANGE[k];
    if (v === undefined) continue;
    if (r) { if (num(v, r[0], r[1])) o[k] = v; }
    else if (k === 'flipH' || k === 'flipV' || k === 'off') { if (v === true) o[k] = true; }
    else if (k === 'effectLabel') { if (typeof v === 'string') o[k] = v.slice(0, 24); }
    else if (k === 'pieces') { const g = cleanPieces(v); if (g) o.pieces = g; }
    else if (k === 'grade') { const g = cleanGrade(v as Grade); if (g) o.grade = g; }
    else if (k === 'auto') { const g = cleanAuto(v); if (g) o.auto = g; }
    else if (k === 'mask' || k === 'adjust') { const d = plain[k] as Record<string, unknown>; if (v && typeof v === 'object') o[k] = { ...d, ...Object.fromEntries(Object.entries(v).filter(([q, z]) => q in d && typeof z === typeof d[q] && (typeof z === 'number' ? num(z, -1000, 1000) : typeof z === 'string' ? word(z) : true))) }; }
    else if (word(v) || (k === 'filter' && v === '')) o[k] = v;
  }
  return Object.keys(o).length ? (o as More) : undefined;
};
export const cleanTables = (v: unknown): Packed[] => (Array.isArray(v) ? v : []).slice(0, 20).filter((x) => x && word(x.id) && typeof x.rgb === 'string' && x.rgb.length === SIZE ** 3 * 4 && /^[A-Za-z0-9+/]+$/.test(x.rgb)).map((x) => ({ id: x.id, name: String(x.name ?? 'Colour table').slice(0, 60), rgb: x.rgb }));

// ---------- colour tables ----------
export const packTable = (id: string, name: string, t: Table): Packed => {
  const px = bake({ lut: { id, amount: 1 } }, t), b = new Uint8Array(SIZE ** 3 * 3); let s = '';
  for (let i = 0, o = 0; i < px.length; i += 4) { b[o++] = px[i]; b[o++] = px[i + 1]; b[o++] = px[i + 2]; }
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return { id, name, rgb: btoa(s) };
};
/** The same table as a .cube file, so it comes back in the way every other table does. */
export const cubeOf = (x: Packed): string => {
  const b = atob(x.rgb), rows = [`LUT_3D_SIZE ${SIZE}`];
  for (let i = 0; i + 2 < b.length; i += 3) rows.push(`${(b.charCodeAt(i) / 255).toFixed(4)} ${(b.charCodeAt(i + 1) / 255).toFixed(4)} ${(b.charCodeAt(i + 2) / 255).toFixed(4)}`);
  return rows.join('\n');
};
/** Every colour table the clips of a project use. */
export const tablesIn = (p: Project): string[] => [...new Set(p.tracks.flatMap((t) => t.clips.flatMap((c) => (c.grade?.lut ? [c.grade.lut.id] : []))))];
/** Points clips at the tables of this project. A table or an own font that is not there is dropped. */
export const useFiles = (p: Project, to: Map<string, string>) => {
  for (const t of p.tracks) for (const c of t.clips) {
    if (c.text?.font.startsWith('own-') && !p.files.some((f) => `own-${f.id}` === c.text!.font)) c.text = { ...c.text, font: DEFAULT_TEXT.font };
    const l = c.grade?.lut; if (!l) continue;
    const id = to.get(l.id) ?? (p.files.some((f) => f.id === l.id) ? l.id : '');
    if (id) c.grade = { ...c.grade, lut: { id, amount: l.amount } };
    else { const { lut: _, ...rest } = c.grade!; if (Object.keys(rest).length) c.grade = rest; else delete c.grade; }
  }
};
