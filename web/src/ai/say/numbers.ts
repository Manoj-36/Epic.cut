// Figures and signs in the words of each language: "₹1,250", "10:30", "45%", "3.5".
type Say = { n: (v: number) => string; words: Record<'point' | 'percent' | 'rupees' | 'dollars' | 'and' | 'plus' | 'minus' | 'degrees', string>; digits: string[]; join?: (number: string, end: string) => string };
const S = (s: string) => s.split(' ');
/** From the words up to 99 and what a hundred, thousand, lakh and crore are called alone and with something after them. */
const build = (small: (v: number) => string, hundred: (h: number, more: boolean) => string, big: (count: number, unit: 1e3 | 1e5 | 1e7, more: boolean, say: (v: number) => string) => string) => {
  const say = (v: number): string => {
    for (const u of [1e7, 1e5, 1e3] as const) if (v >= u) { const c = Math.floor(v / u), r = v % u; return `${big(c, u, r > 0, say)}${r ? ` ${say(r)}` : ''}`; }
    if (v >= 100) { const r = v % 100; return `${hundred(Math.floor(v / 100), r > 0)}${r ? ` ${say(r)}` : ''}`; } return small(v);
  }; return say;
};

const KN1 = S('ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು'), KN10 = S('ಇಪ್ಪತ್ತ ಮೂವತ್ತ ನಲವತ್ತ ಐವತ್ತ ಅರವತ್ತ ಎಪ್ಪತ್ತ ಎಂಬತ್ತ ತೊಂಬತ್ತ'), KNJ = ['', 'ೊಂದು', 'ೆರಡು', 'ಮೂರು', 'ನಾಲ್ಕು', 'ೈದು', 'ಾರು', 'ೇಳು', 'ೆಂಟು', 'ೊಂಬತ್ತು'], KN100 = S('ನೂರು ಇನ್ನೂರು ಮುನ್ನೂರು ನಾನೂರು ಐನೂರು ಆರುನೂರು ಏಳುನೂರು ಎಂಟುನೂರು ಒಂಬೈನೂರು');
const kn = build((v) => (v < 20 ? KN1[v] : KN10[Math.floor(v / 10) - 2] + (v % 10 ? KNJ[v % 10] : 'ು')), (h, more) => (more ? KN100[h - 1].slice(0, -1) : KN100[h - 1]), (c, u, more, say) => { const w = u === 1e3 ? 'ಸಾವಿರ' : u === 1e5 ? 'ಲಕ್ಷ' : 'ಕೋಟಿ'; return `${c === 1 && u !== 1e7 ? (u === 1e5 ? 'ಒಂದು ' : '') : `${say(c)} `}${w}${more ? (u === 1e7 ? 'ಯ' : 'ದ') : ''}`; });

const TE1 = S('సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పంతొమ్మిది'), TE10 = S('ఇరవై ముప్పై నలభై యాభై అరవై డెబ్బై ఎనభై తొంభై');
const te = build((v) => (v < 20 ? TE1[v] : TE10[Math.floor(v / 10) - 2] + (v % 10 ? ` ${TE1[v % 10]}` : '')), (h, more) => (h === 1 ? (more ? 'నూట' : 'వంద') : `${TE1[h]} ${more ? 'వందల' : 'వందలు'}`), (c, u, more, say) => { const [one, all, some] = u === 1e3 ? ['వెయ్యి', 'వేలు', 'వేల'] : u === 1e5 ? ['లక్ష', 'లక్షలు', 'లక్షల'] : ['కోటి', 'కోట్లు', 'కోట్ల']; return c === 1 ? one : `${say(c)} ${more ? some : all}`; });

const TA1 = S('பூஜ்யம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது பத்து பதினொன்று பன்னிரண்டு பதின்மூன்று பதினான்கு பதினைந்து பதினாறு பதினேழு பதினெட்டு பத்தொன்பது'), TA10 = S('இருபது முப்பது நாற்பது ஐம்பது அறுபது எழுபது எண்பது தொண்ணூறு'), TA10M = S('இருபத்தி முப்பத்தி நாற்பத்தி ஐம்பத்தி அறுபத்தி எழுபத்தி எண்பத்தி தொண்ணூற்றி'), TA100 = S('நூறு இருநூறு முந்நூறு நானூறு ஐந்நூறு அறுநூறு எழுநூறு எண்ணூறு தொள்ளாயிரம்'), TA100M = S('நூற்று இருநூற்று முந்நூற்று நானூற்று ஐந்நூற்று அறுநூற்று எழுநூற்று எண்ணூற்று தொள்ளாயிரத்து');
const ta = build((v) => (v < 20 ? TA1[v] : v % 10 ? `${TA10M[Math.floor(v / 10) - 2]} ${TA1[v % 10]}` : TA10[v / 10 - 2]), (h, more) => (more ? TA100M : TA100)[h - 1], (c, u, more, say) => { const w = u === 1e3 ? (more ? 'ஆயிரத்து' : 'ஆயிரம்') : u === 1e5 ? (more ? 'லட்சத்து' : 'லட்சம்') : 'கோடி'; return c === 1 ? (u === 1e3 ? w : `ஒரு ${w}`) : `${say(c)} ${w}`; });

const ML1 = S('പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത് പത്ത് പതിനൊന്ന് പന്ത്രണ്ട് പതിമൂന്ന് പതിനാല് പതിനഞ്ച് പതിനാറ് പതിനേഴ് പതിനെട്ട് പത്തൊമ്പത്'), ML10 = S('ഇരുപത് മുപ്പത് നാല്പത് അമ്പത് അറുപത് എഴുപത് എൺപത് തൊണ്ണൂറ്'), ML10M = S('ഇരുപത്തി മുപ്പത്തി നാല്പത്തി അമ്പത്തി അറുപത്തി എഴുപത്തി എൺപത്തി തൊണ്ണൂറ്റി'), ML100 = S('നൂറ് ഇരുനൂറ് മുന്നൂറ് നാനൂറ് അഞ്ഞൂറ് അറുനൂറ് എഴുനൂറ് എണ്ണൂറ് തൊള്ളായിരം'), ML100M = S('നൂറ്റി ഇരുനൂറ്റി മുന്നൂറ്റി നാനൂറ്റി അഞ്ഞൂറ്റി അറുനൂറ്റി എഴുനൂറ്റി എണ്ണൂറ്റി തൊള്ളായിരത്തി');
const ml = build((v) => (v < 20 ? ML1[v] : v % 10 ? `${ML10M[Math.floor(v / 10) - 2]} ${ML1[v % 10]}` : ML10[v / 10 - 2]), (h, more) => (more ? ML100M : ML100)[h - 1], (c, u, more, say) => { const w = u === 1e3 ? (more ? 'ആയിരത്തി' : 'ആയിരം') : u === 1e5 ? (more ? 'ലക്ഷത്തി' : 'ലക്ഷം') : 'കോടി'; return c === 1 ? (u === 1e3 ? w : `ഒരു ${w}`) : `${say(c)} ${w}`; });

const HI = S('शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे');
const hi = build((v) => HI[v], (h) => `${HI[h]} सौ`, (c, u, _, say) => `${say(c)} ${u === 1e3 ? 'हज़ार' : u === 1e5 ? 'लाख' : 'करोड़'}`);

const EN1 = S('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'), EN10 = S('twenty thirty forty fifty sixty seventy eighty ninety');
const en = (v: number): string => { for (const [u, w] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand'], [100, 'hundred']] as const) if (v >= u) { const r = v % u; return `${en(Math.floor(v / u))} ${w}${r ? ` ${u === 100 || r < 100 ? 'and ' : ''}${en(r)}` : ''}`; } return v < 20 ? EN1[v] : EN10[Math.floor(v / 10) - 2] + (v % 10 ? ` ${EN1[v % 10]}` : ''); };

const W = (point: string, percent: string, rupees: string, dollars: string, and: string, plus: string, minus: string, degrees: string) => ({ point, percent, rupees, dollars, and, plus, minus, degrees });
const ALL: Record<string, Say> = {
  kn: { n: kn, digits: KN1, words: W('ಪಾಯಿಂಟ್', 'ಪರ್ಸೆಂಟ್', 'ರೂಪಾಯಿ', 'ಡಾಲರ್', 'ಮತ್ತು', 'ಪ್ಲಸ್', 'ಮೈನಸ್', 'ಡಿಗ್ರಿ'), join: (n, e) => (/^[ರಕನ]/.test(e) ? n.replace(/ು$/, '') : n) + e },
  te: { n: te, digits: TE1, words: W('పాయింట్', 'శాతం', 'రూపాయలు', 'డాలర్లు', 'మరియు', 'ప్లస్', 'మైనస్', 'డిగ్రీలు') }, ta: { n: ta, digits: TA1, words: W('புள்ளி', 'சதவீதம்', 'ரூபாய்', 'டாலர்', 'மற்றும்', 'பிளஸ்', 'மைனஸ்', 'டிகிரி') },
  ml: { n: ml, digits: ML1, words: W('പോയിന്റ്', 'ശതമാനം', 'രൂപ', 'ഡോളർ', 'കൂടാതെ', 'പ്ലസ്', 'മൈനസ്', 'ഡിഗ്രി') }, hi: { n: hi, digits: HI, words: W('दशमलव', 'प्रतिशत', 'रुपये', 'डॉलर', 'और', 'प्लस', 'माइनस', 'डिग्री') }, en: { n: en, digits: EN1, words: W('point', 'percent', 'rupees', 'dollars', 'and', 'plus', 'minus', 'degrees') },
};
const each = (s: Say, d: string) => [...d].map((x) => s.digits[+x]).join(' ');
const whole = (s: Say, d: string, year: boolean): string => { const v = d.replace(/,/g, ''); if (v.length > 9 || (v.length > 6 && !d.includes(',')) || (v.length > 1 && v[0] === '0')) return v.replace(/(\d{5})(?=\d)/g, '$1,').split(',').map((x) => each(s, x)).join(', '); const n = +v; if (year && v.length === 4 && n >= 1100 && n < 2100 && (n < 2000 || n >= 2010) && n % 100) return `${en(Math.floor(n / 100))} ${n % 100 < 10 ? 'oh ' : ''}${en(n % 100)}`; return s.n(n); };
/** The text with everything that is written in figures and signs in words instead. */
export const inWords = (text: string, lang: string): string => {
  const s = ALL[lang] ?? ALL.en, w = s.words, E = lang === 'en';
  let t = text.replace(/[०-९௦-௯౦-౯೦-೯൦-൯]/g, (c) => String((c.codePointAt(0)! - 6) & 15)).replace(/https?:\/\/\S+/g, ' ');
  const num = '(\\d[\\d,]*)(?:\\.(\\d+))?', read = (a: string, b?: string, year = false) => whole(s, a.replace(/,+$/, ''), year) + (b ? ` ${w.point} ${each(s, b)}` : '') + (/,$/.test(a) ? ',' : '');
  t = t.replace(new RegExp(`(₹|Rs\\.?|\\$)\\s?${num}`, 'gi'), (_, c, a, b) => `${read(a, b?.length === 2 ? undefined : b).replace(/,$/, '')} ${c === '$' ? w.dollars : w.rupees}${b?.length === 2 && +b ? ` ${s.n(+b)}` : ''}${/,$/.test(a) ? ',' : ''}`);
  t = t.replace(/(\d{1,2}):(\d\d)(?!\d)([\u0900-\u0d7f]*)/g, (_, h, m, e) => (s.join ?? ((x: string, y: string) => x + y))(`${s.n(+h)}${+m ? ` ${E && +m < 10 ? 'oh ' : ''}${s.n(+m)}` : ''}`, e));
  t = t.replace(new RegExp(`${num}\\s?%`, 'g'), (_, a, b) => `${read(a, b)} ${w.percent}`).replace(new RegExp(`${num}\\s?°\\s?[CF]?`, 'g'), (_, a, b) => `${read(a, b)} ${w.degrees}`);
  if (E) t = t.replace(/\b(\d*?)(1[123]|\d)(st|nd|rd|th)\b/g, (_, a, b) => { const l = en(+(a + b)).split(' '), x = l.pop()!; const odd: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' }; return [...l, odd[x] ?? (x.endsWith('y') ? `${x.slice(0, -1)}ieth` : `${x}th`)].join(' '); });
  t = t.replace(new RegExp(`(^|[\\s(])-(?=\\d)`, 'g'), `$1${w.minus} `).replace(new RegExp(`${num}([\\u0900-\\u0d7f]*)`, 'g'), (_, a, b, e) => { const n = read(a, b, E); return e ? (s.join ?? ((x, y) => x + y))(n, e) : `${n} `; });
  return t.replace(/&/g, ` ${w.and} `).replace(/\+/g, ` ${w.plus} `).replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim();
};
