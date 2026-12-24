// The languages captions are made for, in the order they are shown. A model in the manifest switches one on; a
// language without one says so. To add a language, add a line here and its code to a model.
export interface Lang { id: string; own: string; name: string; rtl?: boolean }
export const LANGS: Lang[] = [
  { id: 'kn', own: 'ಕನ್ನಡ', name: 'Kannada' },
  { id: 'ta', own: 'தமிழ்', name: 'Tamil' },
  { id: 'te', own: 'తెలుగు', name: 'Telugu' },
  { id: 'ml', own: 'മലയാളം', name: 'Malayalam' },
  { id: 'hi', own: 'हिन्दी', name: 'Hindi' },
  { id: 'en', own: 'English', name: 'English' },
];
/** Known by name, and listed only when a model speaks them. */
export const MORE: Lang[] = [
  { id: 'mr', own: 'मराठी', name: 'Marathi' }, { id: 'bn', own: 'বাংলা', name: 'Bengali' }, { id: 'gu', own: 'ગુજરાતી', name: 'Gujarati' }, { id: 'pa', own: 'ਪੰਜਾਬੀ', name: 'Punjabi' },
  { id: 'or', own: 'ଓଡ଼ିଆ', name: 'Odia' }, { id: 'ur', own: 'اردو', name: 'Urdu', rtl: true }, { id: 'as', own: 'অসমীয়া', name: 'Assamese' }, { id: 'ne', own: 'नेपाली', name: 'Nepali' }, { id: 'sa', own: 'संस्कृतम्', name: 'Sanskrit' },
  { id: 'es', own: 'Español', name: 'Spanish' }, { id: 'fr', own: 'Français', name: 'French' }, { id: 'de', own: 'Deutsch', name: 'German' }, { id: 'pt', own: 'Português', name: 'Portuguese' }, { id: 'ar', own: 'العربية', name: 'Arabic', rtl: true },
  { id: 'id', own: 'Bahasa Indonesia', name: 'Indonesian' }, { id: 'ja', own: '日本語', name: 'Japanese' }, { id: 'ko', own: '한국어', name: 'Korean' }, { id: 'zh', own: '中文', name: 'Chinese' }, { id: 'ru', own: 'Русский', name: 'Russian' },
];
export const langOf = (id: string): Lang => [...LANGS, ...MORE].find((l) => l.id === id) ?? { id, own: id, name: id };

/** Where each language's letters are, for models with one alphabet for all: a Kannada caption must not get a Telugu letter because it sounds the same. */
const LETTERS: Record<string, string> = { kn: '\u0c80-\u0cff', ta: '\u0b80-\u0bff', te: '\u0c00-\u0c7f', ml: '\u0d00-\u0d7f', hi: '\u0900-\u097f', mr: '\u0900-\u097f', bn: '\u0980-\u09ff', gu: '\u0a80-\u0aff', pa: '\u0a00-\u0a7f', or: '\u0b00-\u0b7f', en: 'a-zA-Z' };
export const writes = (lang: string, s: string) => !LETTERS[lang] || new RegExp(`^[${LETTERS[lang]}।.,?!%0-9'-]+$`, 'u').test(s);

// The Indian scripts lie one after another in Unicode, 128 places each, with the same sound at the same place.
const ROW = 0x80, INDIC = 0x900, BLOCK: Record<string, number> = { hi: 0x900, mr: 0x900, bn: 0x980, pa: 0xa00, gu: 0xa80, or: 0xb00, ta: 0xb80, te: 0xc00, kn: 0xc80, ml: 0xd00 };
/** Places whose sound sits elsewhere: vowels only Hindi writes, letters with a dot, moon dot. */
const NEAR: Record<number, number> = { 0x01: 0x02, 0x0d: 0x0e, 0x11: 0x06, 0x29: 0x28, 0x31: 0x30, 0x34: 0x33, 0x45: 0x46, 0x49: 0x3e, 0x0e: 0x0f, 0x12: 0x13, 0x46: 0x47, 0x4a: 0x4b, 0x33: 0x32 };
/** Tamil has one letter where its neighbours have up to four. */
const PLAIN: Record<number, number> = { 0x16: 0x15, 0x17: 0x15, 0x18: 0x15, 0x1b: 0x1a, 0x1d: 0x1c, 0x20: 0x1f, 0x21: 0x1f, 0x22: 0x1f, 0x25: 0x24, 0x26: 0x24, 0x27: 0x24, 0x2b: 0x2a, 0x2c: 0x2a, 0x2d: 0x2a };
/** The same sound in the letters of `lang`, for one letter of another Indian script: what it could be, best first. */
export const alike = (lang: string, s: string): string[] => {
  const c = s.codePointAt(0) ?? 0, to = BLOCK[lang], at = c % ROW;
  if (!to || [...s].length !== 1 || c < INDIC || c >= 0xd80 || c - at === to || (at >= 0x64 && at < 0x70)) return [];
  return [at, NEAR[at], lang === 'ta' ? PLAIN[at] : undefined].filter((x) => x !== undefined).map((x) => String.fromCodePoint(to + x));
};
