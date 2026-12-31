// Reads what is said in a video and marks the moments worth a graphic: a number, a list, a question, a call to do something, things that can
// be shown, and otherwise the words that weigh most. Pure functions over timed words. No language model: lists and rules, in six languages.
import type { Said } from '../transcript.ts';
import { bare, isPlain, pictureOf } from './words.ts';

export interface Beat { a: number; b: number; ws: Said[]; end: boolean } // end: a sentence ends here
/** Parts of the talk that belong together: up to a full stop, a pause or a comma after enough words. */
export const beatsOf = (ws: Said[]): Beat[] => {
  const out: Beat[] = []; let cur: Said[] = [];
  const push = (end: boolean) => { if (cur.length) out.push({ a: cur[0].start, b: cur[cur.length - 1].end, ws: cur, end }); cur = []; };
  ws.forEach((w, i) => {
    cur.push(w); const n = ws[i + 1], gap = n ? n.start - w.end : 9, long = w.end - cur[0].start;
    if (/[.?!…।॥][”"')\]]*$/.test(w.text) || gap > 0.55) push(true); else if ((/[,;:،][”"')\]]*$/.test(w.text) && cur.length > 3) || (gap > 0.28 && long > 2.2) || long > 4.6) push(false);
  });
  push(true); return out;
};

export type Kind = 'number' | 'step' | 'ask' | 'call' | 'no' | 'yes' | 'around' | 'thing' | 'words';
/** Something worth showing. at: when its first word is said; words: what is written, as spoken; pics: things to show with the time each is named; weight: how much it matters, 0 to 1. */
export interface Find { kind: Kind; at: number; a: number; b: number; words: string[]; pics: { id: string; at: number; word: string }[]; weight: number; n?: number; num?: string; call?: string }

const set = (s: string) => new Set(s.split(/\s+/).map((w) => w.normalize('NFC')));
const ASKS = set("what why how who when where which do does did is are can could would should have ever क्या क्यों कैसे कब कहां कहाँ कौन ಏನು ಯಾಕೆ ಏಕೆ ಹೇಗೆ ಯಾವ ಯಾವಾಗ ಎಲ್ಲಿ ಯಾರು என்ன ஏன் எப்படி எப்போது எங்கே யார் ఏమిటి ఏంటి ఎందుకు ఎలా ఎప్పుడు ఎక్కడ ఎవరు എന്ത് എന്തുകൊണ്ട് എങ്ങനെ എപ്പോൾ എവിടെ ആര്");
const NOS = set("never stop don't dont avoid mistake mistakes wrong myth fake गलत गलती कभी मत ತಪ್ಪು ಬೇಡ ಬೇಡಿ ನಿಲ್ಲಿಸಿ தவறு வேண்டாம் நிறுத்து తప్పు వద్దు ఆపండి തെറ്റ് വേണ്ട നിർത്തൂ");
const YESES = set("right correct exactly perfect done finally सही बिल्कुल ಸರಿ ಖಂಡಿತ சரி நிச்சயமாக సరైన ఖచ్చితంగా ശരി തീർച്ചയായും");
const CALLS: [string, RegExp][] = [
  ['SUBSCRIBE', /^(subscribe|सब्सक्राइब|ಸಬ್.?ಸ್ಕ್ರೈಬ್|சப்ஸ்கிரைப்|సబ్.?స్క్రైబ్|സബ്സ്ക്രൈബ്)/], ['FOLLOW', /^(follow|फॉलो|ಫಾಲೋ|ஃபாலோ|ఫాలో|ഫോളോ)$/], ['COMMENT', /^(comment|कमेंट|ಕಾಮೆಂಟ್|கமெண்ட்|కామెంట్|കമന്റ്)/], ['SHARE', /^(share|शेयर|ಶೇರ್|ஷேர்|షేర్|ഷെയർ)/], ['LIKE', /^(लाइक|ಲೈಕ್|லைக்|లైక్|ലൈക്ക്)/],
];
const ORDER: string[][] = [
  'first firstly पहला पहली पहले ಮೊದಲು ಮೊದಲ ಮೊದಲನೆಯದು முதல் முதலில் முதலாவது మొదటి మొదట ముందుగా ആദ്യം ആദ്യത്തെ', 'second secondly दूसरा दूसरी दूसरे ಎರಡನೇ ಎರಡನೆಯದು இரண்டாவது రెండవ రెండో രണ്ടാമത്തെ രണ്ടാമത്', 'third thirdly तीसरा तीसरी ಮೂರನೇ ಮೂರನೆಯದು மூன்றாவது మూడవ మూడో മൂന്നാമത്തെ മൂന്നാമത്', 'fourth चौथा चौथी ನಾಲ್ಕನೇ நான்காவது నాల్గవ നാലാമത്തെ', 'fifth पांचवा पांचवां ಐದನೇ ஐந்தாவது ఐదవ അഞ്ചാമത്തെ',
].map((l) => l.normalize('NFC').split(' '));
const COUNT: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const orderOf = (ws: Said[], i: number): number => { const w = bare(ws[i].text), k = ORDER.findIndex((l) => l.includes(w)); if (k >= 0) return k + 1; const p = i > 0 ? bare(ws[i - 1].text) : ''; return /^(step|number|tip|rule|reason|point)$/.test(p) ? COUNT[w] ?? (/^\d$/.test(w) ? +w : 0) : 0; };
const NUMBER = /^[₹$€£]?\d[\d,]*(\.\d+)?(%|k|m|x|\+)?$/i;
const SMALL: Record<string, string> = { zero: '0', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twenty: '20', thirty: '30', fifty: '50' }, NOT_COUNTED = /^(of|or|and|more|times)$/;
const SCALE = set('lakh lakhs crore crores million billion thousand hundred percent लाख करोड़ हज़ार हजार सौ प्रतिशत ಲಕ್ಷ ಕೋಟಿ ಸಾವಿರ ನೂರು ಪ್ರತಿಶತ லட்சம் கோடி ஆயிரம் நூறு సతాం లక్ష కోటి వేల వంద శాతం ലക്ഷം കോടി ആയിരം നൂറ് ശതമാനം');

/** Words that begin another thought: a title does not run across them. */
const JOINS = set('and but or so if because when while what who which how why where that then than और लेकिन या कि जो ಮತ್ತು ಆದರೆ ಅಥವಾ ಅಂತ மற்றும் ஆனால் அல்லது என்று మరియు కానీ లేదా అని എന്നാൽ അല്ലെങ്കിൽ എന്ന്');

/** How much each word weighs: rare and long words more than common ones, the topic of the talk (said two to five times) most. */
export const weights = (ws: Said[]): number[] => {
  const n = new Map<string, number>(); for (const w of ws) { const k = bare(w.text); n.set(k, (n.get(k) ?? 0) + 1); }
  return ws.map((w) => { const k = bare(w.text), c = n.get(k) ?? 1; if (isPlain(w.text)) return 0; return Math.min(1, 0.25 + [...k].length * 0.055) * (c > 1 && c < 6 ? 1.3 : 1) * (pictureOf(k) ? 1.15 : 1); });
};
/** The stretch of up to `most` words that says most, beginning and ending with a word that matters. Null when nothing does. */
export const core = (ws: Said[], w: number[], most = 3): { i: number; j: number; v: number } | null => {
  let best: { i: number; j: number; v: number } | null = null;
  for (let i = 0; i < ws.length; i++) { if (!w[i]) continue; let v = 0, plain = 0; for (let j = i; j < Math.min(ws.length, i + most); j++) { v += w[j]; if (!w[j]) { plain++; if (JOINS.has(bare(ws[j].text))) break; } if (!w[j] || plain > 1) continue; const q = v * (1 - plain * 0.2) * (j - i ? 1 : 0.92); if (!best || q > best.v) best = { i, j, v: q }; } }
  return best;
};
const clean = (s: string) => s.replace(/^[^\p{L}\p{N}\p{M}₹$€£]+|[^\p{L}\p{N}\p{M}%?!+]+$/gu, '');
const said = (ws: Said[]) => ws.map((w) => clean(w.text)).filter(Boolean);

/** Everything in a talk that could get a graphic, in order of time. The one who chooses is plan.ts. */
export const findsIn = (ws: Said[]): Find[] => {
  const all = weights(ws), at = new Map(ws.map((w, i) => [w, i])), out: Find[] = [], beats = beatsOf(ws);
  const steps = beats.flatMap((b) => b.ws.slice(0, 4).flatMap((w) => { const k = at.get(w)!, n = orderOf(ws, k); return n ? [{ n, k, b }] : []; })), listed = steps.length > 1 && steps.some((s) => s.n === 2);
  for (const b of beats) {
    const w = b.ws.map((x) => all[at.get(x)!]), top = core(b.ws, w, 3), put = (f: Omit<Find, 'a' | 'b' | 'pics'> & { a?: number; b?: number; pics?: Find['pics'] }) => out.push({ a: b.a, b: b.b, pics, ...f });
    const pics = b.ws.flatMap((x) => { const p = pictureOf(x.text); return p ? [{ id: p.id, at: x.start, word: clean(x.text), sure: p.sure }] : []; }).filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i), clear = pics.filter((p) => p.sure > 0.5);
    const step = listed ? steps.find((s) => s.b === b) : undefined;
    if (step) { const rest = b.ws.filter((x) => at.get(x)! > step.k), next = rest.some((_, i) => all[at.get(rest[i])!] > 0) ? rest : beats[beats.indexOf(b) + 1]?.ws ?? [], c = core(next, next.map((x) => all[at.get(x)!]), 4); if (c) { put({ kind: 'step', at: ws[step.k].start, n: step.n, words: said(next.slice(c.i, c.j + 1)), weight: 0.95, b: Math.max(b.b, next[c.j].end) }); continue; } }
    b.ws.forEach((x, i) => {
      const t = bare(x.text), nx = b.ws[i + 1], call = CALLS.find(([, r]) => r.test(t));
      if (call && !(call[0] === 'SHARE' && /^(market|price|holder)/.test(nx ? bare(nx.text) : ''))) put({ kind: 'call', at: x.start, words: [], call: call[0], weight: 0.9 });
      if (SMALL[t] !== undefined && nx && !step && !isPlain(nx.text) && !NOT_COUNTED.test(bare(nx.text))) put({ kind: 'number', at: x.start, num: SMALL[t], words: said([nx]), weight: t === 'zero' ? 0.75 : 0.5 });
      if (NUMBER.test(t) && !(step || /^[01]$/.test(t))) {
        let j = i + 1; const big = nx && SCALE.has(bare(nx.text)); if (big) j++; const of = b.ws.slice(j, j + 2).filter((y, q) => q === 0 || !isPlain(y.text)); while (of.length && isPlain(of[of.length - 1].text)) of.pop();
        put({ kind: 'number', at: x.start, num: clean(x.text), words: [...(big ? [clean(nx.text)] : []), ...said(of)], weight: /[%₹$]/.test(t) || big ? 0.95 : /^\d$/.test(t) ? 0.55 : 0.8 });
      }
      if (NOS.has(t)) { const c = core(b.ws.slice(i), w.slice(i), 3); put({ kind: 'no', at: x.start, words: said(b.ws.slice(i, i + (c ? Math.min(3, c.j + 1) : 1))), weight: 0.62 }); }
      else if (YESES.has(t) && t !== 'right') put({ kind: 'yes', at: x.start, words: [clean(x.text)], weight: 0.45 });
    });
    if (b.end && (/\?[”"')\]]*$/.test(b.ws[b.ws.length - 1].text) || (b.ws.length > 2 && ASKS.has(bare(b.ws[0].text)) && /^(what|why|how|क्या|क्यों|कैसे|ಯಾಕೆ|ಹೇಗೆ|ஏன்|எப்படி|ఎందుకు|ఎలా|എങ്ങനെ|എന്തുകൊണ്ട്)$/.test(bare(b.ws[0].text))))) put({ kind: 'ask', at: b.a, words: said(top ? b.ws.slice(top.i, top.j + 1) : b.ws.slice(0, 3)), weight: 0.8 });
    if (clear.length > 1) { // several things in one breath
      let i = 0; while (i < clear.length) { let j = i; while (j + 1 < clear.length && clear[j + 1].at - clear[i].at < 4.2 && j - i < 3) j++; if (j > i) put({ kind: 'around', at: clear[i].at, a: clear[i].at, words: [], pics: clear.slice(i, j + 1), weight: 0.55 + 0.12 * (j - i) }); i = j + 1; }
    }
    for (const p of pics) { const i = b.ws.findIndex((x) => x.start === p.at), near = core(b.ws.slice(Math.max(0, i - 2), i + 3), w.slice(Math.max(0, i - 2), i + 3), 3); put({ kind: 'thing', at: p.at, words: near ? said(b.ws.slice(Math.max(0, i - 2), i + 3).slice(near.i, near.j + 1)) : [p.word], pics: [p], weight: 0.72 * p.sure }); }
    if (top) put({ kind: 'words', at: b.ws[top.i].start, words: said(b.ws.slice(top.i, top.j + 1)), weight: Math.min(0.75, 0.2 + top.v * 0.22) });
  }
  return out.sort((a, b) => a.at - b.at || b.weight - a.weight);
};
