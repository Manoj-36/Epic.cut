// The effects of engine/shaders.known.ts: listed, found by the words people type, and by their old names; names in plain American spelling, no brands.
import { expect, test } from 'vitest';
import { ALSO, EFFECTS } from '../src/core/catalog.ts';
import { SHELVES } from '../src/core/shelves.ts';
import { BEHIND_FX, needOf } from '../src/core/wear.ts';
import { BEHIND, KNOWN } from '../src/engine/shaders.known.ts';
import { fxSource } from '../src/engine/shaders.ts';

const all = { ...KNOWN, ...BEHIND };
test('every one is offered, stands in a tab and has words it is found by', () => {
  const shown = new Set([...SHELVES.effect, ...SHELVES.body].flatMap((s) => s.ids));
  for (const id of Object.keys(all)) { expect(EFFECTS.some((e) => e.id === id), id).toBe(true); expect(ALSO.effect[id], id).toBeTruthy(); expect(shown.has(id), id).toBe(true); expect(needOf(id), id).toBe(id in BEHIND ? 'cut' : undefined); }
  expect(BEHIND_FX.toSorted()).toEqual(Object.keys(BEHIND).toSorted());
});
test('what opens or closes a clip knows its length, and stands under Intro & Outro', () => {
  const tab = SHELVES.effect.find((s) => s.name === 'Intro & Outro')!; for (const e of EFFECTS.filter((x) => x.group === 'Intro and outro')) { expect(KNOWN[e.id], e.id).toContain('(t+u_left)*.45'); expect(tab.ids, e.id).toContain(e.id); }
});
test('names are the short ones people search, each only once, without brands, and the old ones still find them', () => {
  const names = EFFECTS.map((e) => e.name); expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
  for (const n of names) { expect(n.length, n).toBeLessThanOrEqual(19); expect(n).not.toMatch(/colour|grey|VHS|Polaroid|Super 8|Game Boy|GoPro|Matrix|Lego|Kodak/i); }
  for (const [id, old] of [['tape', 'vhs'], ['pocket', 'game boy'], ['printframe', 'polaroid'], ['streak', 'speed streaks'], ['glints', 'star glints'], ['code', 'matrix'], ['super8', 'super 8'], ['punch', 'beat punch'], ['wave', 'heat wave']]) expect([ALSO.effect[id] ?? '', EFFECTS.find((e) => e.id === id)!.name.toLowerCase()].join('|').split('|'), id).toContain(old);
});
test('Trending comes first, with sixteen', () => { for (const k of ['effect', 'body'] as const) { expect(SHELVES[k][0].name).toBe('Trending'); expect(SHELVES[k][0].ids.length).toBe(16); } });
test('has nothing old Safari compilers refuse, and no chance that is not tied to place and time', () => {
  for (const [id, b] of Object.entries(all)) { expect(b, id).not.toMatch(/\bwhile\b|random|gl_FragDepth|\bdo\b/); for (const m of b.matchAll(/for\((.*?);(.*?);/g)) expect(m[2], id).toMatch(/^\w+(<|<=|>=|>)-?\d+$/); for (const [x, y] of [['{', '}'], ['(', ')']] as const) expect(b.split(x).length, id).toBe(b.split(y).length); expect(fxSource(id), id).toContain('void over('); }
});
