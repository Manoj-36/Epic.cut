// The list of test videos for the text reader, always the same for a seed. `engine` cases are drawn by our own editor
// (tests/text/draw.ts), `ffmpeg` and `ass` cases by other programs with fonts we do not have.
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const BG = ['b_astro', 'b_cat', 'b_coffee', 'b_rocket', 'b_moto', 'b_red', 'b_grass', 'b_gravel', 'b_bikes', 'b_bigbuckbunny', 'b_carphone_pristine', 'b_cuts', 'b_cuts', 'b_still'];
const EN = ['Good morning Mysore', 'Wait for it', 'Three things to know', 'Best coffee in town', 'Day 1 of 30', 'Never give up', 'Street food tour', 'Sunday reset', 'How I edit my videos', 'New drop tomorrow', 'Watch till the end', 'Only 5 minutes', 'My weekend trip', 'Behind the scenes', 'Do this every day', 'Hidden beach found', 'Save this for later', 'Room makeover', 'Easy lunch ideas', 'Life lately', 'The last train home', 'Golden light', 'Fresh start', 'Work with me', 'Big city dreams'];
const SAY = { kn: ['ನಮಸ್ಕಾರ ಕರ್ನಾಟಕ', 'ಒಳ್ಳೆಯ ದಿನ', 'ಮೈಸೂರು ದಸರಾ', 'ಬನ್ನಿ ನೋಡೋಣ', 'ಹೊಸ ಊಟ'], hi: ['नमस्ते दोस्तों', 'आज का दिन', 'सुबह की चाय', 'नई शुरुआत'], ta: ['வணக்கம் நண்பர்களே', 'புதிய பயணம்', 'நல்ல காலை'], te: ['నమస్కారం మిత్రులారా', 'కొత్త ప్రయాణం', 'మంచి రోజు'], ml: ['നമസ്കാരം കൂട്ടുകാരേ', 'പുതിയ യാത്ര', 'നല്ല ദിവസം'] };
const FONT = { kn: ['Noto Sans Kannada', 'Baloo Tamma 2'], hi: ['Poppins'], ta: ['Noto Sans Tamil'], te: ['Noto Sans Telugu'], ml: ['Noto Sans Malayalam'] };
const COL = ['#ffffff', '#ffffff', '#ffffff', '#ffe14d', '#ff3b30', '#141414', '#54f2a7', '#7fd4ff', '#ff7eb6', '#f3e7cf'];

/** `cat` is the app's own catalogue, so new presets and animations join the tests by themselves. */
export const cases = ({ TEXT_PRESETS, ANIM_IN, ANIM_LOOP, FONTS, DEFAULT_TEXT }) => {
  const out = [], r = rng(2026);
  const pick = (a) => a[Math.floor(r() * a.length)], between = (a, b) => a + r() * (b - a);
  const push = (kind, id, texts, o = {}) => out.push({ id: `${kind[0]}-${id}`, kind, bg: pick(BG), at: +between(0, 5).toFixed(2), dur: 4, fps: r() < 0.25 ? 60 : 30, kbit: pick([1000, 1500, 2000, 3000]), texts, ...o });
  const T = (text, style = {}, o = {}) => ({ text, style: { ...DEFAULT_TEXT, ...style, text }, start: 0.6, dur: 2.6, x: 0, y: 0, rot: 0, animIn: '', animInDur: 0.5, animOut: '', animOutDur: 0.5, animLoop: '', ...o });
  const place = () => ({ x: 0, y: +between(-0.32, 0.32).toFixed(3) });
  // Every preset, as the text panel adds it.
  for (const p of TEXT_PRESETS) {
    const own = p.style.text && p.style.text !== DEFAULT_TEXT.text;
    push('engine', `preset-${p.id}`, [T(own ? p.style.text : pick(EN), p.style, { ...place(), animIn: p.animIn ?? '', animLoop: p.animLoop ?? '' })]);
  }
  // Every way in, half of them with a way out.
  for (const a of ANIM_IN) push('engine', `in-${a.id}`, [T(pick(EN), { font: pick(['Poppins', 'Montserrat', 'Anton', 'Geist']), size: 96, weight: 800, color: pick(COL), shadow: 0, stroke: r() < 0.4 ? 0.08 : 0 }, { ...place(), animIn: a.id, animInDur: pick([0.4, 0.6, 0.8]), animOut: r() < 0.5 ? pick(['fade', 'shrink', 'down', a.id]) : '' })]);
  for (const a of ANIM_LOOP) push('engine', `loop-${a.id}`, [T(pick(EN), { font: pick(['Poppins', 'Montserrat']), size: 90, weight: 800, shadow: 0, stroke: 0.08 }, { ...place(), animLoop: a.id })]);
  // Every font, two sizes in one picture: a title and a small line.
  for (const f of FONTS.filter((x) => !/Noto|Baloo/.test(x.id))) push('engine', `font-${f.id.replace(/ /g, '')}`, [
    T(pick(EN), { font: f.id, size: 120, weight: 700, color: pick(COL), shadow: 0, upper: r() < 0.4 }, { y: -0.12, animIn: pick(['fade', 'pop', '']) }),
    T(pick(EN), { font: f.id, size: 44, weight: 500, shadow: 0.35 }, { y: 0.16, start: 0.9, dur: 2.2 })]);
  for (const [l, all] of Object.entries(SAY)) for (const s of all) push('engine', `${l}-${all.indexOf(s)}`, [T(s, { font: pick(FONT[l]), weight: 700, size: pick([80, 110]), lineHeight: 1.35, color: pick(COL), stroke: r() < 0.5 ? 0.1 : 0, shadow: r() < 0.5 ? 0.35 : 0 }, { ...place(), animIn: pick(['', 'fade', 'up', 'words']) })]);
  // Several at once, overlapping in time; captions that change; turned and spaced words.
  for (let i = 0; i < 6; i++) push('engine', `many-${i}`, [
    T(pick(EN), { font: 'Anton', weight: 400, size: 150, upper: true, shadow: 0, color: pick(COL) }, { y: -0.25, start: 0.4, dur: 3, animIn: 'pop' }),
    T(pick(EN), { font: 'Poppins', weight: 600, size: 54, bgOn: true, bg: pick(['#111111', '#ffffff', '#c9182b']), color: '#ffffff', shadow: 0 }, { y: 0, start: 1, dur: 2.4, animIn: 'fade' }),
    T(pick(EN), { font: 'Lora', weight: 400, size: 46, shadow: 0.3 }, { y: 0.28, start: 1.4, dur: 1.8, animOut: 'fade' })].map((t) => (t.style.bg === '#ffffff' && t.style.bgOn ? { ...t, style: { ...t.style, color: '#141414' } } : t)));
  for (let i = 0; i < 8; i++) { const w = pick(['make every single day count', 'you only need one good idea', 'this is how we do it', 'slow down and look around']).split(' '), d = pick([0.3, 0.4, 0.55]); push('engine', `caption-${i}`, w.map((s, k) => T(s, { font: i % 2 ? 'Montserrat' : 'Poppins', weight: 800, size: 110, stroke: 0.1, shadow: 0, upper: i % 4 < 2 }, { y: 0.15, start: +(0.5 + k * d).toFixed(3), dur: d })), { bg: i % 2 ? 'b_cuts' : pick(BG) }); }
  for (let i = 0; i < 8; i++) push('engine', `turn-${i}`, [T(pick(EN), { font: pick(['Montserrat', 'Oswald', 'Archivo Black']), weight: 700, size: 84, spacing: pick([0, 0.05, 0.12]), shadow: 0, color: pick(COL) }, { ...place(), rot: pick([-20, -12, -6, 8, 15, 25]), animIn: 'fade' })]);
  for (let i = 0; i < 6; i++) push('engine', `lines-${i}`, [T(`${pick(EN)}\n${pick(EN)}\n${pick(EN)}`, { font: pick(['Poppins', 'Montserrat', 'Lora']), weight: 700, size: 64, align: pick(['left', 'center', 'right']), lineHeight: pick([1.05, 1.2, 1.5]), shadow: pick([0, 0.4]) }, { ...place() })]);
  // Fonts, borders, boxes and moves of other programs.
  const DT = ['LiberationSans-Bold', 'LiberationSans-Regular', 'LiberationSerif-Bold', 'DejaVuSans-Bold', 'DejaVuSerif', 'FreeSansBold', 'LiberationMono-Bold', 'Carlito-Bold'];
  for (let i = 0; i < 12; i++) push('ffmpeg', `${i}`, [{ text: pick(EN), file: DT[i % DT.length], size: pick([44, 60, 78]), color: pick(COL), border: r() < 0.4 ? 4 : 0, box: r() < 0.3 ? pick(['#000000', '#ffd166']) : '', y: +between(-0.3, 0.3).toFixed(3), x: 0, start: 0.7, dur: 2.5, fade: r() < 0.5 ? 0.4 : 0 }]);
  for (let i = 0; i < 10; i++) push('ass', `${i}`, [{ text: pick(EN), family: pick(['Liberation Sans', 'Inter Display', 'DejaVu Sans', 'Caladea']), size: pick([60, 80, 100]), color: pick(COL), border: pick([0, 3, 5]), y: +between(-0.3, 0.3).toFixed(3), x: 0, start: 0.7, dur: 2.5, move: ['fade', 'pop', 'up', 'karaoke', 'none'][i % 5] }]);
  // Nothing written on it at all: anything found here is false.
  for (const b of ['b_astro', 'b_cat', 'b_moto', 'b_grass', 'b_bikes', 'b_bigbuckbunny', 'b_carphone_pristine', 'b_cuts']) push('ffmpeg', `none-${b.slice(2)}`, [], { bg: b, at: 1 });
  out.forEach((c, i) => { c.set = i % 2 ? 'held' : 'tune'; });
  return out;
};
