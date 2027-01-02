import { unpack } from '../pack.ts';

/** What following needs, and how long each file is as it is kept. */
export const SIZE: Record<string, number> = { 'face-finder.onnx': 131289, 'face-points.onnx': 2551406, 'body-finder.onnx': 3224386, 'body-points.onnx': 2830304, 'object-box.onnx': 227041, 'hand-finder.onnx': 2333141, 'hand-points.onnx': 5478604, 'body-points-full.bin': 4697518, 'dots.bin': 7191916 };
/** Files that get much smaller when packed. Sizes above are those of the unpacked ones. */
const PACKED = new Set(['body-finder.onnx', 'hand-points.onnx']);

export const loadFrom = async (base: string, name: string) => {
  let r: Response;
  try { r = await fetch(new URL(`models/tracking/${name}${PACKED.has(name) ? '.gz' : ''}`, base), { credentials: 'same-origin' }); } catch { throw new Error('This tool could not be loaded. Check the connection and try again.'); }
  if (!r.ok) throw new Error('This tool could not be loaded. Check the connection and try again.');
  let b = new Uint8Array(await r.arrayBuffer());
  // Only these two: other files here are zipped packs as well, which `unpack` opens further down. Some servers unpack them on the way.
  if (PACKED.has(name) && b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (b.length !== SIZE[name]) throw new Error('This tool arrived incomplete. Try again.');
  return unpack(b);
};
