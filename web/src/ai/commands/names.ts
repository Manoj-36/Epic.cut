// Finds filters, effects, transitions, sounds, songs, stickers and the rest by their name in the app or by an everyday word.
import { ALSO, ANIM_IN, ANIM_LOOP, EFFECTS, FILTERS, FONTS, SHAPES, SPEED_CURVES, STICKERS, TEXT_PRESETS, TRANSITIONS, WAITING } from '../../core/catalog.ts';
import { MUSIC, SOUNDS } from '../../core/sounds.ts';
import type { Voice } from '../../core/model.ts';
import { VOICES as LATER } from '../../core/voices.ts';
import type { Mood } from './plan.ts';
import { COLOURS, norm, teach } from './words.ts';

export type NameKind = 'filter' | 'effect' | 'transition' | 'in' | 'loop' | 'sticker' | 'sfx' | 'song' | 'curve' | 'style' | 'font' | 'voice' | 'mood';
export interface Name { k: NameKind; id: string; name: string; w: number } // w: 3 a name, 2 an everyday word, 1 a search word

const index = new Map<string, Name[]>();
export let NAME_LONGEST = 1;
const put = (phrase: string, n: Name) => {
  const p = norm(phrase).replace(/[-_]/g, ' ').trim(); if (!p) return;
  const l = index.get(p) ?? []; if (!l.some((x) => x.k === n.k && x.id === n.id)) l.push(n);
  index.set(p, l); NAME_LONGEST = Math.max(NAME_LONGEST, p.split(' ').length);
  if (n.w > 1) for (const w of p.split(' ')) teach(w);
};
const list = (k: NameKind, xs: { id: string; name: string }[]) => { for (const x of xs) put(x.name, { k, id: x.id, name: x.name, w: 3 }); };
// An everyday word with ! in front counts as much as a name.
const nick = (k: NameKind, all: { id: string; name: string }[], table: string) => {
  for (const line of table.trim().split('\n')) { const [id, words] = line.trim().split(': '), x = all.find((q) => q.id === id); if (WAITING.has(id)) continue; if (!x) throw new Error(`names: no ${k} ${id}`); for (const w of words.split('|')) put(w.replace('!', ''), { k, id, name: x.name, w: w[0] === '!' ? 3 : 2 }); }
};

list('filter', FILTERS); list('effect', EFFECTS); list('transition', TRANSITIONS); list('in', ANIM_IN); list('loop', ANIM_LOOP);
list('sfx', SOUNDS); list('song', MUSIC); list('curve', SPEED_CURVES); list('font', FONTS); list('style', TEXT_PRESETS);
nick('filter', FILTERS, `
tealfire: teal and orange|orange and teal|teal orange|blockbuster|hollywood
golden: golden|sunset look
film90: 90s film|analog film|kodak
polaroid: polaroid
sepia: sepia tone|brown tint
noir: film noir
skin: smooth skin|soft skin look|skin
neonrain: cyberpunk|neon look
nightdrive: night look
ice: icy|frozen look
duskblue: blue look|blue hour
candy: pink look|barbie
bleach: bleach bypass`);
nick('effect', EFFECTS, `
tape: vhs|vhs effect|video tape|camcorder|old tape
oldfilm: scratched film|film scratches
super8: super 8|home video
glitch: !glitch|glitchy|digital glitch
split: rgb split|chromatic aberration|rgb|colour shift|color split
shake: !shake|shaking|earthquake|shaky
handheld: hand held
leak: light leaks
flare: lens flare|flares
rays: god rays|sunlight|sunbeams|sunshine
bokeh: bokeh
snow: snowfall|snowing|snowy
rain: raining|rainy|rainfall
fog: mist effect|smoke|foggy|haze|smoky
sparkle: sparkles|glitter|glittery|shimmer
confetti: confetti|party popper effect
hearts: hearts|flying hearts|love effect
petals: flower petals|rose petals|falling flowers
fireflies: firefly
embers: fire effect|flames|sparks|fire sparks
zoomblur: zoom blur
pulsezoom: beat zoom|pulse
strobe: flashing|flashing lights
dream: dreamy|dreamy glow|soft glow
glow: glowing
pixel: pixelate|pixelated|mosaic effect|pixels
comic: cartoon|cartoon effect|comic book|anime
sketch: sketch|pencil sketch|drawing
oil: oil painting|painting
thermal: heat map|heat vision
night: night vision
invert: inverted|invert colours|invert colors|negative|inverted colours|inverted colors
kaleido: kaleidoscope
mirror: mirror effect|mirrored effect
tiles: split screen four|four screens|grid
fisheye: fish eye
bars: cinema bars|cinematic bars|movie bars|letterbox bars|letter box bars
crt: old tv effect|crt
code: matrix
lightning: lightning
aurora: aurora
bubbles: soap bubbles
echo: motion trail|trails|ghost
dust: golden dust|dust particles|particles
grain: film grain effect
neon: neon outline|neon edges
onecolour: only red|keep red
beatflash: flash on beat|flash effect
tiltshift: tilt shift
duotone: two colours|duo tone
scan: scanlines`);
nick('transition', TRANSITIONS, `
mix: smooth|fade|crossfade|cross fade|dissolve|cross dissolve|simple|soft|basic|blend|normal|smoothly|gentle|clean
black: fade to black|dip to black|through black|black fade
white: fade to white|dip to white|white flash
blurmix: blur|blurry
slideL: slide|swipe|push|sliding
slideR: slide right
whipL: whip|whip pan|fast pan|dynamic|cool|fancy|fast
zoomin: zoom|zoom in|zooming
zoomout: zoom out
passthrough: zoom through|fly
spin: rotate|spinning|rotation
glitch: glitchy|digital
flashcut: flash|camera flash
wipe: wipe
iris: circle|round
shakecut: shake|impact
curl: page turn|page flip|book
leak: light leaks
burn: film burn|fire
cube: 3d|three dimensional
ink: watercolour|watercolor
liquid: water|wave`);
nick('in', ANIM_IN, `
fade: fade in|soft
up: slide up|from below|from the bottom
fromtop: from the top|from above
left: slide in|from the right
right: from the left
grow: zoom in|scale up
pop: pop in|pop up|popping
bounce: bouncing|bounce in|bouncy
type: typewriter|typing|typed|letter by letter|type on
words: word by word
spin: spinning|spin in
stomp: slam|drop in
glitch: glitchy
flip: flip in`);
nick('loop', ANIM_LOOP, `
pulse: pulsing|pulsate
float: floating
shake: shaking|vibrate|vibrating
wiggle: wiggling|wiggly
blink: blinking|flash|flashing
turn: rotating|spinning|keep spinning
hop: jumping|jump
heart: heartbeat|heart beat
wave: wavy|waving
rainbow: rainbow colours|rainbow colors
swing: swinging`);
for (const [k, all] of [['filter', FILTERS], ['effect', EFFECTS], ['transition', TRANSITIONS], ['in', ANIM_IN], ['loop', ANIM_LOOP]] as const) nick(k, all, Object.entries(ALSO[k]).map(([id, w]) => `${id}: ${w}`).join('\n'));
nick('sfx', SOUNDS, `
whoosh: whoosh|swoosh|woosh
camera: camera click|shutter|camera sound|camera shutter
applause: clapping|claps|clap|cheering|crowd cheer|cheer
ding: bell ding|bell
wrong: buzzer|error sound|wrong
success: win sound|correct sound|success
cash: money sound|cha ching|kaching|ka ching|cash
boom: explosion|bass drop|cinematic boom|blast
punch: hit|punch sound
drumroll: drumroll|drum roll
riser: rising sound|build up
typing: keyboard|keyboard typing
ring: phone ring|ringtone|telephone
waves: ocean|sea|beach sound
birds: bird|birds|chirping|bird sound
rain: rain sound
thunder: thunder|thunderstorm
wind: wind sound
heartbeat: heart beat|heartbeat
clock: ticking|tick tock|clock
gameover: sad trombone|fail|game over
airhorn: air horn|horn
laser: laser|pew
pop: pop|pop sound
click: mouse click|click
notify: notification|message sound
templebell: temple bell|ganta|pooja bell
scratch: dj scratch|record scratch
glass: glass breaking|breaking glass
steps: footsteps|walking sound
boing: spring|cartoon bounce
sparkle: magic|magic sound|twinkle
vinyl: crackle`);
// Moods a person may ask for, by song.
nick('song', MUSIC, `
kettle: chill|lofi|lo-fi|lo fi|relaxed|relaxing|study|coffee|cozy|cosy|hip hop
coastline: retro|80s|synthwave|night drive|neon
rooftop: party|dance|club|edm|energetic|upbeat|house|workout|fashion|dj
firstlight: epic|cinematic|dramatic|inspiring|inspirational|motivational|movie|trailer|film|grand|emotional epic
porch: acoustic|guitar|folk|warm|travel|vlog|friendly|family
coldsignal: trap|rap|dark|gym|aggressive|hard|gangster|attitude|intense|suspense|scary
stillwater: calm|ambient|meditation|peaceful|soft|sleep|slow|nature|yoga|soothing|quiet|gentle|background
templestreet: carnatic|indian|classical|devotional|traditional|temple|south indian|kannada|veena
dasara: festival|dasara|dussehra|drums|dollu|celebration|diwali|festive|wedding procession|mass
sunnyside: happy|cheerful|fun|joyful|funny|kids|cute|comedy|cooking|playful|positive
pixelrun: game|gaming|8 bit|8-bit|arcade|chiptune|video game
letters: sad|emotional|piano|romantic|love|melancholy|slow piano|heartbreak|wedding|nostalgic`);
nick('curve', SPEED_CURVES, `
hero: slow in the middle|hero moment
montage: velocity|velocity edit
bullet: bullet time|matrix`);
nick('font', FONTS, `
Noto Sans Kannada: kannada font|kannada
Bebas Neue: bebas neue
Playfair Display: playfair display|serif|elegant
Pacifico: handwriting|cursive|script
Permanent Marker: marker pen|permanent marker
Geist: simple|plain`);
nick('style', TEXT_PRESETS, `
headline: headline|bold title|big title
neon: neon|glowing
highlighter: highlighted|highlighter
typed: typewriter
wedding: wedding|invitation
comic: comic|cartoon
film: movie title|film title|cinematic
alert: breaking news|news
outline: outlined|hollow
karaoke: karaoke
party: rainbow
quote: quote
price: price tag|price`);
for (const s of SHAPES) { const n: Name = { k: 'sticker', id: `shape:${s.id}:#ffffff`, name: s.name.toLowerCase(), w: 2 }; put(s.name, n); for (const w of (s.words ?? '').split(' ')) if (w.length > 2) put(w, { ...n, w: 1 }); }
// The first word of a sticker is its name, the rest are for searching.
for (const g of STICKERS) for (const [e, words] of g.items) {
  const ws = words.split(' '), two = ws[0] in COLOURS || /^(two|broken|full|half|up|down|left|right|one|hands)$/.test(ws[0]), name = two ? ws.slice(0, 2).join(' ') : ws[0];
  put(name, { k: 'sticker', id: e, name, w: 3 });
  for (const w of ws.slice(1)) if (w.length > 2) put(w, { k: 'sticker', id: e, name, w: 1 });
}
for (const [w, e, name] of [['heart', '❤️', 'heart'], ['hearts', '💕', 'hearts'], ['red heart', '❤️', 'heart'], ['fire', '🔥', 'fire'], ['laughing', '😂', 'laugh'], ['laughing face', '😂', 'laugh'], ['crying', '😭', 'cry'], ['smiley', '😊', 'smile'], ['smiley face', '😊', 'smile'], ['smiling face', '😊', 'smile'], ['thumbs up', '👍', 'thumbs up'], ['thumbs down', '👎', 'thumbs down'], ['like button', '👍', 'thumbs up'], ['subscribe', '🔔', 'bell'], ['tick', '✅', 'tick'], ['check mark', '✅', 'tick'], ['checkmark', '✅', 'tick'], ['crown', '👑', 'crown'], ['rocket', '🚀', 'rocket'], ['diya', '🪔', 'diya'], ['namaste', '🙏', 'namaste'], ['india flag', '🇮🇳', 'india flag'], ['indian flag', '🇮🇳', 'india flag'], ['birthday cake', '🎂', 'cake'], ['party popper', '🎉', 'party popper'], ['question mark', '❓', 'question mark'], ['exclamation mark', '❗', 'exclamation mark'], ['hundred', '💯', 'hundred'], ['location pin', '📍', 'pin'], ['sun', '🌞', 'sun'], ['flower', '🌸', 'flower'], ['arrow', 'shape:arrow:#ffffff', 'arrow'], ['circle', 'shape:ring:#ffffff', 'ring'], ['star', '⭐', 'star']] as const) { const l = index.get(w)?.filter((x) => x.k !== 'sticker') ?? []; index.set(w, [{ k: 'sticker', id: e, name, w: 3 }, ...l]); for (const q of w.split(' ')) teach(q); NAME_LONGEST = Math.max(NAME_LONGEST, w.split(' ').length); }
const VOICES: [Voice, string, string][] = [
  ['deep', 'deep', 'deep|deeper|low|villain|heavy|manly|man|male|lower|thick'], ['high', 'high', 'high|higher|chipmunk|squeaky|girl|female|woman|mouse|helium|funny|cartoon|squirrel'],
  ['echo', 'echo', 'echo|echoey|echoing'], ['robot', 'robot', 'robot|robotic|machine|cyborg'], ['radio', 'radio', 'radio|old radio'], ['none', 'natural', 'natural|normal|original|back to normal'],
  ['kid', 'kid', 'kid|child|baby'], ['monster', 'monster', 'monster|demon|beast'], ['alien', 'alien', 'alien'], ['android', 'android', 'android'], ['telephone', 'telephone', 'telephone|phone|phone call'], ['walkie', 'walkie-talkie', 'walkie talkie'], ['hall', 'hall', 'hall|reverb'], ['ghost', 'ghost', 'ghost'], ['giant', 'giant', 'giant'],
  ...LATER.filter((x) => !['high', 'deep', 'echo', 'robot', 'radio', 'kid', 'monster', 'alien', 'android', 'telephone', 'walkie', 'hall', 'ghost', 'giant', 'warm', 'bright', 'crisp', 'air', 'dream', 'room', 'pitch', 'sweet', 'bass', 'treble', 'vinyl', 'lofi'].includes(x.id)).map((x): [Voice, string, string] => [x.id, x.name.toLowerCase(), x.name.toLowerCase().replace(/-/g, ' ')]),
];
for (const [id, name, words] of VOICES) for (const w of words.split('|')) put(w, { k: 'voice', id, name, w: 3 });
const MOODS: [Mood, string][] = [
  ['cinematic', 'a movie|a film|movie like|cinematic|cinema|like a movie|movie look|film look|like a film|filmy|movie like|hollywood|netflix|cinema look|cinematic look'], ['vintage', 'vintage|retro|old|old school|nostalgic|70s|60s|80s|90s|old photo|classic look|film camera'], ['oldfilm', 'old film|old movie|silent movie|antique|1920s|charlie chaplin'], ['vhs', 'vhs|vhs look|camcorder look|old tape look|home video look'],
  ['horror', 'horror|scary|spooky|creepy|haunted|halloween|horror movie'], ['romantic', 'romantic|lovely|wedding|love story|romance'], ['dreamy', 'dreamy|dream|dreamlike|magical|fairy tale|fairytale|heavenly|ethereal'], ['sunset', 'cozy|cosy|homely|sunset|golden hour|sunrise|sun set'],
  ['noir', 'noir|detective|mafia'], ['moody', 'moody|dramatic|serious|intense|dark and moody|thriller|mysterious'], ['clean', 'clean|fresh|minimal|professional|natural look'], ['cold', 'winter|icy|frozen|cold look|snowy look'],
  ['neon', 'cyberpunk|neon|futuristic|night city|sci fi|scifi|sci-fi'], ['vivid', 'vivid|colorful|colourful|pop|lively|bold|popping|bright and colourful|bright and colorful|vibrant'], ['summer', 'summer|sunny|beachy|tropical|summery'], ['soft', 'soft|pastel|gentle|airy|cute|aesthetic'], ['sad', 'sad|gloomy|depressing|melancholic|lonely'], ['glitchy', 'glitchy|hacker|hacked'], ['night', 'night|night time|nighttime|night-time|midnight|moonlight|moonlit|day for night|the night|evening'],
];
for (const [id, words] of MOODS) for (const w of words.split('|')) put(w, { k: 'mood', id, name: w, w: 3 });

export interface Found { hit: Name; from: number; to: number }
/** Best name of the wanted kinds among the words. Longer names win, then real names over search words. */
export const findName = (words: string[], kinds: NameKind[], least = 1, dull?: boolean[]): Found | null => {
  // `dull` words (add, left, this) are not names on their own, only inside one (thumbs up).
  let best: Found | null = null, score = 0;
  for (let i = 0; i < words.length; i++) for (let n = Math.min(NAME_LONGEST, words.length - i); n > 0; n--) {
    if (n === 1 && dull?.[i]) continue;
    const l = index.get(words.slice(i, i + n).join(' ')); if (!l) continue;
    for (const h of l) { const k = kinds.indexOf(h.k); if (k < 0 || h.w < least) continue; const s = n * 10 + h.w * 3 - k * 0.5; if (s > score) { score = s; best = { hit: h, from: i, to: i + n }; } }
  }
  return best;
};
/** Everything one word or phrase could name. */
export const namesOf = (phrase: string): Name[] => index.get(norm(phrase)) ?? [];
export const knowsName = (w: string) => index.has(w);
