// Text that moves in pieces: the whole block, lines, words or letters, one after the other. This file says when each piece
// moves and how; cutting the text up and drawing it is in engine/text.ts. Everything here is a plain function of time, so
// the preview, the tiles and the export always agree.
import { clamp, ease } from './model.ts';

export type By = 'block' | 'line' | 'word' | 'letter';
export type Order = 'forward' | 'backward' | 'middle' | 'ends' | 'mixed';
/** Settings of one move. Left out means: as the move was made. */
export interface PieceSet { by?: By; order?: Order; delay?: number; strength?: number } // delay: 0 all together, 1 strictly one after the other; strength: 1 as made
export interface PieceSets { in?: PieceSet; out?: PieceSet; loop?: PieceSet }
export interface PieceMove { id: string; name: string; by: By; order: Order; delay: number }

const M = (list: string): PieceMove[] => list.split('|').map((x) => { const [id, name, by, order, delay] = x.split(':'); return { id, name, by: by as By, order: order as Order, delay: +delay }; });
/** Ways in, and played backwards ways out. */
export const PIECE_IN = M(['p-hem:From the hem:word:forward:.25|p-ledge:Off the ledge:word:forward:.25|p-reel:Slot reel:letter:forward:.14|p-zip:Zipper:letter:forward:.12|p-lanes:Lanes:line:forward:.3',
  'p-glide:Side glide:letter:forward:.12|p-gather:Gather:letter:middle:.05|p-swarm:Swarm:letter:mixed:.1|p-tide:Tide:letter:forward:.12|p-whirl:Whirl:letter:forward:.12',
  'p-swell:Swell:letter:forward:.12|p-land:Touch down:letter:forward:.12|p-spring:Springs:letter:forward:.1|p-ball:Rubber ball:letter:forward:.12|p-press:Heavy press:word:forward:.45|p-tall:Long legs:letter:middle:.1|p-wide:Wide load:word:forward:.3',
  'p-swivel:Swivel:letter:forward:.14|p-doors:Little doors:letter:forward:.14|p-lids:Lids:line:forward:.3|p-lean:Lean in:word:forward:.25|p-tumble:Tumble:letter:mixed:.1',
  'p-haze:Out of the haze:letter:forward:.1|p-trail:Trails:word:forward:.25|p-sparks:Sparks:letter:mixed:.15|p-dawn:Dawn:letter:middle:.12|p-slit:Slide open:word:forward:.35|p-fill:Fill up:letter:forward:.12|p-line:Lines first:letter:forward:.12',
  'p-flash:Colour flash:letter:forward:.14|p-cursor:Typing hand:letter:forward:1|p-guess:Guessing:letter:forward:.35',
  'p-halves:Two halves:word:forward:.25|p-shred:Shredded:line:forward:.3|p-stack:Stacked echo:block:forward:0|p-blot:Out of the blot:letter:forward:.1|p-meet:Colours meet:word:forward:.2|p-marker:Marker block:word:forward:.35|p-rule:Up from a line:line:forward:.3|p-ring:Off the ring:letter:forward:.03|p-flap:Departure board:letter:forward:.12',
  'p-pluck:Bowstring:letter:forward:0|p-fan:Hand of cards:letter:forward:0|p-cutout:Stop motion:letter:mixed:.12|p-signal:Broken signal:line:forward:.2|p-lens:Passing lens:letter:forward:0|p-squeeze:Concertina:letter:forward:0', 'p-details:Details first:letter:mixed:.5'].join('|'));
/** What a text does while it stands. The delay is how far each piece lags behind the one before it. */
export const PIECE_LOOP = M('p-ripple:Ripple:letter:forward:.12|p-rock:Rocking:letter:forward:.15|p-dance:Dance:word:forward:.5|p-shine:Passing light:letter:forward:.08|p-colours:Colour tide:letter:forward:.12|p-lights:Little lights:letter:mixed:.4|p-hang:Hanging signs:word:forward:.3|p-raft:Rafts:word:mixed:.4|p-knock:Knocking:letter:forward:.12|p-tiles:Turning tiles:letter:forward:.1|p-lungs:Deep breath:line:forward:.25|p-taffy:Taffy:letter:forward:.12|p-shiver:Shiver:letter:mixed:.3|p-rope:Skipping rope:letter:forward:0|p-outline:Outline tide:letter:forward:.12|p-echo:Echo rows:block:forward:0|p-under:Behind water:line:forward:.3|p-sundial:Walking shadow:block:forward:0'.split('\n').join(''));
const byId = new Map([...PIECE_IN, ...PIECE_LOOP].map((m) => [m.id, m]));
/** The older letter moves, for their settings: they keep their own timing until someone changes it. */
const OLD: Record<string, By> = { type: 'letter', lrise: 'letter', lpop: 'letter', lfade: 'letter', ldrop: 'letter', lspin: 'letter', words: 'word', wfade: 'word', wrise: 'word', rows: 'line' };
export const OLD_LETTERS = new Set(Object.keys(OLD));
export const isPieceMove = (id: string) => byId.has(id);
/** Whether a way in or out works on the pieces of a text. */
export const inPieces = (id: string) => byId.has(id) || OLD_LETTERS.has(id);
/** How a move is set: its own settings with the clip's on top. */
export const setOf = (id: string, own?: PieceSet): Required<PieceSet> => { const m = byId.get(id); return { by: own?.by ?? m?.by ?? OLD[id] ?? 'letter', order: own?.order ?? m?.order ?? 'forward', delay: own?.delay ?? m?.delay ?? 0.2, strength: own?.strength ?? 1 }; };

/** A number from 0 to 1 that looks random but is always the same for the same piece. */
export const luck = (i: number, salt = 0) => { let t = (Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) | 0; t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d); t = Math.imul(t ^ (t >>> 12), 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
/** The turn of each of `n` pieces, from 0. Pieces with the same turn move together. */
export const turns = (n: number, order: Order): number[] => {
  const i = Array.from({ length: n }, (_, k) => k), mid = (n - 1) / 2;
  if (order === 'backward') return i.map((k) => n - 1 - k);
  if (order === 'middle') return i.map((k) => Math.floor(Math.abs(k - mid)));
  if (order === 'ends') return i.map((k) => Math.floor(mid) - Math.floor(Math.abs(k - mid)));
  if (order === 'mixed') { const o: number[] = []; [...i].sort((a, b) => luck(a, 3) - luck(b, 3) || a - b).forEach((k, r) => { o[k] = r; }); return o; }
  return i;
};
/** Share of the whole move that one piece takes, when `last` is the highest turn. */
export const partOf = (last: number, delay: number) => 1 / (1 + clamp(delay, 0, 1) * last);
/** How far along a piece is, 0 to 1, when the whole move is at `k`. Leaving pieces go in the same order as they came. */
export const along = (k: number, turn: number, last: number, delay: number, out: boolean) => { const w = partOf(last, delay), at = clamp(delay, 0, 1) * w * (out ? last - turn : turn); return clamp((k - at) / w, 0, 1); };

/** Where a piece is, relative to its place. Lengths are in letter heights. */
export interface Look { dx: number; dy: number; sx: number; sy: number; rot: number; skew: number; a: number; haze: number; mask: boolean; fill: number; open: number; tint: number; ghost: number; foot: boolean; reel: number; swap: number; caret: boolean; light: number; cut: number[]; stack: number; apart: boolean; faint: number; fat: number; split: number; bar: [number, number]; rule: number; tile: number; cast: [number, number] }
// haze: soft edges, as a distance; mask: only seen within its line; fill: share filled from below, the rest is outline; open: share seen from the
// start; tint: share of the highlight colour; ghost: copies left behind; foot: turns and grows from its foot; reel: rows of other letters passing;
// swap: which other letter shows instead, -1 for none; caret: a cursor stands behind it; light: share of white;
// cut: how far each level slice stands to the side, from the top; stack: rows of copies above and below, this far apart (`apart`: counted from edge to edge, so that they never touch), `faint` strong; fat: how much
// thicker the letters are; split: how far two coloured copies stand to the sides; bar: from where to where a bar of the highlight colour covers it;
// tile: a small framed crop of the picture underneath stands there instead of the piece, this large;
// rule: share of a line drawn under it; cast: where a long shadow falls
export const still = (): Look => ({ dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, skew: 0, a: 1, haze: 0, mask: false, fill: 1, open: 1, tint: 0, ghost: 0, foot: false, reel: 0, swap: -1, caret: false, light: 0, cut: [], stack: 0, apart: false, faint: 0, fat: 0, split: 0, bar: [0, 0], rule: 0, tile: 0, cast: [0, 0] });

/** Room a move needs beside the block, in letter heights: to the sides, and above and below. */
export const reachOf = (id: string, z: number, wide: number): [number, number] => {
  if (!byId.has(id)) return [0, 0];
  const [x, y] = ({ 'p-pluck': [0.2, 1.6], 'p-details': [0.5, 0.9], 'p-fan': [0.8, 0.6 + wide * 0.22], 'p-cutout': [0.6, 0.8], 'p-signal': [1.6, 0], 'p-lens': [1.4, 0.9], 'p-squeeze': [1.4, 0.3], 'p-lanes': [3, 0], 'p-glide': [1.4, 0], 'p-gather': [wide * 0.25, 0], 'p-swarm': [2.6, 2.6], 'p-trail': [3.5, 0], 'p-whirl': [1.2, 1.6], 'p-ball': [0, 1.7], 'p-tumble': [0.5, 2], 'p-zip': [0, 1], 'p-press': [1.6, 0.8], 'p-land': [0.8, 0.6], 'p-wide': [2.2, 0], 'p-tall': [0, 1.4], 'p-lean': [1.4, 0], 'p-swivel': [0.7, 0.5], 'p-haze': [0.4, 0.4], 'p-tide': [0, 0.7], 'p-halves': [1.6, 0], 'p-shred': [2.2, 0], 'p-stack': [0.3, 4.2], 'p-meet': [1, 0.3], 'p-blot': [0.5, 0.5], 'p-rule': [0.4, 0.5], 'p-ring': [wide * 0.45 + 0.4, Math.min(3, wide * 0.24 + 0.6)], 'p-rope': [0.3, 0.7], 'p-echo': [0.3, 4], 'p-sundial': [1.4, 1.4] } as Record<string, [number, number]>)[id] ?? [0.3, 0.35];
  return [x * Math.max(1, z), y * Math.max(1, z)];
};

const out3 = (k: number) => 1 - Math.pow(1 - k, 3), out5 = (k: number) => 1 - Math.pow(1 - k, 5);
const spring = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(2, -9 * k) * Math.cos(k * 14));
const ball = (x: number): number => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
const beyond = (k: number) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/** `i`: which piece, `side`: how far left or right of the middle of the block it stands, in letter heights, `half`: half the width of the block, `z`: strength. At `k` = 1 every move is at rest. */
export const entering = (id: string, k: number, i: number, side: number, z: number, out: boolean, half = 3): Look => {
  const q = still(); if (k >= 1) return q; if (k <= 0) { q.a = 0; if (id !== 'p-cursor' && id !== 'p-details') return q; if (id === 'p-details') q.a = 1; }
  const m = 1 - out3(k), far = 1 - out5(k), dir = out ? -1 : 1, soft = clamp(k * 2.5, 0, 1), turnTo = i % 2 ? 1 : -1;
  switch (id) {
    case 'p-hem': q.mask = true; q.dy = far * 1.45 * dir; break;
    case 'p-ledge': q.mask = true; q.dy = -far * 1.45 * dir; q.rot = far * 0.12 * z; break;
    case 'p-reel': q.mask = true; q.reel = (1 - out3(k)) * Math.max(1, Math.round(3 * z)); break;
    case 'p-zip': q.dy = m * 1.1 * z * turnTo; q.a = ease(k); break;
    case 'p-lanes': q.dx = far * 3 * z * turnTo; q.a = soft; break;
    case 'p-glide': q.dx = m * 1.4 * z * dir; q.a = ease(k); break;
    case 'p-gather': q.dx = side * m * 0.5 * z; q.a = ease(k); break;
    case 'p-swarm': { const t = luck(i, 1) * Math.PI * 2, r = (1 + luck(i, 2) * 1.6) * z * m; q.dx = Math.cos(t) * r; q.dy = Math.sin(t) * r; q.rot = (luck(i, 4) - 0.5) * 3 * m * z; q.a = soft; break; }
    case 'p-tide': q.dy = Math.sin(k * Math.PI * 1.5 + Math.PI / 2) * (1 - k) * 0.9 * z; q.rot = Math.cos(k * Math.PI * 1.5) * (1 - k) * 0.25 * z; q.a = soft; break;
    case 'p-whirl': { const t = m * 4.2; q.dx = Math.sin(t) * m * 1.8 * z; q.dy = -(1 - Math.cos(t)) * m * 1.1 * z; q.rot = -t * dir; q.sx = q.sy = 0.3 + 0.7 * out3(k); q.a = soft; break; }
    case 'p-swell': q.sx = q.sy = Math.max(0, 1 - 0.75 * z * m); q.a = ease(k); break;
    case 'p-land': q.sx = q.sy = 1 + 1.6 * z * m; q.a = ease(k); break;
    case 'p-spring': { const s = spring(k); q.sx = q.sy = k < 0.112 ? s : Math.max(0, 1 + (s - 1) * z); // passes its size at 0.112 for the first time
      q.a = clamp(k * 6, 0, 1); break; }
    case 'p-ball': q.dy = -(1 - ball(k)) * 1.7 * z; q.a = clamp(k * 5, 0, 1); break;
    case 'p-press': { const p = Math.min(1, k / 0.45), hit = k > 0.45 ? Math.sin(((k - 0.45) / 0.55) * Math.PI * 2) * (1 - k) * 0.35 * z : 0; q.sx = 1 + Math.pow(1 - p, 2) * 1.8 * z + hit; q.sy = 1 + Math.pow(1 - p, 2) * 1.8 * z - hit; q.a = clamp(p * 2, 0, 1); q.foot = true; break; }
    case 'p-tall': q.foot = true; q.sy = 1 + (beyond(k) - 1) * -2.2 * z; q.sy = Math.max(0.05, q.sy); q.sx = 1 - 0.35 * m; q.a = soft; break;
    case 'p-wide': q.sx = 1 + 1.7 * z * m; q.sy = 1 - 0.5 * m; q.a = ease(k); break;
    case 'p-swivel': q.foot = true; q.rot = (1 - beyond(k)) * 1.4 * z * dir; q.a = clamp(k * 4, 0, 1); break;
    case 'p-doors': q.sx = Math.max(0.02, Math.cos((1 - out3(k)) * Math.PI * 0.5)); q.skew = m * 0.4 * z; q.a = clamp(k * 5, 0, 1); break;
    case 'p-lids': q.foot = true; q.sy = Math.max(0.02, beyond(k)); q.a = clamp(k * 5, 0, 1); break;
    case 'p-lean': q.skew = -m * 0.9 * z * dir; q.dx = m * 1.1 * z * dir; q.a = ease(k); break;
    case 'p-tumble': q.dy = -m * 2 * z; q.rot = (luck(i, 5) - 0.5) * 6 * m * z; q.a = soft; break;
    case 'p-haze': q.haze = m * 0.3 * z; q.sx = q.sy = 1 + 0.12 * m * z; q.a = ease(k); break;
    case 'p-trail': q.dx = far * 2 * z * dir; q.ghost = 0.7 * z * dir * far; q.a = soft; break;
    case 'p-sparks': q.a = k > 0.85 ? 1 : luck(i, 10 + Math.floor(k * 9)) < 0.3 + 0.4 * k ? 1 : 0.08; q.light = k > 0.85 ? 0 : 0.5 * z; break;
    case 'p-dawn': q.a = ease(k); q.dy = m * 0.18 * z; q.light = (1 - k) * Math.min(1, z); break;
    case 'p-slit': q.open = ease(k); break;
    case 'p-fill': q.fill = ease(k); q.a = clamp(k * 6, 0, 1); break;
    case 'p-line': q.fill = 0; q.a = clamp(k * 5, 0, 1); q.light = 0; if (k > 0.5) q.fill = -((k - 0.5) * 2); break; // a negative share fades in instead of rising
    case 'p-flash': q.tint = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65; q.sx = q.sy = 1 + 0.25 * z * Math.sin(clamp(k * 1.6, 0, 1) * Math.PI) * (1 - k); q.a = clamp(k * 6, 0, 1); break;
    case 'p-cursor': q.a = k > 0 ? 1 : 0; q.caret = k > 0; break;
    case 'p-guess': q.swap = k > 0.8 ? -1 : Math.floor(k * 9 * Math.max(0.3, z)) * 7 + i * 3 + 1; q.a = k > 0.8 ? 1 : 0.75; break;
    case 'p-halves': { const d = far * 1.5 * z; q.cut = [-d * dir, d * dir]; q.a = soft; break; }
    case 'p-shred': { const d = Math.pow(1 - k, 2.6) * 2.1 * z; q.cut = Array.from({ length: 7 }, (_, j) => (j % 2 ? 1 : -1) * d * (0.35 + 0.65 * luck(j, 21))); q.a = soft; break; }
    case 'p-stack': q.stack = (0.12 + 0.95 * out3(clamp(k * 1.7, 0, 1))) * (1 - ease(clamp((k - 0.5) * 2, 0, 1))) * Math.min(1.3, z); q.faint = clamp(k * 5, 0, 1) * clamp((1 - k) * 5, 0, 1); q.a = clamp(k * 5, 0, 1); break;
    case 'p-blot': q.fat = Math.pow(1 - k, 1.6) * 0.42 * z; q.sx = q.sy = 0.55 + 0.45 * out3(k); q.a = clamp(k * 5, 0, 1); break;
    case 'p-meet': q.split = Math.pow(1 - k, 1.8) * 0.9 * z; q.a = clamp(k * 5, 0, 1); break;
    case 'p-marker': { const a = out3(clamp(k / 0.45, 0, 1)), b = 1 - Math.pow(1 - clamp((k - 0.45) / 0.55, 0, 1), 3); q.bar = [b, a]; q.open = b; break; }
    case 'p-rule': { q.rule = out3(clamp(k / 0.4, 0, 1)) * (1 - ease(clamp((k - 0.8) / 0.2, 0, 1))); q.mask = true; q.dy = (1 - out5(clamp((k - 0.25) / 0.75, 0, 1))) * 1.4; break; }
    // The words are a string that was pulled and let go: still at both ends, widest in the middle.
    case 'p-pluck': { const at = clamp(side / Math.max(0.6, half) / 2 + 0.5, 0, 1); q.dy = -Math.sin(at * Math.PI) * Math.cos(k * 26) * (1 - k) ** 2 * 1.5 * z * dir; q.rot = -Math.cos(at * Math.PI) * Math.cos(k * 26) * (1 - k) ** 2 * 0.35 * z * dir; q.a = clamp(k * 8, 0, 1); break; }
    // Letters lie on each other, open like cards in a hand, and are laid out straight.
    case 'p-fan': { const h = Math.max(0.6, half), s = out5(clamp(k / 0.55, 0, 1)), b = 1 - ease(clamp((k - 0.45) / 0.55, 0, 1)), w = (side / h) * 0.9 * s, R = h / 0.9; q.dx = (Math.sin(w) * R - side) * b; q.dy = (1 - Math.cos(w)) * R * b * Math.min(1, z); q.rot = w * b * z; q.a = clamp(k * 6, 0, 1); break; }
    // A few held poses, as when paper letters are moved by hand between two photos.
    case 'p-cutout': { const n = Math.floor(k * 7), f = (1 - n / 6) * z; q.dx = (luck(i, n + 11) - 0.5) * 0.7 * f; q.dy = (luck(i, n + 23) - 0.5) * 0.9 * f; q.rot = (luck(i, n + 37) - 0.5) * 1.3 * f; q.sx = q.sy = 1 + (luck(i, n + 41) - 0.5) * 0.4 * f; break; }
    case 'p-signal': { const n = Math.floor(k * 13), f = (1 - k) * z; q.cut = Array.from({ length: 9 }, (_, j) => (luck(i * 31 + j, n) > 0.45 ? (luck(i * 17 + j, n + 5) - 0.5) * 3 * f * f : 0)); q.split = luck(n, 3) > 0.35 ? 0.16 * f : 0; q.a = luck(n, 9) < 0.4 * (1 - k) ? 0.15 : 1; break; }
    // A magnifying glass runs along the words and leaves them behind.
    case 'p-lens': { const h = Math.max(0.6, half), at = side / h / 2 + 0.5, head = (dir > 0 ? k : 1 - k) * 1.9 - 0.45, d = at - head, g = Math.exp(-((d / 0.15) ** 2)); q.sx = q.sy = 1 + 1.1 * g * z; q.dx = d * g * h * 0.9; q.a = clamp((dir > 0 ? -d : d) * 12 + 1.4, 0, 1); break; }
    case 'p-squeeze': { const e = spring(k); q.dx = -side * (1 - e) * 0.92; q.sx = 0.35 + 0.65 * e; q.skew = turnTo * 0.9 * (1 - e) * z; q.a = clamp(k * 5, 0, 1); break; }
    // Framed details of the picture stand in a sloping row, and one after the other turns into its letter, which then goes down to the line.
    case 'p-details': { const h = Math.max(0.6, half), slope = clamp(side / h, -1, 1) * 0.42 * z * dir, pop = 0.62; q.dy = -slope * (1 - ease(clamp((k - pop - 0.12) / (1 - pop - 0.12), 0, 1))); if (k < pop) q.tile = 0.95 + 0.15 * (side / h) * dir; break; }
    case 'p-ring': { const r = Math.max(0.8, half * 0.36), w = (side / Math.max(0.6, half)) * 2.7 + m * 2.2 * dir, e = ease(k); q.dx = (Math.sin(w) * r - side) * (1 - e); q.dy = -Math.cos(w) * r * (1 - e) * Math.min(1, z); q.rot = w * (1 - e); q.a = soft; break; }
    case 'p-flap': { const n = 4, u = k * n, f = Math.floor(u), v = u - f; q.sy = Math.max(0.04, Math.abs(Math.cos(v * Math.PI))); const next = f + (v > 0.5 ? 1 : 0); q.swap = next >= n ? -1 : next * 5 + i * 3 + 1; q.light = v > 0.5 ? 0 : 0.35 * v * z; break; }
    default: {
      // The older letter moves with new settings.
      if (id === 'type') break;
      if (id === 'wrise' || id === 'rows') { q.dy = m * 0.5 * z; q.a = k; } else if (id === 'lrise') { q.dy = m * 0.7 * z; q.a = k; } else if (id === 'ldrop') { q.dy = -m * 0.9 * z; q.a = k; }
      else if (id === 'lpop' || id === 'words') q.sx = q.sy = Math.max(0, 1 + (beyond(k) - 1) * Math.max(1, z)); else if (id === 'lspin') { q.rot = -m * Math.PI * z; q.sx = q.sy = 1 - m; q.a = k; } else q.a = ease(k);
    }
  }
  return q;
};
/** `lag`: how many turns this piece comes after the first, times the delay. */
export const standing = (id: string, t: number, lag: number, i: number, z: number, side = 0, half = 3): Look => {
  const q = still(), p = t * 3.4 - lag * 5, wave = Math.sin(p);
  switch (id) {
    case 'p-ripple': { const s = 1 + Math.pow(Math.max(0, wave), 3) * 0.26 * z; q.sx = q.sy = s; q.dy = -(s - 1) * 0.4; break; }
    case 'p-rock': q.rot = wave * 0.16 * z; q.foot = true; break;
    case 'p-dance': { const b = Math.abs(Math.sin(t * 4.4 - lag * Math.PI)); q.dy = -b * 0.28 * z; q.sx = 1 + Math.max(0, 0.25 - b) * 0.45 * z; q.sy = 2 - q.sx; q.foot = true; break; }
    case 'p-shine': { const d = ((t * 0.55 - lag * 0.55) % 1.3 + 1.3) % 1.3; q.light = Math.exp(-Math.pow((d - 0.3) * 9, 2)) * Math.min(1, 0.85 * z); q.a = 1 - 0.42 * Math.min(1, z) * (1 - q.light); break; } // the rest is a little dimmer, or it would not show on white
    case 'p-colours': q.tint = (0.5 + 0.5 * wave) * Math.min(1, z); break;
    case 'p-lights': { const n = Math.sin(t * (2.2 + luck(i, 6) * 2.4) + luck(i, 7) * 6.3 - lag * 0.2); q.a = 1 - Math.pow(Math.max(0, n), 4) * Math.min(1, 0.8 * z); break; }
    case 'p-hang': { const r = Math.sin(t * 2.7 - lag * 2.4) * 0.13 * z; q.rot = r; q.dx = Math.sin(r) * -0.7; q.dy = (1 - Math.cos(r)) * -0.7; break; }
    case 'p-raft': { const a = luck(i, 8) * 6.3, s = 0.7 + luck(i, 9) * 0.6; q.dy = Math.sin(t * 1.9 * s + a) * 0.13 * z; q.dx = Math.sin(t * 1.1 * s + a * 2) * 0.09 * z; q.rot = Math.sin(t * 1.4 * s + a) * 0.05 * z; break; }
    case 'p-knock': { const d = (((t * 1.1 - lag * 0.8) % 1.6) + 1.6) % 1.6, h = d < 0.3 ? Math.sin((d / 0.3) * Math.PI) : 0; q.dy = -h * 0.26 * z; q.rot = h * 0.1 * z; break; }
    case 'p-tiles': { const d = (((t * 0.8 - lag * 0.5) % 2.2) + 2.2) % 2.2; q.sx = d < 0.55 ? Math.cos((d / 0.55) * Math.PI * 2) : 1; if (Math.abs(q.sx) < 0.03) q.sx = 0.03; q.sx = Math.abs(q.sx); break; }
    case 'p-lungs': { const s = Math.sin(t * 1.9 - lag * 2); q.sx = q.sy = 1 + 0.05 * s * z; q.a = 1 - Math.max(0, -s) * Math.min(0.6, 0.3 * z); break; }
    case 'p-taffy': q.foot = true; q.sy = 1 + wave * 0.2 * z; q.sx = 1 - wave * 0.08 * z; break;
    case 'p-rope': { const x = (side / Math.max(0.5, half)) * 1.35, u = Math.sin(t * 3.1); q.dy = Math.cos(x) * u * 0.5 * z - 0.05; q.rot = (-Math.sin(x) * 1.35 * u * 0.5 * z) / Math.max(1, half); break; }
    case 'p-outline': { const d = (((t * 0.45 - lag * 0.5) % 1.6) + 1.6) % 1.6; q.fill = d < 0.7 ? -clamp(Math.abs(d - 0.35) / 0.35 * 2 - 0.9, 0, 1) || 0 : 1; if (q.fill === -1) q.fill = 1; break; }
    case 'p-echo': q.stack = 0.08 + (0.16 + 0.16 * Math.sin(t * 1.9 - 1)) * Math.min(1.4, z); q.apart = true; q.faint = 0.85; break;
    case 'p-under': q.cut = Array.from({ length: 26 }, (_, j) => Math.sin(j * 0.33 - t * 3.6 + lag * 5) * 0.075 * z * (0.5 + j / 29)); break;
    case 'p-sundial': { const a = t * 0.85 - 0.6; q.cast = [Math.cos(a) * 0.62 * z, Math.sin(a) * 0.5 * z]; break; }
    case 'p-shiver': { const n = Math.floor(t * 14) + i * 31; q.dx = (luck(n, 11) - 0.5) * 0.07 * z; q.dy = (luck(n, 12) - 0.5) * 0.07 * z; q.rot = (luck(n, 13) - 0.5) * 0.12 * z; break; }
  }
  return q;
};
