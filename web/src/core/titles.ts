// A title made of several texts that stand together: one very large line that stays while the shots change under it, and small
// labels that come a little later. They are ordinary text clips in one group, so each can be changed by itself.
import { type Clip, type Project, DEFAULT_TEXT, newClip, uid } from './model.ts';

/** How wide a text of a style is, in project pixels, without breaking lines (engine/text.ts knows). */
export type Measure = (style: NonNullable<Clip['text']>) => { w: number; h: number };
/** Shares of the picture: how wide the title is, how high it may be, where its top edge and the labels stand. */
export const BIG = { wide: 0.88, tall: 0.26, top: 0.046, side: 0.06, middle: 0.49, foot: 0.9, late: 1.15, dur: 2.8, small: 0.035 } as const;

/** The large line fills the width, however long the words are. In a wide picture its height sets the limit. */
export const bigTitle = (p: Project, at: number, width: Measure, words = 'Your city', labels = ['02 days', 'Filmed', 'A film by you'], color = '#c80c08'): Clip[] => {
  const look = { ...DEFAULT_TEXT, color, upper: true, lineHeight: 1 }, W = p.width, H = p.height, group = uid('g'), out: Clip[] = [];
  const text = { ...look, text: words, font: 'Anton', weight: 400, size: 200 }, m = width(text), CAP = 0.86; // CAP: capitals of this font against its size; their middle stands 0.066 of it above the middle of the line
  text.size = Math.max(12, Math.min((200 * BIG.wide * W) / m.w, (H * BIG.tall) / CAP));
  const gaps = [...words].length - 1, left = BIG.wide * W - (m.w * text.size) / 200; if (gaps > 0) text.spacing = Math.min(0.12, Math.max(0, left / gaps / text.size)); // short words are spread a little to fill the width
  out.push(newClip('text', { start: at, dur: BIG.dur, y: BIG.top + (text.size * (CAP / 2 + 0.066)) / H - 0.5, text, group }));
  const small = Math.max(14, Math.min(W * 0.05, Math.max(W, H) * BIG.small));
  labels.forEach((s, i) => {
    const st = { ...look, text: s, font: i < 2 ? 'Hanken Grotesk' : 'Michroma', weight: 500, size: i < 2 ? small : small * 0.48 }, w = width(st).w, half = (0.5 - BIG.side) - w / W / 2;
    out.push(newClip('text', { start: at + BIG.late, dur: BIG.dur - BIG.late, x: i === 0 ? -half : i === 1 ? half : 0, y: (i < 2 ? BIG.middle : BIG.foot) - 0.5, text: st, group }));
  });
  return out;
};
