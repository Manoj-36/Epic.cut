// Draws a found moment as ordinary layers: texts, stickers and pictures that can be moved, changed and deleted like any other. Pure
// functions. Pictures are asked for by a name ("thing:camera", "ground:rays:#ff5a3c"); ui/motion/run.ts makes them and puts the files in.
import { type Clip, type Key, type TextStyle, DEFAULT_TEXT, newClip } from '../model.ts';
import type { Find } from './read.ts';
import { tongueOf } from './words.ts';

/** On the canvas, in project pixels: middle and size. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Colours { id: string; name: string; ground: string[]; accent: string; ink: string; light: string }
/** Our own sets: two strong grounds, one bright accent, a dark and a light tone for words. */
export const COLOURS: Colours[] = [
  { id: 'poster', name: 'Poster', ground: ['#e8482f', '#1b3a5c'], accent: '#ffc93c', ink: '#161616', light: '#fff7ea' },
  { id: 'night', name: 'Night', ground: ['#15161c', '#2a2f6b'], accent: '#7cf5c0', ink: '#101114', light: '#ffffff' },
  { id: 'garden', name: 'Garden', ground: ['#0e6b52', '#d9772b'], accent: '#ffe27a', ink: '#12211b', light: '#fffbea' },
  { id: 'candy', name: 'Candy', ground: ['#6a3df0', '#ef3f7f'], accent: '#fff04a', ink: '#1a1033', light: '#ffffff' },
];
/** Slots from back to front. Each becomes a track of its own, under the overlays, effects and captions a person has. */
export type Slot = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const TEXT_SLOTS = new Set<Slot>([2, 7, 8, 9]);
export interface Layer { slot: Slot; clip: Clip }
export interface Stage {
  W: number; H: number; look: Colours;
  head: (a: number, b: number) => Box | null; // where the speaker's head is in that time, all of it
  person: (a: number, b: number) => Clip | null; // the video of that time once more with only the person in it, null when there is none or the device is too weak
  size: (t: TextStyle) => { w: number; h: number }; // how large a text comes out
  captions: boolean; // words already stand at the bottom
  turn: number; // counts the scenes, for a change of side, ground and tilt
}

const FACE: Record<string, [string, number, number]> = { en: ['Archivo Black', 400, 1], hi: ['Poppins', 800, 1.3], kn: ['Baloo Tamma 2', 800, 1.2], ta: ['Noto Sans Tamil', 800, 1.25], te: ['Noto Sans Telugu', 800, 1.35], ml: ['Noto Sans Malayalam', 800, 1.3] };
const LINE: Record<string, [string, number, number]> = { ...FACE, en: ['Poppins', 600, 1.15], hi: ['Poppins', 600, 1.35], kn: ['Baloo Tamma 2', 600, 1.2] };
export const styled = (text: string, size: number, color: string, big = true, o: Partial<TextStyle> = {}): TextStyle => { const [font, weight, lineHeight] = (big ? FACE : LINE)[[...text].map(tongueOf).find((x) => x !== 'en') ?? 'en']; return { ...DEFAULT_TEXT, text, size: Math.round(size), color, font, weight, lineHeight, ...o }; };
/** Two lines of about the same length, when there is more than one word and more than a few letters. */
export const twoLines = (ws: string[]): string => { const s = ws.join(' '); if (ws.length < 2 || s.length < 11) return s; let best = s, d = 1e9; for (let i = 1; i < ws.length; i++) { const a = ws.slice(0, i).join(' '), b = ws.slice(i).join(' '), q = Math.abs(a.length - b.length); if (q < d) { d = q; best = `${a}\n${b}`; } } return best; };
/** The largest size, up to `size`, at which a text stays inside a width and height. */
const fit = (s: Stage, t: TextStyle, w: number, h: number): TextStyle => { let q = t; for (let i = 0; i < 6; i++) { const z = s.size(q), k = Math.min(1, w / z.w, h / z.h); if (k > 0.985) break; q = { ...q, size: Math.max(12, Math.floor(q.size * k)) }; } return q; };
const at = (s: Stage, b: { x: number; y: number }) => ({ x: b.x / s.W - 0.5, y: b.y / s.H - 0.5 });
const unit = (s: Stage) => Math.min(s.W, s.H);
/** The scale at which a picture that is as wide as `aspect` times its height gets this width on the canvas. */
const scaleOf = (s: Stage, w: number, aspect = 1) => w / Math.min(s.W, s.H * aspect);
const over = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)) * Math.max(0, Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2));

/** A free place for something of this size: never on the face, off the captions, inside the edges, near where it would like to be. Null when only the face is left. */
export const freeSpot = (s: Stage, face: Box | null, w: number, h: number, want: { x: number; y: number }, taken: Box[] = []): Box | null => {
  const m = unit(s) * 0.045, top = s.H > s.W ? s.H * 0.075 : m, foot = s.captions ? s.H * 0.735 : s.H * (s.H > s.W ? 0.86 : 0.94); let best: Box | null = null, cost = Infinity;
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 16; j++) {
    const b = { x: m + w / 2 + ((s.W - 2 * m - w) * i) / 12, y: top + h / 2 + ((foot - top - h) * j) / 16, w, h }; if (b.x < w / 2 || foot - top < h) continue;
    if (face && over(b, { ...face, w: face.w * 1.08, h: face.h * 1.06 }) > w * h * 0.004) continue; let c = Math.hypot((b.x - want.x) / s.W, (b.y - want.y) / s.H); for (const q of taken) if (over(b, { ...q, w: q.w * 1.05, h: q.h * 1.05 }) > w * h * 0.02) c += 5;
    if (c < cost) { cost = c; best = b; }
  }
  return cost < 5 ? best : null;
};

/** Small steps like paper moved by hand: the thing jumps a little eight times a second instead of gliding. */
const byHand = (dur: number, base: number, much: number, seed: number): Key[] => Array.from({ length: Math.max(1, Math.floor(dur * 7)) }, (_, i) => { const q = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453; return { t: Math.round((i / 7) * 1000) / 1000, v: Math.round((base + (q - Math.floor(q) - 0.5) * 2 * much) * 100) / 100, e: 'hold' as const }; });
const push = (dur: number, from: number, to: number): Key[] => [{ t: 0, v: from, e: 'easeOut' }, { t: dur, v: to, e: 'easeOut' }];
const pic = (name: string, a: number, dur: number, o: Partial<Clip> = {}): Clip => newClip('image', { assetId: name, start: a, dur, ...o });
const words = (t: TextStyle, a: number, dur: number, o: Partial<Clip> = {}): Clip => newClip('text', { text: t, start: a, dur, ...o });
const mark = (id: string, a: number, dur: number, o: Partial<Clip> = {}): Clip => newClip('sticker', { sticker: id, start: a, dur, ...o });
const stickerScale = (s: Stage, w: number) => w / (unit(s) * 0.3);

const GROUNDS = ['rays', 'dots', 'grid', 'strips'] as const;
const ground = (s: Stage, a: number, dur: number): Clip => pic(`ground:${GROUNDS[s.turn % GROUNDS.length]}:${s.look.ground[s.turn % s.look.ground.length]}`, a, dur, { fit: 'cover' });
/** The words over a full picture: at the top, large, in one or two lines. */
const heading = (s: Stage, ws: string[], a: number, dur: number, o: { top?: number; high?: number; color?: string } = {}): { clip: Clip; box: Box } => {
  const tall = s.H > s.W, t = fit(s, styled(twoLines(ws), unit(s) * 0.135, o.color ?? s.look.light), s.W * (tall ? 0.86 : 0.6), o.high ?? s.H * (tall ? 0.17 : 0.24)), z = s.size(t), box = { x: s.W / 2, y: (o.top ?? s.H * (tall ? 0.1 : 0.07)) + z.h / 2, w: z.w, h: z.h };
  return { clip: words(t, a, dur, { ...at(s, box), animIn: 'p-ledge', animInDur: Math.min(0.5, dur / 3) }), box };
};

/** A picture on coloured paper that fills the screen: ground, a burst, the thing cut out with a white edge, the words above. */
const object = (s: Stage, f: Find, a: number, b: number): Layer[] => {
  const dur = b - a, h = heading(s, f.words.length ? f.words : [f.pics[0].word], a, dur), foot = s.captions ? s.H * 0.76 : s.H * 0.93, top = h.box.y + h.box.h / 2, room = foot - top, w = Math.min(s.W * 0.86, room * 0.98), c = { x: s.W / 2, y: top + room * 0.52 }, side = s.turn % 2 ? 1 : -1, k = scaleOf(s, w * 0.86);
  return [
    { slot: 0, clip: ground(s, a, dur) },
    { slot: 1, clip: pic(`burst:${s.look.accent}`, a, dur, { ...at(s, c), scale: scaleOf(s, w * 1.12), animIn: 'pop', animInDur: 0.32, kf: { rotation: byHand(dur, 0, 5, s.turn) } }) },
    { slot: 3, clip: pic(`thing:${f.pics[0].id}`, a, dur, { ...at(s, c), scale: k, animIn: 'popup', animInDur: 0.34, kf: { rotation: byHand(dur, 3 * side, 1.6, s.turn + 9), scale: push(dur, k * 0.96, k * 1.06) } }) },
    { slot: 7, clip: h.clip },
  ];
};
/** A small moving clip over the whole screen. */
const broll = (s: Stage, f: Find, a: number, b: number): Layer[] => {
  const dur = b - a, h = heading(s, f.words.length ? f.words : [f.pics[0].word], a, dur);
  h.clip.text!.shadow = 0.55; return [{ slot: 0, clip: pic(`place:${f.pics[0].id}`, a, dur, { fit: 'cover', kf: { scale: push(dur, 1.02, 1.14) } }) }, { slot: 7, clip: h.clip }];
};
/** The speaker cut out on coloured paper, with a white edge, and the words above the head. */
const paper = (s: Stage, f: Find, a: number, b: number): Layer[] | null => {
  const head = s.head(a, b), p = s.person(a, b); if (!head || !p) return null; const dur = b - a, free = head.y - head.h / 2, high = s.H * (s.H > s.W ? 0.15 : 0.2), low = Math.max(0, s.H * (s.H > s.W ? 0.1 : 0.05) + high * 0.8 - free) / s.H; if (low > 0.16) return null;
  p.effect = 'stickeredge'; p.effectAmount = 1; p.quickCut = true; p.y += low; const h = heading(s, f.words, a, dur, { high });
  return [
    { slot: 0, clip: ground(s, a, dur) },
    { slot: 1, clip: pic(`burst:${s.look.accent}`, a, dur, { ...at(s, { x: head.x, y: head.y + low * s.H }), scale: scaleOf(s, Math.min(s.W * 1.05, head.w * 3)), animIn: 'pop', animInDur: 0.3, kf: { rotation: byHand(dur, 0, 5, s.turn) } }) },
    { slot: 3, clip: p }, { slot: 7, clip: h.clip },
  ];
};
/** Big words that come up behind the head. The head may cover the feet of the letters. In front, and off the face, when there is no room or no cut-out. */
const title = (s: Stage, ws: string[], a: number, b: number, o: { reel?: boolean; low?: string[] } = {}): Layer[] | null => {
  const head = s.head(a, b), dur = b - a, tall = s.H > s.W, top = s.H * (tall ? 0.085 : 0.05), free = head ? head.y - head.h / 2 - top : 0, text = o.reel ? ws[0] : twoLines(ws);
  const base = styled(text, unit(s) * (o.reel ? 0.3 : 0.19), o.reel ? s.look.accent : s.look.light, true, { shadow: 0.35 }), anim = o.reel ? { animIn: 'p-reel', animInDur: Math.min(1, dur * 0.45) } : { animIn: 'p-ledge', animInDur: Math.min(0.5, dur / 3) };
  const label = (box: Box): Layer[] => { if (!o.low?.length) return []; const t = fit(s, styled(o.low.join(' '), unit(s) * 0.07, s.look.ink, false, { bgOn: true, bg: s.look.accent, bgRadius: 0.2 }), s.W * 0.7, s.H * 0.08), z = s.size(t), want = { x: box.x, y: box.y + box.h / 2 + z.h * 0.75 }, q = freeSpot(s, head, z.w, z.h, want, [{ ...box, h: box.h * 0.8 }]); return q ? [{ slot: 8, clip: words(t, a + 0.25, dur - 0.25, { ...at(s, q), animIn: 'wipe', animInDur: 0.25 }) }] : []; };
  if (head && free > s.H * 0.07) {
    const t = fit(s, base, s.W * 0.92, (free / 0.72) * 0.98), z = s.size(t), p = t.size > unit(s) * 0.09 ? s.person(a, b) : null;
    if (p) { const box = { x: s.W / 2, y: Math.max(top + z.h / 2, head.y - head.h / 2 - z.h * 0.22), w: z.w, h: z.h }; return [{ slot: 2, clip: words(t, a, dur, { ...at(s, box), ...anim }) }, { slot: 3, clip: p }, ...label(box)]; }
  }
  const t = fit(s, { ...base, size: Math.round(base.size * 0.8) }, s.W * (tall ? 0.88 : 0.42), s.H * (tall ? 0.16 : 0.3)); let z = s.size(t), q = freeSpot(s, head, z.w, z.h, { x: s.W * (tall ? 0.5 : head && head.x < s.W / 2 ? 0.76 : 0.24), y: s.H * (tall ? 0.68 : 0.45) }), u = t;
  if (!q) { u = fit(s, base, s.W * 0.86, s.H * 0.09); z = s.size(u); q = freeSpot(s, head, z.w, z.h, { x: s.W / 2, y: s.H * 0.68 }); } if (!q) return null;
  return [{ slot: 7, clip: words(u, a, dur, { ...at(s, q), ...anim }) }, ...label(q)];
};
/** Pictures round the head, each at the word that names it. */
const around = (s: Stage, f: Find, a: number, b: number): Layer[] | null => {
  const head = s.head(a, b), tall = s.H > s.W, w = tall ? s.W * (f.pics.length > 2 ? 0.27 : 0.32) : s.H * 0.36, out: Layer[] = [], taken: Box[] = [], left = head ? head.x - head.w * 1.05 : s.W * 0.2, right = head ? head.x + head.w * 1.05 : s.W * 0.8, y = head ? head.y : s.H * 0.4, first = s.turn % 2;
  const wants = [{ x: first ? left : right, y: y - w * 0.35 }, { x: first ? right : left, y: y - w * 0.1 }, { x: first ? left : right, y: y + w * 1.05 }, { x: first ? right : left, y: y + w * 1.2 }];
  f.pics.slice(0, 4).forEach((p, i) => { const q = freeSpot(s, head, w * 0.94, w * 0.94, wants[i], taken); if (!q || p.at > b - 0.4) return; taken.push(q); const t = Math.max(a, p.at), dur = b - t, tilt = (i % 2 ? 1 : -1) * (first ? 5 : -5); out.push({ slot: (3 + out.length) as Slot, clip: pic(`thing:${p.id}`, t, dur, { ...at(s, q), scale: scaleOf(s, w), animIn: 'popup', animInDur: 0.32, animOut: 'pop', animOutDur: 0.2, kf: { rotation: byHand(dur, tilt, 2, s.turn + i * 3) } }) }); });
  return out.length ? out : null;
};
/** A line of words on a plate with something round at its left: the number of a step, a tick, a cross. */
const plate = (s: Stage, ws: string[], a: number, b: number, badge: { text?: string; sticker?: string; color: string }, o: { bg?: string; color?: string } = {}): Layer[] | null => {
  const head = s.head(a, b), dur = b - a, tall = s.H > s.W, wide = s.W * (tall ? 0.9 : 0.46), d = unit(s) * 0.17, t = fit(s, styled(twoLines(ws), unit(s) * 0.088, o.color ?? s.look.ink, true, { bgOn: true, bg: o.bg ?? s.look.light, bgRadius: 0.18, align: 'left' }), wide - d * 0.8, s.H * (tall ? 0.13 : 0.26)), z = s.size(t);
  const W = z.w + d * 0.72, q = freeSpot(s, head, W, Math.max(z.h, d), { x: tall ? s.W / 2 : head && head.x < s.W / 2 ? s.W * 0.76 : s.W * 0.24, y: s.H * (tall ? 0.67 : 0.5) }); if (!q) return null; const x = q.x - W / 2 + d / 2, disc = { x, y: q.y }, line = { x: q.x + (d * 0.72) / 2, y: q.y };
  const out: Layer[] = [{ slot: 7, clip: words(t, a + 0.08, dur - 0.08, { ...at(s, line), animIn: 'left', animInDur: 0.28, animOut: 'fade', animOutDur: 0.15 }) }, { slot: 8, clip: mark(`shape:circle:${badge.color}`, a, dur, { ...at(s, disc), scale: stickerScale(s, d * 1.25), animIn: 'pop', animInDur: 0.28, animOut: 'fade', animOutDur: 0.15 }) }];
  if (badge.text) out.push({ slot: 9, clip: words(styled(badge.text, d * 0.6, s.look.ink), a + 0.05, dur - 0.05, { ...at(s, disc), animIn: 'pop', animInDur: 0.28, animOut: 'fade', animOutDur: 0.15 }) });
  else out.push({ slot: 9, clip: mark(badge.sticker!, a + 0.1, dur - 0.1, { ...at(s, disc), scale: stickerScale(s, d * 0.62), animIn: 'stomp', animInDur: 0.25, animOut: 'fade', animOutDur: 0.15 }) });
  return out;
};
/** Question marks that pop up round the head one after the other. */
const ask = (s: Stage, f: Find, a: number, b: number): Layer[] | null => {
  const head = s.head(a, b), dur = b - a, out: Layer[] = [], taken: Box[] = [], tall = s.H > s.W, u = unit(s), X = head?.x ?? s.W / 2, Y = head?.y ?? s.H * 0.4, r = head ? head.w : u * 0.3;
  ([[-1, -0.75, 0.34, 0], [1, -0.45, 0.27, 1], [-1, 0.55, 0.22, 1], [1, 0.75, 0.31, 0]] as const).forEach(([sx, sy, k, c], i) => {
    const t = styled('?', u * k, c ? s.look.light : s.look.accent, true, { stroke: 0.05, strokeColor: s.look.ink }), z = s.size(t), w = z.w * 0.8, h = z.h * 0.8, q = freeSpot(s, head, w, h, { x: X + sx * r * 1.1, y: Y + sy * r }, taken); if (!q) return; taken.push(q);
    out.push({ slot: ([7, 8, 9, 2] as Slot[])[i], clip: words(t, a + i * 0.12, dur - i * 0.12, { ...at(s, q), animIn: 'popup', animInDur: 0.3, animOut: 'pop', animOutDur: 0.18, kf: { rotation: byHand(dur, sx * (10 + i * 3), 4, s.turn + i) } }) });
  });
  void tall; void f; return out.length > 1 ? out : null;
};
const call = (s: Stage, f: Find, a: number, b: number): Layer[] | null => {
  const head = s.head(a, b), dur = b - a, u = unit(s), t = styled(f.call!, u * 0.1, '#ffffff', true, { bgOn: true, bg: '#e3262e', bgRadius: 0.35, bgW: 0.45, bgH: 0.3 }), z = s.size(t), q = freeSpot(s, head, z.w, z.h, { x: s.W / 2, y: s.H * 0.66 }); if (!q) return null; const bell = f.call === 'SUBSCRIBE' ? 'bell' : f.call === 'COMMENT' ? 'chat' : f.call === 'LIKE' ? 'heart' : '';
  const w = z.h * 1.5, side = bell && freeSpot(s, head, w, w, { x: q.x + z.w / 2, y: q.y - z.h }, [{ ...q, w: q.w * 0.72, h: q.h * 0.8 }]);
  return [{ slot: 7, clip: words(t, a, dur, { ...at(s, q), animIn: 'popup', animInDur: 0.32, animLoop: 'pulse' }) }, ...(side ? [{ slot: 8 as Slot, clip: mark(bell === 'bell' ? '🔔' : bell === 'chat' ? '💬' : '❤️', a + 0.15, dur - 0.15, { ...at(s, side), scale: stickerScale(s, w), animIn: 'stomp', animInDur: 0.25, animLoop: 'wiggle' }) }] : [])];
};

export type Scene = 'title' | 'number' | 'step' | 'ask' | 'call' | 'no' | 'yes' | 'around' | 'object' | 'clip' | 'paper';
/** Scenes that cover the speaker's face, and those that put the speaker on another ground. */
export const COVERS = new Set<Scene>(['object', 'clip']);
export const build = (scene: Scene, s: Stage, f: Find, a: number, b: number): Layer[] | null => {
  switch (scene) {
    case 'object': return object(s, f, a, b);
    case 'clip': return broll(s, f, a, b);
    case 'paper': return paper(s, f, a, b);
    case 'title': return title(s, f.words, a, b);
    case 'number': return title(s, [f.num!], a, b, { reel: true, low: f.words });
    case 'around': return around(s, f, a, b);
    case 'step': return plate(s, f.words, a, b, { text: String(f.n), color: s.look.accent });
    case 'no': return plate(s, f.words, a, b, { sticker: 'shape:cross:#ffffff', color: '#e3262e' });
    case 'yes': return plate(s, f.words, a, b, { sticker: 'shape:tick:#ffffff', color: '#1f9d57' });
    case 'ask': return ask(s, f, a, b);
    case 'call': return call(s, f, a, b);
  }
};
