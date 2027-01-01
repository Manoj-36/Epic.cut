// Plates behind a text that grow with its words: bubbles, tags, ribbons, and the bars and frames of titles.
// A plate says how much room it needs around a block of words of a given size, so that the words always stay inside, and draws itself around it.
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
/** Left, top, right, below: from the words to the edge of everything that is drawn. */
export type Room = [number, number, number, number];
interface Look { w: number; h: number; em: number; fill: string | null; line: string | null; wide: number }
interface Plate { name: string; fit?: number /* share of the usual width that the words may take */; room: (w: number, h: number, em: number) => Room; draw: (c: Ctx, o: Look) => void }

/** A steady "random" number from 0 to 1. */
const dice = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
export const shade = (hex: string, k: number) => `#${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))).toString(16).padStart(2, '0'); }).join('')}`;
const paint = (c: Ctx, o: Look) => { if (o.line && o.wide > 0) { c.strokeStyle = o.line; c.lineWidth = o.wide * 2; c.lineJoin = 'round'; c.stroke(); } if (o.fill) { c.fillStyle = o.fill; c.fill(); } };

/** An egg shape whose sides are a little fuller than an ellipse's; a box of the given size fits inside. */
const EGG = 2.6, eggOf = (w: number, h: number, em: number): [number, number] => [w * 0.63 + em * 0.16, h * 0.71 + em * 0.1];
const egg = (a: number, b: number, t: number): [number, number] => { const x = Math.cos(t), y = Math.sin(t); return [a * Math.sign(x) * Math.abs(x) ** (2 / EGG), b * Math.sign(y) * Math.abs(y) ** (2 / EGG)]; };
/** Points at even distances round the egg. */
const round = (a: number, b: number, n: number, from = 0): [number, number][] => {
  const many = Array.from({ length: 241 }, (_, i) => egg(a, b, from + (i / 240) * Math.PI * 2)), len = [0]; for (let i = 1; i < many.length; i++) len.push(len[i - 1] + Math.hypot(many[i][0] - many[i - 1][0], many[i][1] - many[i - 1][1]));
  let k = 0; return Array.from({ length: n }, (_, i) => { const at = (i / n) * len[240]; while (len[k + 1] < at) k++; const f = (at - len[k]) / (len[k + 1] - len[k] || 1); return [many[k][0] + (many[k + 1][0] - many[k][0]) * f, many[k][1] + (many[k + 1][1] - many[k][1]) * f]; });
};
const eggRoom = (w: number, h: number, em: number, more = 0, tail = 0): Room => { const [a, b] = eggOf(w, h, em), x = a - w / 2 + more, y = b - h / 2 + more; return [x, y, x, y + tail]; };
const boxed = (x: number, y: number, more = 0, tail = 0) => (_w: number, _h: number, em: number): Room => [em * (x + more), em * (y + more), em * (x + more), em * (y + more + tail)];
/** The box of a plate without its tail and line, in the drawing's own measure. */
const body = (o: Look, more = 0, tail = 0): [number, number, number, number] => [o.em * more, o.em * more, o.w - o.em * more * 2, o.h - o.em * (more * 2 + tail)];

const M = 0.08; // air for the line round a shape
export const PLATES: Record<string, Plate> = {
  speech: { name: 'Speech', room: boxed(0.46, 0.26, M, 0.42), draw: (c, o) => {
    const [x, y, w, h] = body(o, M, 0.42), e = o.em, r = Math.min(h / 2, e * 0.62), t = x + Math.max(r, Math.min(w * 0.24, e * 1.6)), b = y + h;
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, b - r); c.arcTo(x + w, b, x + w - r, b, r); c.lineTo(Math.min(t + e * 0.62, x + w - r), b);
    c.quadraticCurveTo(t + e * 0.18, b + e * 0.14, t - e * 0.26, b + e * 0.4); c.quadraticCurveTo(t + e * 0.02, b + e * 0.16, t, b); c.lineTo(x + r, b); c.arcTo(x, b, x, b - r, r); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath(); paint(c, o);
  } },
  box: { name: 'Box with tail', room: boxed(0.4, 0.24, M, 0.42), draw: (c, o) => {
    const [x, y, w, h] = body(o, M, 0.42), e = o.em, m = x + w / 2, b = y + h, r = e * 0.12;
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, b, r); c.arcTo(x + w, b, x, b, r); c.lineTo(m + e * 0.36, b); c.lineTo(m, b + e * 0.4); c.lineTo(m - e * 0.36, b); c.arcTo(x, b, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); paint(c, o);
  } },
  oval: { name: 'Oval', fit: 0.74, room: (w, h, em) => eggRoom(w, h, em, em * M, em * 0.4), draw: (c, o) => {
    const e = o.em, a = o.w / 2 - e * M, b = (o.h - e * 0.4) / 2 - e * M, X = o.w / 2, Y = b + e * M, ps = round(a, b, 120, Math.PI * 0.66), tip: [number, number] = [X - a * 0.62, o.h - e * M];
    // From one side of the tail all the way round to the other.
    const gap = Math.max(2, Math.round((e * 0.6) / ((Math.hypot(a, b) * 4.6) / 120))); c.beginPath(); ps.slice(gap).forEach(([x, y]) => c.lineTo(X + x, Y + y)); c.lineTo(X + ps[0][0], Y + ps[0][1]); c.quadraticCurveTo(X + ps[0][0] * 0.98, Y + ps[0][1] + e * 0.1, ...tip); c.closePath(); paint(c, o);
  } },
  thought: { name: 'Thought', fit: 0.74, room: (w, h, em) => eggRoom(w, h, em, em * M, em * 0.66), draw: (c, o) => {
    const e = o.em, a = o.w / 2 - e * M, b = (o.h - e * 0.66) / 2 - e * M, X = o.w / 2, Y = b + e * M;
    for (const [x, y, r] of [[X - a * 0.5, o.h - e * 0.5, e * 0.21], [X - a * 0.5 - e * 0.42, o.h - e * 0.19, e * 0.11]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.closePath(); paint(c, o); }
    c.beginPath(); for (const [x, y] of round(a, b, 120)) c.lineTo(X + x, Y + y); c.closePath(); paint(c, o);
  } },
  cloud: { name: 'Cloud', fit: 0.7, room: (w, h, em) => eggRoom(w, h, em, em * (M + 0.3)), draw: (c, o) => {
    const e = o.em, a = o.w / 2 - e * (M + 0.3), b = o.h / 2 - e * (M + 0.3), X = o.w / 2, Y = o.h / 2, n = Math.max(9, Math.min(28, Math.round((Math.hypot(a, b) * 4.6) / (e * 0.86)))), ps = round(a, b, n, 0.2);
    c.beginPath(); ps.forEach(([x, y], i) => { const [p, q] = ps[(i + 1) % n], dx = p - x, dy = q - y, d = Math.hypot(dx, dy) || 1, k = Math.min(0.4 * e, d * (0.42 + 0.14 * dice(i))) * 1.33, nx = (dy / d) * k, ny = (-dx / d) * k; if (!i) c.moveTo(X + x, Y + y); c.bezierCurveTo(X + x + nx - dx * 0.1, Y + y + ny - dy * 0.1, X + p + nx + dx * 0.1, Y + q + ny + dy * 0.1, X + p, Y + q); }); c.closePath(); paint(c, o);
  } },
  burst: { name: 'Burst', fit: 0.68, room: (w, h, em) => eggRoom(w, h, em, em * (M + 0.42)), draw: (c, o) => {
    const e = o.em, a = o.w / 2 - e * (M + 0.42), b = o.h / 2 - e * (M + 0.42), X = o.w / 2, Y = o.h / 2, n = Math.max(12, Math.min(34, Math.round((Math.hypot(a, b) * 4.6) / (e * 0.56)))), ps = round(a, b, n * 2, 0.1);
    c.beginPath(); ps.forEach(([x, y], i) => { const d = Math.hypot(x, y) || 1, k = i % 2 ? e * (0.26 + 0.16 * dice(i * 3)) : 0; c.lineTo(X + x + (x / d) * k, Y + y + (y / d) * k); }); c.closePath(); c.lineJoin = 'miter'; paint(c, o);
  } },
  banner: { name: 'Banner', fit: 0.84, room: (_w, _h, em) => [em * (0.98 + M), em * (0.16 + M), em * (0.98 + M), em * (0.36 + M)], draw: (c, o) => {
    const e = o.em, m = e * M, d = e * 0.2, x = m + e * 0.62, w = o.w - x * 2, h = o.h - m * 2 - d, side = o.fill && /^#[0-9a-f]{6}/i.test(o.fill) ? shade(o.fill, -0.22) : o.fill, fold = o.fill && /^#[0-9a-f]{6}/i.test(o.fill) ? shade(o.fill, -0.5) : o.fill;
    for (const s of [0, 1]) {
      const X = (v: number) => (s ? o.w - v : v);
      c.beginPath(); c.moveTo(X(m), m + d); c.lineTo(X(x + e * 0.32), m + d); c.lineTo(X(x + e * 0.32), m + d + h); c.lineTo(X(m), m + d + h); c.lineTo(X(m + e * 0.3), m + d + h / 2); c.closePath(); paint(c, { ...o, fill: side });
      c.beginPath(); c.moveTo(X(x), m + h - 0.5); c.lineTo(X(x + e * 0.32), m + h - 0.5); c.lineTo(X(x + e * 0.32), m + h + d); c.closePath(); paint(c, { ...o, line: null, fill: fold });
    }
    c.beginPath(); c.rect(x, m, w, h); paint(c, o);
  } },
  tag: { name: 'Tag', fit: 0.86, room: (_w, h, em) => [em * (0.62 + M) + (h + em * 0.36) * 0.26, em * (0.18 + M), em * (0.42 + M), em * (0.18 + M)], draw: (c, o) => {
    const [x, y, w, h] = body(o, M), e = o.em, n = h * 0.26 + e * 0.1, r = e * 0.12, hx = x + n * 0.62 + e * 0.16, hole = e * 0.1; c.beginPath(); c.moveTo(x + n, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.lineTo(x + n, y + h); c.arcTo(x, y + h / 2 + r, x, y + h / 2, r); c.arcTo(x, y + h / 2 - r, x + n, y, r); c.closePath();
    c.moveTo(hx + hole, y + h / 2); c.arc(hx, y + h / 2, hole, 0, Math.PI * 2, true); paint(c, o);
  } },
  brush: { name: 'Brush', fit: 0.88, room: (_w, _h, em) => [em * 0.62, em * 0.2, em * 0.72, em * 0.22], draw: (c, o) => {
    // One broad stroke: bristles leave the ends ragged and a few dry lines open.
    const e = o.em, n = Math.max(7, Math.round(o.h / (e * 0.075))), t = o.h / n; if (!o.fill) return; c.fillStyle = o.fill;
    for (let i = 0; i < n; i++) {
      const v = (i + 0.5) / n, edge = Math.abs(v - 0.5) * 2, l = e * (0.05 + 0.34 * dice(i + 1) * (0.4 + edge * 0.6) + 0.16 * edge ** 3), r = e * (0.05 + 0.5 * dice(i + 57) * (0.35 + edge * 0.65) + 0.1 * edge ** 3), y = i * t, sway = (x: number) => Math.sin(x * 2.1 + 0.6) * e * 0.022;
      c.beginPath(); c.moveTo(l, y + sway(0)); for (let k = 1; k <= 8; k++) { const x = l + ((o.w - l - r) * k) / 8; c.lineTo(x, y + sway(k) + (dice(i * 9 + k) - 0.5) * e * 0.012); } c.lineTo(o.w - r, y + t * 0.5 + sway(8)); for (let k = 8; k >= 0; k--) c.lineTo(l + ((o.w - l - r) * k) / 8, y + t * 1.24 + sway(k)); c.closePath(); c.fill();
    }
    c.save(); c.globalCompositeOperation = 'destination-out'; c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const y = o.h * (0.06 + 0.88 * dice(i + 200)), side = i % 3 === 0; c.globalAlpha = 0.55; c.lineWidth = e * (0.008 + 0.014 * dice(i + 90)); c.beginPath(); const x = side ? e * 0.05 : o.w - e * (0.5 + 1.4 * dice(i + 33)); c.moveTo(x, y); c.lineTo(side ? e * (0.4 + 0.5 * dice(i + 11)) : o.w, y + e * 0.02); c.stroke(); } c.restore();
  } },
  note: { name: 'Paper note', fit: 0.9, room: (_w, _h, em) => [em * 0.44, em * 0.46, em * 0.44, em * 0.34], draw: (c, o) => {
    const e = o.em, y = e * 0.18, h = o.h - y - e * 0.06, f = e * 0.34, x = e * 0.05, w = o.w - x * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h - f); c.lineTo(x + w - f, y + h); c.lineTo(x, y + h); c.closePath(); paint(c, o);
    if (o.fill) { c.beginPath(); c.moveTo(x + w, y + h - f); c.lineTo(x + w - f, y + h); c.lineTo(x + w - f * 0.86, y + h - f * 0.86); c.closePath(); c.fillStyle = shade(o.fill.slice(0, 7), -0.2); c.fill(); }
    c.save(); c.translate(o.w / 2, y); c.rotate(-0.045); c.fillStyle = '#ffffff'; c.globalAlpha *= 0.62; c.fillRect(-e * 0.62, -e * 0.16, e * 1.24, e * 0.32); c.fillStyle = '#c9b98f'; c.globalAlpha *= 0.45; c.fillRect(-e * 0.62, -e * 0.16, e * 1.24, e * 0.32); c.restore();
  } },
  ticket: { name: 'Ticket', fit: 0.88, room: boxed(0.66, 0.24, M), draw: (c, o) => {
    const [x, y, w, h] = body(o, M), e = o.em, r = e * 0.2, m = y + h / 2, k = e * 0.1; c.beginPath(); c.moveTo(x + k, y); c.arcTo(x + w, y, x + w, y + h, k); c.lineTo(x + w, m - r); c.arc(x + w, m, r, -Math.PI / 2, Math.PI / 2, true); c.arcTo(x + w, y + h, x, y + h, k); c.arcTo(x, y + h, x, y, k); c.lineTo(x, m + r); c.arc(x, m, r, Math.PI / 2, -Math.PI / 2, true); c.arcTo(x, y, x + w, y, k); c.closePath(); paint(c, o);
    c.save(); c.globalCompositeOperation = 'destination-out'; c.lineWidth = Math.max(1, e * 0.035); c.setLineDash([e * 0.09, e * 0.08]); for (const q of [x + e * 0.4, x + w - e * 0.4]) { c.beginPath(); c.moveTo(q, y + e * 0.08); c.lineTo(q, y + h - e * 0.06); c.stroke(); } c.restore();
  } },
  // Bars, lines and frames of titles.
  pill: { name: 'Pill', room: boxed(0.56, 0.2, M), draw: (c, o) => { const [x, y, w, h] = body(o, M); c.beginPath(); c.roundRect(x, y, w, h, Math.min(h / 2, o.em * 0.9)); paint(c, o); } },
  bar: { name: 'Side bar', room: (_w, _h, em) => [em * 0.5, em * 0.14, em * 0.36, em * 0.14], draw: (c, o) => { if (o.fill) { c.fillStyle = o.fill; c.fillRect(0, 0, o.w, o.h); } if (o.line) { c.fillStyle = o.line; c.fillRect(0, 0, o.em * 0.14, o.h); } } },
  rules: { name: 'Two lines', room: (_w, _h, em) => [em * 0.16, em * 0.3, em * 0.16, em * 0.32], draw: (c, o) => { if (o.fill) { c.fillStyle = o.fill; c.fillRect(0, 0, o.w, o.h); } if (o.line) { const t = Math.max(1, o.em * 0.045); c.fillStyle = o.line; c.fillRect(0, 0, o.w, t); c.fillRect(0, o.h - t, o.w, t); } } },
  under: { name: 'Line below', room: (_w, _h, em) => [em * 0.06, em * 0.06, em * 0.06, em * 0.3], draw: (c, o) => { if (o.line) { const w = Math.min(o.w, Math.max(o.em * 1.4, o.w * 0.3)); c.fillStyle = o.line; c.beginPath(); c.roundRect((o.w - w) / 2, o.h - o.em * 0.1, w, o.em * 0.09, o.em * 0.045); c.fill(); } } },
  frame: { name: 'Frame', room: boxed(0.5, 0.3, 0.06), draw: (c, o) => { const t = Math.max(1, o.em * 0.055); if (o.fill) { c.fillStyle = o.fill; c.fillRect(t / 2, t / 2, o.w - t, o.h - t); } if (o.line) { c.strokeStyle = o.line; c.lineWidth = t; c.lineJoin = 'miter'; c.strokeRect(t / 2, t / 2, o.w - t, o.h - t); } } },
  corners: { name: 'Corners', room: boxed(0.46, 0.3, 0.06), draw: (c, o) => { const t = Math.max(1, o.em * 0.07), l = Math.min(o.h * 0.34, o.em * 0.5), a = t / 2; if (o.fill) { c.fillStyle = o.fill; c.fillRect(0, 0, o.w, o.h); } if (o.line) { c.strokeStyle = o.line; c.lineWidth = t; c.lineJoin = 'miter'; c.beginPath(); for (const [x, y, i, j] of [[a, a, 1, 1], [o.w - a, a, -1, 1], [o.w - a, o.h - a, -1, -1], [a, o.h - a, 1, -1]]) { c.moveTo(x + i * l, y); c.lineTo(x, y); c.lineTo(x, y + j * l); } c.stroke(); } } },
  slant: { name: 'Slanted', room: (_w, h, em) => { const s = (h + em * 0.36) * 0.2; return [em * 0.44 + s, em * 0.18, em * 0.36 + s, em * 0.18]; }, draw: (c, o) => {
    const s = o.h * 0.2, b = o.line ? o.em * 0.16 : 0; if (o.line) { c.fillStyle = o.line; c.beginPath(); c.moveTo(s, 0); c.lineTo(s + b, 0); c.lineTo(b, o.h); c.lineTo(0, o.h); c.closePath(); c.fill(); }
    if (o.fill) { const g = b ? b + o.em * 0.07 : 0; c.fillStyle = o.fill; c.beginPath(); c.moveTo(s + g, 0); c.lineTo(o.w, 0); c.lineTo(o.w - s, o.h); c.lineTo(g, o.h); c.closePath(); c.fill(); }
  } },
  dot: { name: 'Light', room: (_w, _h, em) => [em * 1.02, em * 0.18, em * 0.44, em * 0.18], draw: (c, o) => { if (o.fill) { c.fillStyle = o.fill; c.beginPath(); c.roundRect(0, 0, o.w, o.h, o.em * 0.22); c.fill(); } c.fillStyle = o.line ?? '#ffffff'; c.beginPath(); c.arc(o.em * 0.58, o.h / 2, o.em * 0.2, 0, 7); c.fill(); } },
  rails: { name: 'Two bars', room: (_w, _h, em) => [em * 0.34, em * 0.06, em * 0.34, em * 0.06], draw: (c, o) => { const w = Math.max(1, o.wide); c.fillStyle = o.line ?? o.fill ?? '#ffffff'; for (const x of [0, o.w - w]) c.fillRect(x, o.em * 0.02, w, o.h - o.em * 0.04); } },
};
/** Shapes offered in the Bubbles tab; the others belong to templates. */
export const BUBBLE_SHAPES = ['speech', 'box', 'oval', 'thought', 'cloud', 'burst', 'banner', 'tag', 'brush', 'note', 'ticket'];
export const plateOf = (id: string | undefined): Plate | null => (id && Object.hasOwn(PLATES, id) ? PLATES[id] : null);
