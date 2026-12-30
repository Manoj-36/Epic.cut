// What each thing with keys is called, and the range of its slider.
import { type KfProp } from '../../../core/model.ts';
import { LOUDEST } from '../../../core/voices.ts';

/** Half of the slider for 0 to 100, the other half for 100 to 1000. */
export const LOUD: [(v: number) => number, (x: number) => number] = [(v) => (v <= 1 ? v / 2 : 0.5 + Math.log10(v) / 2), (x) => (x <= 0.5 ? Math.round(x * 200) / 100 : Math.round(10 ** (x * 2 - 1) * 100) / 100)];
export interface What { name: string; min: number; max: number; step?: number; reset: number; fmt?: (v: number) => string; parse?: (s: string) => number; bend?: [(v: number) => number, (x: number) => number] }
const deg = { min: -180, max: 180, step: 1, reset: 0, fmt: (v: number) => `${Math.round(v)}°`, parse: parseFloat }, share = { min: 0, max: 1, reset: 1 }, both = { min: -1, max: 1, reset: 0 }, one = { min: 0, max: 1, reset: 0 }, ink = { min: 0, max: 0xffffff, reset: 0xffffff };
export const WHAT: Record<KfProp, What> = {
  x: { name: 'Left to right', ...both, step: 0.002 }, y: { name: 'Up and down', ...both, step: 0.002 }, scale: { name: 'Size', min: 0.05, max: 4, reset: 1 }, rotation: { name: 'Rotation', ...deg }, opacity: { name: 'Opacity', ...share },
  volume: { name: 'Volume', min: 0, max: LOUDEST, reset: 1, fmt: (v) => String(Math.round(v * 100)), bend: LOUD }, filterAmount: { name: 'Filter strength', ...share }, effectAmount: { name: 'Effect strength', ...share, reset: 0.6 }, adjustAmount: { name: 'All adjustments', ...share },
  maskX: { name: 'Mask left to right', ...both }, maskY: { name: 'Mask up and down', ...both }, maskW: { name: 'Mask width', min: 0.05, max: 2, reset: 0.6 }, maskH: { name: 'Mask height', min: 0.05, max: 2, reset: 0.6 }, maskR: { name: 'Mask rotation', ...deg }, maskF: { name: 'Mask soft edge', ...one, reset: 0.05 },
  cropL: { name: 'Crop left', ...one, max: 0.9 }, cropT: { name: 'Crop top', ...one, max: 0.9 }, cropR: { name: 'Crop right', ...one, max: 0.9 }, cropB: { name: 'Crop bottom', ...one, max: 0.9 },
  'adjust.bright': { name: 'Brightness', ...both }, 'adjust.whites': { name: 'Whites', ...both }, 'adjust.blacks': { name: 'Blacks', ...both }, 'adjust.brilliance': { name: 'Brilliance', ...both }, 'adjust.clarity': { name: 'Clarity', ...both },
  'adjust.exposure': { name: 'Exposure', ...both }, 'adjust.contrast': { name: 'Contrast', ...both }, 'adjust.saturation': { name: 'Saturation', ...both }, 'adjust.temp': { name: 'Temp', ...both }, 'adjust.tint': { name: 'Hue', ...both },
  'adjust.highlights': { name: 'Highlights', ...both }, 'adjust.shadows': { name: 'Shadows', ...both }, 'adjust.fade': { name: 'Fade', ...one }, 'adjust.vignette': { name: 'Vignette', ...one }, 'adjust.sharpen': { name: 'Sharpen', ...one }, 'adjust.grain': { name: 'Grain', ...one },
  'chroma.similarity': { name: 'Colour removal', min: 0.02, max: 1, reset: 0.35 }, 'chroma.smooth': { name: 'Removal soft edge', ...one, reset: 0.1 },
  'text.size': { name: 'Text size', min: 16, max: 400, step: 1, reset: 88, fmt: (v) => String(Math.round(v)), parse: parseFloat }, 'text.spacing': { name: 'Letter spacing', min: -0.1, max: 0.6, step: 0.005, reset: 0 }, 'text.lineHeight': { name: 'Line height', min: 0.7, max: 2.2, reset: 1.15, fmt: (v) => v.toFixed(2), parse: parseFloat },
  'text.stroke': { name: 'Outline', min: 0, max: 0.4, step: 0.005, reset: 0, fmt: (v) => String(Math.round(v * 250)), parse: (s) => parseFloat(s) / 250 }, 'text.shadow': { name: 'Shadow', ...one, reset: 0.35 },
  'text.color': { name: 'Text colour', ...ink }, 'text.gradient': { name: 'Lower colour', ...ink }, 'text.strokeColor': { name: 'Outline colour', ...ink }, 'text.bg': { name: 'Box colour', ...ink },
};
export const hex = (v: number) => `#${Math.round(v).toString(16).padStart(6, '0')}`;
