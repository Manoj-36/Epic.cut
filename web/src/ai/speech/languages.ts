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
