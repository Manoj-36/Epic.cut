// Every look, effect, transition and animation the editor offers. Original names and maths.
import { type Adjust, type TextStyle, DEFAULT_TEXT } from './model.ts';

export interface Look extends Partial<Adjust> { mono?: number; sh?: [number, number, number]; hi?: [number, number, number] }
export interface Filter { id: string; name: string; group: string; look: Look }

const F = (id: string, name: string, group: string, look: Look): Filter => ({ id, name, group, look });
export const FILTERS: Filter[] = [
  F('daybreak', 'Daybreak', 'Natural', { exposure: 0.12, contrast: 0.08, saturation: 0.12, temp: 0.14, shadows: 0.15 }),
  F('clean', 'Clean', 'Natural', { exposure: 0.1, contrast: 0.12, saturation: 0.05, highlights: -0.15, sharpen: 0.2 }),
  F('skin', 'Soft skin', 'Natural', { exposure: 0.08, contrast: -0.08, saturation: -0.04, temp: 0.08, tint: 0.06, highlights: -0.1, shadows: 0.2 }),
  F('monsoon', 'Monsoon', 'Natural', { contrast: 0.1, saturation: 0.18, temp: -0.12, tint: -0.08, shadows: 0.1, fade: 0.08 }),
  F('chai', 'Chai', 'Warm', { contrast: 0.06, saturation: -0.05, temp: 0.32, fade: 0.18, sh: [0.05, 0.02, -0.02], hi: [0.05, 0.03, -0.03] }),
  F('golden', 'Golden hour', 'Warm', { exposure: 0.06, contrast: 0.12, saturation: 0.2, temp: 0.38, vignette: 0.2, hi: [0.07, 0.04, -0.05] }),
  F('sandal', 'Sandalwood', 'Warm', { contrast: 0.02, saturation: -0.22, temp: 0.24, fade: 0.25, hi: [0.05, 0.03, 0] }),
  F('ember', 'Ember', 'Warm', { contrast: 0.28, saturation: 0.1, temp: 0.3, shadows: -0.15, vignette: 0.35, sh: [0.03, -0.01, -0.03] }),
  F('tealfire', 'Teal and fire', 'Cinema', { contrast: 0.22, saturation: 0.08, sh: [-0.07, 0.02, 0.08], hi: [0.09, 0.03, -0.07] }),
  F('nightdrive', 'Night drive', 'Cinema', { exposure: -0.1, contrast: 0.25, saturation: 0.12, temp: -0.2, sh: [-0.02, 0, 0.1], hi: [0.05, -0.02, 0.06], vignette: 0.3 }),
  F('silver', 'Silver screen', 'Cinema', { contrast: 0.32, saturation: -0.45, highlights: 0.1, shadows: -0.1, grain: 0.15 }),
  F('forest', 'Deep forest', 'Cinema', { contrast: 0.15, saturation: -0.1, tint: -0.22, temp: 0.06, shadows: -0.1, sh: [-0.02, 0.03, 0] }),
  F('dune', 'Dune', 'Cinema', { contrast: 0.12, saturation: -0.3, temp: 0.3, highlights: -0.1, fade: 0.1, hi: [0.06, 0.03, -0.04] }),
  F('film90', 'Film 90', 'Retro', { contrast: 0.05, saturation: 0.05, temp: 0.12, fade: 0.32, grain: 0.35, sh: [0.02, 0.01, 0.05], hi: [0.04, 0.03, -0.03] }),
  F('polaroid', 'Instant print', 'Retro', { exposure: 0.12, contrast: -0.1, saturation: -0.1, temp: 0.1, fade: 0.38, sh: [0, 0.03, 0.06], hi: [0.05, 0.04, -0.02], vignette: 0.15 }),
  F('cassette', 'Cassette', 'Retro', { contrast: 0.18, saturation: 0.35, tint: 0.14, fade: 0.2, grain: 0.3, sh: [0.05, -0.02, 0.07] }),
  F('sepia', 'Sepia', 'Retro', { mono: 1, contrast: 0.05, fade: 0.2, sh: [0.06, 0.03, -0.02], hi: [0.08, 0.04, -0.06], grain: 0.2 }),
  F('ink', 'Ink', 'Mono', { mono: 1, contrast: 0.45, shadows: -0.1 }),
  F('mist', 'Mist', 'Mono', { mono: 1, contrast: -0.12, fade: 0.3, exposure: 0.08 }),
  F('noir', 'Noir', 'Mono', { mono: 1, exposure: -0.1, contrast: 0.6, vignette: 0.55, grain: 0.25 }),
  F('ice', 'Ice', 'Bold', { exposure: 0.1, contrast: 0.15, saturation: -0.15, temp: -0.4, hi: [-0.03, 0.02, 0.06] }),
  F('candy', 'Candy', 'Bold', { exposure: 0.1, saturation: 0.5, tint: 0.18, contrast: 0.05, hi: [0.05, -0.02, 0.05] }),
  F('volt', 'Volt', 'Bold', { contrast: 0.35, saturation: 0.6, sharpen: 0.3 }),
  F('ultraviolet', 'Ultraviolet', 'Bold', { contrast: 0.2, saturation: 0.15, tint: 0.3, temp: -0.18, sh: [0.06, -0.04, 0.14] }),
];

/** Filter plus the person's own adjustments, as one set of shader values. */
export const lookOf = (a: Adjust, filter: string, amount: number) => {
  const f = FILTERS.find((x) => x.id === filter)?.look ?? {};
  const v = (k: keyof Adjust) => a[k] + (f[k] ?? 0) * amount;
  const z = (c?: [number, number, number]) => (c ?? [0, 0, 0]).map((x) => x * amount) as [number, number, number];
  return {
    exposure: v('exposure'), contrast: v('contrast'), saturation: v('saturation'), temp: v('temp'), tint: v('tint'),
    highlights: v('highlights'), shadows: v('shadows'), fade: v('fade'), vignette: v('vignette'), sharpen: v('sharpen'), grain: v('grain'),
    mono: (f.mono ?? 0) * amount, sh: z(f.sh), hi: z(f.hi),
  };
};

/** `n` is the case number in the effect shader; `blur` asks for a blurred copy of the picture. */
export interface Effect { id: string; name: string; group: string; n: number; blur?: boolean }
const E = (n: number, id: string, name: string, group: string, blur = false): Effect => ({ id, name, group, n, blur });
export const EFFECTS: Effect[] = [
  E(1, 'blur', 'Blur', 'Lens', true), E(17, 'glow', 'Glow', 'Lens', true), E(25, 'tiltshift', 'Tilt shift', 'Lens', true), E(5, 'zoomblur', 'Zoom rush', 'Lens'),
  E(18, 'fisheye', 'Fisheye', 'Lens'), E(2, 'split', 'Colour split', 'Glitch'), E(3, 'glitch', 'Signal glitch', 'Glitch'), E(4, 'pixel', 'Pixels', 'Glitch'),
  E(26, 'datamosh', 'Block shift', 'Glitch'), E(7, 'tape', 'VHS tape', 'Retro'), E(6, 'oldfilm', 'Old film', 'Retro'), E(14, 'halftone', 'Halftone', 'Retro'),
  E(20, 'poster', 'Poster', 'Retro'), E(27, 'scan', 'Scan lines', 'Retro'), E(8, 'shake', 'Camera shake', 'Motion'), E(28, 'pulsezoom', 'Beat zoom', 'Motion'),
  E(9, 'strobe', 'Strobe', 'Motion'), E(12, 'wave', 'Heat wave', 'Motion'), E(21, 'swirl', 'Swirl', 'Motion'), E(10, 'mirror', 'Mirror', 'Split'),
  E(19, 'tiles', 'Four up', 'Split'), E(22, 'tri', 'Three strips', 'Split'), E(11, 'kaleido', 'Kaleidoscope', 'Split'), E(13, 'leak', 'Light leak', 'Light'),
  E(23, 'rainbow', 'Prism', 'Light'), E(24, 'sparkle', 'Sparkle', 'Light'), E(29, 'snow', 'Snow', 'Light'), E(30, 'rain', 'Rain', 'Light'),
  E(15, 'neon', 'Neon edges', 'Art'), E(16, 'invert', 'Negative', 'Art'), E(31, 'thermal', 'Thermal', 'Art'), E(32, 'sketch', 'Pencil', 'Art'),
];

export interface Transition { id: string; name: string; group: string; n: number }
const T = (n: number, id: string, name: string, group: string): Transition => ({ id, name, group, n });
export const TRANSITIONS: Transition[] = [
  T(1, 'mix', 'Mix', 'Basic'), T(2, 'black', 'Through black', 'Basic'), T(3, 'white', 'Through white', 'Basic'), T(24, 'blurmix', 'Soft focus', 'Basic'),
  T(4, 'slideL', 'Slide left', 'Slide'), T(5, 'slideR', 'Slide right', 'Slide'), T(6, 'slideU', 'Slide up', 'Slide'), T(7, 'slideD', 'Slide down', 'Slide'),
  T(8, 'coverL', 'Cover', 'Slide'), T(9, 'whipL', 'Whip left', 'Camera'), T(10, 'whipU', 'Whip up', 'Camera'), T(11, 'zoomin', 'Punch in', 'Camera'),
  T(12, 'zoomout', 'Pull out', 'Camera'), T(13, 'spin', 'Spin', 'Camera'), T(25, 'shakecut', 'Impact', 'Camera'), T(14, 'wipe', 'Wipe', 'Shape'),
  T(15, 'clock', 'Clock', 'Shape'), T(16, 'iris', 'Iris', 'Shape'), T(17, 'doors', 'Doors', 'Shape'), T(18, 'blinds', 'Blinds', 'Shape'),
  T(26, 'heart', 'Heart', 'Shape'), T(27, 'diag', 'Diagonal', 'Shape'), T(28, 'mosaic', 'Mosaic', 'Shape'), T(19, 'glitch', 'Glitch', 'Digital'),
  T(20, 'pixelate', 'Pixel melt', 'Digital'), T(21, 'burn', 'Burn', 'Organic'), T(22, 'ripple', 'Ripple', 'Organic'), T(23, 'ink', 'Ink bleed', 'Organic'),
  T(29, 'flare', 'Light flash', 'Organic'), T(30, 'cube', 'Cube', '3D'), T(31, 'flip', 'Page flip', '3D'), T(32, 'swap', 'Swap', '3D'),
];

export interface Anim { id: string; name: string; text?: boolean }
export const ANIM_IN: Anim[] = [
  { id: 'fade', name: 'Fade' }, { id: 'up', name: 'Rise' }, { id: 'down', name: 'Drop' }, { id: 'left', name: 'From right' }, { id: 'right', name: 'From left' },
  { id: 'grow', name: 'Grow' }, { id: 'shrink', name: 'Shrink' }, { id: 'pop', name: 'Pop' }, { id: 'bounce', name: 'Bounce' }, { id: 'spin', name: 'Spin' },
  { id: 'swing', name: 'Swing' }, { id: 'flip', name: 'Flip' }, { id: 'wipe', name: 'Wipe' }, { id: 'unfold', name: 'Unfold' }, { id: 'focus', name: 'Focus' }, { id: 'glitch', name: 'Glitch' },
  { id: 'type', name: 'Typewriter', text: true }, { id: 'lrise', name: 'Letters rise', text: true }, { id: 'lpop', name: 'Letters pop', text: true },
  { id: 'lfade', name: 'Letters fade', text: true }, { id: 'ldrop', name: 'Letters fall', text: true }, { id: 'lspin', name: 'Letters spin', text: true }, { id: 'words', name: 'Word by word', text: true },
];
export const ANIM_LOOP: Anim[] = [
  { id: 'pulse', name: 'Pulse' }, { id: 'float', name: 'Float' }, { id: 'shake', name: 'Shake' }, { id: 'sway', name: 'Sway' }, { id: 'turn', name: 'Turn' },
  { id: 'blink', name: 'Blink' }, { id: 'heart', name: 'Heartbeat' }, { id: 'drift', name: 'Slow zoom' },
  { id: 'wave', name: 'Wave', text: true }, { id: 'karaoke', name: 'Karaoke', text: true }, { id: 'wordpop', name: 'Word pop', text: true }, { id: 'jitter', name: 'Jitter', text: true }, { id: 'rainbow', name: 'Rainbow', text: true },
];

export const SPEED_CURVES: { id: string; name: string; pts: [number, number][] }[] = [
  { id: 'montage', name: 'Montage', pts: [[0, 0.8], [0.25, 4], [0.5, 0.5], [0.75, 4], [1, 0.8]] },
  { id: 'hero', name: 'Hero', pts: [[0, 4], [0.35, 4], [0.5, 0.35], [0.65, 0.35], [0.8, 4], [1, 4]] },
  { id: 'bullet', name: 'Bullet', pts: [[0, 5], [0.42, 5], [0.48, 0.3], [0.62, 0.3], [0.68, 5], [1, 5]] },
  { id: 'jumpcut', name: 'Jump', pts: [[0, 0.7], [0.45, 0.7], [0.5, 6], [0.55, 6], [0.6, 0.7], [1, 0.7]] },
  { id: 'rampin', name: 'Ramp in', pts: [[0, 5], [0.5, 1], [1, 0.8]] },
  { id: 'rampout', name: 'Ramp out', pts: [[0, 0.8], [0.5, 1], [1, 5]] },
];

export const FONTS = [
  { id: 'Geist', name: 'Geist' }, { id: 'Poppins', name: 'Poppins' }, { id: 'Anton', name: 'Anton' }, { id: 'Bebas Neue', name: 'Bebas' },
  { id: 'Playfair Display', name: 'Playfair' }, { id: 'Pacifico', name: 'Pacifico' }, { id: 'Permanent Marker', name: 'Marker' },
  { id: 'Baloo Tamma 2', name: 'Baloo ಕನ್ನಡ' }, { id: 'Noto Sans Kannada', name: 'Noto ಕನ್ನಡ' },
];

const X = (o: Partial<TextStyle>): Partial<TextStyle> => ({ ...DEFAULT_TEXT, ...o });
export const TEXT_PRESETS: { id: string; name: string; style: Partial<TextStyle>; animIn?: string; animLoop?: string }[] = [
  { id: 'plain', name: 'Plain', style: X({}) },
  { id: 'headline', name: 'Headline', style: X({ font: 'Anton', weight: 400, size: 130, upper: true, lineHeight: 1.02, shadow: 0 }), animIn: 'pop' },
  { id: 'caption', name: 'Caption bar', style: X({ font: 'Poppins', size: 60, weight: 600, bgOn: true, bg: '#111111', shadow: 0 }), animIn: 'fade' },
  { id: 'karaoke', name: 'Karaoke', style: X({ font: 'Poppins', size: 76, weight: 800, stroke: 0.12, shadow: 0, highlight: '#ffe14d', upper: true }), animLoop: 'karaoke' },
  { id: 'wordpop', name: 'Word pop', style: X({ font: 'Anton', weight: 400, size: 104, stroke: 0.08, shadow: 0, highlight: '#54f2a7', upper: true }), animLoop: 'wordpop' },
  { id: 'outline', name: 'Outline', style: X({ font: 'Bebas Neue', weight: 400, size: 140, color: '#00000000', strokeColor: '#ffffff', stroke: 0.045, shadow: 0, spacing: 0.03 }), animIn: 'wipe' },
  { id: 'neon', name: 'Neon sign', style: X({ font: 'Pacifico', weight: 400, size: 110, color: '#fff4fb', shadow: 1, shadowColor: '#ff2d9b' }), animIn: 'glitch' },
  { id: 'sunset', name: 'Sunset', style: X({ font: 'Poppins', weight: 800, size: 110, color: '#ffd76a', gradient: '#ff4d5e', shadow: 0.2 }), animIn: 'lrise' },
  { id: 'marker', name: 'Marker', style: X({ font: 'Permanent Marker', weight: 400, size: 96, color: '#fff04a', shadow: 0.5 }), animIn: 'type' },
  { id: 'editorial', name: 'Editorial', style: X({ font: 'Playfair Display', weight: 700, italic: true, size: 100, shadow: 0.25, lineHeight: 1.05 }), animIn: 'lfade' },
  { id: 'sticker', name: 'Cut-out', style: X({ font: 'Poppins', weight: 800, size: 100, color: '#ff5436', strokeColor: '#ffffff', stroke: 0.2, shadow: 0.5 }), animIn: 'bounce' },
  { id: 'kannada', name: 'ಕನ್ನಡ', style: X({ font: 'Baloo Tamma 2', weight: 800, size: 110, text: 'ನಮಸ್ಕಾರ', color: '#ffe169', stroke: 0.1, strokeColor: '#b3131b', shadow: 0.3 }), animIn: 'words' },
  { id: 'kn-poster', name: 'ಸಿನಿಮಾ', style: X({ font: 'Baloo Tamma 2', weight: 800, size: 140, text: 'ಸಿನಿಮಾ', color: '#ffffff', gradient: '#ffb02e', shadow: 0.7, shadowColor: '#3a0a00' }), animIn: 'shrink' },
  { id: 'kn-caption', name: 'ಶೀರ್ಷಿಕೆ', style: X({ font: 'Noto Sans Kannada', weight: 700, size: 64, text: 'ಶೀರ್ಷಿಕೆ', bgOn: true, bg: '#0f3d3e', bgRadius: 0.3, shadow: 0, lineHeight: 1.35 }), animIn: 'fade' },
  { id: 'kn-karaoke', name: 'ಹಾಡಿನ ಸಾಲು', style: X({ font: 'Baloo Tamma 2', weight: 800, size: 88, text: 'ಹಾಡಿನ ಸಾಲು', stroke: 0.1, shadow: 0, highlight: '#ffd23f', lineHeight: 1.3 }), animLoop: 'karaoke' },
  { id: 'hi-bold', name: 'नमस्ते', style: X({ font: 'Poppins', weight: 800, size: 110, text: 'नमस्ते', color: '#ffffff', stroke: 0.1, strokeColor: '#e0522d', shadow: 0.3, lineHeight: 1.35 }), animIn: 'words' },
  { id: 'hi-caption', name: 'शीर्षक', style: X({ font: 'Poppins', weight: 600, size: 62, text: 'शीर्षक', color: '#141414', bgOn: true, bg: '#ffd166', bgRadius: 0.2, shadow: 0, lineHeight: 1.4 }), animIn: 'up' },
  { id: 'highlighter', name: 'Highlighter', style: X({ font: 'Poppins', weight: 800, size: 84, color: '#141414', bgOn: true, bg: '#fff04a', bgRadius: 0, shadow: 0 }), animIn: 'wipe' },
  { id: 'label', name: 'Name label', style: X({ font: 'Geist', weight: 600, size: 52, color: '#141414', bgOn: true, bg: '#ffffff', bgRadius: 0.5, shadow: 0 }), animIn: 'left' },
  { id: 'alert', name: 'Breaking', style: X({ font: 'Bebas Neue', weight: 400, size: 108, upper: true, bgOn: true, bg: '#c9182b', bgRadius: 0.04, shadow: 0, spacing: 0.02 }), animIn: 'wipe' },
  { id: 'wide', name: 'Wide title', style: X({ font: 'Geist', weight: 300, size: 62, upper: true, spacing: 0.42, shadow: 0.2 }), animIn: 'lfade' },
  { id: 'film', name: 'Film title', style: X({ font: 'Playfair Display', weight: 700, size: 92, spacing: 0.12, upper: true, color: '#f3e7cf', shadow: 0.4 }), animIn: 'focus' },
  { id: 'quote', name: 'Quote', style: X({ font: 'Playfair Display', weight: 700, italic: true, size: 72, color: '#fffdf7', lineHeight: 1.3, shadow: 0.45 }), animIn: 'words' },
  { id: 'wedding', name: 'Invitation', style: X({ font: 'Pacifico', weight: 400, size: 104, color: '#fff6e0', gradient: '#e7b75f', shadow: 0.35, lineHeight: 1.35 }), animIn: 'lfade' },
  { id: 'comic', name: 'Comic', style: X({ font: 'Anton', weight: 400, italic: true, size: 132, color: '#ffe600', strokeColor: '#111111', stroke: 0.13, shadow: 0, upper: true, spacing: 0.02 }), animIn: 'pop' },
  { id: 'thumbnail', name: 'Thumbnail', style: X({ font: 'Anton', weight: 400, size: 150, color: '#ffffff', gradient: '#ffe14d', strokeColor: '#000000', stroke: 0.09, shadow: 0.8, upper: true, lineHeight: 1.05 }), animIn: 'grow' },
  { id: 'bubble', name: 'Bubble', style: X({ font: 'Baloo Tamma 2', weight: 800, size: 112, color: '#ff7eb6', strokeColor: '#ffffff', stroke: 0.14, shadow: 0.4, shadowColor: '#7a2350' }), animIn: 'bounce' },
  { id: 'mint', name: 'Mint', style: X({ font: 'Poppins', weight: 800, size: 100, color: '#c8ffe5', gradient: '#23b58a', shadow: 0.25 }), animIn: 'lrise' },
  { id: 'sea', name: 'Deep sea', style: X({ font: 'Bebas Neue', weight: 400, size: 144, color: '#d6f3ff', gradient: '#2f7fd6', shadow: 0.3, spacing: 0.02 }), animIn: 'up' },
  { id: 'soft', name: 'Soft glow', style: X({ font: 'Geist', weight: 600, size: 84, color: '#ffffff', shadow: 1, shadowColor: '#7fa8ff' }), animIn: 'focus' },
  { id: 'chalk', name: 'Chalk', style: X({ font: 'Permanent Marker', weight: 400, size: 88, color: '#f2f2ea', shadow: 0, spacing: 0.02 }), animIn: 'ldrop' },
  { id: 'inkstamp', name: 'Stamp', style: X({ font: 'Bebas Neue', weight: 400, size: 120, color: '#00000000', strokeColor: '#ff4d4d', stroke: 0.05, shadow: 0, spacing: 0.08, upper: true }), animIn: 'shrink' },
  { id: 'typed', name: 'Typed note', style: X({ font: 'Geist', weight: 500, size: 58, align: 'left', bgOn: true, bg: '#1d2025', bgRadius: 0.15, shadow: 0, lineHeight: 1.35 }), animIn: 'type' },
  { id: 'party', name: 'Party', style: X({ font: 'Poppins', weight: 800, size: 104, stroke: 0.05, shadow: 0.3 }), animLoop: 'rainbow' },
  { id: 'wobble', name: 'Wavy', style: X({ font: 'Baloo Tamma 2', weight: 800, size: 112, color: '#8ee6ff', strokeColor: '#17405c', stroke: 0.1, shadow: 0 }), animLoop: 'wave' },
  { id: 'price', name: 'Price tag', style: X({ font: 'Poppins', weight: 800, size: 96, color: '#ffffff', bgOn: true, bg: '#0a8f4d', bgRadius: 0.35, shadow: 0 }), animIn: 'swing' },
  { id: 'focusword', name: 'Focus word', style: X({ font: 'Poppins', weight: 800, size: 84, color: '#ffffffcc', shadow: 0.4, highlight: '#ff7a59' }), animLoop: 'karaoke' },
];

const S = (id: string, name: string, icon: string, all: string) => ({ id, name, icon, items: all.split('|').map((x): [string, string] => { const i = x.indexOf(' '); return [x.slice(0, i), x.slice(i + 1)]; }) });
/** Emoji by category, each with the words it can be found by. */
export const STICKERS = [
  S('faces', 'Faces', '😂', '😂 laugh tears joy funny|🤣 rolling laugh funny|😊 smile happy blush|😀 grin happy|😅 sweat nervous laugh|😍 love heart eyes|🥰 love hearts adore|😘 kiss love|😎 cool sunglasses|🤩 star eyes wow excited|🥳 party birthday celebrate|😇 angel innocent|🙂 smile fine|🙃 upside down silly|😉 wink|😋 yummy tasty food|😜 tongue silly wink|🤪 crazy silly|🤗 hug|🤭 giggle oops|🤫 quiet secret shh|🤔 think hmm|🤨 doubt eyebrow|😐 neutral|😏 smirk|🙄 eye roll|😬 awkward grimace|😴 sleep tired|🤤 drool hungry|😷 mask sick|🤒 sick fever|🥵 hot heat|🥶 cold freezing|🤯 mind blown shock|😳 shocked blush|😱 scream fear shock|😨 scared|😢 sad tear|😭 cry sobbing sad|🥺 please puppy eyes|😤 proud huff|😡 angry mad|🤬 swear angry|💀 skull dead laugh|👻 ghost halloween|🤡 clown|👽 alien space|🤖 robot|😺 cat smile|🙈 monkey see no evil shy|🙉 monkey hear no evil|🙊 monkey speak no evil'),
  S('hands', 'Hands and people', '👍', '👍 thumbs up like yes|👎 thumbs down dislike no|👏 clap applause bravo|🙌 hands up celebrate|🙏 namaste pray thanks please|🤝 handshake deal|👌 ok perfect|🤌 pinch italian|✌️ peace victory|🤞 luck fingers crossed|🤟 love you sign|🤘 rock metal|🤙 call me hang loose|👈 left point|👉 right point|👆 up point|👇 down point link below|☝️ one point up|✋ stop hand high five|👋 wave hello bye|💪 strong muscle gym|✍️ write|🤳 selfie phone|💅 nails sass|👀 eyes look watch|👁️ eye|🧠 brain smart|👄 lips mouth|👶 baby|👨‍👩‍👧 family|💃 dance woman|🕺 dance man|🏃 run|🚶 walk|🧘 yoga calm|👑 crown king queen|🧑‍💻 coder laptop work|🧑‍🍳 chef cook'),
  S('hearts', 'Hearts and sparks', '❤️', '❤️ red heart love|🧡 orange heart|💛 yellow heart kannada|💚 green heart|💙 blue heart|💜 purple heart|🖤 black heart|🤍 white heart|💔 broken heart sad|❣️ heart exclamation|💕 two hearts love|💖 sparkling heart|💘 heart arrow cupid|💝 heart gift|💯 hundred perfect score|🔥 fire hot lit|✨ sparkles shine magic|⭐ star|🌟 glowing star|💫 dizzy star|⚡ lightning energy fast|💥 boom explosion|💢 anger|💦 splash sweat water|💨 fast wind dash|💤 sleep zzz|🎉 party celebrate confetti|🎊 confetti ball|🎈 balloon birthday|🎁 gift present|🎂 cake birthday|🪔 diya lamp diwali deepavali|🎆 fireworks|🎇 sparkler diwali|🌈 rainbow|❄️ snow cold'),
  S('travel', 'Places and travel', '✈️', '✈️ plane flight travel|🚗 car drive|🚕 taxi|🛺 auto rickshaw|🏍️ motorbike bike ride|🛵 scooter|🚲 bicycle cycle|🚌 bus|🚂 train|🚀 rocket launch space|🛥️ boat|⛵ sail boat|🚁 helicopter|🗺️ map world|🧭 compass|📍 pin location place|🏖️ beach holiday|🏝️ island|🏔️ mountain snow|⛰️ mountain hill trek|🏕️ camp tent|🛕 temple hindu|🕌 mosque|⛪ church|🏰 castle palace|🏙️ city|🌃 night city|🌉 bridge night|🏠 home house|🏨 hotel|⛽ fuel petrol|🛣️ road highway|🚦 traffic light|🧳 luggage suitcase trip|🎡 fair wheel|🌍 earth world|🇮🇳 india flag'),
  S('nature', 'Nature and animals', '🌴', '🌴 palm tree beach|🌳 tree|🌿 leaf herb|🍀 clover luck|🌸 blossom flower pink|🌺 hibiscus flower|🌻 sunflower|🌹 rose flower love|🌼 daisy flower|🪷 lotus flower|💐 bouquet flowers|🍁 maple autumn|🌞 sun face|☀️ sun sunny|🌙 moon night|🌕 full moon|☁️ cloud|⛅ sun cloud|🌧️ rain monsoon|⛈️ storm thunder|🌊 wave sea ocean|🐶 dog|🐱 cat|🐯 tiger|🦁 lion|🐘 elephant dasara|🐒 monkey|🐄 cow|🐎 horse|🐓 rooster|🦚 peacock|🦜 parrot|🦋 butterfly|🐝 bee|🐍 snake|🐢 turtle|🐟 fish|🐬 dolphin|🐾 paw prints'),
  S('food', 'Food', '🍛', '☕ coffee tea chai|🍵 tea cup|🥤 cold drink|🍛 curry rice meal|🍚 rice|🥘 biryani pan|🍲 pot stew sambar|🫓 roti flatbread|🥞 pancake dosa|🍔 burger|🍕 pizza|🍟 fries|🌮 taco|🥪 sandwich|🍜 noodles|🍝 pasta|🍗 chicken|🥚 egg|🥗 salad healthy|🌶️ chilli spicy hot|🥥 coconut|🥭 mango|🍌 banana|🍎 apple|🍉 watermelon|🍇 grapes|🍓 strawberry|🍋 lemon|🍿 popcorn movie|🍩 doughnut|🍪 biscuit cookie|🍫 chocolate|🍦 ice cream|🍰 cake slice|🍬 sweet candy|🍯 honey|🍽️ plate dinner eat|🔪 knife cook'),
  S('things', 'Things', '🎬', '🎬 film clapper action movie|🎥 film camera|📸 camera flash photo|📷 camera photo|📱 phone mobile|💻 laptop computer|⌨️ keyboard|🎮 game controller|🎧 headphones music|🎵 music note|🎶 music notes|🎤 microphone sing|🎸 guitar|🥁 drum|🪘 drum dholak|🎹 piano|🎨 paint art|🎭 theatre drama|📚 books study|📝 note write|✏️ pencil|📌 pin|📎 clip|✂️ scissors cut|💡 idea bulb light|🔦 torch|🔔 bell subscribe|🔊 loud sound|🔇 mute silent|⏰ alarm clock time|⏳ hourglass wait|📅 calendar date|🛒 cart shop|🛍️ shopping bags|💰 money bag|💸 money fly spend|💳 card pay|💎 diamond gem|🏆 trophy win|🥇 gold medal first|⚽ football|🏏 cricket bat|🏸 badminton|🏋️ weights gym|🎯 target goal|🧩 puzzle|🔑 key|🔒 lock|🛠️ tools fix|⚙️ settings gear|🔋 battery|📦 box parcel delivery'),
  S('signs', 'Signs', '✅', '✅ tick yes done correct|❌ cross no wrong|❓ question|❗ exclamation important|‼️ double exclamation|⚠️ warning caution|🚫 not allowed no|🔴 red circle live|🟢 green circle online|🟡 yellow circle|🔵 blue circle|➡️ arrow right|⬅️ arrow left|⬆️ arrow up|⬇️ arrow down|↗️ arrow up right|🔄 repeat refresh|🔁 loop repeat|▶️ play|⏸️ pause|⏩ fast forward|🆕 new|🆓 free|🔝 top|🔜 soon|🆗 ok|🆚 versus vs|🔞 adults only|💬 speech comment|💭 thought|🗯️ angry speech|📢 announce loud|📣 megaphone|🔗 link|🔍 search|1️⃣ one number|2️⃣ two number|3️⃣ three number|4️⃣ four number|5️⃣ five number|🏁 finish flag|🚩 red flag|™️ trademark|©️ copyright'),
];
export const SHAPES: { id: string; name: string; words?: string }[] = [
  { id: 'arrow', name: 'Curved arrow', words: 'point' }, { id: 'straight', name: 'Arrow', words: 'point right' }, { id: 'line', name: 'Line', words: 'underline' }, { id: 'scribble', name: 'Scribble', words: 'underline draw' },
  { id: 'circle', name: 'Circle', words: 'dot' }, { id: 'ring', name: 'Hand ring', words: 'circle highlight' }, { id: 'square', name: 'Square', words: 'box' }, { id: 'frame', name: 'Frame', words: 'box border' }, { id: 'corners', name: 'Corners', words: 'focus viewfinder camera' }, { id: 'pill', name: 'Bar', words: 'label rounded' },
  { id: 'triangle', name: 'Triangle', words: 'play' }, { id: 'hexagon', name: 'Hexagon' }, { id: 'heart', name: 'Heart', words: 'love' }, { id: 'star', name: 'Star' }, { id: 'burst', name: 'Burst', words: 'sale badge price' }, { id: 'spark', name: 'Spark', words: 'shine sparkle' }, { id: 'bubble', name: 'Speech', words: 'talk comment' },
  { id: 'tick', name: 'Tick', words: 'check yes' }, { id: 'cross', name: 'Cross', words: 'no x wrong' }, { id: 'plus', name: 'Plus', words: 'add' }, { id: 'rays', name: 'Rays', words: 'attention lines' }, { id: 'bolt', name: 'Bolt', words: 'lightning energy' }, { id: 'drop', name: 'Drop', words: 'water' }, { id: 'kolam', name: 'Kolam', words: 'rangoli indian pattern dots' },
];
