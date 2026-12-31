// Where the thing cannot be, only one place in nine is worked out, and the eight around it change as that one did.
const C = 256, W = 3;
export interface Few { rows: Int32Array; /** For how many places each row stands, as its natural logarithm. */ worth: Float32Array; /** `x`: all places, before. `got`: the rows worked out, in the order of `rows`. All of them after. */ fill: (x: Float32Array, got: Float32Array) => Float32Array }
/** `near`: side by side, not 0 where the thing may be. Null: too few would be left out. */
export const fewOf = (near: Uint8Array): Few | null => {
  const N = near.length, S = Math.sqrt(N), mid = (v: number) => Math.min(S - 1, Math.floor(v / W) * W + 1), on = near.slice(); for (let i = 0; i < N; i++) if (!near[i]) on[mid(Math.floor(i / S)) * S + mid(i % S)] = 1;
  const rows: number[] = [], at = new Int32Array(N), worth: number[] = []; for (let i = 0; i < N; i++) if (on[i]) { at[i] = rows.length; rows.push(i); worth.push(1); } if (rows.length > N * 0.85) return null;
  for (let i = 0; i < N; i++) if (!on[i]) worth[at[mid(Math.floor(i / S)) * S + mid(i % S)]]++;
  return { rows: Int32Array.from(rows), worth: Float32Array.from(worth, Math.log), fill: (x, got) => {
    const y = new Float32Array(N * C); for (let i = 0; i < N; i++) { if (on[i]) { y.set(got.subarray(at[i] * C, at[i] * C + C), i * C); continue; } const m = mid(Math.floor(i / S)) * S + mid(i % S), a = at[m] * C; for (let c = 0, p = i * C, q = m * C; c < C; c++) y[p + c] = x[p + c] + got[a + c] - x[q + c]; } return y;
  } };
};
