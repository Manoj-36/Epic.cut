// Finds in spoken words what can be shown as a picture, in six languages. Every picture has an id and a list of words for each
// language (things.ts). Indian languages hang endings on a word, so there the beginning of a longer word counts too.
import { THINGS } from './things.ts';

export type Tongue = 'en' | 'hi' | 'kn' | 'ta' | 'te' | 'ml';
export const TONGUES: Tongue[] = ['en', 'hi', 'kn', 'ta', 'te', 'ml'];
const SCRIPT: [Tongue, RegExp][] = [['hi', /[\u0900-\u097f]/], ['ta', /[\u0b80-\u0bff]/], ['te', /[\u0c00-\u0c7f]/], ['kn', /[\u0c80-\u0cff]/], ['ml', /[\u0d00-\u0d7f]/]];
/** The language a word is written in, by its letters. Marathi and other languages in the same letters count as Hindi. */
export const tongueOf = (w: string): Tongue => SCRIPT.find(([, r]) => r.test(w))?.[0] ?? 'en';

/** A word without marks around it, in small letters, always spelled the same way. */
export const bare = (w: string) => w.normalize('NFC').toLowerCase().replace(/[\u200b-\u200f]/g, '').replace(/^[^\p{L}\p{N}\p{M}₹$€£]+|[^\p{L}\p{N}\p{M}%+]+$/gu, '').replace(/['’]s$/, '');

/** Words so common that they seldom mean the picture. They count for little. */
const WEAK = new Set('day days time work working app find looking help best big start free people first better step level steps minute minutes daily play playing hard fast quick quickly slow auto together friend friends type paid pay order news program website home connect strong self myself yourself data direct building train power beginning access place process test show beat everyone win value quality'.split(' ')
  .concat('काम दिन समय खुद साथ लोग मज़ा रोज़ बात'.split(' '), 'ಕೆಲಸ ದಿನ ಸಮಯ ಜನ ಮಾತು ಟೈಮ್ ಊರು ಕೈ'.split(' '), 'வேலை நாள் நேரம் மக்கள் கை ஊர் இடம்'.split(' '), 'పని రోజు సమయం ఊరు చేయి మాట టైమ్'.split(' '), 'ദിവസം സമയം കൈ നാട്'.split(' ')).map((w) => w.normalize('NFC')));

/** The last sign of a stem changes when an ending follows: ಹಾಡು, ಹಾಡಿನ. */
const LAST = /[\u093e-\u094d\u0902\u0bbe-\u0bcd\u0c3e-\u0c4d\u0c02\u0cbe-\u0ccd\u0c82\u0d3e-\u0d4d\u0d02\u200c\u200d]$/;
interface Stem { s: string; id: string; whole: string; weak: boolean }
const exact = new Map<string, { id: string; weak: boolean }>(), stems = new Map<string, Stem[]>();
for (const t of THINGS) t.words.forEach((l, k) => { for (const raw of l) {
  const w = raw.normalize('NFC').toLowerCase().replace(/[\u200c\u200d]/g, ''), weak = WEAK.has(w); if (!w) continue; if (!exact.has(w)) exact.set(w, { id: t.id, weak });
  if (!k) continue; const n = [...w], s = n.length >= 5 && LAST.test(w) ? n.slice(0, -1).join('') : w; if ([...s].length < 3) continue;
  const key = [...s].slice(0, 2).join(''); if (!stems.has(key)) stems.set(key, []); stems.get(key)!.push({ s, id: t.id, whole: w, weak });
} });

export interface Seen { id: string; sure: number } // sure: 1 for a word that can only mean this, less for common words
const latin = (w: string): { id: string; weak: boolean } | undefined => {
  const at = (x: string) => exact.get(x); let r = at(w); if (r) return r;
  for (const [end, put] of [['ies', 'y'], ['es', ''], ['s', ''], ['ing', ''], ['ing', 'e'], ['ed', ''], ['ed', 'e']] as const) if (w.length > end.length + 2 && w.endsWith(end)) { r = at(w.slice(0, -end.length) + put); if (r) return r; }
};
/** What picture belongs to a spoken word, if any. */
export const pictureOf = (word: string): Seen | null => {
  const w = bare(word).replace(/[\u200c\u200d]/g, ''); if (!w) return null;
  const whole = exact.get(w) ?? (tongueOf(w) === 'en' ? latin(w) : undefined); if (whole) return { id: whole.id, sure: whole.weak ? 0.35 : 1 };
  if (tongueOf(w) === 'en') return null;
  const n = [...w]; let best: Stem | null = null;
  for (const s of stems.get(n.slice(0, 2).join('')) ?? []) { const k = [...s.s].length; if (w.startsWith(s.s) && n.length - k <= (k >= 5 ? 8 : k === 4 ? 6 : 3) && k > (best ? [...best.s].length : 0)) best = s; }
  return best && { id: best.id, sure: best.weak ? 0.35 : [...best.s].length >= 4 ? 0.9 : 0.7 };
};

/** Words that carry the sentence but no meaning of their own. */
const PLAIN = new Set(`a an the and or but so if of to in on at by for from with as is are was were be been being am i im i'm you your you're we our us they them their he she him her his its it's it this that these those there here what which who when where why how do does did done dont don't not no yes can could would should will won't wont just very really also too then than more most some any all every each other another own same such only even still already about into over after before again because while up down out off get got go going gone come came make made let lets let's like want need know see look think say said tell one thing things way lot much many bit kind actually basically okay ok um uh well now today gonna wanna got have has had my me mine
  है हैं था थे थी हूं हूँ हो का की के को से में पर और या तो भी ही यह ये वह वो जो कि एक इस उस इसे उसे मैं हम आप तुम मुझे हमें आपको अपने अपना अपनी क्या क्यों कैसे कब कहां कौन नहीं मत करना करने करते करता करती कर किया रहा रहे रही गया गई जा लिए साथ बहुत सब कुछ अब फिर जब तब बस अगर लेकिन मगर हर वाला वाले वाली दो
  ಮತ್ತು ಅಥವಾ ಆದರೆ ಈ ಆ ಇದು ಅದು ಇದನ್ನು ಅದನ್ನು ನಾನು ನಾವು ನೀವು ನೀನು ಅವರು ಅವನು ಅವಳು ನನ್ನ ನಮ್ಮ ನಿಮ್ಮ ಅವರ ನನಗೆ ನಮಗೆ ನಿಮಗೆ ಒಂದು ಎರಡು ಏನು ಏಕೆ ಯಾಕೆ ಹೇಗೆ ಯಾವ ಯಾವಾಗ ಎಲ್ಲಿ ಯಾರು ಇಲ್ಲ ಬೇಡ ಹೌದು ಇದೆ ಇವೆ ಇತ್ತು ಆಗಿದೆ ಆಗುತ್ತೆ ಮಾಡಿ ಮಾಡಿದ ಮಾಡಿದೆ ಮಾಡುವ ಮಾಡ್ತೀನಿ ಮಾಡಬೇಕು ಬೇಕು ಕೂಡ ಸಹ ತುಂಬಾ ಎಲ್ಲಾ ಎಲ್ಲ ಈಗ ಆಗ ಇಲ್ಲಿ ಅಲ್ಲಿ ಅಂತ ಎಂದು ಆದ ಆಗಿ ಮೇಲೆ ಕೆಳಗೆ ಒಳಗೆ ಅಂದ್ರೆ ಸೋ ಹಾಗೆ ಹೀಗೆ ನೋಡಿ
  மற்றும் அல்லது ஆனால் இந்த அந்த இது அது நான் நாம் நாங்கள் நீ நீங்கள் அவர் அவர்கள் என் எங்கள் உங்கள் எனக்கு உங்களுக்கு ஒரு இரண்டு என்ன ஏன் எப்படி எப்போது எங்கே யார் இல்லை வேண்டாம் ஆம் உள்ளது இருக்கிறது இருக்கு இருந்து செய்ய செய்து வேண்டும் கூட மிகவும் எல்லா எல்லாம் இப்போது இங்கே அங்கே என்று பின்னர் மேல் கீழ்
  మరియు లేదా కానీ ఈ ఆ ఇది అది నేను మనం మేము మీరు నువ్వు వారు అతను ఆమె నా మా మీ మన నాకు మీకు ఒక రెండు ఏమిటి ఎందుకు ఎలా ఎప్పుడు ఎక్కడ ఎవరు లేదు కాదు వద్దు అవును ఉంది ఉన్నాయి ఉంటుంది చేసి చేయాలి చేసిన కూడా చాలా అన్ని అందరూ ఇప్పుడు ఇక్కడ అక్కడ అని తర్వాత పైన కింద
  ഒരു രണ്ട് ഈ ആ ഇത് അത് ഞാൻ നമ്മൾ ഞങ്ങൾ നീ നിങ്ങൾ അവർ അവൻ അവൾ എന്റെ നമ്മുടെ നിങ്ങളുടെ എനിക്ക് നിങ്ങൾക്ക് എന്ത് എന്തുകൊണ്ട് എങ്ങനെ എപ്പോൾ എവിടെ ആര് ഇല്ല അല്ല വേണ്ട അതെ ഉണ്ട് ആണ് ആയിരുന്നു ചെയ്ത ചെയ്യുക വേണം കൂടി വളരെ എല്ലാ എല്ലാം ഇപ്പോൾ ഇവിടെ അവിടെ എന്ന് പിന്നെ മുകളിൽ താഴെ എന്നാൽ`.split(/\s+/).map((w) => w.normalize('NFC')));
export const isPlain = (w: string) => PLAIN.has(bare(w)) || !bare(w);
