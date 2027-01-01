// From readings of single pictures to words on a timeline. Every picture is read on its own; here each WORD is followed through
// the pictures by its place and letters, gets its first and last moment, and words that come and go together on one line are put
// back into one text. Lines are never followed as a whole: in quick videos they grow, change and lie over each other word by word.
import { type Glance, type Sight, type Still, spot } from './glance.ts';
import { plain } from './words.ts';

/** A line as the reader gave it, with the place of every letter (`at`, shares of the line's width). */
export interface Seen extends Sight { at: number[]; each: number[] }
export interface Spell { text: string; spaces: number[] }
interface Word extends Sight { l: number; r: number } // l, r: its two ends along the writing
interface Thread { s: Word[]; vx: number; vy: number }

const dist = (a: string, b: string) => { const p = plain(a), q = plain(b); if (p === q) return 0; if (!p || !q) return 1; let r = Array.from({ length: q.length + 1 }, (_, i) => i); for (let i = 1; i <= p.length; i++) { const n = [i]; for (let j = 1; j <= q.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (p[i - 1] === q[j - 1] ? 0 : twins.has(p[i - 1] + q[j - 1]) ? 0.4 : 1)); r = n; } return r[q.length] / Math.max(p.length, q.length); };
const twins = new Set('il li 1l l1 1i i1 o0 0o s5 5s ce ec uv vu nh hn rn nr gq qg oc co tf ft'.split(' '));

/** A line cut into its words, each with its own place. */
export const wordsOf = (s: Seen, spell: (s: Seen) => Spell): Word[] => {
  const { text, spaces } = spell(s), ws = text.split(' ').filter(Boolean); if (!ws.length) return [];
  const pad = Math.min(s.w * 0.2, s.h * 0.16), a = pad / s.w, z = 1 - a, cuts = spaces.length === ws.length - 1 ? spaces : ws.slice(1).map((_, i) => (ws.slice(0, i + 1).join(' ').length + 0.5) / text.length), c = Math.cos(s.a), q = Math.sin(s.a), gap = Math.min(0.09, (s.h * 0.1) / s.w);
  return ws.map((w, i) => { const l = i ? cuts[i - 1] + gap : a, r = i < ws.length - 1 ? cuts[i] - gap : z, m = ((l + r) / 2 - 0.5) * s.w, k = Math.max(s.h * 0.2, (r - l) * s.w); return { t: s.t, x: s.x + m * c, y: s.y + m * q, w: k, h: s.h, a: s.a, text: w, conf: s.conf, l: 0, r: 0 }; });
};

/** The words of a line. Those that stand there already are taken out first, where their letters are; only what is left is new and cut into words. So lines that grow word by word, without spaces in what was read, come apart in the right places. */
const explain = (s: Seen, live: Thread[], names: Map<Thread, string>, spell: (s: Seen) => Spell, known: (s: string) => number): Word[] => {
  const chars = [...s.text].map((c, i) => ({ c, i, u: s.at[i] ?? (i + 0.5) / s.text.length })).filter((q) => plain(q.c)), P = chars.map((q) => plain(q.c)[0]), c = Math.cos(s.a), q = Math.sin(s.a), took: { a: number; z: number; g: Thread }[] = [];
  // A piece of a word that was read before is no reason to cut up the whole word.
  const whole = s.conf > 0.85 && known(spell(s).text) > 0.99;
  const fits = live.map((g) => ({ g, o: g.s[g.s.length - 1], n: plain(names.get(g)!) })).filter(({ g, o, n }) => n && n.length < P.length && !(whole && known(names.get(g)!) < 0.6) && o.w < s.w && (g.s.length > 1 || n.length > 2) && Math.abs(-(o.x - s.x) * q + (o.y - s.y) * c) < Math.max(s.h, o.h) * 0.6 && Math.abs(Math.log(o.h / s.h)) < 0.8).sort((a, b) => b.n.length - a.n.length);
  for (const { g, o, n } of fits) {
    const mid = ((o.x - s.x) * c + (o.y - s.y) * q) / s.w + 0.5, near = (Math.min(o.h, s.h) * (n.length > 2 ? 0.55 : 0.32)) / s.w; let pick = -1, off = near;
    for (let i = 0; i + n.length <= P.length; i++) { if (P.slice(i, i + n.length).join('') !== n || took.some((k) => i < k.z && i + n.length > k.a)) continue; const d = Math.abs((chars[i].u + chars[i + n.length - 1].u) / 2 - mid); if (d < off) { off = d; pick = i; } }
    if (pick < 0) continue; const z = pick + n.length, stray = (a: number, b: number) => b - a === 1 && !/[\dai&]/i.test(P[a]) && !(chars[a + 1] && chars[a + 1].i - chars[a].i > 1) && !(chars[a - 1] && chars[a].i - chars[a - 1].i > 1);
    const l = Math.max(0, ...took.filter((k) => k.z <= pick).map((k) => k.z)), r = Math.min(P.length, ...took.filter((k) => k.a >= z).map((k) => k.a)); if (stray(l, pick) || stray(z, r)) continue; took.push({ a: pick, z, g });
  }
  if (!took.length) return wordsOf(s, spell);
  took.sort((a, b) => a.a - b.a);
  const wide = (i: number) => (i <= 0 ? 0 : i >= chars.length ? 1 : (chars[i - 1].u + chars[i].u) / 2);
  // A word keeps the place it had, unless the line has clearly grown or shrunk: then it is where its letters are now. The height of a line that stands still is read up to a fifth differently each time, and its words must not move for that.
  const out: Word[] = took.map(({ a, z, g }) => { const o = g.s[g.s.length - 1], on = { ...o, t: s.t, text: names.get(g)!, conf: s.conf }; if (Math.abs(Math.log(s.h / o.h)) < 0.25) return on; const u0 = a ? wide(a) : 0.16 * s.h / s.w, u1 = z < chars.length ? wide(z) : 1 - 0.16 * s.h / s.w, m = ((u0 + u1) / 2 - 0.5) * s.w, w = (u1 - u0) * s.w; if (Math.abs(Math.log(w / o.w) - Math.log(s.h / o.h)) > 0.3) return on; return { ...on, x: s.x + m * c, y: s.y + m * q, w, h: s.h, a: s.a }; });
  for (let a = 0, k = 0; k <= took.length; k++) { const z = k < took.length ? took[k].a : chars.length; if (z > a) { const u0 = wide(a), u1 = wide(z), i0 = chars[a].i, i1 = chars[z - 1].i + 1, m = ((u0 + u1) / 2 - 0.5) * s.w, w = (u1 - u0) * s.w; out.push(...wordsOf({ ...s, x: s.x + m * c, y: s.y + m * q, w, text: s.text.slice(i0, i1), at: s.at.slice(i0, i1).map((u) => (u - u0) / (u1 - u0)), each: s.each.slice(i0, i1) }, spell)); } a = k < took.length ? took[k].z : a; }
  return out;
};

/** `all`: every line of every picture that was looked at. `times`: when these pictures were, also those without any writing. */
export const joinWords = (all: Seen[], times: number[], spell: (s: Seen) => Spell, words: (s: string) => number, stills: Still[] = [], whole: (part: string, left: boolean) => string | null = () => null): Glance[] => {
  const known = (s: string) => (/^\W*\d+\W*$/.test(s) ? 1 : words(s));
  const by = new Map<number, Seen[]>(), said = new Map<number, Word[]>(); for (const s of all) if (s.conf > 0.5 && plain(s.text)) by.set(s.t, [...(by.get(s.t) ?? []), s]);
  const live: Thread[] = [], done: Thread[] = [], HOLD = 0.42;
  for (const t of times) {
    for (let i = live.length - 1; i >= 0; i--) if (t - live[i].s[live[i].s.length - 1].t > HOLD) done.push(...live.splice(i, 1));
    const names = new Map(live.map((g) => [g, best(g, known)])), pairs: { g: Thread; w: Word; v: number; of?: Word }[] = [];
    // Two words read as one, because one touches the other: the one that is known already is cut off.
    const now = (by.get(t) ?? []).flatMap((s) => explain(s, live, names, spell, known)); for (const w of now) { const c = (Math.abs(Math.cos(w.a)) * w.w) / 2, left = w.x - c < 0.015, right = w.x + c > 0.985; if (left !== right && w.conf > 0.8) w.text = whole(w.text, left) ?? w.text; } said.set(t, now);
    for (const g of live) { const o = g.s[g.s.length - 1], dt = t - o.t, px = o.x + g.vx * dt, py = o.y + g.vy * dt, name = names.get(g)!, full = plain(name);
      for (const w of now) {
        const h = Math.max(o.h, w.h), k = Math.abs(Math.log(w.h / o.h)), dx = Math.min(Math.abs(w.x - px), Math.abs(w.x - o.x)), dy = Math.min(Math.abs(w.y - py), Math.abs(w.y - o.y)), far = Math.hypot(dx, dy) / h, d = Math.min(dist(w.text, name), dist(w.text, o.text) + 0.05);
        // Half covered: a piece of the word where the word stood.
        const bit = plain(w.text); if (d > 0.2 && bit.length > 1 && bit.length < full.length && bit.length >= full.length * 0.35 && full.includes(bit) && dy < h * 0.35 && k < 0.5 && Math.abs(w.x - o.x) + w.w / 2 < o.w / 2 + h * 0.3) { pairs.push({ g, w: { ...w, x: o.x, y: o.y, w: o.w, h: o.h, text: name, conf: 0.2 }, v: 0.9, of: w }); continue; }
        if (k > 0.7 || Math.abs(w.a - o.a) > 0.35 || d > 0.55) continue;
        if (d > 0.34 && w.conf > 0.9 && o.conf > 0.9 && known(w.text) > 0.9 && known(name) > 0.9) continue; // another word in the same place
        if (d > 0.01 && known(w.text) > 0.9 && known(name) > 0.9 && w.conf > 0.93 && o.conf > 0.9 && !twinsOnly(w.text, name)) continue;
        if (far > (d < 0.15 ? 1.3 : 0.5) || (dt > 0.2 && far > 0.5)) continue;
        // It stood still for a while and is somewhere else at once, by the length of a letter or more along the line: the line was set anew.
        // It stood still, and in the next picture it is much smaller or larger in another place: these are the same words of another scene.
        const p2 = g.s[g.s.length - 2]; if (p2 && dt < 0.15 && o.conf > 0.9 && w.conf > 0.9 && Math.hypot(o.x - p2.x, o.y - p2.y) < h * 0.15 && Math.abs(Math.log(o.h / p2.h)) < 0.12 && Math.hypot(w.x - o.x, w.y - o.y) > h * 0.9 && (Math.abs(w.w - o.w) > h * 0.6 || k > 0.3)) continue;
        const o2 = g.s[g.s.length - 2], o3 = g.s[g.s.length - 3]; if (o3 && h > 0.045 && o.conf > 0.5 && w.conf > 0.5 && dt < 0.25 && Math.abs(o.x - o2.x) + Math.abs(o2.x - o3.x) + Math.abs(o.y - o3.y) < h * 0.12 && Math.abs(w.x - o.x) > h * 0.4 && Math.abs(w.w - o.w) < h * 0.35) continue;
        pairs.push({ g, w, v: 2 - d * 2 - far * 0.6 - k });
      } }
    // Three words or more stood still, and in the next picture not one of them is where it was, and what is left of them went its own way: everything was set anew, nothing goes on.
    { const calm = live.filter((g) => { const o = g.s[g.s.length - 1], p = g.s[g.s.length - 2]; return p && t - o.t < 0.15 && o.conf > 0.8 && p.conf > 0.8 && Math.hypot(o.x - p.x, o.y - p.y) < o.h * 0.15; }).map((g) => g.s[g.s.length - 1]), stays = (o: Word) => now.some((w) => Math.hypot(w.x - o.x, w.y - o.y) < o.h * 0.4 && Math.abs(Math.log(w.h / o.h)) < 0.3 && dist(w.text, o.text) < 0.6);
      if (calm.length > 2 && !calm.some(stays)) { const went = calm.flatMap((o) => { const w = now.find((w) => dist(w.text, o.text) < 0.3); return w ? [[w.x - o.x, w.y - o.y, o.h]] : []; }); if (went.length && went.length < calm.length * 0.9 && !(went.length > 1 && went.every((v) => Math.hypot(v[0] - went[0][0], v[1] - went[0][1]) < v[2] * 0.4))) { pairs.length = 0; done.push(...live.splice(0)); } } }
    const gs = new Set<Thread>(), ws = new Set<Word>(); for (const { g, w, of } of pairs.sort((a, b) => b.v - a.v)) if (!gs.has(g) && !ws.has(of ?? w)) { gs.add(g); ws.add(of ?? w); const o = g.s[g.s.length - 1], dt = Math.max(1e-3, t - o.t), m = Math.hypot(w.x - o.x, w.y - o.y) > w.h * 0.15 ? 0.7 : 0; g.vx = ((w.x - o.x) / dt) * m; g.vy = ((w.y - o.y) / dt) * m; g.s.push(w); }
    for (const w of now) if (!ws.has(w)) live.push({ s: [w], vx: 0, vy: 0 });
  }
  done.push(...live);
  // Letters can be seen before and after the pictures in which they could be read: half covered, blurred or faint.
  const step = Math.min(0.1, ...times.slice(1).map((t, i) => t - times[i]).filter((d) => d > 0.05)), shot = (t: number) => stills.findIndex((q) => Math.abs(q.t - t) < step * 0.4);
  // Another word stands there by then.
  const taken = (own: Word[], o: Sight) => (said.get(o.t) ?? []).some((w) => w.conf > 0.9 && known(w.text) > 0.9 && Math.abs(w.x - o.x) < Math.min(w.w, o.w) * 0.5 && Math.abs(w.y - o.y) < o.h * 0.5 && dist(w.text, own[own.length >> 1].text) > 0.3);
  if (stills.length) for (const { s } of done) { const sure = s.filter((q) => q.conf > 0.8); if (sure.length < 2 && s.length > 3) continue; for (const dir of [-1, 1]) for (let q: Word = dir < 0 ? s[0] : s[s.length - 1], i = shot(q.t), q0 = q, i0 = i; i >= 0 && stills[i + dir] && Math.abs(stills[i + dir].t - q.t) < step * 1.5;) { if (Math.abs(stills[i + dir].t - q0.t) > 0.5) break; const o = spot(stills[i0], q0, stills[i + dir], q, 0.82); if (!o || taken(s, o)) break; const w = { ...q0, ...o, text: q0.text, conf: 0.1 } as Word; if (dir < 0) s.unshift(w); else s.push(w); q = w; i += dir; } }
  // Half the way to the next picture that was looked at: the word came or went somewhere in between.
  const at = new Map(times.map((t, i) => [t, i])), from = (t: number) => { const i = at.get(t)!; return i > 0 ? Math.max(t - 0.1, (t + times[i - 1]) / 2 - 0.03) : t < 0.12 ? 0 : t; } /* it was there a blink before it could be read */, to = (t: number) => { const i = at.get(t)!; return i < times.length - 1 ? Math.min(t + 0.1, (t + times[i + 1]) / 2) : t; };
  // Poor readings are not words, but they may be the first or last sight of one.
  const poor = new Set<Glance>(), all1: Glance[] = done.flatMap((g) => {
    const text = best(g, known), n = plain(text).length, good = g.s.filter((q) => dist(q.text, text) < 0.01), conf = Math.max(0, ...good.map((q) => q.conf)), a = from(g.s[0].t), z = to(g.s[g.s.length - 1].t), long = z - a, k = known(text); if (!n) return [];
    if (n === 1 && !/[\dai]/i.test(plain(text))) return [];
    const out: Glance = { text, conf, from: a, to: z, sights: g.s, best: [...good].sort((p, q) => q.conf - p.conf) }, weak = () => { if (n < 2 || !good.length) return []; poor.add(out); return [out]; };
    if (conf < (n === 1 ? 0.8 : n === 2 ? 0.8 : 0.72)) return weak();
    if (long < ((k > 0.95 && conf > (n > 1 ? 0.9 : 0.96)) ? 0.03 : k > 0.6 ? 0.095 : 0.22)) return weak();
    if (k < 0.6 && !/\d/.test(text) && (conf < 0.88 || good.length < (conf > 0.95 && n > 5 ? 2 : 3))) return weak();
    return [out];
  });
  return lines(stitched(once(absorb(all1, known, poor).filter((g) => !poor.has(g)), known), known), known);
};
/** How far `bit` is from the piece of `whole` that is most like it: 0 the same letters, 1 none of them. */
export const inPart = (bit: string, whole: string) => { const p = plain(bit), q = plain(whole); if (!p || !q) return 1; let r = new Array<number>(q.length + 1).fill(0); for (let i = 1; i <= p.length; i++) { const n = [i]; for (let j = 1; j <= q.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (p[i - 1] === q[j - 1] ? 0 : twins.has(p[i - 1] + q[j - 1]) ? 0.4 : 1)); r = n; } return Math.min(...r) / p.length; };
/** A word that comes or goes is read in pieces or wrongly for a picture or two. What stood in the place of a word that was read well, right before or after it, and looks like a part of it, was that word. */
const absorb = (all: Glance[], known: (s: string) => number, poor: Set<Glance>): Glance[] => {
  const worth = (g: Glance) => (poor.has(g) ? 0.1 : 1) * plain(g.text).length * g.best.length * (0.3 + 0.7 * known(g.text)) * g.conf, left = [...all].sort((a, b) => worth(b) - worth(a));
  for (const a of left) if (!poor.has(a)) for (let again = true; again;) {
    again = false;
    for (const b of left) {
      if (b === a || worth(b) > worth(a) || plain(a.text).length < 3 || (known(a.text) < 0.9 && (a.best.length < 3 || a.conf < 0.95)) || (plain(b.text).length < 2 && (b.from < a.from - 0.12 || b.to > a.to + 0.12))) continue; const before = b.from < a.from - 0.02, after = b.to > a.to + 0.02, apart = Math.max(b.from - a.to, a.from - b.to); if (apart > 0.12) continue;
      const near = (s: Sight[], t: number) => s.reduce((p, q) => (Math.abs(q.t - t) < Math.abs(p.t - t) ? q : p)), q = near(b.sights, before ? b.to : b.from), p = near(a.sights, q.t), h = Math.max(p.h, q.h), c = Math.cos(p.a), n = Math.sin(p.a), u = (q.x - p.x) * c + (q.y - p.y) * n, v = -(q.x - p.x) * n + (q.y - p.y) * c;
      if (Math.abs(v) > h * 0.45 || Math.abs(Math.log(p.h / q.h)) > 0.55 || Math.abs(u) + q.w / 2 > p.w / 2 + h * 0.45) continue;
      const off = inPart(b.text, a.text), bits = plain(b.text).length, sure = known(b.text) > 0.9 && b.conf > 0.9 && b.best.length > (bits < 4 ? 0 : 1); if (off > (poor.has(b) ? 0.34 : sure ? 0.01 : bits < 3 ? 0.4 : 0.5) || (sure && bits > plain(a.text).length * 0.8)) continue;
      if (before) { a.from = Math.min(a.from, b.from); a.sights = [...b.sights.filter((s) => s.t < a.sights[0].t - 1e-6).map((s) => ({ ...p, t: s.t, conf: 0.2 })), ...a.sights]; } if (after) { a.to = Math.max(a.to, b.to); const z = a.sights[a.sights.length - 1].t; a.sights = [...a.sights, ...b.sights.filter((s) => s.t > z + 1e-6).map((s) => ({ ...p, t: s.t, conf: 0.2 }))]; }
      left.splice(left.indexOf(b), 1); again = true; break;
    }
  }
  return left;
};
/** The same word followed twice, because something drawn over it or the edge of the picture had it read in two ways. The way that was read letter by letter in more pictures stays. */
const once = (all: Glance[], known: (s: string) => number): Glance[] => {
  const said = (g: Glance) => g.sights.filter((q) => q.conf > 0.85 && plain(q.text) === plain(g.text)).length, left = [...all].sort((a, b) => said(b) - said(a) || known(b.text) - known(a.text) || b.conf - a.conf);
  for (let i = 0; i < left.length; i++) for (let j = left.length - 1; j > i; j--) {
    const a = left[i], b = left[j], lap = Math.min(a.to, b.to) - Math.max(a.from, b.from); if (plain(a.text).length < 4 || dist(a.text, b.text) > 0.34 || lap < Math.min(a.to - a.from, b.to - b.from) * 0.6) continue;
    const mid = (Math.max(a.from, b.from) + Math.min(a.to, b.to)) / 2, at = (g: Glance) => g.sights.reduce((p, q) => (Math.abs(q.t - mid) < Math.abs(p.t - mid) ? q : p)), p = at(a), q = at(b); if (Math.abs(p.x - q.x) > Math.min(p.w, q.w) * 0.3 || Math.abs(p.y - q.y) > Math.min(p.h, q.h) * 0.45) continue;
    a.sights = [...b.sights.filter((o) => o.t < a.sights[0].t - 1e-6), ...a.sights, ...b.sights.filter((o) => o.t > a.sights[a.sights.length - 1].t + 1e-6)]; a.from = Math.min(a.from, b.from); a.to = Math.max(a.to, b.to); left.splice(j, 1);
  }
  return left;
};
/** A line whose ends were never read in one picture, because something hid now the one and now the other: OLD HOU and HOUSE are OLD HOUSE. */
const stitched = (all: Glance[], known: (s: string) => number): Glance[] => {
  const left = [...all];
  for (let i = 0; i < left.length; i++) for (let j = 0; j < left.length; j++) {
    const a = left[i], b = left[j]; if (i === j || a.text.includes(' ') || b.text.includes(' ') || Math.min(a.to, b.to) - Math.max(a.from, b.from) < Math.max(a.to - a.from, b.to - b.from) * 0.7) continue; const p = plain(a.text), q = plain(b.text); let n = Math.min(p.length, q.length) - 1; while (n > 2 && !p.endsWith(q.slice(0, n))) n--; if (n < 3) continue;
    const near = (t: number) => a.sights.reduce((u, v) => (Math.abs(v.t - t) < Math.abs(u.t - t) ? v : u)), s = b.best[0], o = near(s.t); if (Math.abs(s.y - o.y) > s.h * 0.35 || Math.abs(Math.log(s.h / o.h)) > 0.35 || o.x - o.w / 2 > s.x - s.w / 2 - s.h * 0.2 || Math.abs(s.a) > 0.1) continue;
    const head = [...a.text].slice(0, p.length - n).join(''), wide = (v: Sight): Sight => { const u = near(v.t), l = Math.min(u.x - u.w / 2, v.x - v.w / 2), r = v.x + v.w / 2; return { ...v, x: (l + r) / 2, w: r - l }; };
    left[j] = { ...b, text: known(b.text) > 0.9 ? `${head} ${b.text}` : head + b.text, conf: Math.min(a.conf, b.conf), from: Math.min(a.from, b.from), to: Math.max(a.to, b.to), sights: b.sights.map(wide), best: b.best.map(wide) }; left.splice(i, 1); i--; break;
  }
  return left;
};
const twinsOnly = (a: string, b: string) => { const p = plain(a), q = plain(b); return p.length === q.length && [...p].every((c, i) => c === q[i] || twins.has(c + q[i])); };
/** What a thread says: every picture votes, surer ones and known words more. */
const best = (g: Thread, known: (s: string) => number): string => { const v = new Map<string, { n: number; ways: Map<string, number> }>(); for (const q of g.s.length > 24 ? g.s.slice(-24) : g.s) { const k = plain(q.text), e = v.get(k) ?? { n: 0, ways: new Map<string, number>() }, p = q.conf ** 3 * (0.6 + 0.4 * known(q.text)); e.n += p; e.ways.set(q.text, (e.ways.get(q.text) ?? 0) + p); v.set(k, e); } const top = [...v.values()].sort((a, b) => b.n - a.n)[0]; return [...top.ways].sort((a, b) => b[1] - a[1] || 0)[0][0].replace(/(\p{L}{2})['’`](?!(?:s|t|d|m|re|ve|ll|em|er|all|clock|n)\b)(?=\p{L})/giu, '$1'); }; // a line drawn through a word is read as a mark between its letters

/** Words of one line that come and go together become one text again. */
const lines = (words: Glance[], known: (s: string) => number): Glance[] => {
  const left = [...words].sort((a, b) => a.best[0].x - b.best[0].x), out: Glance[] = [];
  while (left.length) {
    const row = [left.shift()!]; let more = true;
    while (more) { more = false; const e = row[row.length - 1], p = e.best[0]; let pick = -1, near = 1e9;
      for (const [i, w] of left.entries()) { const q = w.best[0], h = Math.max(p.h, q.h); if (Math.abs(w.from - row[0].from) > 0.11 || Math.abs(w.to - row[0].to) > 0.11 || Math.abs(Math.log(p.h / q.h)) > 0.4 || Math.abs(p.a - q.a) > 0.12) continue; const c = Math.cos(p.a), s = Math.sin(p.a), u = (q.x - p.x) * c + (q.y - p.y) * s, v = -(q.x - p.x) * s + (q.y - p.y) * c, gap = u - (p.w + q.w) / 2; if (Math.abs(v) > h * 0.35 || gap < -h * 0.35 || gap > h * 0.75) continue; if (gap < near) { near = gap; pick = i; } }
      if (pick >= 0) { row.push(left.splice(pick, 1)[0]); more = true; } }
    if (row.length === 1) { out.push(row[0]); continue; }
    const by = row.map((w) => new Map(w.sights.map((s) => [s.t, s]))), sights = [...by[0].keys()].filter((t) => by.every((m) => m.has(t))).map((t) => { const l = by.map((m) => m.get(t)!), a = l[0], z = l[l.length - 1], c = Math.cos(a.a), s = Math.sin(a.a), x0 = a.x - (a.w / 2) * c, y0 = a.y - (a.w / 2) * s, x1 = z.x + (z.w / 2) * c, y1 = z.y + (z.w / 2) * s; return { t, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.hypot(x1 - x0, y1 - y0), h: Math.max(...l.map((q) => q.h)), a: a.a, text: l.map((q) => q.text).join(' '), conf: Math.min(...l.map((q) => q.conf)) }; });
    if (!sights.length) { out.push(...row); continue; } const text = row.reduce((a, w) => { const b = a.split(' ').pop()!; return !a ? w.text : plain(b + w.text).length > 4 && known(b + w.text) > 0.99 && Math.min(known(b), known(w.text)) < 0.5 ? a + w.text : `${a} ${w.text}`; } /* fi, gured: one word */, ''), good = sights.filter((s) => plain(s.text) === plain(text));
    out.push({ text, conf: Math.min(...row.map((w) => w.conf)), from: Math.min(...row.map((w) => w.from)), to: Math.max(...row.map((w) => w.to)), sights, best: (good.length ? good : sights).sort((p, q) => q.conf - p.conf), parts: row });
  }
  // The boxes of the finder reach a little past the letters; everything after this counts on that.
  const wider = (q: Sight): Sight => ({ ...q, w: q.w + q.h * 0.32 }); return out.map((g) => { const m = new Map(g.sights.map((q) => [q, wider(q)])); return { ...g, ...(g.parts ? { parts: g.parts.map((q) => ({ ...q, sights: q.sights.map(wider) })) } : {}), sights: g.sights.map((q) => m.get(q)!), best: g.best.map((q) => m.get(q) ?? wider(q)) }; }).sort((a, b) => a.from - b.from);
};
