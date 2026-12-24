import { expect, test } from 'vitest';
import { crowd } from '../src/ui/timeline/layout.ts';
test('keys that stand close together become one stretch, others stay', () => {
  const dense = Array.from({ length: 20 }, (_, i) => 1 + i * 0.05);
  expect(crowd([0, ...dense, 3], 60)).toEqual({ alone: [0, 3], runs: [[1, dense[19]]] });
  expect(crowd([0, ...dense, 3], 600).runs).toEqual([]); // zoomed in, each can be taken again
  expect(crowd([0, 0.1, 0.2], 60)).toEqual({ alone: [0, 0.1, 0.2], runs: [] }); // three are not a crowd
  expect(crowd([], 60)).toEqual({ alone: [], runs: [] });
});
