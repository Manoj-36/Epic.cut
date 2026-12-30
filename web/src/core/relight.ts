// Lights that are set up after the fact: two lamps and the colour of the shade between them.
export interface Lamp { at: [number, number]; color: [number, number, number]; power: number } // at: where it stands, from the middle of the picture (or of the face), right and down, in long sides
export interface Light { id: string; name: string; group: 'Facial' | 'Ambient' | 'Creative'; start: number; shade: [number, number, number]; lamps: [Lamp, Lamp]; words: string }
const l = (id: string, name: string, group: Light['group'], start: number, shade: Light['shade'], a: [number, number, number, Lamp['color']], b: [number, number, number, Lamp['color']], words = ''): Light => ({ id, name, group, start, shade, lamps: [{ at: [a[0], a[1]], power: a[2], color: a[3] }, { at: [b[0], b[1]], power: b[2], color: b[3] }], words });
export const LIGHTS: Light[] = [
  l('warmglow', 'Warm glow', 'Facial', 0.55, [0.74, 0.76, 0.86], [-0.5, 0.35, 1, [1, 0.72, 0.5]], [0.5, -0.4, 0.35, [1, 0.9, 0.8]], 'peach skin'),
  l('softlight', 'Soft light', 'Facial', 0.4, [0.84, 0.84, 0.86], [0, -0.5, 0.8, [1, 0.98, 0.95]], [0, 0.45, 0.4, [1, 0.97, 0.94]], 'beauty even'),
  l('window', 'Window', 'Facial', 0.65, [0.5, 0.52, 0.6], [-0.7, -0.15, 1.25, [0.9, 0.96, 1]], [0.6, 0.1, 0.08, [0.7, 0.78, 0.9]], 'side daylight'),
  l('morningsun', 'Morning sun', 'Facial', 0.6, [0.72, 0.68, 0.7], [0.6, -0.2, 1.15, [1, 0.84, 0.46]], [-0.5, 0.3, 0.25, [1, 0.8, 0.62]], 'yellow sunrise'),
  l('studio', 'Studio', 'Facial', 0.5, [0.62, 0.63, 0.66], [-0.35, -0.45, 1.05, [1, 1, 1]], [0.55, -0.1, 0.4, [0.92, 0.95, 1]], 'key light portrait'),
  l('goldenhour', 'Golden hour', 'Ambient', 0.6, [0.68, 0.54, 0.48], [0.75, -0.1, 1.2, [1, 0.62, 0.26]], [-0.6, 0.2, 0.25, [1, 0.7, 0.5]], 'sunset orange'),
  l('bluehour', 'Blue hour', 'Ambient', 0.55, [0.42, 0.52, 0.8], [0, -0.7, 0.8, [0.66, 0.82, 1]], [0.5, 0.4, 0.2, [0.5, 0.62, 1]], 'dusk evening'),
  l('candle', 'Candle', 'Ambient', 0.65, [0.3, 0.22, 0.2], [-0.25, 0.4, 1.35, [1, 0.6, 0.24]], [0.4, 0.5, 0.35, [1, 0.45, 0.16]], 'fire warm dark'),
  l('overcast', 'Overcast', 'Ambient', 0.35, [0.86, 0.88, 0.9], [0, -0.8, 0.5, [0.94, 0.97, 1]], [0, 0.6, 0.2, [0.95, 0.96, 0.97]], 'cloudy flat'),
  l('moonlight', 'Moonlight', 'Ambient', 0.6, [0.2, 0.27, 0.46], [0.4, -0.65, 1, [0.62, 0.78, 1]], [-0.6, 0.2, 0.12, [0.4, 0.5, 0.9]], 'night cold'),
  l('neonduo', 'Neon duo', 'Creative', 0.7, [0.34, 0.26, 0.46], [-0.62, 0, 1.2, [1, 0.2, 0.62]], [0.62, 0, 1.2, [0.16, 0.45, 1]], 'pink blue cyberpunk'),
  l('sunsetduo', 'Sunset duo', 'Creative', 0.65, [0.42, 0.32, 0.44], [0.62, 0, 1.2, [1, 0.5, 0.16]], [-0.62, 0, 1.05, [0.56, 0.26, 1]], 'orange violet purple'),
  l('tealorange', 'Teal and orange', 'Creative', 0.6, [0.4, 0.42, 0.46], [0.62, -0.1, 1.15, [1, 0.56, 0.2]], [-0.62, 0.1, 1, [0.1, 0.74, 0.78]], 'cinema blockbuster'),
  l('club', 'Club', 'Creative', 0.7, [0.26, 0.24, 0.32], [0, -0.65, 1.35, [1, 0.16, 0.2]], [0, 0.6, 0.9, [0.3, 1, 0.76]], 'party red mint'),
  l('limeviolet', 'Lime and violet', 'Creative', 0.65, [0.34, 0.32, 0.42], [-0.62, -0.1, 1.1, [0.7, 1, 0.16]], [0.62, 0.1, 1.15, [0.54, 0.2, 1]], 'green purple'),
];
/** What is made better in the picture itself, before anything else is laid on it. All from 0 to 1. */
export interface Mend {
  noise?: number; // grain and blotches of a dark picture
  auto?: number; // Auto enhance: a little cleaning, sharpness and depth, together with Clip.auto
  smooth?: number; glow?: number; eyes?: number; // on the face: soft skin, brighter, brighter eyes
  slim?: number; // the face narrower
  light?: string; lit?: number; // one of LIGHTS and its strength
}
export const mends = (m?: Mend) => !!m && !!(m.noise || m.auto || m.smooth || m.glow || m.eyes || m.slim || (m.light && m.lit));
export const onFace = (m?: Mend) => !!m && !!(m.smooth || m.glow || m.eyes || m.slim);
