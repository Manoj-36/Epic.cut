// How English words are said: a list of words (the CMU Pronouncing Dictionary, BSD), and rules for what is not in it.
/** One letter for each sound of the list; a digit before a vowel says how strongly it is said. */
const SAID: Record<string, string> = { a: 'ɑ', q: 'æ', x: 'ʌ', c: 'ɔ', w: 'W', y: 'I', e: 'ɛ', r: 'ɜɹ', i: 'ɪ', E: 'A', I: 'i', o: 'O', O: 'Y', u: 'ʊ', U: 'u', b: 'b', C: 'ʧ', d: 'd', D: 'ð', f: 'f', g: 'ɡ', h: 'h', J: 'ʤ', k: 'k', l: 'l', m: 'm', n: 'n', N: 'ŋ', p: 'p', R: 'ɹ', s: 's', S: 'ʃ', t: 't', T: 'θ', v: 'v', W: 'w', Y: 'j', z: 'z', Z: 'ʒ' };
export const LOUD: Record<string, string> = { AA: 'a', AE: 'q', AH: 'x', AO: 'c', AW: 'w', AY: 'y', EH: 'e', ER: 'r', IH: 'i', EY: 'E', IY: 'I', OW: 'o', OY: 'O', UH: 'u', UW: 'U' };
export const HARD: Record<string, string> = { B: 'b', CH: 'C', D: 'd', DH: 'D', F: 'f', G: 'g', HH: 'h', JH: 'J', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'N', P: 'p', R: 'R', S: 's', SH: 'S', T: 't', TH: 'T', V: 'v', W: 'W', Y: 'Y', Z: 'z', ZH: 'Z' };
/** Small words are said without weight. */
const SMALL: Record<string, string> = { a: 'ɐ', the: 'ðə', and: 'ænd', to: 'tə', of: 'ʌv', in: 'ɪn', is: 'ɪz', it: 'ɪt', for: 'fɔɹ', on: 'ˌɔn', at: 'æt', as: 'æz', an: 'æn', or: 'ɔɹ', i: 'ˌI', you: 'ju', he: 'hi', she: 'ʃi', we: 'wi', they: 'ðA', my: 'mI', your: 'jʊɹ', his: 'hɪz', her: 'hɜɹ', its: 'ɪts', our: 'ˌWəɹ', their: 'ðɛɹ', was: 'wʌz', were: 'wɜɹ', are: 'ɑɹ', be: 'bi', been: 'bɪn', has: 'hæz', have: 'hæv', had: 'hæd', with: 'wɪð', from: 'fɹʌm', by: 'bI', that: 'ðæt', this: 'ðɪs', but: 'bʌt', can: 'kæn', will: 'wɪl', if: 'ɪf', than: 'ðæn', so: 'sˌO', do: 'dˈu' };
const NAMES: Record<string, string> = { a: 'ˈA', b: 'bˈi', c: 'sˈi', d: 'dˈi', e: 'ˈi', f: 'ˈɛf', g: 'ʤˈi', h: 'ˈAʧ', i: 'ˈI', j: 'ʤˈA', k: 'kˈA', l: 'ˈɛl', m: 'ˈɛm', n: 'ˈɛn', o: 'ˈO', p: 'pˈi', q: 'kjˈu', r: 'ˈɑɹ', s: 'ˈɛs', t: 'tˈi', u: 'jˈu', v: 'vˈi', w: 'dˈʌbəlju', x: 'ˈɛks', y: 'wˈI', z: 'zˈi' };
/** From the list's short writing to the signs of the voice. */
const signs = (s: string) => { let o = ''; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c >= '0' && c <= '2') { const v = s[++i], x = SAID[v]; o += c === '0' ? (v === 'x' ? 'ə' : v === 'r' ? 'əɹ' : x) : (c === '1' ? 'ˈ' : 'ˌ') + x; } else o += SAID[c]; } return o; };
/** What an ending adds, in the list's writing, after how the word itself ends. Also used to leave such words out of the list. */
export const ENDS: [string, (s: string) => string][] = [
  ["'s", (s) => s + (/[szSZCJ]$/.test(s) ? '0iz' : /[ptkfT]$/.test(s) ? 's' : 'z')], ['s', (s) => s + (/[szSZCJ]$/.test(s) ? '0iz' : /[ptkfT]$/.test(s) ? 's' : 'z')], ['es', (s) => s + (/[szSZCJ]$/.test(s) ? '0iz' : 'z')],
  ['ed', (s) => s + (/[td]$/.test(s) ? '0id' : /[pkfTsSC]$/.test(s) ? 't' : 'd')], ['d', (s) => s + (/[td]$/.test(s) ? '0id' : /[pkfTsSC]$/.test(s) ? 't' : 'd')], ['ing', (s) => `${s}0iN`], ['er', (s) => `${s}0r`], ['ers', (s) => `${s}0rz`], ['ly', (s) => `${s}l0I`], ['ness', (s) => `${s}n0xs`],
];
/** A word without one of its endings, and the ending's sound. */
export const parted = (w: string, has: (w: string) => string | undefined): string | undefined => {
  for (const [e, add] of ENDS) { if (!w.endsWith(e) || w.length - e.length < 2) continue; const b = w.slice(0, -e.length), l = [b]; if (e === 'ing' || e === 'ed' || e === 'er' || e === 'ers') { l.push(`${b}e`); if (b.at(-1) === b.at(-2)) l.push(b.slice(0, -1)); } if (e === 'es' && b.endsWith('i')) l.unshift(`${b.slice(0, -1)}y`); if (e === 'ed' && b.endsWith('i')) l.unshift(`${b.slice(0, -1)}y`); for (const x of l) { const s = has(x); if (s) return add(s); } }
};
/** Letters by rule, the longest first. For names and new words; not always right, but it can be understood. */
const RULES: [RegExp, string][] = ([['tion', 'S0xn'], ['sion', 'Z0xn'], ['ough', '1c'], ['augh', '1c'], ['eigh', '1E'], ['igh', '1y'], ['tch', 'C'], ['sch', 'sk'], ['dge', 'J'], ['oor', '1cR'], ['ear', '1iR'], ['eer', '1iR'], ['air', '1eR'], ['our', '1cR'], ['che$', 'S'], ['ph', 'f'], ['ch', 'C'], ['sh', 'S'], ['th', 'T'], ['wh', 'W'], ['ck', 'k'], ['ng$', 'N'], ['ng(?=[^aeiouy])', 'N'], ['nk', 'Nk'], ['qu', 'kW'], ['kn(?=.)', 'n'], ['ee', '1I'], ['ea', '1I'], ['oo', '1U'], ['oa', '1o'], ['ou', '1w'], ['ow$', '1o'], ['ow', '1w'], ['oi', '1O'], ['oy', '1O'], ['ai', '1E'], ['ay', '1E'], ['ei', '1E'], ['ey$', '0I'], ['au', '1c'], ['aw', '1c'], ['ew', '1U'], ['ie$', '0I'], ['ie', '1I'], ['ar', '1aR'], ['or', '1cR'], ['er', '0r'], ['ir', '1r'], ['ur', '1r'], ['aa', '1a'], ['a(?=[^aeiouy]e$)', '1E'], ['i(?=[^aeiouy]e$)', '1y'], ['o(?=[^aeiouy]e$)', '1o'], ['u(?=[^aeiouy]e$)', '1U'], ['e$', ''], ['a$', '0x'], ['i$', '0I'], ['o$', '1o'], ['u$', '1U'], ['y$', '0I'], ['bb', 'b'], ['cc', 'k'], ['dd', 'd'], ['ff', 'f'], ['gg', 'g'], ['ll', 'l'], ['mm', 'm'], ['nn', 'n'], ['pp', 'p'], ['rr', 'R'], ['ss', 's'], ['tt', 't'], ['zz', 'z'], ['c(?=[eiy])', 's'], ['g(?=[eiy])', 'J'], ['a', '1q'], ['b', 'b'], ['c', 'k'], ['d', 'd'], ['e', '1e'], ['f', 'f'], ['g', 'g'], ['h', 'h'], ['i', '1i'], ['j', 'J'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['o', '1a'], ['p', 'p'], ['q', 'k'], ['r', 'R'], ['s', 's'], ['t', 't'], ['u', '1x'], ['v', 'v'], ['w', 'W'], ['x', 'ks'], ['y', '0i'], ['z', 'z']] as [string, string][]).map(([r, s]) => [new RegExp(`^(?:${r})`), s]);
const byRule = (w: string) => { let o = '', at = 0, heavy = false; while (at < w.length) { const rest = w.slice(at); let hit = false; for (const [r, s] of RULES) { const m = r.exec(rest); if (!m) continue; o += heavy ? s.replace('1', '0') : s; heavy ||= s.includes('1'); at += m[0].length; hit = true; break; } if (!hit) at++; } return o; };

export interface Sounds { word(w: string): string }
/** `list`: one word a line and its sounds after a space, in order; what a word shares with the one before it is only counted. */
export class Latin implements Sounds {
  private known = new Map<string, string>();
  constructor(list = '') { let was = ''; for (const l of list.split('\n')) { const i = l.indexOf(' '); if (i < 1) continue; was = was.slice(0, l.charCodeAt(0) - 48) + l.slice(1, i); this.known.set(was, l.slice(i + 1)); } }
  get size() { return this.known.size; }
  private find = (w: string): string | undefined => this.known.get(w);
  word(said: string): string {
    const w = said.toLowerCase().replace(/^'+|'+$/g, ''); if (!w) return ''; if (SMALL[w]) return SMALL[w];
    const own = this.known.get(w); if (own && !/^[A-Z]{2,3}$/.test(said)) return signs(own); if ((/^[A-Z]{2,5}$/.test(said) && (said.length < 4 || !/[AEIOU]/.test(said))) || !/[aeiouy]/.test(w)) return [...w].map((c) => NAMES[c] ?? '').join(' ').replace(/ /g, '');
    if (own) return signs(own); const p = parted(w, this.find); if (p) return signs(p);
    for (let i = w.length - 3; i > 2; i--) { const a = this.known.get(w.slice(0, i)), b = this.known.get(w.slice(i)); if (a && b) return signs(a + b.replace(/1/g, '2')); }
    return signs(byRule(w));
  }
}
