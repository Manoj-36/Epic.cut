// Which script a line is written in, by comparing the shapes of its letters with letters drawn in our own fonts.
// Only then is the reader for that one language loaded.
import { canvas } from './render.ts';
import { shapesOf } from './pixels.ts';

export type Script = 'latin' | 'kn' | 'hi' | 'ta' | 'te' | 'ml';
const S = (font: string, text: string) => ({ font, letters: text.split(' ') });
const SAMPLES: Record<Script, { font: string; letters: string[] }[]> = {
  latin: ['Poppins', 'Lora', 'Anton', 'Montserrat'].map((f) => S(`700 40px "${f}"`, 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z a b c d e f g h k m n p q r s t u v w x y z 1 2 3 4 5 6 7 8 9 0 &')),
  kn: ['Noto Sans Kannada', 'Baloo Tamma 2'].map((f) => S(`800 40px "${f}"`, 'ಅ ಆ ಇ ಈ ಉ ಎ ಒ ಓ ಕ ಖ ಗ ಚ ಜ ಟ ಡ ಣ ತ ದ ಧ ನ ಪ ಬ ಭ ಮ ಯ ರ ಲ ವ ಶ ಷ ಸ ಹ ಳ ಕಾ ಗೆ ಡಿ ತು ದೆ ನಿ ನು ಮೆ ಮಾ ರಿ ರು ಲ್ಲ ವಿ ಸು ಹೊ ಳು ಕೊ ನೋ ಯಾ ಬೆ ಟೆ ಒ್ಳ ತ್ತ ದ್ದ ನ್ನ ಕ್ಕ ಸ್ಕ')),
  hi: ['600 40px "Poppins"', '800 40px "Poppins"'].map((f) => S(f, 'अ आ इ ई उ ए ओ क ख ग घ च छ ज झ ट ठ ड ढ त थ द ध न प फ ब भ म य र ल व श ष स ह का की के को दिन नमस्ते है में से और आज कल चाय सुबह नई बात यह वह एक')),
  ta: ['Noto Sans Tamil'].map((f) => S(`700 40px "${f}"`, 'அ ஆ இ ஈ உ எ ஏ ஐ ஒ ஓ க ங ச ஞ ட ண த ந ப ம ய ர ல வ ழ ள ற ன ஜ ஸ ஹ கா கி கு டி டு தி து நி பு மு யு ரு லி வி னு கெ கை க் ம் ப் ட் ண் ன் ள் ல்')),
  te: ['Noto Sans Telugu'].map((f) => S(`700 40px "${f}"`, 'అ ఆ ఇ ఈ ఉ ఎ ఒ ఓ క ఖ గ చ జ ట డ ణ త ద ధ న ప బ భ మ య ర ల వ శ ష స హ ళ కా గి డి తు ది ని ను మి మా రి రు ల్ల వి సు హొ కొ నో యా బె టె త్త ద్ద న్న క్క స్క త్ర')),
  ml: ['Noto Sans Malayalam'].map((f) => S(`700 40px "${f}"`, 'അ ആ ഇ ഉ എ ഒ ക ഖ ഗ ച ജ ട ഡ ണ ത ദ ധ ന പ ബ ഭ മ യ ര ല വ ശ ഷ സ ഹ ള ഴ റ കാ കി കു തു നി പു യ്യ മ്മ ല്ല വി ന്ന ക്ക ങ്ങ ത്ത ണ്ട ട്ട ച്ച ന്ത ന്ദ ം ർ ൽ ൻ ൾ ൺ ി')),
};
const N = 14;
interface Glyph { v: Float32Array; tall: number; wide: number }
/** Every separate shape as a small square picture, with its size against the tallest one kept aside. */
const glyphs = (m: ArrayLike<number>, w: number, h: number): Glyph[] => {
  const on = new Uint8Array(w * h); for (let i = 0; i < on.length; i++) on[i] = m[i] > 0.5 ? 1 : 0;
  const { shapes, label } = shapesOf(on, w, h), top = Math.max(1, ...shapes.map((s) => s.y1 - s.y0));
  return shapes.filter((s) => s.y1 - s.y0 > top * 0.35 && s.n > 12).map((s) => {
    const sw = s.x1 - s.x0, sh = s.y1 - s.y0, v = new Float32Array(N * N); let q = 0;
    for (let y = s.y0; y < s.y1; y++) for (let x = s.x0; x < s.x1; x++) if (label[y * w + x] === s.id) v[Math.min(N - 1, (((y - s.y0 + 0.5) * N) / sh) | 0) * N + Math.min(N - 1, (((x - s.x0 + 0.5) * N) / sw) | 0)]++;
    const cell = (sw * sh) / (N * N); for (let i = 0; i < v.length; i++) { v[i] = Math.min(1, v[i] / cell); q += v[i] * v[i]; }
    q = Math.sqrt(q) || 1; for (let i = 0; i < v.length; i++) v[i] /= q;
    return { v, tall: sh / top, wide: sw / sh };
  });
};
let book: [Script, Glyph[]][] | null = null;
const open = () => (book ??= (Object.keys(SAMPLES) as Script[]).map((k) => {
  const all: Glyph[] = [], x = canvas(260, 90, true);
  for (const { font, letters } of SAMPLES[k]) for (const l of letters) {
    x.clearRect(0, 0, 260, 90); x.font = font; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(l, 10, 45);
    const d = x.getImageData(0, 0, 260, 90).data, m = new Float32Array(260 * 90); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255;
    all.push(...glyphs(m, 260, 90));
  }
  return [k, all];
}));

/** Scripts from most to least likely, with a likeness of 0 to 1. The fonts must be loaded. */
export const scriptsOf = (m: ArrayLike<number>, w: number, h: number): { s: Script; p: number }[] => {
  const gs = glyphs(m, w, h).slice(0, 24);
  return open().map(([s, all]) => {
    let sum = 0, k = 0;
    for (const g of gs) { let b = 0; for (const q of all) { const r = g.wide / q.wide; if (r > 1.8 || r < 0.55) continue; let d = 0; for (let i = 0; i < N * N; i++) d += g.v[i] * q.v[i]; if (d > b) b = d; } sum += b; k++; }
    return { s, p: k ? sum / k : 0 };
  }).sort((a, b) => b.p - a.p);
};
