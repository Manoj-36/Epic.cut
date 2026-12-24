// Puts the spaces of a Latin line in the right place and mends a word that is almost certain. What the eye sees comes first: the
// gaps between the letters, measured against the other gaps of the same line, so tight setting does no harm. A list of about
// 40000 common English words (SCOWL, see english.LICENCE.txt) only tips the scale where a gap could be either, and says which of two
// look-alike letters it was. It never makes up a word: names and other languages stay as they were read.
import english from './english.txt?url';
import { fetchFile } from './files.ts';

/** One letter as it was read: how sure, and how wide the empty space before it is, as a share of the line's height. `said`: the reader saw a space there; `x`: where the space lies. */
export interface Sign { c: string; sure: number; gap: number; said: boolean; x: number }
export interface Spelt { text: string; spaces: number[]; known: number; sure: boolean; maybe: string } // spaces: `x` of each space; known: share of the letters that are in words of the list; sure: no gap was a close call; maybe: the same with lost or doubled letters mended, to be checked against the picture, or nothing

const TWIN: Record<string, string> = { I: 'l', l: 'i', i: 'lj', '1': 'li', '0': 'o', '5': 's', '|': 'li', '!': 'il', c: 'oe', o: 'ce', e: 'co', u: 'v', v: 'u', n: 'hr', h: 'nb', t: 'f', f: 't', a: 'o', g: 'q', q: 'g', r: 'n', j: 'i' };
const HARD = 'Il1|0!5';
/** The words that hold sentences together: they are everywhere, so they are the likelier guess. */
const GLUE = new Set("the you and is it to of in a i that for with your my we are was this not be on at have as they he she but from or by what all when so if will can just me do there their one how get out up go now no more it's don't i'm that's isn't can't you're".split(' '));
const SHORT = "isn't aren't wasn't weren't don't doesn't didn't can't couldn't won't wouldn't shouldn't haven't hasn't hadn't it's that's there's here's what's who's let's i'm i've i'll i'd you're you've you'll you'd he's she's we're we've we'll they're they've they'll".split(' ');
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** A list of words as a tree of letters. `t`: a word ends here, and how common it is. */
interface Twig { on: Map<string, Twig>; t?: number }

export class Lexicon {
  private list = new Map<string, number>();
  constructor(packed: string) { packed.split('\n\n').forEach((part, k) => { let p = ''; for (const l of part.split('\n')) if (l) { p = p.slice(0, parseInt(l[0], 36)) + l.slice(1); this.list.set(p, k); } }); }
  static async open(base: string) { return new Lexicon(new TextDecoder().decode(await fetchFile(base, english))); }

  add(words: string[]) { for (const t of words) for (const w of t.split(/\s+/)) { const k = bare(w); if (k.length > 2 && !this.list.has(k)) this.list.set(k, 1); } return this; }
  has(w: string): boolean { return this.price(w) < 3; }
  /** What a word costs: a common one little, an unknown one more with every letter. */
  private price(word: string): number {
    const raw = word.replace(/['’](s|t|re|ve|ll|d|m)$/i, ''), w = bare(raw); if (!w) return 1.5; if (w === 'i' || w === 'a') return 1.4;
    if (/^\d+$/.test(w) || /^\d+(st|nd|rd|th|k|x|am|pm|s)$/.test(w)) return 1.4;
    const t = this.list.get(w); if (t !== undefined) return 1.2 + t * 0.4 + (t && w.length < 3 ? 1 : 0) + (t === 2 && w.length < 4 ? 0.7 : 0);
    const bent = w.length > 5 && /^(.+([b-df-hj-np-tv-z]))\2(ed|ing|er)$/.exec(w); if (bent && this.list.has(bent[1])) return 2.4; // scam, scammed: not every form is on the list
    return 3 + 0.45 * w.length;
  }
  /** The word of which the picture's edge cut off a letter or two: the only common one that ends (`left`) or starts with what is left of it. */
  whole(part: string, left: boolean): string | null {
    const w = bare(part); if (w.length < 3 || w.length !== part.length || this.has(w)) return null; let only = '';
    for (const [k, t] of this.list) if (t < 2 && k.length > w.length && k.length < w.length + 3 && (left ? k.endsWith(w) : k.startsWith(w))) { if (only) return null; only = k; }
    return only ? (part === part.toUpperCase() ? only.toUpperCase() : only) : null;
  }
  /** Share of the letters of a text that belong to words of the list. Numbers are neither here nor there: patterns look like them. */
  known(text: string): number { let k = 0, n = 0; for (const w of text.split(/\s+/)) { const c = bare(w), b = /^\d+$/.test(c) ? c.length / 2 : c.length; n += c.length; if (this.has(w) && (c.length > 1 || /^[ai\d]$/i.test(c))) k += b; } return n ? k / n : 0; }

  /** A word of the list that differs only in letters which look alike and were not read surely. Null when there is none, or more than one. */
  private mend(s: Sign[]): string | null {
    const word = s.map((q) => q.c).join(''); if (word === 'l' || word === '|') return 'i'; if (s.length < 2 || this.has(word) || /^\W*[A-Z]?[a-z]*\d+\W*$/.test(word)) return null;
    const hard = s.filter((q) => HARD.includes(q.c)).length, found = new Set<string>(), upper = word === word.toUpperCase() && /[A-Z]{2}/.test(word);
    // In tight setting the reader sees an n between a letter and the m that follows it, and a v beside a w: `canme`, `ovwn`.
    for (const [two, one] of [[/(?<=[a-z])nm/i, 'm'], [/vw|wv/i, 'w']] as const) if (two.test(word)) { const t = word.replace(two, upper ? one.toUpperCase() : one); if (t.length > 2 && this.has(t)) return t; }
    const go = (i: number, left: number, out: string) => {
      if (found.size > 1) return; if (i === s.length) { if (left < 3 && this.has(out)) found.add(out); return; }
      const q = s[i]; go(i + 1, left, out + q.c); if (!left) return;
      const easy = HARD.includes(q.c); if (!easy && (q.sure > 0.93 || s.length < 5)) return;
      for (const t of TWIN[q.c] ?? TWIN[q.c.toLowerCase()] ?? '') go(i + 1, left - 1, out + (upper ? t.toUpperCase() : t));
    };
    go(0, Math.min(2, Math.max(1, hard)), ''); if (found.size !== 1) return null; const w = [...found][0]; return bare(w).length < 2 ? null : w;
  }
  /** Thin letters get lost or doubled in tight setting. One commoner word that is right but for that, and there is no other, is worth a try. */
  private near(s: Sign[]): string | null {
    if (s.length < 3 || s.filter((q) => !/[a-z]/i.test(q.c)).length > 1) return null; const upper = s.every((q) => q.c !== q.c.toLowerCase());
    const word = s.map((q) => q.c.toLowerCase()), many = s.length > 4 ? 2 : 1, found = new Map<string, number>(), THIN = 'iltfrj';
    const go = (w: string[], sure: number[], left: number, cost: number) => {
      const t = this.list.get(w.join('')); if (t !== undefined && t <= (w.length > 7 ? 2 : w.length > 4 ? 1 : 0) && cost && cost <= (found.get(w.join('')) ?? 9)) found.set(w.join(''), cost); if (!left) return;
      for (let i = 0; i <= w.length; i++) {
        if (i) for (const c of THIN) go([...w.slice(0, i), c, ...w.slice(i)], [...sure.slice(0, i), 1, ...sure.slice(i)], left - 1, cost + 1);
        if (i < w.length && (sure[i] < 0.8 || !/[a-z]/.test(w[i]) || w[i] === w[i - 1] || (THIN.includes(w[i]) && sure[i] < 0.95))) go([...w.slice(0, i), ...w.slice(i + 1)], [...sure.slice(0, i), ...sure.slice(i + 1)], left - 1, cost + 1);
        if (w[i] === 'm') go([...w.slice(0, i), 'r', 'n', ...w.slice(i + 1)], [...sure.slice(0, i), 1, 1, ...sure.slice(i + 1)], left - 1, cost + 1); // set tightly, r and n look like an m
        if (i < w.length && (sure[i] < 0.8 || w[i] === 'l' || !/[a-z]/.test(w[i]))) for (const c of /[a-z]/.test(w[i]) ? TWIN[w[i]] ?? '' : THIN) go([...w.slice(0, i), c, ...w.slice(i + 1)], sure, left - 1, cost + 1);
      }
    };
    go(word, s.map((q) => q.sure), many, 0); const least = Math.min(...found.values()), top = [...found].filter(([, c]) => c === least); if (top.length !== 1) return null;
    return upper ? top[0][0].toUpperCase() : s[0].c === s[0].c.toUpperCase() ? top[0][0][0].toUpperCase() + top[0][0].slice(1) : top[0][0];
  }

  /** The most likely words in a row of letters. */
  spell(s: Sign[]): Spelt {
    const n = s.length; if (!n) return { text: '', spaces: [], known: 0, sure: true, maybe: '' };
    const gs = s.slice(1).map((q) => Math.max(0, q.gap)).sort((a, b) => a - b), base = gs.length ? gs[Math.floor(gs.length * 0.4)] : 0, line = base * 1.25 + 0.112;
    // How strongly each gap speaks for a space: 0 is a coin toss.
    const blind = !s.some((q) => (q.gap && !q.said) || '@#_/'.includes(q.c)); // no gap was measured: the words alone must say it
    const says = s.map((q, i) => (i ? (blind && !q.said ? (/[.,]/.test(q.c) || (/[.,]/.test(s[i - 1].c) && s[i - 2]?.c !== '.' && /[a-z]/.test(q.c)) ? -9 : -1.5) : 0) || Math.max(-7, Math.min(7, (q.gap - line) / 0.032)) + (q.said ? 1.6 : -0.6) : 0));
    // Where letters clearly stand close no word can end; only a very long row without any gap is cut anyway.
    const may = says.map((v) => v > -4); for (let k = 1, last = 0; k < n; k++) if (may[k]) last = k; else if (k - last > 20) { may[k] = true; last = k; }
    const best = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1), word: string[] = []; best[0] = 0;
    for (let j = 1; j <= n; j++) if (j === n || may[j]) for (let i = Math.max(0, j - 24); i < j; i++) {
      if (best[i] === Infinity) continue; const part = s.slice(i, j), raw = part.map((q) => q.c).join(''); let v = this.price(raw), w = raw; if (blind && v >= 3) v += Math.max(0, part.length - 7) * 0.8;
      if (v >= 3 && part.length < 16) { const m = this.mend(part); if (m) { v = this.price(m) + 1.1; w = m; } }
      let gaps = i ? -says[i] / 2 : 0; for (let k = i + 1; k < j; k++) gaps += says[k] / 2;
      const all = best[i] + v + gaps; if (all < best[j]) { best[j] = all; from[j] = i; word[j] = w; }
    }
    // With nothing but the words to go by, a short piece is taken apart only if all of its parts are words: names stay whole, and so does a short piece with a capital in front.
    if (blind) for (let j = n; j > 0;) { let i = j, odd = false; const at: number[] = []; do { at.push(i); if (this.price(word[i]) >= 3 || word[i] !== s.slice(from[i], i).map((q) => q.c).join('')) odd = true; /* a guess at a letter and a guess at a space are one too many */ i = from[i]; } while (i > 0 && !s[i].said); if (at.length > 1 && ((odd && j - i < 16) || (j - i < 12 && /[A-Z]/.test(s[i].c) && /[a-z]/.test(s[i + 1].c)))) { from[j] = i; word[j] = s.slice(i, j).map((q) => q.c).join(''); } j = i; }
    const words: string[] = [], perhaps: string[] = [], spaces: number[] = []; for (let j = n; j > 0; j = from[j]) { words.unshift(word[j]); { const e = s.slice(from[j], j), tail = /[.,!?]$/.test(e[e.length - 1].c) ? e.pop()!.c : '', m = this.has(word[j]) ? null : this.near(e); perhaps.unshift(m ? m + tail : word[j]); } if (from[j]) spaces.unshift(s[from[j]].x); }
    // A lone dot or comma at an end is a speck.
    for (const [at, cut] of [[words.length - 1, spaces.length - 1], [0, 0]] as const) if (words.length > 1 && !/[^.,'`•*-]/.test(words[at])) { words.splice(at, 1); perhaps.splice(at, 1); spaces.splice(cut, 1); }
    const text = words.join(' '); return { text, spaces, known: this.known(text), sure: says.every((v, i) => !i || Math.abs(v) > 1.8), maybe: perhaps.join(' ') === text ? '' : perhaps.join(' ') };
  }

  /** A line of running text whose tiny letters were read with slips and without spaces, put into words: every stretch of letters is laid over the words of the list, a lost, extra or wrong letter costs something, a thin or look-alike one less.
   * Only for whole sentences that are plainly English. Null if it would have to guess too much. */
  prose(line: string): string | null {
    const root = (this.tree ??= this.plant()), THIN = "iltfrj'", swap = (a: string, b: string) => (TWIN[a]?.includes(b) || TWIN[b]?.includes(a) ? 0.8 : 1.5), slip = (c: string) => (THIN.includes(c) ? 0.8 : 1.3); let slips = 0, all = 0;
    const out = line.replace(/[a-z'’][a-z'’ ]*[a-z'’]/gi, (run) => {
      const chars: { c: string; gap: boolean }[] = []; let gap = false; for (const c of run.replace(/’/g, "'")) if (c === ' ') gap = true; else { chars.push({ c, gap }); gap = false; } const n = chars.length; all += n;
      const low = chars.map((q) => q.c.toLowerCase()), best = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1), word: string[] = [], lost = new Float64Array(n + 1); best[0] = 0;
      for (let i = 0; i < n; i++) {
        if (best[i] === Infinity) continue; const base = best[i] + (i && !chars[i].gap ? 0.25 : 0);
        const put = (j: number, w: string, v: number, off: number) => { if (base + v < best[j] - 1e-9) { best[j] = base + v; from[j] = i; word[j] = w; lost[j] = off; } };
        const said = (j: number) => { let k = 0; for (let q = i + 1; q < j; q++) if (chars[q].gap) k += 0.7; return k; };
        // As it stands, known or not.
        for (let j = i + 1; j <= Math.min(n, i + 20); j++) { const w = low.slice(i, j).join(''); if (/^'|'$/.test(w)) continue; put(j, w, (SHORT.includes(w) ? 1.2 : this.has(w) && (w.length > 1 || w === 'a' || w === 'i') ? this.price(w) : 3.5 + 0.7 * w.length) - (GLUE.has(w) ? 0.6 : 0) + said(j), 0); }
        // Along the words of the list, with a slip or two.
        const go = (node: Twig, at: number, w: string, cost: number, off: number) => {
          if (node.t !== undefined && off && at > i && w.length > 2 && off <= (w.length > 7 ? 2 : 1)) put(at, w, 1.2 + node.t * 0.5 + cost + (w.length < 5 ? 0.5 : 0) - (GLUE.has(w) ? 0.6 : 0) + said(at), off);
          for (const [c, next] of node.on) { if (at < n && low[at] === c) go(next, at + 1, w + c, cost, off); if (off < 2) { if (at < n && low[at] !== c && low[at] !== "'") go(next, at + 1, w + c, cost + swap(low[at], c), off + 1); go(next, at, w + c, cost + slip(c), off + 1); } }
          if (off < 2 && at < n && at > i) go(node, at + 1, w, cost + slip(low[at]), off + 1);
        };
        go(root, i, '', 0, 0);
      }
      const words: string[] = []; for (let j = n; j > 0; j = from[j]) { const w = word[j], i = from[j], up = chars[i].c !== low[i]; slips += lost[j]; words.unshift(up && !lost[j] ? chars.slice(i, j).map((q) => q.c).join('') : up ? w[0].toUpperCase() + w.slice(1) : w); }
      return words.join(' ');
    });
    return all && slips <= Math.max(1, all * 0.14) ? out.replace(/([a-z][,.;!?])(?=[a-z])/gi, '$1 ') : null;
  }
  private tree: Twig | null = null;
  private plant(): Twig { const root: Twig = { on: new Map() }; for (const [w, t] of [...this.list, ...SHORT.map((w) => [w, 0] as [string, number])]) { if (w.length < 2 || (t > 1 && w.length < 5) || (t && w.length < 3)) continue; let q = root; for (const c of w) { let k = q.on.get(c); if (!k) q.on.set(c, (k = { on: new Map() })); q = k; } q.t = t; } return root; }

  /** The last look at the letters of a finished reading: dates in one piece, no specks round a word, and single slips that leave exactly one common word. */
  polish(text: string): string {
    return text.split('\n').map((l) => {
      const tight = l.replace(/\s+/g, ''); if (/^\d{1,4}([/.:-]\d{1,4}){1,2}$/.test(tight)) return tight;
      return l.replace(/(?<=[a-z])nmm(?=[a-z])/gi, 'mm').split(' ').map((w) => { // no word has these three in a row
        let q = w; const core = w.replace(/^[.,'`:;]+|['`]+$/g, ''); if (core !== w && /^[a-z]{2,}[.,]?$/i.test(core) && !/^['’](s|t|re|ve|ll|d|m|n)$/i.test(w)) q = w.startsWith('.') ? core.replace(/[.,]$/, '') : core;
        if (this.has(q) || !/^[a-z']{3,}$/i.test(q) || q.length > 18) return q;
        if (/^I[a-z]+$/.test(q) && this.has('l' + q.slice(1))) return 'l' + q.slice(1);
        const low = q.toLowerCase(), can = new Set<string>(), common = (x: string) => this.list.get(x) === 0;
        for (let i = 0; i <= low.length; i++) for (const c of 'iltrf') { const x = low.slice(0, i) + c + low.slice(i); if (common(x)) can.add(x); if (low[i] === "'" && this.has(low.slice(0, i) + c + low.slice(i + 1))) can.add(low.slice(0, i) + c + low.slice(i + 1)); }
        // In a longer word one doubled or wrong letter is told apart just as surely.
        if (!can.size && low.length > 5) for (let i = 0; i < low.length; i++) { const a = low.slice(0, i), b = low.slice(i + 1); if ('iltfrj'.includes(low[i]) && common(a + b)) can.add(a + b); for (let c = 97; c < 123; c++) { const x = a + String.fromCharCode(c) + b; if (common(x)) can.add(x); } }
        if (can.size !== 1 || (q !== low && q !== q.toUpperCase())) return q; const x = [...can][0]; return q === low ? x : x.toUpperCase();
      }).join(' ');
    }).join('\n');
  }
}
