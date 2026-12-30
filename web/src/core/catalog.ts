// Every look, effect, transition and animation the editor offers. Original names and maths.
import { type Adjust, type TextStyle, DEFAULT_TEXT } from './model.ts';
import type { Recipe } from './recipes.ts';

export interface Look extends Partial<Adjust> { mono?: number; frame?: keyof typeof FRAMES; sh?: [number, number, number]; hi?: [number, number, number] }
/** Edges that belong to a look, drawn by the layer shader inside what is seen of the clip: a worn print, a strip of film with holes, the white rim of a booth picture, an instant print, a rough film gate, burnt edges, frost. */
export const FRAMES = { worn: 1, strip: 2, booth: 3, instant: 4, gate: 5, burnt: 6, frost: 7 } as const;
/** `look` is worked out by the layer shader. Newer filters have a recipe for their colours instead (core/recipes.ts) and use `look` only for dark edges, grain and sharpness. */
export interface Filter { id: string; name: string; group: string; look: Look; cook?: Recipe }

const F = (id: string, name: string, group: string, look: Look): Filter => ({ id, name, group, look });
const C = (id: string, name: string, group: string, cook: Recipe, look: Look = {}): Filter => ({ id, name, group, look, cook });
export const FILTERS: Filter[] = [
  F('daybreak', 'Daybreak', 'Life', { exposure: 0.12, contrast: 0.08, saturation: 0.12, temp: 0.14, shadows: 0.15 }),
  F('clean', 'Clean', 'Life', { exposure: 0.1, contrast: 0.12, saturation: 0.05, highlights: -0.15, sharpen: 0.2 }),
  F('monsoon', 'Monsoon', 'Life', { contrast: 0.1, saturation: 0.18, temp: -0.12, tint: -0.08, shadows: 0.1, fade: 0.08 }),
  F('meadow', 'Spring', 'Life', { exposure: 0.06, contrast: 0.1, saturation: 0.26, tint: -0.1, temp: 0.08, shadows: 0.12 }),
  C('freshair', 'Fresh air', 'Life', { ev: 0.12, punch: 0.14, vib: 0.22, warm: -0.05, black: 0.01, skin: 0.6, only: [[250, 45, 0, 1.12, 0]] }, { sharpen: 0.12 }),
  C('asitwas', 'Natural', 'Life', { ev: 0.1, punch: 0.1, vib: 0.1, black: 0.008, skin: 0.8 }),
  C('windowseat', 'Soft light', 'Life', { ev: 0.2, punch: 0.12, sat: 0.92, warm: 0.04, hi: [85, 0.012], lo: [230, 0.01], skin: 0.75, only: [[140, 45, 6, 0.85, 0]] }),
  C('barefoot', 'Daily', 'Life', { ev: 0.14, punch: 0.14, warm: 0.1, sat: 0.95, lo: [120, 0.012], hi: [82, 0.018], skin: 0.65, only: [[130, 45, -10, 0.9, 0], [250, 50, -8, 0.85, 0.01]] }),
  C('greenleaf', 'Green leaf', 'Life', { ev: 0.12, punch: 0.2, vib: 0.1, lo: [170, 0.018], hi: [95, 0.01], skin: 0.85, only: [[125, 45, 10, 1.12, 0], [250, 45, -6, 0.95, 0]] }),
  C('kindlight', 'Fair', 'Portrait', { ev: 0.34, punch: 0.06, curve: [[0, 0.02], [0.3, 0.33], [0.7, 0.74], [1, 0.985]], sat: 0.94, warm: 0.05, skin: 0.8, only: [[140, 45, 0, 0.75, 0], [250, 50, 0, 0.8, 0.01]] }),
  C('lampglow', 'Velvet', 'Portrait', { ev: 0.1, punch: 0.14, warm: 0.18, vib: 0.1, lo: [40, 0.01], hi: [80, 0.014], skin: 0.65 }, { vignette: 0.14 }),
  C('studioday', 'Studio', 'Portrait', { ev: 0.14, punch: 0.24, at: 0.5, sat: 0.96, warm: -0.03, skin: 0.85, only: [[250, 50, 0, 0.85, 0]] }, { sharpen: 0.18 }),
  C('duskface', 'Dusk portrait', 'Portrait', { punch: 0.2, sat: 0.88, lo: [262, 0.04], mid: [290, 0.012], hi: [55, 0.016], skin: 0.88 }, { vignette: 0.2 }),
  C('bronze', 'Bronze', 'Portrait', { ev: -0.05, punch: 0.3, sat: 0.92, warm: 0.12, lo: [35, 0.016], hi: [75, 0.014], skin: 0.7, only: [[140, 50, -14, 0.65, -0.02], [250, 55, -12, 0.6, 0]] }, { vignette: 0.18 }),
  F('skin', 'Soft skin', 'Portrait', { exposure: 0.08, contrast: -0.08, saturation: -0.04, temp: 0.08, tint: 0.06, highlights: -0.1, shadows: 0.2 }),
  F('linen', 'Soft day', 'Portrait', { exposure: 0.16, contrast: -0.12, saturation: -0.16, temp: 0.06, shadows: 0.18, fade: 0.1 }),
  C('cotton', 'Milk', 'Portrait', { ev: 0.5, punch: -0.1, black: 0.05, sat: 0.86, warm: 0.03, hi: [40, 0.008], skin: 0.75 }),
  C('powder', 'Rosy', 'Portrait', { ev: 0.4, punch: -0.06, black: 0.06, sat: 0.82, lo: [330, 0.018], mid: [350, 0.012], hi: [10, 0.018], skin: 0.92, only: [[140, 50, 12, 0.7, 0.02]] }),
  C('paleshore', 'Porcelain', 'Portrait', { ev: 0.36, punch: -0.04, black: 0.04, sat: 0.84, lo: [215, 0.024], mid: [205, 0.012], hi: [90, 0.014], skin: 0.95, only: [[250, 50, -18, 0.85, 0.02], [140, 45, 14, 0.7, 0.01]] }),
  C('lullaby', 'Cozy', 'Portrait', { ev: 0.12, punch: -0.14, black: 0.07, white: 0.97, sat: 0.8, warm: 0.12, lo: [45, 0.02], mid: [70, 0.01], hi: [80, 0.022], skin: 0.65 }),
  C('condensed', 'Ivory', 'Creamy', { ev: 0.56, punch: -0.04, black: 0.055, white: 0.985, sat: 0.84, warm: 0.16, lo: [60, 0.022], mid: [75, 0.018], hi: [84, 0.04], skin: 0.5, only: [[250, 55, -16, 0.6, 0.02]] }),
  C('vanilla', 'Vanilla', 'Creamy', { ev: 0.42, punch: 0.06, black: 0.035, sat: 0.88, warm: 0.12, lo: [55, 0.024], mid: [86, 0.014], hi: [92, 0.05], skin: 0.5, only: [[140, 45, -8, 0.72, 0.01], [250, 50, -10, 0.65, 0]] }),
  C('caramel', 'Caramel', 'Creamy', { ev: 0.1, punch: 0.18, black: 0.025, sat: 0.9, warm: 0.16, lo: [42, 0.026], mid: [58, 0.014], hi: [78, 0.022], skin: 0.65, only: [[140, 50, -24, 0.7, 0], [250, 55, -20, 0.55, 0]] }),
  C('strawberry', 'Strawberry milk', 'Creamy', { ev: 0.48, punch: 0.02, black: 0.05, sat: 0.92, green: -0.14, lo: [352, 0.034], mid: [0, 0.016], hi: [15, 0.028], skin: 0.75, only: [[15, 35, -4, 1.1, 0.01], [140, 45, 10, 0.6, 0.02]] }),
  C('tadka', 'Delicious', 'Food', { ev: 0.12, punch: 0.26, warm: 0.12, vib: 0.12, skin: 0.78, only: [[35, 28, 0, 1, 0.01], [90, 30, -4, 1.15, 0.01], [135, 35, -4, 1.1, 0]] }, { sharpen: 0.2 }),
  C('fresh', 'Fresh', 'Food', { ev: 0.28, punch: 0.16, warm: -0.02, vib: 0.18, skin: 0.75, only: [[130, 45, 4, 1.25, 0.02], [28, 24, 0, 1.12, 0]] }, { sharpen: 0.22 }),
  C('bakery', 'Bakery', 'Food', { ev: 0.26, punch: 0.08, black: 0.025, sat: 0.95, warm: 0.2, lo: [55, 0.014], mid: [75, 0.01], hi: [82, 0.026], skin: 0.65, only: [[250, 55, 0, 0.6, 0]] }),
  C('mango', 'Mango', 'Food', { ev: 0.18, punch: 0.18, warm: 0.1, vib: 0.15, skin: 0.8, only: [[85, 36, -4, 1.28, 0.02], [140, 40, -10, 1.1, 0]] }),
  C('biscuit', 'Biscuit', 'Pets', { ev: 0.2, punch: 0.18, warm: 0.1, vib: 0.08, hi: [80, 0.018], skin: 0.7, only: [[60, 32, 0, 1.12, 0.01], [140, 45, -6, 0.85, 0]] }, { sharpen: 0.3 }),
  C('softpaws', 'Soft paws', 'Pets', { ev: 0.32, punch: 0.04, black: 0.03, sat: 0.86, warm: 0.06, lo: [20, 0.014], hi: [70, 0.018], skin: 0.8, only: [[250, 50, -10, 0.8, 0.01]] }),
  C('blackcoat', 'Dark fur', 'Pets', { ev: 0.3, punch: 0.12, at: 0.7, curve: [[0, 0.01], [0.2, 0.27], [0.6, 0.64], [1, 0.99]], vib: 0.12, lo: [255, 0.012], skin: 0.75 }, { sharpen: 0.4 }),
  C('ghatroad', 'Road trip', 'Scenery', { ev: 0.04, punch: 0.2, black: 0.02, sat: 0.96, lo: [195, 0.034], mid: [170, 0.008], hi: [95, 0.01], skin: 0.88, only: [[130, 45, 12, 1.1, -0.02], [250, 45, -8, 0.9, 0]] }),
  C('harbour', 'Seaside', 'Scenery', { ev: 0.08, punch: 0.18, vib: 0.12, lo: [240, 0.03], hi: [75, 0.008], skin: 0.8, only: [[250, 50, -8, 1.25, -0.01], [200, 35, 4, 1.15, 0]] }),
  C('laterite', 'Canyon', 'Scenery', { punch: 0.2, warm: 0.12, sat: 1, lo: [30, 0.024], mid: [50, 0.008], hi: [72, 0.022], skin: 0.65, only: [[45, 26, 0, 1.12, 0], [130, 45, -8, 0.85, 0], [250, 50, -14, 0.9, 0]] }),
  C('clearsky', 'Clear sky', 'Scenery', { ev: 0.16, punch: 0.2, vib: 0.28, skin: 0.8, only: [[255, 45, -6, 1.2, -0.02], [130, 45, 4, 1.12, 0.01]] }, { sharpen: 0.15 }),
  C('backwater', 'Lake', 'Scenery', { ev: 0.05, punch: 0.1, black: 0.03, sat: 0.92, lo: [190, 0.03], mid: [165, 0.012], hi: [105, 0.018], skin: 0.95, only: [[130, 45, 10, 1, -0.01]] }),
  C('firstsnow', 'First snow', 'Seasons', { ev: 0.3, punch: 0.16, sat: 0.84, warm: -0.12, lo: [250, 0.026], hi: [235, 0.012], skin: 0.75, only: [[140, 50, 16, 0.6, 0], [28, 28, 0, 1.1, 0]] }, { sharpen: 0.15 }),
  C('frostedpane', 'Frosty window', 'Seasons', { ev: 0.24, punch: 0.1, black: 0.03, sat: 0.7, warm: -0.18, lo: [240, 0.036], mid: [228, 0.012], hi: [215, 0.016], skin: 0.6 }, { frame: 'frost' }),
  C('cocoa', 'Hot cocoa', 'Seasons', { ev: 0.08, punch: 0.18, black: 0.025, sat: 0.82, warm: 0.2, lo: [35, 0.03], mid: [55, 0.014], hi: [78, 0.026], skin: 0.45, only: [[250, 55, -10, 0.6, 0]] }, { vignette: 0.16 }),
  C('coldmorning', 'Winter cool', 'Seasons', { ev: 0.16, punch: 0.14, black: 0.02, sat: 0.86, lo: [252, 0.046], mid: [265, 0.008], hi: [62, 0.028], skin: 0.5 }),
  F('nightdrive', 'Night drive', 'Night', { exposure: -0.1, contrast: 0.25, saturation: 0.12, temp: -0.2, sh: [-0.02, 0, 0.1], hi: [0.05, -0.02, 0.06], vignette: 0.3 }),
  F('ultraviolet', 'Ultraviolet', 'Night', { contrast: 0.2, saturation: 0.15, tint: 0.3, temp: -0.18, sh: [0.06, -0.04, 0.14] }),
  F('neonrain', 'Neon', 'Night', { exposure: -0.05, contrast: 0.3, saturation: 0.35, temp: -0.12, tint: 0.14, sh: [-0.05, 0, 0.12], hi: [0.09, -0.03, 0.05], vignette: 0.25 }),
  C('streetlamp', 'Streetlight', 'Night', { ev: 0.16, punch: 0.26, at: 0.32, lo: [255, 0.05], mid: [62, 0.016], hi: [72, 0.036], vib: 0.1, skin: 0.45 }, { vignette: 0.18 }),
  C('hush', 'Midnight', 'Night', { ev: 0.1, punch: 0.2, at: 0.34, sat: 0.7, lo: [240, 0.05], mid: [225, 0.026], hi: [90, 0.012], black: 0.015, skin: 0.35 }, { vignette: 0.2 }),
  C('afterglow', 'Twilight', 'Night', { ev: 0.14, punch: 0.18, at: 0.35, lo: [295, 0.075], mid: [335, 0.034], hi: [45, 0.034], vib: 0.15, skin: 0.3 }),
  F('marigold', 'Marigold', 'Festival', { exposure: 0.08, contrast: 0.16, saturation: 0.34, temp: 0.24, sh: [0.03, 0, -0.03], hi: [0.05, 0.05, -0.05] }),
  F('rosewater', 'Rose', 'Festival', { exposure: 0.12, contrast: -0.02, saturation: 0.08, tint: 0.24, temp: 0.08, fade: 0.14, hi: [0.05, 0, 0.02] }),
  C('haldi', 'Haldi', 'Festival', { ev: 0.28, punch: 0.12, warm: 0.2, vib: 0.14, lo: [70, 0.022], mid: [88, 0.018], hi: [95, 0.04], skin: 0.5, only: [[90, 34, 0, 1.2, 0.01], [135, 40, -8, 1.05, 0]] }),
  C('silk', 'Silk and gold', 'Festival', { ev: 0.06, punch: 0.26, warm: 0.08, vib: 0.1, lo: [10, 0.03], hi: [85, 0.03], skin: 0.6, only: [[25, 30, 0, 1.16, -0.01], [85, 34, -4, 1.18, 0.01], [330, 40, 8, 1.1, 0]] }),
  C('diya', 'Diya light', 'Festival', { ev: 0.06, punch: 0.24, at: 0.35, warm: 0.3, lo: [30, 0.04], mid: [62, 0.024], hi: [80, 0.045], skin: 0.4 }, { vignette: 0.28 }),
  C('mandap', 'Mandap', 'Festival', { ev: 0.42, punch: 0.04, black: 0.03, sat: 0.94, hi: [65, 0.02], lo: [350, 0.016], skin: 0.75, only: [[25, 28, 0, 1.12, 0], [140, 45, 8, 0.85, 0.01]] }),
  C('fairylights', 'Fairy lights', 'Festival', { ev: 0.1, punch: 0.24, at: 0.38, warm: 0.16, vib: 0.1, lo: [20, 0.026], hi: [78, 0.034], skin: 0.5, only: [[25, 30, 0, 1.2, 0], [140, 45, 14, 0.95, -0.03]] }, { vignette: 0.18 }),
  C('pinewood', 'Pine and berry', 'Festival', { ev: 0.02, punch: 0.28, sat: 0.92, lo: [160, 0.034], hi: [70, 0.024], skin: 0.5, only: [[22, 30, -4, 1.3, -0.01], [135, 48, 18, 1.05, -0.05]] }, { vignette: 0.2 }),
  C('gingerbread', 'Gingerbread', 'Festival', { ev: 0.18, punch: 0.16, black: 0.02, sat: 0.92, warm: 0.2, lo: [40, 0.03], mid: [62, 0.014], hi: [82, 0.03], skin: 0.45, only: [[25, 30, 4, 1.12, 0]] }),
  C('midnightgold', 'Midnight gold', 'Festival', { ev: 0.04, punch: 0.34, at: 0.36, sat: 0.74, lo: [272, 0.05], mid: [70, 0.03], hi: [84, 0.075], skin: 0.25, only: [[85, 40, 0, 1.3, 0.01], [250, 50, 14, 0.7, -0.02]] }, { vignette: 0.24 }),
  C('champagne', 'Champagne', 'Festival', { ev: 0.34, punch: 0.14, black: 0.025, sat: 0.68, lo: [50, 0.02], mid: [75, 0.02], hi: [88, 0.05], skin: 0.45 }),
  C('rosecountdown', 'Rose and silver', 'Festival', { ev: 0.16, punch: 0.24, sat: 0.84, lo: [310, 0.03], mid: [350, 0.012], hi: [220, 0.012], skin: 0.55, only: [[15, 35, -6, 1.12, 0]] }),
  F('golden', 'Golden hour', 'Movies', { exposure: 0.06, contrast: 0.12, saturation: 0.2, temp: 0.38, vignette: 0.2, hi: [0.07, 0.04, -0.05] }),
  F('ember', 'Ember', 'Movies', { contrast: 0.28, saturation: 0.1, temp: 0.3, shadows: -0.15, vignette: 0.35, sh: [0.03, -0.01, -0.03] }),
  F('tealfire', 'Teal & orange', 'Movies', { contrast: 0.22, saturation: 0.08, sh: [-0.07, 0.02, 0.08], hi: [0.09, 0.03, -0.07] }),
  F('silver', 'Silver screen', 'Movies', { contrast: 0.32, saturation: -0.45, highlights: 0.1, shadows: -0.1, grain: 0.15 }),
  F('forest', 'Forest', 'Movies', { contrast: 0.15, saturation: -0.1, tint: -0.22, temp: 0.06, shadows: -0.1, sh: [-0.02, 0.03, 0] }),
  F('dune', 'Desert', 'Movies', { contrast: 0.12, saturation: -0.3, temp: 0.3, highlights: -0.1, fade: 0.1, hi: [0.06, 0.03, -0.04] }),
  F('slate', 'Moody', 'Movies', { exposure: -0.04, contrast: 0.2, saturation: -0.32, temp: -0.14, sh: [-0.02, 0.01, 0.05], vignette: 0.2 }),
  F('duskblue', 'Blue hour', 'Movies', { exposure: -0.12, contrast: 0.12, saturation: -0.06, temp: -0.34, tint: 0.06, sh: [-0.02, 0, 0.09], hi: [0.05, 0.01, -0.02] }),
  C('sodium', 'City night', 'Movies', { ev: -0.04, punch: 0.3, at: 0.38, sat: 0.72, warm: 0.12, lo: [130, 0.02], mid: [80, 0.024], hi: [72, 0.03], skin: 0.25, only: [[250, 55, -30, 0.5, 0]] }, { vignette: 0.24, grain: 0.08 }),
  C('northern', 'Nordic', 'Movies', { punch: 0.24, at: 0.46, sat: 0.6, warm: -0.12, lo: [225, 0.04], mid: [215, 0.02], hi: [190, 0.012], black: 0.012, skin: 0.35 }, { vignette: 0.16 }),
  F('thriller', 'Thriller', 'Movies', { exposure: -0.06, contrast: 0.34, saturation: -0.2, tint: -0.14, sh: [-0.04, 0.03, 0.03], hi: [0.03, 0.03, -0.04], vignette: 0.35 }),
  C('coppersea', 'Cinematic', 'Movies', { punch: 0.26, at: 0.44, sat: 0.94, lo: [215, 0.042], mid: [200, 0.006], hi: [62, 0.03], skin: 0.35, only: [[250, 55, -40, 0.9, 0], [130, 45, 26, 0.7, 0]] }),
  C('overcast', 'Rain', 'Movies', { ev: -0.06, punch: 0.18, sat: 0.66, lo: [230, 0.034], mid: [225, 0.012], hi: [215, 0.012], black: 0.02, skin: 0.3 }, { vignette: 0.15 }),
  C('oldgold', 'Old gold', 'Movies', { punch: 0.22, sat: 0.74, warm: 0.16, lo: [110, 0.014], mid: [90, 0.022], hi: [88, 0.042], black: 0.015, skin: 0.2 }, { vignette: 0.24 }),
  F('chai', 'Retro 70s', 'Retro', { contrast: 0.06, saturation: -0.05, temp: 0.32, fade: 0.18, sh: [0.05, 0.02, -0.02], hi: [0.05, 0.03, -0.03] }),
  F('sandal', 'Sandalwood', 'Film', { contrast: 0.02, saturation: -0.22, temp: 0.24, fade: 0.25, hi: [0.05, 0.03, 0] }),
  F('terracotta', 'Terracotta', 'Film', { contrast: 0.14, saturation: -0.08, temp: 0.26, tint: 0.1, fade: 0.1, sh: [0.05, 0, -0.01], hi: [0.04, 0.02, -0.02] }),
  F('film90', '90s film', 'Retro', { contrast: 0.05, saturation: 0.05, temp: 0.12, fade: 0.32, grain: 0.35, sh: [0.02, 0.01, 0.05], hi: [0.04, 0.03, -0.03] }),
  F('polaroid', 'Instant print', 'Retro', { exposure: 0.12, contrast: -0.1, saturation: -0.1, temp: 0.1, fade: 0.38, sh: [0, 0.03, 0.06], hi: [0.05, 0.04, -0.02], vignette: 0.15 }),
  F('cassette', '90s tape', 'Retro', { contrast: 0.18, saturation: 0.35, tint: 0.14, fade: 0.2, grain: 0.3, sh: [0.05, -0.02, 0.07] }),
  F('sepia', 'Sepia', 'Retro', { mono: 1, contrast: 0.05, fade: 0.16, sh: [0.1, 0.04, -0.04], hi: [0.1, 0.03, -0.12], grain: 0.2 }),
  F('postcard', 'Summer 98', 'Retro', { exposure: 0.06, contrast: 0.14, saturation: 0.18, fade: 0.24, temp: 0.1, tint: -0.06, sh: [0, 0.03, 0.05], hi: [0.05, 0.02, -0.05], grain: 0.12 }),
  F('attic', 'Faded', 'Retro', { contrast: -0.06, saturation: -0.34, temp: 0.2, fade: 0.42, grain: 0.25, vignette: 0.25, sh: [0.03, 0.02, 0] }),
  F('expired', 'Expired film', 'Retro', { contrast: 0.12, saturation: 0.08, fade: 0.26, tint: 0.16, grain: 0.3, sh: [0.06, 0, 0.05], hi: [-0.01, 0.05, -0.05] }),
  C('reelone', 'Film', 'Film', { ev: 0.08, punch: 0.16, curve: [[0, 0.045], [0.22, 0.2], [0.72, 0.77], [1, 0.965]], sat: 0.9, lo: [200, 0.034], hi: [78, 0.022], skin: 0.4, only: [[135, 45, 10, 0.8, 0], [250, 50, -14, 0.9, 0]] }, { grain: 0.1 }),
  C('lantern', 'Slide film', 'Film', { punch: 0.42, at: 0.46, vib: 0.12, sat: 1.06, lo: [285, 0.012], hi: [70, 0.008], skin: 0.3, only: [[250, 45, 6, 1.12, -0.03], [28, 24, 0, 1.1, -0.01]] }, { grain: 0.06 }),
  C('matinee', 'Indie', 'Film', { ev: 0.1, punch: 0.08, black: 0.06, white: 0.96, sat: 0.84, warm: 0.08, lo: [175, 0.036], mid: [60, 0.012], hi: [62, 0.034], skin: 0.35 }, { grain: 0.14 }),
  C('contact', 'Contact print', 'Film', { ev: 0.05, punch: 0.3, black: 0.05, white: 0.98, sat: 0.72, lo: [245, 0.04], hi: [98, 0.03], skin: 0.35 }, { grain: 0.16, vignette: 0.1 }),
  C('boxbrownie', 'Old photo', 'Retro', { ev: 0.08, punch: 0.1, black: 0.075, white: 0.95, sat: 0.62, warm: 0.2, lo: [70, 0.026], mid: [80, 0.018], hi: [85, 0.034], skin: 0.25 }, { grain: 0.2, vignette: 0.16, frame: 'worn' }),
  C('sprockets', 'Film strip', 'Film', { ev: 0.04, punch: 0.26, black: 0.02, sat: 0.95, lo: [205, 0.03], hi: [72, 0.026], skin: 0.4, only: [[250, 50, -10, 0.95, 0]] }, { grain: 0.12, frame: 'strip' }),
  C('gateweave', '8 mm film', 'Retro', { ev: 0.02, punch: 0.3, black: 0.035, white: 0.97, sat: 0.78, warm: 0.12, lo: [150, 0.02], mid: [75, 0.01], hi: [80, 0.034], skin: 0.3 }, { grain: 0.24, vignette: 0.22, frame: 'gate' }),
  C('singed', 'Burnt edge', 'Retro', { ev: 0.06, punch: 0.22, black: 0.03, sat: 0.84, warm: 0.24, lo: [35, 0.034], hi: [76, 0.036], skin: 0.25 }, { grain: 0.18, frame: 'burnt' }),
  C('snapshot', 'Snapshot', 'Retro', { ev: 0.16, punch: 0.06, black: 0.055, white: 0.97, sat: 0.86, lo: [200, 0.032], mid: [160, 0.01], hi: [80, 0.03], skin: 0.35 }, { grain: 0.08, frame: 'instant' }),
  C('ektar', 'Vivid film', 'Film', { ev: 0.04, punch: 0.3, vib: 0.16, sat: 1.04, warm: 0.04, lo: [265, 0.016], hi: [70, 0.012], skin: 0.5, only: [[25, 30, 2, 1.2, -0.01], [250, 45, -6, 1.12, -0.02]] }, { grain: 0.08 }),
  C('coolstock', 'Green film', 'Film', { ev: 0.12, punch: 0.18, black: 0.03, sat: 0.88, green: 0.06, lo: [165, 0.034], mid: [150, 0.01], hi: [60, 0.018], skin: 0.45, only: [[130, 45, 14, 0.9, 0]] }, { grain: 0.12 }),
  C('oldccd', '2000s digicam', 'Digicam', { ev: 0.14, punch: 0.34, at: 0.52, sat: 1.02, warm: -0.12, lo: [262, 0.03], hi: [215, 0.01], black: 0.018, skin: 0.4, only: [[28, 26, -4, 1.16, 0.01]] }, { sharpen: 0.5, grain: 0.12, vignette: 0.14 }),
  C('partyflash', 'Party flash', 'Digicam', { ev: 0.44, punch: 0.6, at: 0.4, sat: 0.98, lo: [285, 0.04], hi: [100, 0.018], skin: 0.4 }, { sharpen: 0.4, vignette: 0.7, grain: 0.12 }),
  C('flipphone', 'Flip phone', 'Digicam', { ev: 0.06, punch: 0.2, black: 0.05, white: 0.95, sat: 0.72, green: 0.05, lo: [235, 0.04], mid: [195, 0.012], hi: [105, 0.022], skin: 0.3 }, { sharpen: 0.35, grain: 0.3 }),
  C('memorycard', 'Memory card', 'Digicam', { ev: 0.22, punch: 0.26, vib: 0.2, green: -0.06, lo: [300, 0.02], mid: [330, 0.008], hi: [200, 0.012], skin: 0.5, only: [[250, 50, 8, 1.15, 0]] }, { sharpen: 0.45, grain: 0.08 }),
  C('fourposes', 'Four poses', 'Photo booth', { mono: [0.5, 0.42, 0.08], ev: 0.24, punch: 0.36, at: 0.46, black: 0.02 }, { grain: 0.14, frame: 'booth' }),
  C('mallbooth', 'Mall booth', 'Photo booth', { ev: 0.34, punch: 0.2, sat: 0.9, green: -0.05, lo: [330, 0.022], hi: [350, 0.01], skin: 0.75 }, { sharpen: 0.2, frame: 'booth' }),
  C('stationbooth', 'Station booth', 'Photo booth', { ev: 0.2, punch: 0.28, black: 0.03, sat: 0.82, lo: [195, 0.04], hi: [78, 0.03], skin: 0.35 }, { grain: 0.1, vignette: 0.1, frame: 'booth' }),
  F('ink', 'Ink', 'Black & white', { mono: 1, contrast: 0.45, shadows: -0.1 }),
  F('mist', 'Soft mono', 'Black & white', { mono: 1, contrast: -0.12, fade: 0.3, exposure: 0.08 }),
  F('noir', 'Noir', 'Black & white', { mono: 1, exposure: -0.1, contrast: 0.6, vignette: 0.55, grain: 0.25 }),
  F('charcoal', 'Charcoal', 'Black & white', { mono: 1, exposure: -0.05, contrast: 0.2, fade: 0.12, grain: 0.15, sharpen: 0.3 }),
  F('platinum', 'Warm mono', 'Black & white', { mono: 1, exposure: 0.1, contrast: 0.15, highlights: -0.1, sh: [0.02, 0.015, 0.01], hi: [0.03, 0.02, 0] }),
  F('bluenote', 'Blue mono', 'Black & white', { mono: 1, contrast: 0.24, sh: [-0.02, 0.01, 0.12], hi: [-0.01, 0.01, 0.04], vignette: 0.2 }),
  C('highsun', 'High contrast', 'Black & white', { mono: [0.78, 0.28, -0.06], punch: 0.42, at: 0.45 }, { grain: 0.06 }),
  C('softlead', 'Silver mono', 'Black & white', { mono: [0.42, 0.46, 0.12], ev: 0.16, punch: 0.06, black: 0.04, white: 0.985, hi: [80, 0.004] }),
  F('lagoon', 'Lagoon', 'Stylized', { exposure: 0.06, contrast: 0.14, saturation: 0.24, temp: -0.16, tint: -0.06, hi: [0.02, 0.02, 0] }),
  F('ice', 'Ice', 'Stylized', { exposure: 0.1, contrast: 0.15, saturation: -0.15, temp: -0.4, hi: [-0.03, 0.02, 0.06] }),
  F('candy', 'Candy', 'Stylized', { exposure: 0.1, saturation: 0.5, tint: 0.18, contrast: 0.05, hi: [0.05, -0.02, 0.05] }),
  F('volt', 'Vivid', 'Stylized', { contrast: 0.35, saturation: 0.6, sharpen: 0.3 }),
  F('citrus', 'Citrus', 'Stylized', { exposure: 0.08, contrast: 0.2, saturation: 0.42, tint: -0.18, temp: 0.2, sh: [-0.02, 0.03, 0.02] }),
  F('bleach', 'Bleach bypass', 'Stylized', { exposure: 0.14, contrast: 0.42, saturation: -0.5, highlights: 0.15, sharpen: 0.25 }),
  C('goldenhaze', 'Golden haze', 'Vibe', { ev: 0.2, punch: 0.0, black: 0.078, white: 0.975, sat: 0.86, warm: 0.34, lo: [45, 0.055], mid: [70, 0.034], hi: [80, 0.1], skin: 0.35, only: [[250, 60, -30, 0.36, 0.07], [130, 50, -36, 1.05, 0.02]] }, { vignette: 0.2 }),
  C('tealnight', 'Midnight teal', 'Night', { ev: -0.3, punch: 0.36, at: 0.4, sat: 0.74, warm: -0.1, lo: [222, 0.07], mid: [208, 0.04], hi: [78, 0.042], skin: 0.35, only: [[130, 50, 46, 0.6, -0.03], [250, 50, -24, 0.9, -0.02], [40, 30, 0, 1.15, 0.01]] }, { vignette: 0.3 }),
  C('peachfilm', 'Peach', 'Film', { ev: 0.24, punch: 0.18, black: 0.05, white: 0.98, sat: 0.95, warm: 0.12, lo: [15, 0.04], mid: [42, 0.045], hi: [55, 0.075], skin: 0.3, only: [[250, 55, -58, 0.95, 0.04], [130, 48, -42, 0.72, 0.03], [25, 30, 10, 1.1, 0.02]] }, { grain: 0.14 }),
  C('jadestock', 'Jade film', 'Film', { ev: 0.06, punch: 0.28, black: 0.05, white: 0.98, sat: 0.85, green: 0.03, lo: [172, 0.09], mid: [165, 0.036], hi: [105, 0.05], skin: 0.35, only: [[128, 50, 40, 1.15, -0.04], [250, 55, -56, 0.9, -0.01], [28, 28, 6, 1.1, 0]] }, { grain: 0.16, vignette: 0.12 }),
  C('silverbath', 'Gritty', 'Film', { ev: 0.04, punch: 0.62, at: 0.46, sat: 0.4, lo: [235, 0.026], hi: [82, 0.014], skin: 0.25, only: [[25, 30, 0, 1.25, 0]] }, { sharpen: 0.3, grain: 0.18, vignette: 0.12 }),
  C('sorbet', 'Sorbet', 'Vibe', { ev: 0.44, punch: -0.02, black: 0.07, white: 0.985, sat: 1, lo: [320, 0.02], mid: [355, 0.01], hi: [35, 0.03], skin: 0.96, only: [[250, 55, 48, 1.12, 0.09], [132, 42, 44, 0.95, 0.09]] }),
  C('rustsea', 'Blockbuster', 'Movies', { ev: 0.02, punch: 0.34, at: 0.44, sat: 0.9, lo: [208, 0.07], mid: [200, 0.01], hi: [58, 0.05], black: 0.012, skin: 0.45, only: [[250, 55, -42, 0.95, -0.01], [125, 48, -42, 0.95, -0.02], [40, 28, -4, 1.18, 0]] }, { vignette: 0.2 }),
  C('roseneon', 'Rose neon', 'Night', { ev: -0.02, punch: 0.32, at: 0.4, sat: 1, lo: [278, 0.1], mid: [325, 0.05], hi: [5, 0.05], skin: 0.35, only: [[250, 55, 36, 1.05, -0.02], [125, 50, 70, 0.5, -0.03]] }, { vignette: 0.24 }),
  C('blackvelvet', 'Black velvet', 'Black & white', { mono: [0.72, 0.36, -0.08], ev: -0.12, punch: 0.72, at: 0.5, hi: [72, 0.014], lo: [265, 0.014] }, { vignette: 0.42, grain: 0.2 }),
  C('firecracker', 'Firecracker', 'Stylized', { ev: 0.06, punch: 0.4, vib: 0.4, sat: 1.12, lo: [280, 0.02], hi: [70, 0.012], skin: 0.35 }, { sharpen: 0.2 }),
  // The names many people look for first. Recipes are our own.
  C('warm', 'Warm', 'Life', { ev: 0.06, punch: 0.06, warm: 0.3, skin: 0.45 }),
  C('cool', 'Cool', 'Life', { ev: 0.06, punch: 0.08, warm: -0.28, skin: 0.45 }),
  C('vibrant', 'Vibrant', 'Life', { ev: 0.04, punch: 0.12, vib: 0.5, sat: 1.08, skin: 0.8 }),
  C('pop', 'Contrast pop', 'Life', { ev: 0.06, punch: 0.5, at: 0.46, sat: 1.02, skin: 0.82 }, { sharpen: 0.15 }),
  C('picnic', 'Picnic', 'Food', { ev: 0.24, punch: 0.1, warm: 0.05, vib: 0.14, lo: [110, 0.012], hi: [88, 0.014], skin: 0.8, only: [[125, 45, -12, 1.12, 0.03], [30, 28, 0, 1.12, 0.01]] }),
  C('latte', 'Latte', 'Food', { ev: 0.22, punch: 0.08, black: 0.04, sat: 0.8, warm: 0.16, lo: [58, 0.026], mid: [66, 0.018], hi: [78, 0.03], skin: 0.66, only: [[130, 50, -20, 0.7, 0], [250, 55, -10, 0.5, 0]] }),
  C('berry', 'Berry', 'Food', { ev: 0.14, punch: 0.22, vib: 0.08, lo: [300, 0.018], hi: [240, 0.008], skin: 0.88, only: [[12, 30, -8, 1.28, -0.01], [345, 35, 0, 1.3, 0], [130, 45, 10, 0.75, 0]] }, { sharpen: 0.15 }),
  C('landscape', 'Landscape', 'Scenery', { ev: 0.04, punch: 0.26, vib: 0.18, skin: 0.86, only: [[130, 45, 6, 1.3, -0.01], [250, 45, -4, 1.3, -0.03], [60, 28, 0, 1.08, 0]] }, { sharpen: 0.2 }),
  C('tropical', 'Tropical', 'Scenery', { ev: 0.18, punch: 0.2, vib: 0.26, hi: [90, 0.012], skin: 0.85, only: [[248, 55, -40, 1.3, 0.02], [195, 30, -6, 1.2, 0.01], [130, 45, -6, 1.25, 0.01]] }),
  C('sunsetglow', 'Sunset glow', 'Scenery', { ev: 0.06, punch: 0.18, warm: 0.22, vib: 0.12, lo: [345, 0.05], mid: [35, 0.018], hi: [70, 0.06], skin: 0.78, only: [[250, 55, 50, 0.85, 0.01], [130, 45, -25, 0.9, 0]] }),
  C('summer', 'Summer', 'Seasons', { ev: 0.22, punch: 0.16, warm: 0.14, vib: 0.2, lo: [200, 0.014], hi: [85, 0.028], skin: 0.7, only: [[250, 50, -22, 1.12, 0.02], [130, 45, -14, 1.12, 0.01]] }),
  C('autumn', 'Autumn', 'Seasons', { ev: 0.04, punch: 0.2, warm: 0.12, lo: [30, 0.028], hi: [75, 0.026], skin: 0.74, only: [[128, 52, -70, 1.15, 0], [96, 24, -25, 1.1, 0], [250, 50, -10, 0.6, 0]] }),
  C('sakura', 'Cherry blossom', 'Seasons', { ev: 0.36, punch: 0.06, black: 0.03, sat: 0.92, green: -0.1, lo: [340, 0.024], mid: [350, 0.016], hi: [350, 0.022], skin: 0.82, only: [[350, 45, 0, 1.25, 0.02], [130, 45, 20, 0.55, 0.02]] }),
  C('citylights', 'City lights', 'Night', { ev: 0.06, punch: 0.28, at: 0.36, vib: 0.15, lo: [255, 0.075], mid: [240, 0.012], hi: [66, 0.055], skin: 0.42, only: [[65, 32, 0, 1.25, 0.02], [130, 45, 30, 0.7, 0]] }),
  C('moonlight', 'Moonlight', 'Night', { ev: -0.28, punch: 0.16, at: 0.4, black: 0.02, sat: 0.28, lo: [255, 0.05], mid: [250, 0.04], hi: [235, 0.022], skin: 0.1 }),
  C('neonnight', 'Neon night', 'Night', { ev: -0.16, punch: 0.5, at: 0.4, vib: 0.3, sat: 1.15, lo: [285, 0.06], mid: [335, 0.022], hi: [200, 0.02], skin: 0.35, only: [[350, 45, 0, 1.4, 0.01], [210, 45, 0, 1.4, 0.01], [72, 28, -45, 0.95, 0], [130, 40, 50, 0.8, 0]] }, { vignette: 0.28 }),
  C('lowlight', 'Low light', 'Night', { ev: 0.3, punch: 0.04, curve: [[0, 0.004], [0.15, 0.22], [0.5, 0.6], [1, 0.995]], vib: 0.12, lo: [250, 0.012], skin: 0.86 }),
  C('western', 'Western', 'Movies', { ev: 0.06, punch: 0.18, black: 0.045, white: 0.98, sat: 0.56, warm: 0.22, lo: [50, 0.03], mid: [68, 0.03], hi: [80, 0.042], skin: 0.25, only: [[250, 60, -50, 0.35, 0], [130, 50, -35, 0.6, 0], [40, 25, 0, 1.2, 0]] }, { grain: 0.06 }),
  C('coldfuture', 'Cold future', 'Movies', { punch: 0.32, at: 0.46, sat: 0.6, warm: -0.12, lo: [195, 0.075], mid: [190, 0.03], hi: [200, 0.026], skin: 0.35, only: [[130, 50, 40, 0.8, 0]] }, { sharpen: 0.2 }),
  C('sage', 'Sage', 'Movies', { ev: 0.06, punch: 0.12, black: 0.035, sat: 0.64, lo: [165, 0.036], mid: [150, 0.018], hi: [95, 0.018], skin: 0.86, only: [[130, 50, 14, 0.8, 0], [250, 55, -50, 0.6, 0]] }),
  C('coolblue', 'Cool blue', 'Movies', { punch: 0.24, at: 0.44, sat: 0.9, lo: [252, 0.075], mid: [248, 0.03], skin: 0.76 }),
  C('greenorange', 'Green & orange', 'Movies', { ev: 0.02, punch: 0.28, at: 0.44, sat: 0.92, lo: [168, 0.075], mid: [150, 0.008], hi: [58, 0.052], skin: 0.42, only: [[250, 55, -62, 0.8, 0], [130, 48, 20, 0.85, -0.02], [40, 28, 0, 1.16, 0]] }, { vignette: 0.15 }),
  C('chromefilm', 'Chrome film', 'Film', { punch: 0.24, at: 0.48, sat: 0.7, lo: [220, 0.022], hi: [75, 0.012], skin: 0.45, only: [[250, 50, -18, 0.9, -0.03], [25, 30, 0, 1.05, -0.02], [130, 45, -8, 0.75, -0.02]] }, { grain: 0.06 }),
  C('vintage', 'Vintage', 'Retro', { ev: 0.06, punch: 0.06, black: 0.07, white: 0.96, sat: 0.7, warm: 0.12, lo: [80, 0.026], mid: [85, 0.014], hi: [88, 0.042], skin: 0.3, only: [[130, 50, -34, 0.8, 0], [250, 55, -30, 0.7, 0]] }, { grain: 0.16, vignette: 0.2 }),
  C('mono', 'Mono', 'Black & white', { mono: [0.3, 0.59, 0.11], punch: 0.18, at: 0.45 }),
  C('goldennoir', 'Golden noir', 'Black & white', { mono: [0.5, 0.42, 0.08], punch: 0.5, at: 0.46, lo: [60, 0.02], mid: [72, 0.05], hi: [84, 0.06] }, { vignette: 0.35, grain: 0.1 }),
  C('matcha', 'Matcha', 'Vibe', { ev: 0.2, punch: 0.04, black: 0.045, white: 0.985, sat: 0.8, lo: [135, 0.034], mid: [125, 0.03], hi: [115, 0.036], skin: 0.78, only: [[125, 50, -4, 1.05, 0.01], [250, 50, -50, 0.6, 0]] }),
  C('coffee', 'Coffee', 'Vibe', { ev: 0.02, punch: 0.14, black: 0.025, sat: 0.72, warm: 0.18, lo: [45, 0.032], mid: [55, 0.034], hi: [75, 0.022], skin: 0.64, only: [[130, 50, -40, 0.6, 0], [250, 55, -30, 0.4, 0]] }),
  C('daydream', 'Daydream', 'Vibe', { ev: 0.26, punch: -0.06, black: 0.07, white: 0.985, sat: 0.9, lo: [265, 0.04], mid: [50, 0.016], hi: [62, 0.05], skin: 0.55, only: [[250, 55, 14, 0.9, 0.02], [130, 45, -10, 0.8, 0.02]] }),
  C('pinkfuzz', 'Pink fuzz', 'Vibe', { ev: 0.32, punch: -0.1, black: 0.06, sat: 0.85, lo: [325, 0.055], mid: [345, 0.045], hi: [335, 0.05], skin: 0.35, only: [[250, 55, 45, 0.85, 0.03], [125, 50, 30, 0.5, 0.03]] }),
  C('pastel', 'Pastel', 'Vibe', { ev: 0.36, punch: -0.18, black: 0.075, white: 0.985, sat: 0.76, lo: [285, 0.028], mid: [350, 0.014], hi: [350, 0.024], skin: 0.75, only: [[250, 55, 6, 1.05, 0.05], [130, 50, 16, 0.9, 0.05]] }),
  C('lavender', 'Lavender', 'Vibe', { ev: 0.26, punch: 0.06, black: 0.04, sat: 0.82, lo: [298, 0.055], mid: [302, 0.034], hi: [310, 0.026], skin: 0.55, only: [[250, 55, 34, 1.05, 0.02], [130, 50, 20, 0.5, 0.01]] }),
  C('wine', 'Red wine', 'Vibe', { ev: -0.04, punch: 0.28, sat: 0.86, lo: [10, 0.075], mid: [15, 0.03], hi: [60, 0.022], skin: 0.5, only: [[130, 50, -60, 0.5, 0], [250, 55, 70, 0.5, 0]] }, { vignette: 0.18 }),
  C('lofi', 'Lo-fi', 'Vibe', { ev: -0.02, punch: 0.12, black: 0.06, white: 0.95, sat: 0.82, lo: [285, 0.055], mid: [335, 0.02], hi: [62, 0.045], skin: 0.35, only: [[130, 48, 20, 0.7, 0]] }, { grain: 0.2 }),
  C('overexposed', 'Overexposed', 'Vibe', { ev: 1, punch: 0.28, at: 0.3, sat: 0.92, warm: 0.04, hi: [70, 0.012], skin: 0.6 }),
  C('cyberpunk', 'Cyberpunk', 'Stylized', { ev: -0.02, punch: 0.36, at: 0.42, vib: 0.25, sat: 1.1, lo: [305, 0.11], mid: [318, 0.03], hi: [205, 0.065], skin: 0.2, only: [[250, 55, 18, 1.15, 0], [125, 50, 60, 0.9, 0], [55, 30, -30, 1, 0]] }, { vignette: 0.2 }),
  C('vaporwave', 'Vaporwave', 'Stylized', { ev: 0.24, punch: 0.12, black: 0.05, sat: 1.08, lo: [298, 0.09], mid: [328, 0.055], hi: [205, 0.05], skin: 0.2, only: [[250, 60, 40, 1.25, 0.03], [125, 55, 80, 1, 0.03], [70, 35, -45, 1.1, 0]] }),
  C('spooky', 'Spooky', 'Stylized', { ev: -0.24, punch: 0.4, at: 0.4, sat: 0.42, lo: [175, 0.06], mid: [150, 0.036], hi: [140, 0.026], skin: 0.1 }, { vignette: 0.5, grain: 0.12 }),
];

/** Words a whole group of filters is found by. */
export const GROUP_WORDS: Record<string, string> = { Life: 'everyday daily natural nature basic', Portrait: 'soft skin face selfie people beauty', Creamy: 'milky cream skin', Scenery: 'travel landscape nature outdoor', Movies: 'cinema cinematic movie', Film: 'analog camera roll', Retro: 'vintage old film', Seasons: 'winter snow summer spring', Festival: 'party celebration', 'Black & white': 'black and white mono monochrome bw', Vibe: 'mood aesthetic', Stylized: 'bold stylised creative', Digicam: 'digital camera ccd' };

/** Filter plus the person's own adjustments, as one set of shader values. */
export const lookOf = (a: Adjust, filter: string, amount: number, own = 1) => {
  const f = FILTERS.find((x) => x.id === filter)?.look ?? {};
  const v = (k: keyof Adjust) => (a[k] ?? 0) * own + (f[k] ?? 0) * amount;
  const z = (c?: [number, number, number]) => (c ?? [0, 0, 0]).map((x) => x * amount) as [number, number, number];
  return {
    exposure: v('exposure'), contrast: v('contrast'), saturation: v('saturation'), temp: v('temp'), tint: v('tint'),
    highlights: v('highlights'), shadows: v('shadows'), fade: v('fade'), vignette: v('vignette'), sharpen: v('sharpen'), grain: v('grain'),
    bright: v('bright'), whites: v('whites'), blacks: v('blacks'), brilliance: v('brilliance'), clarity: v('clarity'),
    mono: (f.mono ?? 0) * amount, sh: z(f.sh), hi: z(f.hi), frame: f.frame && amount > 0 ? FRAMES[f.frame] : 0,
  };
};

/** The id names the shader body in engine/shaders.ts. `blur` asks for a blurred copy of the picture: true follows the amount, a number is a fixed width. */
export interface Effect { id: string; name: string; group: string; blur?: boolean | number; heavy?: boolean }
/** The ones that read the picture many times. In the preview of a weaker device they are worked out at part of the size. */
const HEAVY = new Set('bokeh glints lightburst spectre punch spinblur zoomblur streak anamorphic smoothskin oil rays ridges watercolour facets rainbowecho hatch chrome crumple filmroll eyetrails handlight handsparks crowd copyring copyfan vanishing livewire smoulder paperfigure aura chalkline nightfigure eyefire dragshutter sidemelt upsmear oneafterother quickposes halfworld spraywall doodles scribbled paperstars dashtrail stormeyes pulselines heartback stickeredge fireworks garland'.split(' '));
const E = (id: string, name: string, group: string, blur: boolean | number = false): Effect => ({ id, name, group, blur, heavy: HEAVY.has(id) });
/** Drawn, but not offered yet: they do not sit right on every person (test 36-worn). */
export const WAITING = new Set<string>([]);
export const EFFECTS: Effect[] = [
  E('blur', 'Blur', 'Lens', true), E('glow', 'Glow', 'Lens', 0.6), E('dream', 'Dreamy', 'Lens', 0.7), E('tiltshift', 'Tilt shift', 'Lens', 0.6), E('focusring', 'Focus ring', 'Lens', 0.6),
  E('bokeh', 'Night bokeh', 'Lens'), E('zoomblur', 'Zoom rush', 'Lens'), E('spinblur', 'Spin blur', 'Lens'), E('streak', 'Speed streaks', 'Lens'), E('fisheye', 'Fisheye', 'Lens'),
  E('fringe', 'Lens fringe', 'Lens'), E('double', 'Double vision', 'Lens'), E('loupe', 'Magnifier', 'Lens'),
  E('crisp', 'Crisp detail', 'Lens', 0.3), E('smoothskin', 'Smooth skin', 'Lens'), E('halation', 'Red halo', 'Lens', 0.45), E('anamorphic', 'Blue streaks', 'Lens', 0.2), E('glints', 'Star glints', 'Lens'), E('facets', 'Crystal copies', 'Lens'),
  E('split', 'Colour split', 'Glitch'), E('glitch', 'Signal glitch', 'Glitch'), E('pixel', 'Pixels', 'Glitch'), E('datamosh', 'Block shift', 'Glitch'), E('tear', 'Line tear', 'Glitch'),
  E('static', 'Bad signal', 'Glitch'), E('bits', 'Crushed bits', 'Glitch'), E('drip', 'Pixel drip', 'Glitch'), E('crt', 'Tube screen', 'Glitch'), E('code', 'Code fall', 'Glitch'),
  E('hologram', 'Hologram', 'Glitch'), E('letters', 'Letter art', 'Glitch'), E('splitshake', 'Colour shake', 'Glitch'), E('pull', 'Pulled pixels', 'Glitch'), E('scandrag', 'Scanner drag', 'Glitch'),
  E('tape', 'VHS tape', 'Retro'), E('oldfilm', 'Old film', 'Retro'), E('super8', 'Home movie', 'Retro'), E('grain', 'Film grain', 'Retro'), E('halftone', 'Halftone', 'Retro'),
  E('news', 'Newsprint', 'Retro'), E('riso', 'Two-ink print', 'Retro'), E('pocket', 'Pocket game', 'Retro'), E('poster', 'Poster', 'Retro'), E('scan', 'Scan lines', 'Retro'),
  E('filmburn', 'Film burn', 'Retro'), E('bars', 'Cinema bars', 'Retro'), E('digicam', 'Pocket camera', 'Retro'), E('viewfinder', 'Viewfinder', 'Retro'), E('printframe', 'Print frame', 'Retro'), E('torn', 'Torn paper', 'Retro'), E('blackout', 'Fade to black', 'Light'), E('riser', 'Rising black', 'Motion'),
  E('shake', 'Camera shake', 'Motion'), E('handheld', 'Handheld', 'Motion'), E('quake', 'Quake hits', 'Motion'), E('pulsezoom', 'Beat zoom', 'Motion'), E('beatflash', 'Beat flash', 'Motion'),
  E('strobe', 'Strobe', 'Motion'), E('vertigo', 'Vertigo', 'Motion'), E('wave', 'Heat wave', 'Motion'), E('jelly', 'Jelly', 'Motion'), E('swirl', 'Swirl', 'Motion'),
  E('echo', 'Ghost trail', 'Motion'), E('slip', 'Film slip', 'Motion'), E('negflash', 'Negative flash', 'Motion'), E('flicker', 'Faulty bulb', 'Motion'), E('eyelids', 'Waking up', 'Motion', 0.5), E('focuslines', 'Focus lines', 'Motion'), E('rainbowecho', 'Rainbow echo', 'Motion'),
  E('mirror', 'Mirror', 'Mirror worlds'), E('quadmirror', 'Four mirrors', 'Mirror worlds'), E('water', 'Water mirror', 'Mirror worlds'), E('kaleido', 'Kaleidoscope', 'Mirror worlds'), E('trimirror', 'Triangle mirrors', 'Mirror worlds'),
  E('droste', 'Endless spiral', 'Mirror worlds'), E('planet', 'Little planet', 'Mirror worlds'), E('corridor', 'Mirror corridor', 'Mirror worlds'), E('tiles', 'Four up', 'Split'), E('wall', 'Photo wall', 'Split'),
  E('tri', 'Three strips', 'Split'), E('duo', 'Two tone twins', 'Split'), E('nested', 'Frame in frame', 'Split'), E('shards', 'Broken glass', 'Split'),
  E('leak', 'Light leak', 'Light'), E('rainbow', 'Prism', 'Light'), E('rays', 'Sun rays', 'Light', 0.35), E('flare', 'Sun flare', 'Light'), E('lights', 'Floating lights', 'Light'),
  E('sparkle', 'Sparkle', 'Light'), E('dust', 'Golden dust', 'Light'), E('beams', 'Stage beams', 'Light'), E('aurora', 'Northern lights', 'Light'), E('fireflies', 'Fireflies', 'Light'),
  E('embers', 'Embers', 'Light'), E('spotlight', 'Spotlight', 'Light'), E('disco', 'Colour cycle', 'Light'),
  E('snow', 'Snow', 'Nature'), E('rain', 'Rain', 'Nature'), E('drops', 'Wet window', 'Nature', 0.45), E('fog', 'Fog', 'Nature'), E('lightning', 'Lightning', 'Nature'),
  E('petals', 'Petals', 'Nature'), E('bubbles', 'Bubbles', 'Nature'), E('confetti', 'Confetti', 'Nature'), E('hearts', 'Floating hearts', 'Nature'), E('undersea', 'Under water', 'Nature'),
  E('neon', 'Neon edges', 'Art', 0.12),   E('duotone', 'Duotone', 'Art'), E('thermal', 'Thermal', 'Art'), E('infra', 'Pink leaves', 'Art'), E('night', 'Night vision', 'Art'), E('solar', 'Solarise', 'Art'),
  E('invert', 'Negative', 'Art'), E('onecolour', 'Only red', 'Art'),
  E('sketch', 'Pencil', 'Drawn and printed', 0.25), E('hatch', 'Pen strokes', 'Drawn and printed'), E('comic', 'Comic', 'Drawn and printed', 0.05), E('oil', 'Oil paint', 'Drawn and printed'), E('watercolour', 'Watercolour', 'Drawn and printed', 0.16), E('engrave', 'Engraving', 'Drawn and printed'),
  E('blueprint', 'Blueprint', 'Drawn and printed'), E('contour', 'Map lines', 'Drawn and printed', 0.3), E('ridges', 'Ridge lines', 'Drawn and printed', 0.2), E('photocopy', 'Photocopy', 'Drawn and printed', 0.4),
  E('glasspanes', 'Stained glass', 'Materials'), E('ribbed', 'Ribbed glass', 'Materials'), E('frost', 'Frosted glass', 'Materials'), E('glassblocks', 'Glass blocks', 'Materials'), E('chrome', 'Liquid chrome', 'Materials', 0.28),
  E('knit', 'Knitted', 'Materials'), E('bricks', 'Toy bricks', 'Materials'), E('leds', 'Light board', 'Materials'), E('relief', 'Relief', 'Materials'),
  // These sit on somebody: what they need to know about the clip is in core/wear.ts, their shaders in engine/shaders.worn.ts. A blur is one of the person where they work with an outline.
  E('eyeglow', 'Lit eyes', 'Eyes and face'), E('eyetrails', 'Comet eyes', 'Eyes and face'), E('eyestars', 'Star eyes', 'Eyes and face'), E('eyefire', 'Flame eyes', 'Eyes and face'), E('bigeyes', 'Wide eyes', 'Eyes and face'),
  E('eyedive', 'Dive into the eye', 'Eyes and face'), E('eyeband', 'Eye panels', 'Eyes and face'), E('facelock', 'Locked on the face', 'Eyes and face'), E('facelight', 'Face in the light', 'Eyes and face'), E('facefocus', 'Only the face', 'Eyes and face', 0.55),
  E('aura', 'Glowing outline', 'Body', 0.3), E('chalkline', 'Chalk outline', 'Body', 0.12), E('livewire', 'Live wire', 'Body', 0.12), E('colourechoes', 'Colour shadows', 'Body'), E('dotbody', 'Dotted person', 'Body'), E('greyworld', 'Grey world', 'Body', 0.4),
  E('nightfigure', 'Made of stars', 'Body', 0.1), E('bodyscan', 'Body scan', 'Body'), E('paperfigure', 'Paper figure', 'Body', 0.12), E('smoulder', 'Smoulder', 'Body', 0.1), E('handlight', 'Light painting', 'Body'), E('handsparks', 'Sparks from hands', 'Body'),
  E('sidebyside', 'Side by side', 'Clones'), E('mirrortwin', 'Mirror twin', 'Clones'), E('copyring', 'Ring of copies', 'Clones'), E('vanishing', 'Vanishing line', 'Clones'), E('crowd', 'Crowd of one', 'Clones'), E('copyfan', 'Fan of copies', 'Clones'),
  E('strobecopies', 'Strobe trail', 'Clones'), E('leftbehind', 'Left behind', 'Clones'),
  // Drawings, lights and masks round somebody, and what belongs to a party: engine/shaders.drawn.ts.
 E('crayonline', 'Crayon line', 'Outlines', 0.28), E('dotline', 'Dotted line', 'Outlines', 0.14), E('stickeredge', 'Sticker edge', 'Outlines', 0.12), E('pulselines', 'Ripples of light', 'Outlines', 0.24), E('runlight', 'Running light', 'Outlines', 0.36), E('heartback', 'Heart tunnel', 'Outlines', 0.2),
  E('spraywall', 'Spray wall', 'Graffiti'), E('doodles', 'Doodles', 'Graffiti'), E('scribbled', 'Marker scribble', 'Graffiti'), E('negaworld', 'Negative slash', 'Graffiti'), E('paperstars', 'Paper stars', 'Graffiti', 0.16),
  E('lightwings', 'Wings of light', 'Superpowers', 0.2), E('dashtrail', 'Too fast', 'Superpowers'), E('stormeyes', 'Storm eyes', 'Superpowers'), E('handorbs', 'Energy balls', 'Superpowers'),
 E('pixelshades', 'Pixel shades', 'Eyes and face'), E('partymask', 'Ball mask', 'Eyes and face'), E('catdoodle', 'Drawn cat', 'Eyes and face'),
  E('fireworks', 'Fireworks', 'Party'), E('goldrain', 'Gold rain', 'Party'), E('countdown', 'Three, two, one', 'Party'), E('garland', 'Fir garland', 'Party'),
  // Coloured frames and grounds; they come in and go out, so they go best on a layer of their own. Shaders in engine/shaders.fxframe.ts.
  E('colourframe', 'Colour frame', 'Frames and grounds'), E('colourbars', 'Colour bars', 'Frames and grounds'), E('colourground', 'Changing ground', 'Frames and grounds'),
  // Light, lens and rhythm (26 December): engine/shaders.light.ts, with the ones there that were drawn again.
  E('punch', 'Beat punch', 'Motion'), E('timetrail', 'Colour trail', 'Motion'), E('spectre', 'Spectrum smear', 'Motion'), E('camerapops', 'Paparazzi', 'Motion', 0.5),
  E('lightburst', 'Light burst', 'Light'), E('mirrorball', 'Mirror ball', 'Light'), E('neonscan', 'Neon scan', 'Light', 0.12), E('foilsweep', 'Rainbow foil', 'Materials'),
  E('prismsplit', 'Glass panes', 'Materials'), E('burnthrough', 'Burning through', 'Retro'), E('inkframes', 'Ink panels', 'Drawn and printed', 0.14),
  // From creators' videos, on the whole picture: engine/shaders.lens.ts.
  E('openshutter', 'Open shutter', 'Motion'), E('dragshutter', 'Shutter drag', 'Motion', 0.08), E('macrodash', 'Close-up dash', 'Motion'), E('sidemelt', 'Melting side', 'Lens', 0.2), E('upsmear', 'One-way blur', 'Lens', 0.14),
  E('tintneg', 'Tinted negative', 'Art'), E('filmneg', 'Grey negative', 'Art'), E('boldink', 'Bold ink', 'Art'), E('colourband', 'Colour band', 'Art'), E('backlit', 'Backlit figure', 'Light', 0.12), E('whitebloom', 'White bloom', 'Light', 0.4),
  // The person on a stage, engine/shaders.roto.ts. Detail boxes and Linked details need nobody.
  E('plainground', 'On plain ground', 'Staged'), E('measured', 'Measured up', 'Staged'), E('closeupbox', 'Close-up box', 'Staged'), E('detailboxes', 'Detail boxes', 'Staged'), E('detailloops', 'Linked details', 'Staged'), E('whitefigure', 'Blank figure', 'Staged'),
  E('halfworld', 'Half a world', 'Staged'), E('oneafterother', 'One after another', 'Staged', 0.14), E('quickposes', 'Quick changes', 'Staged', 0.14), E('lightdisc', 'Light table', 'Staged'),
  // Layouts made of details, engine/shaders.fxtext.ts.
  E('detailrow', 'Row of details', 'Split'), E('detailcurve', 'Details on a curve', 'Split'), E('squaresign', 'Sign of squares', 'Split'),
];

/** What else can be set besides the strength. Everything that moves by itself has a speed (`still` lists the rest), `size` names what the size changes. */
const still = new Set('squaresign crt blur glow tiltshift focusring bokeh zoomblur spinblur streak fisheye fringe crisp smoothskin halation anamorphic pixel bits letters halftone news riso pocket poster blackout riser bars printframe torn mirror quadmirror tiles duo sketch comic oil relief engrave thermal infra invert glasspanes ribbed frost leds onecolour watercolour blueprint contour knit bricks glassblocks bigeyes facelock facefocus dotbody colourechoes handlight openshutter upsmear tintneg filmneg backlit whitebloom detailboxes detailloops stickeredge'.split(' '));
const size: Record<string, string> = Object.fromEntries(([['Width', 'glow dream halation'], ['Clear area', 'tiltshift focusring focuslines spotlight'], ['Length', 'anamorphic glints pull'], ['Knob size', 'bricks'], ['Dot size', 'halftone riso leds comic bits pixel pocket'], ['Line width', 'news engrave ribbed hatch blueprint ridges'], ['Stitch size', 'knit'], ['Block size', 'glassblocks'], ['Spread', 'facets rainbowecho watercolour chrome'], ['Border', 'printframe torn'], ['Piece size', 'shards glasspanes'],
  ['Length', 'openshutter dragshutter upsmear echo timetrail lightburst'], ['Spread', 'spectre'], ['Glass size', 'prismsplit foilsweep'], ['Dot size', 'inkframes mirrorball'], ['Melted part', 'sidemelt'], ['Light size', 'backlit'], ['Band height', 'colourband'], ['Bloom', 'whitebloom'],
  ['Eye size', 'bigeyes'], ['Lit area', 'facelight'], ['Clear area', 'facefocus'], ['Thickness', 'colourframe'], ['Height', 'colourbars'], ['Zoom', 'facelock eyeband'], ['Line width', 'aura chalkline livewire handlight'], ['Border', 'paperfigure'], ['Dot size', 'dotbody'], ['Spread', 'colourechoes sidebyside mirrortwin copyring vanishing copyfan smoulder'], ['Length', 'eyetrails'], ['Size', 'eyeglow eyestars eyefire handsparks nightfigure bodyscan crowd'],
  ['Line width', 'crayonline dotline runlight scribbled'], ['Border', 'stickeredge'], ['Spacing', 'pulselines'], ['Length', 'dashtrail'], ['Size', 'heartback spraywall doodles paperstars lightwings stormeyes handorbs pixelshades partymask catdoodle fireworks goldrain countdown garland'],
  ['Size', 'plainground measured closeupbox detailboxes detailloops halfworld oneafterother quickposes lightdisc'],
  ['Size', 'planet trimirror loupe grain letters code lights sparkle snow embers fireflies confetti petals hearts dust bubbles rain drops wave undersea'], ['Smoothness', 'smoothskin'], ['Size', 'detailrow detailcurve squaresign']] as const).flatMap(([n, l]) => l.split(' ').map((id) => [id, n])));
const twoTone = new Set(['halftone', 'duotone', 'letters', 'photocopy', 'hatch', 'blueprint', 'contour']);
/** Two colours that are not dark and light, with what they are until somebody changes them. */
export const OWN_TONES: Record<string, [string, string]> = {
  eyeglow: ['#2f7bff', '#eaf6ff'], eyetrails: ['#ff5a2a', '#fff1c9'], eyestars: ['#ffb400', '#fff6c2'], eyefire: ['#ff3d0a', '#ffd34d'], eyeband: ['#ffb7c9', '#ffffff'], facelight: ['#ffd9a0', '#fff3dc'],
  aura: ['#ff3fb4', '#3fd0ff'], chalkline: ['#fffaf0', '#ffffff'], livewire: ['#2f8bff', '#b45cff'], colourechoes: ['#ff2e63', '#22d3ee'], dotbody: ['#3a10a8', '#ffd84a'], nightfigure: ['#1a1060', '#ff5fa8'], bodyscan: ['#5dffb0', '#06281c'],
  paperfigure: ['#d9482b', '#ffd9a8'], smoulder: ['#a4a7b2', '#ff5a1c'], handlight: ['#ff9a1f', '#ff2fa0'], handsparks: ['#ff6a13', '#fff0b8'], copyfan: ['#ff3d7f', '#2fb8ff'],
  crayonline: ['#ff4f3d', '#ffd23f'], dotline: ['#ffffff', '#ffe14d'], stickeredge: ['#ffffff', '#ff4fa0'], pulselines: ['#ff3fd0', '#38c8ff'], runlight: ['#38b6ff', '#ff5ad0'], heartback: ['#ff2f6e', '#ff9ac4'],
  spraywall: ['#ff2f87', '#ffd400'], doodles: ['#ffe14d', '#ff6fae'], scribbled: ['#ffd400', '#ff3d5a'], paperstars: ['#2f6fe0', '#ffd23f'], lightwings: ['#4fb4ff', '#f2e6ff'], dashtrail: ['#2f8bff', '#b06cff'],
  stormeyes: ['#5a8cff', '#ffffff'], handorbs: ['#3f7bff', '#c9f3ff'], pixelshades: ['#0c0d10', '#ffffff'], partymask: ['#8c1030', '#f0c25a'], catdoodle: ['#ffffff', '#ff8fb8'],
  fireworks: ['#ff4d6d', '#ffcf5a'], goldrain: ['#ffb43a', '#fff0b8'], countdown: ['#ff3d6e', '#ffd84a'], garland: ['#d3202c', '#ffcf5a'],
  colourframe: ['#e0301e', '#ffffff'], colourbars: ['#e0301e', '#ffffff'], colourground: ['#e0301e', '#f1ebf4'],
  tintneg: ['#eee2e1', '#147388'], backlit: ['#990010', '#121319'], colourband: ['#96081a', '#ffaaa0'], boldink: ['#862523', '#eaccce'],
  plainground: ['#f1ebf5', '#ffffff'], measured: ['#f1ebf5', '#d8172f'], closeupbox: ['#040306', '#d8172f'], detailboxes: ['#d0102a', '#ffffff'], detailloops: ['#d0102a', '#ffffff'], whitefigure: ['#c41c04', '#ffffff'], halfworld: ['#1e6e82', '#ffffff'], oneafterother: ['#b91830', '#5c0a18'], quickposes: ['#a5142a', '#3a0610'], lightdisc: ['#fbe9ea', '#08161c'],
  detailrow: ['#e62b26', '#ffffff'], detailcurve: ['#e62b26', '#ffffff'], squaresign: ['#e62826', '#fcf9ff'],
};
const oneTone = new Set(['chalkline', 'colourframe', 'colourbars', 'plainground']);
/** Effects that can be done in more than one way: the names of the ways, the first is what they do until somebody chooses. */
export const WAYS: Record<string, string[]> = {
  dotline: ['Dots', 'Stitches'], macrodash: ['All sharp', 'Soft strips above and below'],
  colourframe: ['Moves in and out', 'Ends with a flash', 'Colour first, then flash', 'At once'], colourbars: ['Moves in and out', 'Ends with a flash', 'At once'],
};
/** Effects with a word of their own in them, and what it is until somebody writes another. */
export const OWN_LABELS: Record<string, string> = { measured: 'FIGURE 1', closeupbox: 'DETAILS', whitefigure: 'SOMEWHERE' };
export const effectSets = (id: string) => ({ speed: !!id && !still.has(id), size: size[id] as string | undefined, tones: twoTone.has(id) || (id in OWN_TONES && !oneTone.has(id)), one: oneTone.has(id), ways: WAYS[id] as string[] | undefined });
/** The least and most the speed and size settings take, as a multiple. */
export const FX_SPEED = [0.25, 3] as const, FX_SIZE = [0.5, 2] as const;

export interface Transition { id: string; name: string; group: string; heavy: boolean }
const T = (id: string, name: string, group: string): Transition => ({ id, name, group, heavy: HEAVY.has(id) });
export const TRANSITIONS: Transition[] = [
  T('mix', 'Mix', 'Basic'), T('black', 'Through black', 'Basic'), T('white', 'Through white', 'Basic'), T('blurmix', 'Soft focus', 'Basic'), T('bright', 'Bright first', 'Basic'),
  T('grainmix', 'Grain', 'Basic'), T('flashcut', 'Flash cut', 'Basic'),
  T('slideL', 'Slide left', 'Slide'), T('slideR', 'Slide right', 'Slide'), T('slideU', 'Slide up', 'Slide'), T('slideD', 'Slide down', 'Slide'), T('coverL', 'Cover left', 'Slide'),
  T('coverU', 'Cover up', 'Slide'), T('uncover', 'Uncover', 'Slide'), T('halves', 'Two halves', 'Slide'), T('strips', 'Strips', 'Slide'), T('cornerslide', 'Corner', 'Slide'),
  T('elastic', 'Elastic push', 'Slide'), T('bouncein', 'Bounce in', 'Slide'),
  T('whipL', 'Whip left', 'Camera'), T('whipR', 'Whip right', 'Camera'), T('whipU', 'Whip up', 'Camera'), T('whipD', 'Whip down', 'Camera'), T('whipdiag', 'Whip corner', 'Camera'),
  T('zoomin', 'Punch in', 'Camera'), T('zoomout', 'Pull out', 'Camera'), T('growbox', 'Grow from the middle', 'Camera'), T('passthrough', 'Zoom through', 'Camera'), T('spin', 'Spin', 'Camera'), T('twist', 'Twist zoom', 'Camera'),
  T('quarter', 'Quarter turn', 'Camera'), T('fishpop', 'Fisheye pop', 'Camera'), T('shakecut', 'Impact', 'Camera'),
  T('wipe', 'Wipe left', 'Shape'), T('wipeR', 'Wipe right', 'Shape'), T('wipeU', 'Wipe up', 'Shape'), T('wipeD', 'Wipe down', 'Shape'), T('diag', 'Diagonal', 'Shape'),
  T('clock', 'Clock', 'Shape'), T('fan', 'Fan', 'Shape'), T('iris', 'Iris open', 'Shape'), T('irisclose', 'Iris close', 'Shape'), T('diamond', 'Diamond', 'Shape'),
  T('star', 'Star', 'Shape'), T('heart', 'Heart', 'Shape'), T('cross', 'Cross', 'Shape'), T('doors', 'Doors', 'Shape'), T('curtain', 'Curtain', 'Shape'),
  T('blinds', 'Blinds', 'Shape'), T('shutters', 'Shutters', 'Shape'), T('zigzag', 'Zigzag', 'Shape'), T('checker', 'Checkers', 'Shape'), T('honeycomb', 'Honeycomb', 'Shape'),
  T('spiral', 'Spiral', 'Shape'), T('mosaic', 'Mosaic', 'Shape'),
  T('glitch', 'Glitch', 'Digital'), T('colourtear', 'Colour tear', 'Digital'), T('signal', 'Signal loss', 'Digital'), T('pixelate', 'Pixel melt', 'Digital'), T('blocks', 'Data blocks', 'Digital'),
  T('screenoff', 'Screen off', 'Digital'), T('columns', 'Column drop', 'Digital'),
  T('burn', 'Burn', 'Organic'), T('ink', 'Ink bleed', 'Organic'), T('smoke', 'Smoke', 'Organic'),  T('daydream', 'Daydream', 'Organic'), T('flare', 'Light flash', 'Organic'), T('leak', 'Light leak', 'Organic'), T('brush', 'Brush stroke', 'Organic'),
  T('shatter', 'Shatter', 'Organic'), T('foil', 'Foil sweep', 'Organic'), T('dustaway', 'Into dust', 'Organic'), T('wetpaint', 'Wet paint', 'Organic'),
  T('cube', 'Cube', '3D'), T('cubeU', 'Cube up', '3D'), T('flip', 'Flip', '3D'), T('flipU', 'Flip over', '3D'), T('swap', 'Swap', '3D'),
  T('tunnel', 'Fly through', '3D'), T('carousel', 'Carousel', '3D'), T('slats', 'Turning slats', '3D'),
  T('morph', 'Morph', 'Morph'), T('matchmelt', 'Melting match', 'Morph'), T('drops', 'Merging drops', 'Morph'),
  T('pullacross', 'Pulled across', 'Stretch'), T('bow', 'Bowed slide', 'Stretch'), T('lightspeed', 'Light speed', 'Stretch'),
  T('liquid', 'Liquid', 'Glass and water'), T('ripple', 'Ripple', 'Glass and water'), T('flood', 'Rising water', 'Glass and water'), T('crystalball', 'Crystal ball', 'Glass and water'), T('pane', 'Ribbed pane', 'Glass and water'),
  T('kaleido', 'Kaleidoscope', 'Glass and water'), T('foldmirror', 'Folding mirrors', 'Glass and water'),
  T('fold', 'Paper fold', 'Paper and print'), T('curl', 'Page curl', 'Paper and print'), T('torn', 'Torn paper', 'Paper and print'), T('crumple', 'Crumpled paper', 'Paper and print'), T('redrawn', 'Redrawn', 'Paper and print'), T('filmroll', 'Film roll', 'Paper and print'), T('typedover', 'Typed over', 'Paper and print'),
  T('hardflash', 'Hard flash', 'Flash and colour'), T('negcut', 'Inverted flash', 'Flash and colour'), T('colourblock', 'Colour block', 'Flash and colour'), T('blocksin', 'Block by block', 'Flash and colour'),
  T('coloursmash', 'Colour smash', 'Flash and colour'), T('groundflip', 'Colour, black, white', 'Flash and colour'),
];
/** What some transitions offer besides their length: the length they are made for, one or two colours, a strength with what it is until it is changed, a size, and ways to do it. */
export interface TransSet { dur: number; tones?: [string, string]; names?: string[]; amount?: number; size?: string; ways?: string[] }
export const TRANS_SETS: Record<string, TransSet> = {
  hardflash: { dur: 0.1, tones: ['#ffffff', '#ffffff'], names: ['Colour'], amount: 0.8, ways: ['Hard', 'Fading'] },
  negcut: { dur: 0.1, amount: 1, ways: ['Old picture', 'New picture', 'Both'] },
  colourblock: { dur: 0.2, tones: ['#e0301e', '#ffffff'], names: ['Colour'], size: 'Block size', ways: ['Box and flash', 'Half the picture', 'Fills and opens'] },
  blocksin: { dur: 0.35, tones: ['#e0301e', '#ffffff'], names: ['Colour'], size: 'Block size' },
  coloursmash: { dur: 0.5, tones: ['#e0301e', '#ffffff'], names: ['Colour'], size: 'Block size', ways: ['Cuts to the next', 'Blocks open again'] },
  groundflip: { dur: 1.2, tones: ['#e0301e', '#f1ebf4'], names: ['First colour', 'Last colour'] },
};

/** Moves that change the picture itself instead of its place start with `m-`; their shaders are in engine/shaders.more.ts. */
export const isWarp = (id: string) => id.startsWith('m-');
export interface Anim { id: string; name: string; text?: boolean }
const A = (list: string, text = false): Anim[] => list.split('|').map((x) => { const [id, name] = x.split(':'); return text ? { id, name, text } : { id, name }; });
/** Ways in; each one played backwards is the matching way out. The moves themselves are in geometry.ts, letters in engine/text.ts. */
export const ANIM_IN: Anim[] = [
  ...A('fade:Fade|nudgeU:Soft rise|nudgeD:Soft drop|nudgeL:Soft from right|nudgeR:Soft from left|softgrow:Soft grow|up:Rise|down:Drop|left:From right|right:From left|fromtop:Slide down|rushtop:Rush down|frombottom:Slide up|cornerTL:From top left|cornerTR:From top right|cornerBL:From bottom left|cornerBR:From bottom right'),
  ...A('grow:Grow|shrink:Shrink|pop:Pop|elastic:Elastic|stomp:Stomp|bounce:Bounce|squash:Squash|stretch:Stretch|tv:Screen on'),
  ...A('spin:Spin|spinzoom:Spin zoom|roll:Roll in|swing:Swing|pendulum:Pendulum|tilt:Tilt up|flip:Flip|flipv:Flip over|spiral:Spiral'),
  ...A('wipe:Wipe|wipeR:Wipe right|wipeU:Wipe up|wipeD:Wipe down|unfold:Unfold|unfoldH:Open wide|box:Open box'),
  ...A('focus:Focus|whip:Whip in|rush:Rush in|glitch:Glitch|flicker:Flicker'),
  ...A('m-slices:Sliced in|m-tiles:Tile by tile|m-develop:Develops|m-folds:Folds open|m-soak:Soaks in|m-unroll:Unrolls|m-dust:Out of dust|m-pulled:Pulled open|m-door:Swings open|m-drawn:Drawn first'),
  ...A('type:Typewriter|lrise:Letters rise|lpop:Letters pop|lfade:Letters fade|ldrop:Letters fall|lspin:Letters spin|words:Word by word|wfade:Words fade|wrise:Words rise|rows:Line by line', true),
];
export const ANIM_LOOP: Anim[] = [
  ...A('pulse:Pulse|float:Float|shake:Shake|sway:Sway|turn:Turn|blink:Blink|heart:Heartbeat|drift:Slow zoom in|driftout:Slow zoom out|panL:Slow pan left|panR:Slow pan right'),
  ...A('hop:Hop|swing:Swing|wiggle:Wiggle|jelly:Jelly|orbit:Orbit|coin:Coin turn|sail:Sail|breathe:Breathe|flicker:Flicker|tada:Ta-da|beat:Beat zoom|glitch:Glitch bursts|soft:In and out of focus'),
  ...A('m-boil:Hand-drawn wobble|m-cloth:Cloth in the wind|m-card:Tilting card|m-rings:Rings on water|m-shine:Passing shine'),
  ...A('wave:Wave|karaoke:Karaoke|sing:Sing along|wordpop:Word pop|jitter:Jitter|rainbow:Rainbow', true),
];

/** The groups of the moves, in the order they are shown; the ids of moves in pieces (core/pieces.ts) are in the same lists. */
const G = (list: string): [string, string[]][] => list.split('|').map((x) => { const [name, ids] = x.split(':'); return [name, ids.split(' ')]; });
export const MOVE_GROUPS = {
  in: G(['Soft:fade nudgeU nudgeD nudgeL nudgeR softgrow focus lfade wfade p-dawn p-haze p-glide p-gather p-tide', 'Slide:up down left right fromtop rushtop frombottom cornerTL cornerTR cornerBL cornerBR whip rush m-slices lrise ldrop wrise rows p-hem p-ledge p-lanes p-lean p-trail p-halves p-shred p-squeeze',
    'Grow and bounce:grow shrink pop elastic stomp bounce squash stretch lpop p-swell p-land p-spring p-ball p-press p-tall p-wide p-swarm p-pluck p-lens', 'Turn:spin spinzoom roll swing pendulum tilt flip flipv spiral m-tiles m-door lspin p-whirl p-swivel p-tumble p-doors p-lids p-ring p-fan',
    'Open:wipe wipeR wipeU wipeD unfold unfoldH box m-folds m-unroll m-pulled p-slit p-zip p-rule p-marker', 'Paper and ink:m-develop m-soak m-dust m-drawn p-blot p-fill p-line p-cutout', 'Light and glitch:tv glitch flicker p-sparks p-flash p-meet p-stack p-signal p-details', 'Typed:type words p-cursor p-guess p-reel p-flap'].join('|')),
  loop: G(['Calm:float sway drift driftout panL panR orbit sail breathe soft wave p-ripple p-rock p-hang p-raft p-lungs p-rope', 'Lively:pulse shake turn heart hop swing wiggle jelly coin tada beat wordpop jitter p-dance p-knock p-tiles p-taffy p-shiver',
    'Light and colour:blink flicker glitch m-shine karaoke sing rainbow p-shine p-colours p-lights p-outline p-echo p-sundial', 'Material:m-boil m-cloth m-card m-rings p-under'].join('|')),
};

/** Everyday words the newer looks are also found by, in the search field and in typed edits. */
export const ALSO: Record<'filter' | 'effect' | 'transition' | 'in' | 'loop', Record<string, string>> = {
  filter: { // the name it had before comes first where it has another one now
    daybreak: 'morning|bright|sunrise', monsoon: 'rainy|wet', meadow: 'meadow|flowers|green', freshair: 'clear|crisp', asitwas: 'as it was|nature|clear|original', windowseat: 'window seat', barefoot: 'barefoot',
    kindlight: 'kind light|brighten|brightening|bright skin|face', lampglow: 'lamp glow|warm portrait', studioday: 'studio day', skin: 'skin|smooth', linen: 'linen|overcast|gentle', cotton: 'cotton|milky|white|bright',
    powder: 'powder|pink skin|blush', paleshore: 'pale shore|bright skin|white skin|airy', lullaby: 'lullaby|matte|warm matte', condensed: 'condensed milk|creamy|cream', tadka: 'tadka|tasty|yummy|warm food', fresh: 'fresh cut',
    mango: 'mango season', ghatroad: 'ghat road', harbour: 'blue harbour|sea|ocean|beach|blue water', laterite: 'red earth', clearsky: 'cloudless sky|blue sky', backwater: 'backwater', frostedpane: 'frosted pane', coldmorning: 'cold morning',
    nightdrive: 'night city', neonrain: 'neon rain|neon lights|club', streetlamp: 'street lamp|orange night', hush: 'city hush|night blue|late night', afterglow: 'afterglow', rosewater: 'rosewater', fairylights: 'christmas',
    pinewood: 'christmas', gingerbread: 'christmas', midnightgold: 'new year|black gold|black and gold', champagne: 'new year', rosecountdown: 'new year', golden: 'sunset|golden|warm sun', ember: 'moody warm|dark warm',
    tealfire: 'teal and fire|teal and orange|orange teal|hollywood|movie look', forest: 'deep forest', dune: 'dune|sand|sahara', slate: 'slate|dark|cold grey', duskblue: 'blue dusk|blue|dusk', sodium: 'sodium night',
    northern: 'northern|sci-fi|steel|scandinavian', thriller: 'horror|green tint', coppersea: 'copper and sea|cinema|movie colours', overcast: 'overcast|rainy|gloomy|cloudy|sad', oldgold: 'the godfather|gold',
    chai: 'chai|70s|1970s|seventies', film90: 'film 90|kodak|analog|1990s', polaroid: 'polaroid|instax|instant photo', cassette: 'cassette|vhs|camcorder|video tape', sepia: 'brown|old photo|bronze', postcard: 'postcard|holiday|90s holiday',
    attic: 'attic|faded photo|matte', expired: 'expired roll', reelone: 'reel one|kodak|print film|analog', lantern: 'lantern slide|kodachrome|chrome|slide', matinee: 'matinee|small film|soft movie',
    boxbrownie: 'paper album|brownie|album|1950s', gateweave: 'rough gate|super 8|8mm|home movie|projector', singed: 'singed edge', snapshot: 'polaroid frame|instant frame', ektar: 'red roll|kodak|velvia|slide',
    coolstock: 'green roll|fuji|fujifilm|green tint', oldccd: 'first digicam|ccd|digital camera|y2k|point and shoot', partyflash: 'flash|y2k|party', flipphone: 'y2k|old phone', memorycard: 'ccd|y2k|pink digicam', ink: 'bw|b&w',
    mist: 'mist|bw|b&w|faded black and white', noir: 'bw|b&w|film noir', charcoal: 'bw|b&w', platinum: 'platinum|bw|b&w', bluenote: 'blue note|bw|b&w|cold black and white', highsun: 'high sun|bw|b&w|strong black and white|red filter',
    softlead: 'soft lead|bw|b&w|silver', lagoon: 'beach|sea|water|aqua', ice: 'frozen|icy|cold', candy: 'barbie|pink|sweet', volt: 'volt|saturated|strong colours', bleach: 'bleached|silver look|washed out',
    goldenhaze: 'golden hour haze|sunset', tealnight: 'teal night|night teal', peachfilm: 'peach film|portra|kodak|peachy', jadestock: 'green film|cinestill', silverbath: 'silver bath|grunge|bleach bypass', sorbet: 'cotton candy|pastel',
    rustsea: 'rust and sea|hollywood|action movie|teal orange', roseneon: 'pink neon|red neon', blackvelvet: 'black white|dramatic', warm: 'warmer|warm tone|candlelight', cool: 'cooler|cool tone|cold tone',
    vibrant: 'vibrance|colourful|colorful|saturated', pop: 'contrast|punchy', picnic: 'green yellow|outing', latte: 'cafe|café|milk coffee|cream', berry: 'strawberry|red fruit|dessert', landscape: 'vivid landscape|nature|mountains|travel',
    tropical: 'beach|island|palm|turquoise', sunsetglow: 'sunset|dusk|orange sky', summer: 'sunny|holiday|beach', autumn: 'fall|orange leaves|october', sakura: 'sakura|spring|pink flowers', citylights: 'marquee|city|bokeh lights',
    moonlight: 'day for night|silver night|moon', neonnight: 'party|club|neon sign|marquee', lowlight: 'night|brighten night|dark video', western: 'cowboy|dusty|wild west', coldfuture: 'sci-fi|scifi|steel|futuristic|matrix',
    sage: 'sage green|muted green|olive', coolblue: 'blue|cold blue', greenorange: 'green and orange|orange green', chromefilm: 'classic chrome|fujifilm|fuji|muted film', vintage: 'old|retro|70s print|antique',
    mono: 'bw|b&w|grayscale|greyscale|black white|classic', goldennoir: 'gold black and white|sepia noir', matcha: 'green tea|green|soft green', coffee: 'umber|brown|cafe|café|mocha', daydream: 'dreamy|dream|haze|soft',
    pinkfuzz: 'pink|dreamy pink|fuzzy', pastel: 'soft colours|soft colors|dreamy|chalk', lavender: 'purple|violet|lilac', wine: 'burgundy|dark red|red', lofi: 'lofi|low fidelity|chill', overexposed: 'overexposure|blown out|high key|bright',
    cyberpunk: 'blade runner|neon|magenta cyan|purple blue', vaporwave: 'synthwave|retrowave|80s|aesthetic|outrun', spooky: 'halloween|scary|horror|haunted',
  },
  effect: { colourframe: 'red frame|coloured frame|colored frame|color frame|colour border|color border|red border', colourbars: 'red bars|coloured bars|colored bars|color bars|colour letterbox|red letterbox', colourground: 'colour ground|color ground|changing background|colour flip|color flip',
    facets: 'crystal|crystal filter|prism copies|repeated copies', pull: 'pixel stretch|stretched pixels|slit scan', scandrag: 'scanner|scanned', rainbowecho: 'rainbow outlines|colour echo|color echo', trimirror: 'triangle kaleidoscope|mirror pattern', droste: 'infinite spiral|spiral zoom|droste', planet: 'tiny planet|small planet', corridor: 'mirror tunnel|infinite corridor|hallway',
    hatch: 'pen drawing|ink drawing|cross hatching|cross hatch', watercolour: 'watercolor|water colour|watercolour painting', blueprint: 'blue print|technical drawing', contour: 'topographic|contour lines|map look', ridges: 'wave lines|mountain lines', photocopy: 'xerox|photocopier|copy machine', glassblocks: 'glass bricks|glass tiles', chrome: 'liquid metal|metal|metallic', knit: 'wool|knitting|sweater', bricks: 'building bricks|brick toy',
    eyeglow: 'glowing eyes|eye glow|shining eyes|eyes glow', eyetrails: 'eye trails|light trails from the eyes|eye light trails|eye trail', eyestars: 'stars in the eyes|starry eyes|star in the eyes', eyefire: 'fire eyes|fire in the eyes|burning eyes|eyes on fire', bigeyes: 'big eyes|bigger eyes|large eyes|huge eyes', eyedive: 'zoom into the eye|eye zoom|into the eye', eyeband: 'eye strips|eye bands|eye close-up',
    facelock: 'face lock|lock the face|face locked', facelight: 'face spotlight|light beam on the face', facefocus: 'blur everything but the face|only face sharp|face focus',
    aura: 'glowing body|body glow|glow outline|neon outline|aura|body outline', chalkline: 'hand drawn outline|drawn outline|scribble outline|doodle outline', livewire: 'electric outline|electricity|electric line|lightning outline|electric body', colourechoes: 'body echo|coloured shadows|colored shadows|colour echoes|color shadows', dotbody: 'halftone body|halftone person|dotted body', greyworld: 'gray world|grey world behind me|only the person in colour|only the person in color',
    nightfigure: 'galaxy body|space body|stars in the body|starry body', bodyscan: 'scanner line|x-ray scan|scan the body|scan line on the body', paperfigure: 'paper cutout|paper cut-out|sticker person|white outline sticker', smoulder: 'smoke from the body|smoking body|body smoke|smolder', handlight: 'hand light|hand trails|light from the hands|light trails from the hands|hand light trails', handsparks: 'hand sparks|sparkling hands|fire hands|sparks from the hands',
    crayonline: 'crayon|crayon outline|wax crayon|crayon drawing', dotline: 'dotted outline|dots around me|stitched outline|dashed outline|stitches', stickeredge: 'sticker|sticker outline|white border around me|sticker border|thick white outline', pulselines: 'neon ripples|light waves|glowing lines|glowing lines around the body|pulsing outline', runlight: 'light running around me|moving outline|chasing light|tracing light', heartback: 'heart background|hearts behind me|love background',
    spraywall: 'graffiti|spray paint|graffiti wall|graffiti background|spray', doodles: 'little doodles|cute drawings|hand drawn doodles|drawings around me', scribbled: 'scribble|scribbles|scribble background|marker lines|highlighter', negaworld: 'negative background|inverted background|negative slice', paperstars: 'collage|paper collage|scrapbook|star collage|paper cut stars|blue collage',
    lightwings: 'wings|angel wings|glowing wings|butterfly wings|fairy wings', dashtrail: 'super speed|speed trail|flash runner|speedster|light speed trail', stormeyes: 'lightning eyes|electric eyes|lightning from the eyes|thunder eyes', handorbs: 'energy ball|energy in the hands|power hands|magic hands|plasma hands|glowing hands',
    pixelshades: 'sunglasses|pixel sunglasses|pixel glasses|cool glasses|meme glasses', partymask: 'mask|masquerade|carnival mask|party mask|masquerade mask',
    catdoodle: 'cat|cat ears|cat face|kitty|whiskers|animal ears',
    fireworks: 'firework|new year fireworks', goldrain: 'gold glitter|golden glitter|gold sparkle|new year sparkle|glitter rain', countdown: 'countdown|3 2 1|new year countdown|confetti countdown|count down', garland: 'christmas frame|festive frame|christmas garland|christmas lights|fairy light frame',
    detailrow: 'crops in a row|row of crops|detail crops|picture details|details in a row', detailcurve: 'crops on a curve|curved path|curved row|details along a curve', squaresign: 'glyph mosaic|mosaic sign|pixel sign|square mosaic|pixel flower',
    sidebyside: 'clone|clones|clone effect|row of copies|copies of me|row of clones|row of clone', mirrortwin: 'twin|twins|my twin|mirrored twin|double me', copyring: 'circle of clones|clones in a circle|clone in a circle|copies in a circle', vanishing: 'shrinking copies|shrinking clones|line of clones|line of clone', crowd: 'army of me|many of me|clone army|crowd of clones|crowd of clone', copyfan: 'fan of clones|clone fan', strobecopies: 'delayed clones|delayed clone|motion copies|multiple exposure|delayed copies|motion trail', leftbehind: 'freeze and leave copies|frozen copies|freeze clones|frozen clones|frozen clone|frozen copy|freeze copies',
    punch: 'velocity|beat shake|zoom punch|punch zoom', timetrail: 'rgb trail|rgb delay|time split|colour delay|color trail|time echo', spectre: 'spectrum|rainbow blur|rainbow smear|prism blur', camerapops: 'paparazzi flash|camera flashes|photo flashes|flash and freeze', lightburst: 'god rays|light rays|burst of light|volumetric light', mirrorball: 'disco ball|party lights|club lights', neonscan: 'neon scanner|scan line of light|laser scan', foilsweep: 'holographic|holo foil|foil|iridescent', prismsplit: 'prism split|glass prism|broken prism|split glass', burnthrough: 'burning film|film burns|melting film|burnt film', inkframes: 'comic panels|manga|ink splash|comic ink',
    openshutter: 'low shutter|slow shutter|low shutter motion|long exposure|motion smear', dragshutter: 'shutter drag|low shutter blur|sideways smear|whip smear', macrodash: 'macro push in|push in|macro zoom|zoom into the close-up', sidemelt: 'lens distortion|lens warp|distorted lens|smeared side', upsmear: 'directional blur|direction blur|one way smear',
    tintneg: 'teal negative|colour negative|color negative|tinted inverted|inverted tint', filmneg: 'black and white negative|inverted black and white|film negative', boldink: 'red duotone|red black and white|two colour print|red ink', colourband: 'colour stripe|color band|red band|red stripe', backlit: 'silhouette|silhouette shot|dark figure|figure before a light', whitebloom: 'black and white glow|b&w glow|bw glow|high contrast glow',
    plainground: 'cut out subject|cutout on plain background|subject on white|plain background', measured: 'guidelines|crosshairs|guide lines|measuring lines|crop marks', closeupbox: 'image in a box|picture in a box|zoom box', detailboxes: 'tracking boxes|tracking box|blob tracking|tracking effect|red boxes|red box|tracking data', detailloops: 'red box highlights|red box highlight|box highlights|box highlight|dashed circles|dashed circle|callouts|callout|linked boxes|linked box|detail links', whitefigure: 'roto silhouette|white silhouette|silhouette|filled with white',
    halfworld: 'half background|other half|split background|half and half', oneafterother: 'object reveal|one by one|pop in one by one', quickposes: 'object pop|quick swaps|product swap', lightdisc: 'rotoscope|roto|round light|lightbox' },
  transition: { hardflash: 'white flash|camera flash|flash|hard white flash', negcut: 'negative cut|invert cut|negative flash cut|inverted flash|invert flash|inverted cut', colourblock: 'red block|color block|colour box|color box|red box', blocksin: 'pixel dissolve|block dissolve|pixel block dissolve', coloursmash: 'hard smash|smash|color smash|red smash', groundflip: 'back to white|colour flash|color flash|color black white',
    morph: 'morphing|transform', matchmelt: 'melt|melting', drops: 'drops|droplets|blobs', pullacross: 'pixel stretch|stretch', bow: 'bend|bent slide', lightspeed: 'warp|warp speed|hyperspace', flood: 'flood|water rise', crystalball: 'glass ball|lens', pane: 'ribbed glass|glass pane', foldmirror: 'mirrors|mirror fold', crumple: 'crumple|crumpled', redrawn: 'drawing|pencil drawing|line drawing',
    filmroll: 'film strip|filmstrip|film reel', typedover: 'letters|typing', foil: 'foil|holographic|hologram', dustaway: 'dust|disintegrate|blow away|particles', wetpaint: 'paint drip|dripping paint|melting paint' },
  in: { 'm-slices': 'slices|sliced', 'm-tiles': 'tiles', 'm-develop': 'polaroid develop|develop|instant photo', 'm-folds': 'unfold paper|accordion', 'm-soak': 'ink|soak in', 'm-unroll': 'unroll|poster', 'm-dust': 'from dust|particles in', 'm-pulled': 'stretched open', 'm-door': 'door|swing open', 'm-drawn': 'sketch in|drawn in|outline first' },
  loop: { 'm-boil': 'hand drawn|wobble|boil', 'm-cloth': 'flag|cloth|fabric', 'm-card': '3d tilt|tilt in depth', 'm-rings': 'water rings|water drops', 'm-shine': 'shine|light sweep|glint' },
};

/** The first ten are also what the study of a video looks for (engine/shots.ts), so new ones go after them. */
export const SPEED_CURVES: { id: string; name: string; pts: [number, number][] }[] = [
  { id: 'montage', name: 'Two dashes', pts: [[0, 0.8], [0.25, 4], [0.5, 0.5], [0.75, 4], [1, 0.8]] },
  { id: 'hero', name: 'Big moment', pts: [[0, 4], [0.35, 4], [0.5, 0.35], [0.65, 0.35], [0.8, 4], [1, 4]] },
  { id: 'bullet', name: 'Time stop', pts: [[0, 5], [0.42, 5], [0.48, 0.3], [0.62, 0.3], [0.68, 5], [1, 5]] },
  { id: 'jumpcut', name: 'Skip ahead', pts: [[0, 0.7], [0.45, 0.7], [0.5, 6], [0.55, 6], [0.6, 0.7], [1, 0.7]] },
  { id: 'rampin', name: 'Rush in', pts: [[0, 5], [0.5, 1], [1, 0.8]] },
  { id: 'rampout', name: 'Rush out', pts: [[0, 0.8], [0.5, 1], [1, 5]] },
  { id: 'pulse', name: 'Heartbeat', pts: [[0, 2.5], [0.17, 0.6], [0.34, 2.5], [0.5, 0.6], [0.67, 2.5], [0.84, 0.6], [1, 2.5]] },
  { id: 'whoosh', name: 'Fly by', pts: [[0, 0.6], [0.35, 0.6], [0.5, 8], [0.65, 0.6], [1, 0.6]] },
  { id: 'settle', name: 'Touchdown', pts: [[0, 6], [0.3, 2], [0.6, 0.9], [1, 0.45]] },
  { id: 'hold', name: 'Hold the moment', pts: [[0, 1.6], [0.4, 1.6], [0.5, 0.25], [0.6, 0.25], [0.7, 1.6], [1, 1.6]] },
  { id: 'liftoff', name: 'Lift-off', pts: [[0, 0.4], [0.35, 0.6], [0.7, 2], [1, 7]] },
  { id: 'dreamy', name: 'Drift', pts: [[0, 1], [0.3, 0.45], [0.7, 0.45], [1, 1]] },
  { id: 'steps', name: 'Three steps', pts: [[0, 0.5], [0.3, 0.5], [0.34, 1.5], [0.63, 1.5], [0.67, 4], [1, 4]] },
  { id: 'dashstart', name: 'Quick start', pts: [[0, 8], [0.22, 8], [0.32, 1], [1, 1]] },
  { id: 'dashend', name: 'Quick exit', pts: [[0, 1], [0.68, 1], [0.78, 8], [1, 8]] },
  { id: 'bothends', name: 'Fast frame', pts: [[0, 7], [0.18, 7], [0.3, 1], [0.7, 1], [0.82, 7], [1, 7]] },
  { id: 'swell', name: 'Wave', pts: [[0, 1], [0.25, 2], [0.5, 1], [0.75, 0.5], [1, 1]] },
  { id: 'stutter', name: 'Stutter', pts: [[0, 3], [0.12, 0.3], [0.24, 3], [0.36, 0.3], [0.48, 3], [0.6, 0.3], [0.72, 3], [1, 1]] },
];

/** Fonts that have Kannada letters, by name. */
export const HAS_KANNADA = /Kannada|Baloo|Kanadaka|Padyakke|Hubballi|Benne/;
export const FONTS = [
  { id: 'Geist', name: 'Geist' }, { id: 'Poppins', name: 'Poppins' }, { id: 'Anton', name: 'Anton' }, { id: 'Bebas Neue', name: 'Bebas' },
  { id: 'Playfair Display', name: 'Playfair' }, { id: 'Pacifico', name: 'Pacifico' }, { id: 'Permanent Marker', name: 'Marker' },
  { id: 'Baloo Tamma 2', name: 'Baloo ಕನ್ನಡ' }, { id: 'Noto Sans Kannada', name: 'Noto ಕನ್ನಡ' },
  { id: 'Anek Kannada', name: 'Anek ಕನ್ನಡ' }, { id: 'Anek Kannada Wide', name: 'Anek Wide ಕನ್ನಡ' }, { id: 'Padyakke Expanded One', name: 'Padyakke ಕನ್ನಡ' }, { id: 'Akaya Kanadaka', name: 'Akaya ಕನ್ನಡ' },
  { id: 'Hubballi', name: 'Hubballi ಕನ್ನಡ' }, { id: 'Benne', name: 'Benne ಕನ್ನಡ' }, { id: 'Tiro Kannada', name: 'Tiro ಕನ್ನಡ' }, { id: 'Noto Serif Kannada', name: 'Noto Serif ಕನ್ನಡ' },
  { id: 'Oswald', name: 'Oswald' }, { id: 'Montserrat', name: 'Montserrat' }, { id: 'Archivo Black', name: 'Archivo' }, { id: 'Unbounded', name: 'Unbounded' },
  { id: 'Lilita One', name: 'Lilita' }, { id: 'Bangers', name: 'Bangers' }, { id: 'DM Serif Display', name: 'DM Serif' }, { id: 'Lora', name: 'Lora' }, { id: 'Cinzel', name: 'Cinzel' },
  { id: 'Dancing Script', name: 'Dancing' }, { id: 'Great Vibes', name: 'Vibes' }, { id: 'Caveat', name: 'Caveat' }, { id: 'JetBrains Mono', name: 'Mono' },
  { id: 'League Gothic', name: 'League' }, { id: 'Big Shoulders Display', name: 'Shoulders' }, { id: 'Junicode', name: 'Junicode' }, { id: 'Absans', name: 'Absans' }, { id: 'Hanken Grotesk', name: 'Hanken' }, { id: 'Bricolage Grotesque', name: 'Bricolage' },
  { id: 'Syne', name: 'Syne' }, { id: 'Dela Gothic One', name: 'Dela' }, { id: 'Michroma', name: 'Michroma' }, { id: 'Instrument Serif', name: 'Instrument' }, { id: 'Gloock', name: 'Gloock' }, { id: 'Bodoni Moda', name: 'Bodoni' }, { id: 'Fraunces', name: 'Fraunces' },
  { id: 'Caprasimo', name: 'Caprasimo' }, { id: 'Shrikhand', name: 'Shrikhand' }, { id: 'Monoton', name: 'Monoton' }, { id: 'Bungee', name: 'Bungee' }, { id: 'Silkscreen', name: 'Silkscreen' }, { id: 'Pixelify Sans', name: 'Pixelify' }, { id: 'Press Start 2P', name: 'Arcade' },
  { id: 'Space Mono', name: 'Space Mono' }, { id: 'Special Elite', name: 'Typewriter' }, { id: 'UnifrakturCook', name: 'Fraktur' }, { id: 'Mr Dafoe', name: 'Dafoe' }, { id: 'Sacramento', name: 'Sacramento' }, { id: 'Rock Salt', name: 'Rock Salt' }, { id: 'Rubik Glitch', name: 'Glitched' },
  { id: 'Inter', name: 'Inter' }, { id: 'Space Grotesk', name: 'Grotesk' }, { id: 'Kosugi Maru', name: 'Kosugi' }, { id: 'Hammersmith One', name: 'Hammersmith' }, { id: 'Staatliches', name: 'Staatliches' }, { id: 'Secular One', name: 'Secular' }, { id: 'Londrina Solid', name: 'Londrina' }, { id: 'Black Ops One', name: 'Black Ops' }, { id: 'Germania One', name: 'Germania' },
  { id: 'Lobster', name: 'Lobster' }, { id: 'Caveat Brush', name: 'Caveat Brush' }, { id: 'Satisfy', name: 'Satisfy' }, { id: 'Shadows Into Light Two', name: 'Shadows' }, { id: 'Abril Fatface', name: 'Abril' }, { id: 'Atomic Age', name: 'Atomic Age' },
  { id: 'Rubik Scribble', name: 'Scribble' }, { id: 'Emilys Candy', name: 'Candy' }, { id: 'Creepster', name: 'Creepster' }, { id: 'Frijole', name: 'Frijole' }, { id: 'Mystery Quest', name: 'Mystery' }, { id: 'Bungee Hairline', name: 'Hairline' }, { id: 'Zen Tokyo Zoo', name: 'Tokyo Zoo' },
  { id: 'Noto Sans Tamil', name: 'Noto தமிழ்' }, { id: 'Noto Sans Telugu', name: 'Noto తెలుగు' }, { id: 'Noto Sans Malayalam', name: 'Noto മലയാളം' },
];

const X = (o: Partial<TextStyle>): Partial<TextStyle> => ({ ...DEFAULT_TEXT, ...o });
export const TEXT_PRESETS: { id: string; name: string; style: Partial<TextStyle>; animIn?: string; animLoop?: string; animInDur?: number; set?: 'big' }[] = [ // set: several texts placed together, core/titles.ts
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
  { id: 'bigtitle', name: 'Title and labels', style: X({ font: 'Anton', weight: 400, size: 200, color: '#c80c08', upper: true, lineHeight: 1 }), set: 'big' },
  { id: 'detailword', name: 'Details to word', style: X({ font: 'Michroma', weight: 400, size: 142, upper: true, text: 'BLOOM', bgOn: true, bgFull: true, bg: '#e62b26', highlight: '#5a0f0c' }), animIn: 'p-details', animInDur: 1.6 },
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
  { id: 'd-loop', name: 'Ring, drawn', words: 'circle draws itself pen' }, { id: 'd-loops', name: 'Rings, drawn', words: 'circle scribble draws itself pen' }, { id: 'd-under', name: 'Underline, drawn', words: 'draws itself pen' }, { id: 'd-line', name: 'Line, drawn', words: 'underline draws itself pen' },
  { id: 'd-wave', name: 'Wave, drawn', words: 'squiggle draws itself pen' }, { id: 'd-curve', name: 'Curve, drawn', words: 'draws itself pen' }, { id: 'd-point', name: 'Arrow, drawn', words: 'point draws itself pen' },
];
