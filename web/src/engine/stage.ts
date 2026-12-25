// Which parts of the picture a staged effect (shaders.roto.ts) really has to work out. The rest is one colour or a simple ground,
// so a weak chip draws a few small rectangles instead of asking every point of the picture for a person who is not there.
// Places are shares of the picture. A rectangle may be too large, never too small: the places here repeat those in the shaders.

export type Box = [number, number, number, number]; // left, top, right, bottom
/** `far`: nobody is there. `mix`: laid over what is there, one person at [middle, height, turn] with a shadow. */
export interface Part { box: Box; far?: boolean; one?: [number, number, number, number] }
/** `flat`: the first colour everywhere before the parts. */
export interface Stage { flat: boolean; parts: Part[] }

const ALL: Box = [0, 0, 1, 1];
const grow = (t: number) => 1 - (1 - Math.min(1, Math.max(0, (t - 0.222) / 0.311))) ** 1.5, mix = (a: number, b: number, k: number) => a + (b - a) * k;
const join = (...l: Box[]): Box => [Math.min(...l.map((b) => b[0])), Math.min(...l.map((b) => b[1])), Math.max(...l.map((b) => b[2])), Math.max(...l.map((b) => b[3]))];

/** Where the shader's arc() from a to b runs. It bends to one side only. */
export const bow = (a: number[], b: number[], f: number, asp: number): Box => {
  const x = (b[0] - a[0]) * asp, y = b[1] - a[1], k = (Math.sqrt(1 + f * f) - Math.abs(f)) / 2 * Math.sign(f), u = (y * k) / asp, v = -x * k, m = 0.004;
  return [Math.min(a[0], b[0], a[0] + u, b[0] + u) - m / asp, Math.min(a[1], b[1], a[1] + v, b[1] + v) - m, Math.max(a[0], b[0], a[0] + u, b[0] + u) + m / asp, Math.max(a[1], b[1], a[1] + v, b[1] + v) + m];
};
/** How much larger than in the clip somebody is shown at most, for effects that show them smaller. */
const LARGEST: Record<string, (fit: number) => number> = { plainground: () => 0.66, measured: (f) => 0.378 * f * 1.5, oneafterother: (f) => 0.44 * f, closeupbox: (f) => 0.62 * f * 1.2 };
/** At what share of its size the person is needed: steps, so that nothing is made anew while somebody walks. */
export const manSize = (id: string, asp: number, size: number, tall: number) => { const f = LARGEST[id]; if (!f) return 1; const r = (f(Math.min(asp * 1.3, 1)) * (id === 'closeupbox' ? 1 : size)) / Math.max(tall, 0.05); return r <= 0.5 ? 0.5 : r <= 0.7 ? 0.75 : 1; };
/** These cover all of the picture once they are half on, so the clip itself is not needed under them. */
export const COVERS = new Set(['plainground', 'measured', 'oneafterother', 'quickposes', 'lightdisc']);

/**
 * The parts at a moment, or null where all has to be drawn. `t`: seconds, `sz`: size, `asp`: width by height, `who`: middle, foot, width and height
 * of the person, `bb`: what the outline covers, `ta`: width of the words in heights.
 */
export const stageOf = (id: string, t: number, sz: number, asp: number, who: number[], bb: Box, ta = 1): Stage | null => {
  const fit = Math.min(asp * 1.3, 1), sheet = Math.min(asp * 2.2, 1.5), near = Math.min(asp * 1.7, 1.2), big = (h: number) => Math.min(h, (0.86 * who[3]) / Math.max(who[2], 0.05)), tall = Math.max(who[3], 0.05), pad = 0.006;
  // The way back of at() in the shader: from the clip's picture to where it is shown.
  const spot = (x: number, y: number, h: number, a = 0, more = 0): Box => {
    const co = Math.cos(a), si = Math.sin(a), px: number[] = [], py: number[] = [];
    for (const i of [bb[0] - more / asp, bb[2] + more / asp]) for (const j of [bb[1] - more, bb[3] + more]) { const u = ((i - who[0]) * asp * h) / tall, v = ((j - who[1] + who[3] / 2) * h) / tall; px.push(x + (u * co - v * si) / asp); py.push(y + u * si + v * co); }
    return [Math.min(...px) - pad / asp, Math.min(...py) - pad, Math.max(...px) + pad / asp, Math.max(...py) + pad];
  }, move = (b: Box, x: number, y: number): Box => [b[0] + x, b[1] + y, b[2] + x, b[3] + y], round = (x: number, y: number, w: number, h: number): Box => [0.5 + (x - w) / asp, 0.5 + y - h, 0.5 + (x + w) / asp, 0.5 + y + h];
  if (id === 'plainground') return { flat: true, parts: [{ box: spot(0.49, 0.5, big(0.66) * mix(0.582, 1, grow(t)) * sz) }] };
  if (id === 'measured') {
    const f = sheet * sz, g = 0.5 * f * (t < 1.4 ? mix(0.147, 0.355, grow(t)) : 0.4), x = -0.003 * asp, e = 0.0034 + 0.002; // the ground's middle is at 0.497
    return { flat: true, parts: [{ box: [0, 0.5 - g - e, 1, 0.5 - g + e], far: true }, { box: [0, 0.5 + g - e, 1, 0.5 + g + e], far: true }, { box: round(x - g, 0, e, 0.39), far: true }, { box: round(x + g, 0, e, 0.39), far: true }, { box: join(round(x, 0, g + 0.012 * f + 0.002, g + 0.012 * f + 0.002), spot(0.49, 0.5, 1.89 * g)) }] };
  }
  if (id === 'closeupbox') {
    const th = Math.min(0.19 * near, ((0.94 * asp) / Math.max(ta, 0.1)) * 1.25), z = 0.127 * near * sz + 0.03 * near, parts: Part[] = [];
    for (let i = 0; i < 3; i++) if (i === 1 ? t >= 0.17 : t <= 0.5) parts.push({ box: [0, 0.5 + (i - 1) * 0.23 * near - th / 2 - 0.002, 1, 0.5 + (i - 1) * 0.23 * near + th / 2 + 0.002], far: true });
    if (t < 0.333) { const b = spot(0.5, 0.5, 0.62 * near); parts.push({ box: [b[0] - (0.05 * near) / asp, b[1] - 0.05 * near, b[2] + (0.05 * near) / asp, b[3] + 0.05 * near] }); }
    if (t >= 0.133) parts.push({ box: round(0, 0, z, z) });
    return { flat: true, parts };
  }
  if (id === 'oneafterother') {
    const h = 0.44 * fit * sz, parts: Part[] = [{ box: ALL, far: true }];
    for (let i = 6; i >= 0; i--) { if (t < i * 0.08333) continue; const x = mix(0.05, 0.95, i / 6), y = mix(0.8, 0.16, i / 6), b = spot(x, y, h); parts.push({ box: join(b, move(spot(x, y, h, 0, 0.09), (0.03 / asp) * fit, 0.035 * fit)), one: [x, y, h, 0] }); }
    return { flat: false, parts };
  }
  if (id === 'quickposes') {
    const y = t % 2.1, n = y < 0.333 ? 0 : y < 0.583 ? 1 : y < 0.75 ? 2 : y < 0.917 ? 3 : 4, h = Math.min(0.75, (0.6 * who[3]) / Math.max(who[2], 0.05)) * sz * [1, 1.05, 1.1, 0.92, 1.12][n], a = [0, 0.17, -0.52, 0, 0.35][n];
    let b = spot(0.52, 0.5, h, a); if (y < 0.0833) b = [b[0] - 0.2, b[1], b[2] + 0.2, b[3]]; else { b = join(b, move(spot(0.52, 0.5, h, a, 0.09), 0.03 / asp, 0.035)); if (n === 2 || n === 4) b = [1.04 - b[2], b[1], 1.04 - b[0], b[3]]; }
    return { flat: false, parts: [{ box: ALL, far: true }, { box: b }] };
  }
  if (id === 'lightdisc') {
    const u = Math.min(asp, 1), n = Math.floor(t * 24 + 0.01), h = 0.8 * u * sz, a = n < 5 ? -0.45 : -0.1 * (1 - Math.min(1, Math.max(0, (t - 0.208) / 0.3))) ** 2, l = [spot(0.53, 0.5, h * (n < 5 ? 0.88 : 1), a)]; if (n === 4) return { flat: false, parts: [{ box: ALL }] };
    if (n === 1) l.push(spot(0.47, 0.6, h * 1.7, a)); if (n === 3) l.push(spot(0.43, 0.68, h * 2.6, a));
    return { flat: false, parts: [{ box: ALL, far: true }, { box: join(...l) }] };
  }
  if (id === 'halfworld') { const x = Math.min(0.65, Math.max(0.35, who[0])); return { flat: false, parts: [{ box: [0, 0, x + 0.002, 1], far: true }, { box: [x - 0.002, 0, 1, 1] }] }; }
  if (id === 'whitefigure') {
    const wide = asp >= 1, r0 = [0.06, wide ? 0.06 : 0.045], r1 = wide ? [0.685, 0.93] : [0.94, 0.8], l0 = wide ? [0.845, 0.51] : [0.5, 0.885], th = wide ? Math.min(0.034, (0.25 * asp) / Math.max(ta, 0.1)) : Math.min(0.0306, (0.8 * asp) / Math.max(ta, 0.1)), tw = (ta * th) / asp, parts: Part[] = [{ box: [r0[0] - 0.002, r0[1] - 0.002, r1[0] + 0.002, r1[1] + 0.002] }], word: Box = [l0[0] - tw / 2 - 0.045 / asp, l0[1] - th * 1.4, l0[0] + tw / 2 + 0.045 / asp, l0[1] + th];
    parts.push({ box: word, far: true }); if (t < 0.5) return { flat: true, parts };
    const ra = ((r1[0] - r0[0]) * asp) / (r1[1] - r0[1]), g = [Math.min(1, ra / asp), Math.min(1, asp / ra)], mid = (v: number, q: number) => Math.min(1 - q / 2, Math.max(q / 2, v)), o = [mid(who[0], g[0]), mid(who[1] - who[3] / 2, g[1])], at = (x: number, y: number) => [r0[0] + ((x - o[0]) / g[0] + 0.5) * (r1[0] - r0[0]), r0[1] + ((y - o[1]) / g[1] + 0.5) * (r1[1] - r0[1])];
    const j = at(who[0] - who[2] * 0.53, who[1] - who[3] * 1.02), i = at(who[0] + who[2] * 0.53, who[1] + 0.01); j[0] = Math.max(j[0], r0[0]); j[1] = Math.max(j[1], r0[1]); i[0] = Math.min(i[0], r1[0]);
    parts.push({ box: [j[0], j[1] - 0.018, j[0] + 0.12 / asp, j[1] - 0.003], far: true });
    // The arc from the corner of the frame round the person to the words, with the room its bend takes, as far as it leaves the picture's frame.
    const b = bow([i[0], j[1]], [l0[0], l0[1] - 2 * th], 0.35, asp);
    if (wide) { parts.push({ box: [r1[0], b[1], b[2], b[3]], far: true }); if (b[1] < r0[1]) parts.push({ box: [b[0], b[1], r1[0], r0[1]], far: true }); } else parts.push({ box: [b[0], r1[1], b[2], b[3]], far: true }, { box: [r1[0], b[1], b[2], r1[1]], far: true });
    return { flat: true, parts };
  }
  return null;
};

/** One piece of the boxes on details: which of the kinds in NOTE, where, the detail, the next one and how the arc bends. */
export interface Note { how: number; box: Box; b: Box; n: Box; f: number }
/** All pieces in the order they are laid over the picture. `dt`: the details, four numbers each. */
export const notesOf = (id: string, dt: ArrayLike<number>, sz: number, asp: number): Note[] => {
  const l: Box[] = [], under: Note[] = [], over: Note[] = [], most = id === 'detailboxes' ? 12 : 6, m = 0.002; for (let i = 0; i < 12 && dt[i * 4 + 2] > dt[i * 4]; i++) l.push([dt[i * 4], dt[i * 4 + 1], dt[i * 4 + 2], dt[i * 4 + 3]]);
  const round = (b: Box): Box => [b[0] - m / asp, b[1] - m, b[2] + m / asp, b[3] + m], mid = (b: Box) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  l.slice(0, most).forEach((b, i) => {
    const c = mid(b), next = l[i + 1];
    if (id === 'detailboxes') {
      const n = i === 11 ? l[0] : next ?? l[0], h = 0.0115 * sz, f = i % 2 ? -0.3 : 0.22;
      under.push({ how: 0, box: round(b), b, n, f }, { how: 1, box: round(b), b, n, f }); over.push({ how: 2, box: round([b[0], b[1] - h * 1.4, b[0] + (h * 10.4) / asp, b[1] - h * 0.4]), b, n, f }); if (n !== b) over.push({ how: 3, box: bow(c, mid(n), f, asp), b, n, f }); return;
    }
    const z0 = 1 + (Math.min(asp * 1.3, 1) - 1) * 0.7, h = 0.0115 * sz * z0, e = [Math.min(0.05 * z0, Math.max(0.02 * z0, ((b[2] - b[0]) / 2) * asp)), Math.min(0.05 * z0, Math.max(0.02 * z0, (b[3] - b[1]) / 2))], x = c[0] - e[0] / asp, y = c[1] - 3 * e[1] - h / 2;
    under.push({ how: 4, box: round([x, c[1] - e[1], c[0] + e[0] / asp, c[1] + e[1]]), b, n: b, f: 0 }); over.push({ how: 5, box: round([x, y, x + (h * 10.4) / asp, y + h * 5.8]), b, n: b, f: 0 });
    if (i % 2 || !next) return; const o = mid(next), vx = (o[0] - c[0]) * asp, vy = o[1] - c[1], ex = Math.hypot(vx / 2, vy / 2.4) * 1.04 + m, ey = Math.hypot(vy / 2, vx / 2.4) * 1.04 + m, g = [(c[0] + o[0]) / 2, (c[1] + o[1]) / 2]; over.push({ how: 6, box: [g[0] - ex / asp, g[1] - ey, g[0] + ex / asp, g[1] + ey], b, n: next, f: 0 });
  });
  return [...under, ...over];
};
