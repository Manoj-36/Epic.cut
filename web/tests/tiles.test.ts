// The ready-made pictures of the filter cards: one for every filter, light enough, with a band on which white letters can be read, and a source for every photo.
// @ts-expect-error the tests run in Node, whose types the app does not install
import fs from 'node:fs';
import { expect, test } from 'vitest';
import { FILTERS } from '../src/core/catalog.ts';
const json = (f: string) => JSON.parse(fs.readFileSync(new URL(`../previews/${f}.json`, import.meta.url), 'utf8'));
const bands: Record<string, string> = json('bands'), tiles: Record<string, { photo: string }> = json('tiles'), sources: { file: string; licence: string; url: string }[] = json('sources');
const drawn = FILTERS.filter((f) => tiles[f.id]);
const light = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i]!, 0);

test('every filter on the list of tiles has its picture and a band that can be read', () => {
  expect(drawn.length).toBe(Object.keys(tiles).length);
  for (const f of drawn) {
    expect(fs.statSync(new URL(`../previews/filter/${f.id}.webp`, import.meta.url)).size, f.id).toBeLessThan(20 * 1024);
    expect(1.05 / (light(bands[f.id]!) + 0.05), f.id).toBeGreaterThan(4.5);
  }
});
test('no photo stands twice in one group, nor more than twice at all, and each names its source', () => {
  const seen = new Map<string, number>(), here = new Set<string>();
  for (const f of drawn) { const { photo } = tiles[f.id]!, k = `${f.group} ${photo}`; expect(here.has(k), k).toBe(false); here.add(k); seen.set(photo, (seen.get(photo) ?? 0) + 1); }
  expect(Math.max(...seen.values())).toBeLessThan(3);
  for (const photo of seen.keys()) expect(sources.find((s) => s.file === `${photo}.jpg`), photo).toMatchObject({ licence: 'CC0 1.0', url: expect.stringMatching(/^https:/) });
});
