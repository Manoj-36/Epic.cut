import { describe, expect, it } from 'vitest';
import { needOf } from '../src/core/wear.ts';
import { EFFECTS, FILTERS, OWN_TONES, WAITING, type Filter, effectSets, lookOf } from '../src/core/catalog.ts';
import { pasteLook } from '../src/core/look.ts';
import { FX } from '../src/engine/shaders.ts';
import { cleanMore } from '../src/core/carry.ts';
import { SIZE, bake, graded, readCube, tidy } from '../src/core/grade.ts';
import { type Grade, ZERO_ADJUST, newClip } from '../src/core/model.ts';
import { cook, taste, toLab } from '../src/core/recipes.ts';
import { gradePixel } from '../src/engine/shots.ts';

type RGB = [number, number, number];
/** Made-up patches for Indian skin, from light to deep brown, as a camera shows them in good light. */
export const SKIN: RGB[] = ([[241, 200, 170], [224, 172, 136], [198, 142, 106], [168, 114, 80], [134, 86, 58], [98, 62, 42], [66, 42, 32]] as RGB[]).map((c) => c.map((v) => v / 255) as RGB);
/** Shade, indoors, good light, sun. */
export const LIGHT = [0.45, 0.72, 1, 1.12];
const tables = new Map<string, Uint32Array>();
const through = (f: Filter, c: RGB): RGB => { if (!f.cook) return gradePixel(c, lookOf(ZERO_ADJUST, f.id, 1)); let t = tables.get(f.id); if (!t) tables.set(f.id, (t = cook(f.cook))); return taste(t, c); };
const shift = (a: RGB, b: RGB) => { const [L, x, y] = toLab(...a), [M, u, v] = toLab(...b); return { hue: ((Math.atan2(v, u) - Math.atan2(y, x)) * 180 / Math.PI + 540) % 360 - 180, strength: Math.hypot(u, v) / Math.hypot(x, y), light: M - L, off: Math.hypot(x - u, y - v) }; };
/** The furthest any patch moves in any light. Differences in colour too small to see (under 0.006 in OKLab) are left out: in deep shade they are most of what little colour is left. */
export const skinOf = (f: Filter) => { const all = SKIN.flatMap((s) => LIGHT.map((k) => { const c = s.map((v) => Math.min(0.97, v * k)) as RGB; return shift(c, through(f, c)); })), seen = all.filter((x) => x.off > 0.006), h = [0, ...seen.map((x) => x.hue)], s = [1, ...seen.map((x) => x.strength)]; return { hue: [Math.min(...h), Math.max(...h)], strength: [Math.min(...s), Math.max(...s)], light: [Math.min(...all.map((x) => x.light)), Math.max(...all.map((x) => x.light))] }; };

const env = ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {});
const KIND = ['Portrait', 'Food', 'Scenery']; // Soft went into Portrait, Travel is Scenery now
describe('filters', () => {
  it('keeps skin natural from light to deep brown, in shade and sun', () => {
    const rows: string[] = [], bad: string[] = [];
    for (const f of FILTERS.filter((x) => env.SKIN === 'all' ? !x.cook?.mono && !x.look.mono : KIND.includes(x.group))) {
      const k = skinOf(f), n = (v: number) => v.toFixed(1);
      rows.push(`| ${f.name} | ${f.group} | ${n(k.hue[0])} to ${n(k.hue[1])} | ${Math.round(k.strength[0] * 100)} to ${Math.round(k.strength[1] * 100)} % | ${Math.round(k.light[0] * 100)} to ${Math.round(k.light[1] * 100)} |`);
      if (KIND.includes(f.group) && (k.hue[0] < -10 || k.hue[1] > 10 || k.strength[0] < 0.65 || k.strength[1] > 1.35)) bad.push(rows.at(-1)!);
    }
    if (env.SKIN) console.log(rows.join('\n'));
    expect(bad).toEqual([]);
  });
  it('leaves black, white and greys without a colour cast in the everyday group, and never turns the order of greys round', () => {
    for (const f of FILTERS.filter((x) => x.cook)) {
      const t = cook(f.cook!); let last = -1;
      for (let i = 0; i <= 64; i++) { const c = taste(t, [i / 64, i / 64, i / 64]), l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; expect(l, `${f.id} at ${i}`).toBeGreaterThan(last - 0.002); last = l; }
      expect(last, f.id).toBeGreaterThan(0.93); expect(taste(t, [0, 0, 0]).reduce((a, v) => a + v, 0) / 3, f.id).toBeLessThan(0.08);
    }
  }, 30_000);
});

describe('colour tables from files', () => {
  /** A smooth look written out the way other programs do. */
  const want = (r: number, g: number, b: number): RGB => [Math.min(1, r * 1.05 + 0.02), g * g * (3 - 2 * g) * 0.6 + g * 0.4, 0.05 + b * 0.85];
  const file = (n: number, eol = '\n') => ['# made for a test', 'TITLE "smooth"', `LUT_3D_SIZE ${n}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0', '', ...Array.from({ length: n ** 3 }, (_, i) => want((i % n) / (n - 1), (Math.floor(i / n) % n) / (n - 1), Math.floor(i / n / n) / (n - 1)).map((v) => v.toFixed(6)).join(' '))].join(eol);
  const at = (px: Uint8Array, i: number, j: number, k: number) => { const o = ((k * SIZE + j) * SIZE + i) * 4; return [px[o] / 255, px[o + 1] / 255, px[o + 2] / 255]; };
  it('reads 17, 33 and 65 steps to the same colours', () => {
    for (const n of [17, 33, 65]) {
      const t = readCube(file(n)), px = bake({ lut: { id: 'x', amount: 1 } }, t); let off = 0;
      expect(t.size).toBe(n);
      for (let i = 0; i < SIZE; i += 4) for (let j = 0; j < SIZE; j += 3) for (let k = 0; k < SIZE; k += 5) at(px, i, j, k).forEach((v, q) => { off = Math.max(off, Math.abs(v - want(i / 32, j / 32, k / 32)[q])); });
      expect(off * 255, `${n} steps`).toBeLessThan(1.2);
    }
  });
  it('mixes by strength', () => {
    const t = readCube(file(17)), a = at(bake({ lut: { id: 'x', amount: 0.5 } }, t), 16, 8, 24), w = want(0.5, 0.25, 0.75);
    a.forEach((v, i) => expect(v).toBeCloseTo(([0.5, 0.25, 0.75][i] + w[i]) / 2, 1));
    expect(graded({ lut: { id: 'x', amount: 0 } })).toBe(false);
  });
  it('takes one-dimensional files, other line ends, scientific numbers and a marked start', () => {
    const one = ['LUT_1D_SIZE 5', ...[0, 0.1, 0.3, 0.6, 1].map((v) => `${v} ${v} ${v}`)].join('\r'), px = bake({ lut: { id: 'x', amount: 1 } }, readCube(one));
    expect(at(px, 16, 16, 16)[0]).toBeCloseTo(0.3, 1); expect(at(px, 32, 0, 8)[0]).toBeCloseTo(1, 2); expect(at(px, 32, 0, 8)[2]).toBeCloseTo(0.1, 1);
    expect(readCube('\ufeff' + file(17, '\r\n')).size).toBe(17);
    expect(readCube(['LUT_3D_SIZE 2', ...Array.from({ length: 8 }, (_, i) => `${i & 1 ? '1.0e+00' : '0.0E+00'} ${(i >> 1) & 1} ${i >> 2}`)].join('\n')).data[3]).toBe(1);
  });
  it('refuses what is not a table, in words', () => {
    const rows = file(17).split('\n');
    for (const bad of ['', 'hello', 'LUT_3D_SIZE 17', rows.slice(0, 900).join('\n'), file(17).replace('LUT_3D_SIZE 17', 'LUT_3D_SIZE 1'), file(17).replace('LUT_3D_SIZE 17', 'LUT_3D_SIZE many'), 'LUT_3D_SIZE 100000\n0 0 0', 'LUT_1D_SIZE 3\n0 0 0\n1 1 1', '\u0000\u0001PNG\u0000'.repeat(50)]) expect(() => readCube(bad), bad.slice(0, 40)).toThrow(/colour table/);
  });
});

describe('colour wheels', () => {
  const grey = (g: Grade, v: number) => { const px = bake(g), i = Math.round(v * 32), o = ((i * SIZE + i) * SIZE + i) * 4; return [px[o], px[o + 1], px[o + 2]]; };
  it('push the part of the picture they are for', () => {
    const lo = { wheels: { lo: [1, 0, 0] as RGB } }, hi = { wheels: { hi: [-0.5, -0.87, 0] as RGB } }, d = (g: Grade, v: number) => { const [r, , b] = grey(g, v); return r - b; };
    expect(d(lo, 0.12)).toBeGreaterThan(20); expect(Math.abs(d(lo, 0.9))).toBeLessThan(4); expect(d(hi, 0.9)).toBeLessThan(-15); expect(Math.abs(d(hi, 0.15))).toBeLessThan(4);
  });
  it('never turn the order of greys round, whatever is set', () => {
    for (const v of [[0, 0, 1], [0, 0, -1], [1, 0, 1], [0, 1, -1]] as RGB[]) for (const w of [{ lo: v }, { mid: v }, { hi: v }, { lo: v, mid: [-v[0], -v[1], -v[2]] as RGB, hi: v }]) {
      const px = bake({ wheels: w }); let last = -1;
      for (let i = 0; i < SIZE; i++) { const o = ((i * SIZE + i) * SIZE + i) * 4, l = px[o] * 0.2126 + px[o + 1] * 0.7152 + px[o + 2] * 0.0722; expect(l, JSON.stringify(w)).toBeGreaterThanOrEqual(last - 1); last = l; }
    }
  });
  it('disappear when back in the middle, and stay in a template', () => {
    expect(tidy({ wheels: { lo: [0, 0, 0] } })).toBeUndefined(); expect(tidy({ wheels: { lo: [0, 0, 0], hi: [0.1, 0, 0] } })).toEqual({ wheels: { hi: [0.1, 0, 0] } });
    expect(cleanMore({ grade: { wheels: { lo: [0.2, 0, 0], hi: [9, 0, 0], x: [0, 0, 0] } } })).toEqual({ grade: { wheels: { lo: [0.2, 0, 0] } } });
  });
});

/** Every effect and filter up to now. Add new ones at the end, never take one out. */
const IDS = 'blur glow dream tiltshift focusring bokeh zoomblur spinblur streak fisheye fringe double loupe crisp smoothskin halation anamorphic glints split glitch pixel datamosh tear static bits drip crt code hologram letters splitshake tape oldfilm super8 grain halftone news riso pocket poster scan filmburn bars digicam viewfinder printframe torn blackout riser shake handheld quake pulsezoom beatflash strobe vertigo wave jelly swirl echo slip negflash flicker eyelids focuslines mirror quadmirror water tiles wall tri duo kaleido nested shards leak rainbow rays flare lights sparkle dust beams aurora fireflies embers spotlight disco snow rain drops fog lightning petals bubbles confetti hearts undersea neon comic sketch engrave oil glasspanes ribbed frost leds relief duotone thermal infra night solar invert onecolour daybreak clean monsoon meadow freshair kindlight lampglow studioday duskface bronze skin linen cotton powder paleshore lullaby tadka fresh bakery mango ghatroad harbour laterite clearsky backwater nightdrive ultraviolet neonrain streetlamp hush afterglow marigold rosewater haldi silk diya mandap golden ember tealfire silver forest dune slate duskblue thriller coppersea overcast oldgold chai sandal terracotta film90 polaroid cassette sepia postcard attic expired reelone lantern matinee contact ink mist noir charcoal platinum bluenote highsun softlead lagoon ice candy volt citrus bleach firecracker facets pull scandrag rainbowecho trimirror droste planet corridor photocopy hatch watercolour blueprint contour ridges knit bricks glassblocks chrome eyeglow eyetrails eyestars eyefire bigeyes eyedive eyeband facelock facelight facefocus aura chalkline livewire colourechoes dotbody greyworld nightfigure bodyscan paperfigure smoulder handlight handsparks sidebyside mirrortwin copyring vanishing crowd copyfan strobecopies leftbehind' +
  ' openshutter dragshutter macrodash sidemelt upsmear tintneg filmneg boldink colourband backlit whitebloom' +
  ' punch timetrail spectre camerapops lightburst mirrorball neonscan foilsweep prismsplit burnthrough inkframes goldenhaze tealnight peachfilm jadestock silverbath sorbet rustsea roseneon blackvelvet' +
  ' warm cool vibrant pop picnic latte berry landscape tropical sunsetglow summer autumn sakura citylights moonlight neonnight lowlight western coldfuture sage coolblue greenorange chromefilm vintage mono goldennoir matcha coffee daydream pinkfuzz pastel lavender wine lofi overexposed cyberpunk vaporwave spooky' +
  ' fadein fadeout blurin blurout flashin flashout irisin irisout openup closedown zoomout zoomaway tvon tvoff bladesopen slowzoom pullback swing heartbeat soulout blurshake dizzy ripple waterring diamondzoom blink colourflash lightsweep bloompulse corona vignette discolights softleak edgeglow electric xray camfocus dvcam datestamp filmframe blurframe paper huewave comicburst edgefire heartbokeh butterflies meteors leaves bodyblur bodydream bodycomic bodyglitch bodytrippy bodyspot';
describe('effects', () => {
  it('offers a setting exactly where the shader uses it', () => {
    const uses = (b: string, n: string) => new RegExp(`\\b${n}\\b`).test(b);
    for (const e of EFFECTS) {
      const b = FX[e.id], s = effectSets(e.id); expect(b, e.id).toBeTruthy();
      expect(s.speed, `${e.id}: speed`).toBe(uses(b, 't') || uses(b, 'u_left') || uses(b, 'u_sp') || uses(b, 'u_cell')); expect(!!s.size, `${e.id}: size`).toBe(uses(b, 'u_sz') || s.size === 'Width'); expect(s.tones || s.one, `${e.id}: colours`).toBe(uses(b, 'u_two') || uses(b, 'u_c1')); if (OWN_TONES[e.id]) expect(uses(b, 'u_c2'), e.id).toBe(s.tones); else if (needOf(e.id)) expect(uses(b, 'u_c1'), e.id).toBe(false);
      expect(!!e.blur, `${e.id}: blurred copy`).toBe(uses(b, 'B') || uses(b, 'Q'));
    }
    expect(Object.keys(FX).sort()).toEqual([...EFFECTS.map((e) => e.id), ...WAITING].sort());
  });
  it('never loses an id that a saved project may hold', () => { const now = new Set([...[...EFFECTS, ...FILTERS].map((x) => x.id), ...WAITING]); expect(IDS.split(' ').filter((x) => !now.has(x))).toEqual([]); });
  it('takes speed, size and colours along in templates and copied looks', () => {
    expect(cleanMore({ effectSpeed: 2, effectSize: 0.5 })).toEqual({ effectSpeed: 2, effectSize: 0.5 }); expect(cleanMore({ effectSpeed: 'x', effectSize: 99 })).toBeUndefined();
    const a = newClip('fx', { effect: 'halftone', effectSize: 1.5, tones: ['#000000', '#ffffff'] }), b = newClip('fx', { effect: 'snow', effectSpeed: 2 });
    pasteLook(a, b, ['effect']); expect([b.effect, b.effectSize, b.effectSpeed, b.tones]).toEqual(['halftone', 1.5, undefined, ['#000000', '#ffffff']]);
  });
});
