// The sums of the cut-out's networks, four numbers at a time. Pictures lie in memory pixel by pixel, all channels of one
// next to each other; weights lie in panels of eight outputs, each panel with its offsets first.
#include <wasm_simd128.h>
#define EX(n) __attribute__((export_name(#n)))
typedef v128_t V;
extern unsigned char __heap_base;
EX(heap) unsigned heap(void) { return ((unsigned)&__heap_base + 63) & ~63u; }
EX(grow) int grow(unsigned bytes) { unsigned have = __builtin_wasm_memory_size(0) << 16; return bytes <= have ? 0 : (int)__builtin_wasm_memory_grow(0, (bytes - have + 65535) >> 16); }
#define L(p) wasm_v128_load(p)
#define ST(p, v) wasm_v128_store(p, v)
#define S1(p) wasm_v128_load32_splat(p)
#define K1(v) wasm_f32x4_splat(v)
#define M(a, b) wasm_f32x4_mul(a, b)
#define A(a, b) wasm_f32x4_add(a, b)
#define SB(a, b) wasm_f32x4_sub(a, b)

#define R1(X) X(0)
#define R2(X) R1(X) X(1)
#define R3(X) R2(X) X(2)
#define R4(X) R3(X) X(3)
#define R5(X) R4(X) X(4)
#define R6(X) R5(X) X(5)
#define DEF(r) V a##r = b0, c##r = b1; const float *x##r = x + r * xs;
#define STEP(r) { V s = S1(x##r + k); a##r = A(a##r, M(s, w0)); c##r = A(c##r, M(s, w1)); }
#define OUT(r) ST(y + r * ys, a##r); ST(y + r * ys + 4, c##r);
#define ADDTO(r) ST(y + r * ys, A(a##r, L(y + r * ys))); ST(y + r * ys + 4, A(c##r, L(y + r * ys + 4)));
#define KERN(NAME, R, END) static void NAME(int K, const float *x, int xs, const float *w, float *y, int ys) { \
  V b0 = L(w), b1 = L(w + 4); w += 8; R(DEF) for (int k = 0; k < K; k++) { V w0 = L(w), w1 = L(w + 4); w += 8; R(STEP) } R(END) }
KERN(o1, R1, OUT) KERN(o2, R2, OUT) KERN(o3, R3, OUT) KERN(o4, R4, OUT) KERN(o5, R5, OUT) KERN(o6, R6, OUT)
KERN(p1, R1, ADDTO) KERN(p2, R2, ADDTO) KERN(p3, R3, ADDTO) KERN(p4, R4, ADDTO) KERN(p5, R5, ADDTO) KERN(p6, R6, ADDTO)
typedef void (*Kern)(int, const float *, int, const float *, float *, int);
static const Kern out_[6] = {o1, o2, o3, o4, o5, o6}, add_[6] = {p1, p2, p3, p4, p5, p6};
static void rows(int add, int n, int K, int C, const float *x, int xs, const float *w, float *y, int ys) {
  for (int c = 0; c < C; c += 8, w += 8 * (K + 1)) { int i = 0;
    if (add) { for (; i + 6 <= n; i += 6) p6(K, x + i * xs, xs, w, y + i * ys + c, ys); } else for (; i + 6 <= n; i += 6) o6(K, x + i * xs, xs, w, y + i * ys + c, ys);
    if (i < n) (add ? add_ : out_)[n - i - 1](K, x + i * xs, xs, w, y + i * ys + c, ys); }
}
// y (n by C) = x (n by K) times the weights, plus the offsets; `add`: on top of what is in y.
EX(gemm) void gemm(int add, int n, int K, int C, const float *x, const float *w, float *y) { for (int i = 0; i < n; i += 48) rows(add, n - i < 48 ? n - i : 48, K, C, x + i * K, K, w, y + i * C, C); }

static inline V fma3(V a, V b, V c) { return A(M(a, b), c); }
static inline V vexp(V x) { // for x from -87 to 87
  x = wasm_f32x4_pmax(wasm_f32x4_pmin(x, K1(87.f)), K1(-87.f));
  V n = wasm_f32x4_nearest(M(x, K1(1.44269504088896341f))), r = SB(SB(x, M(n, K1(0.693359375f))), M(n, K1(-2.12194440e-4f)));
  V p = fma3(r, K1(1.9875691500e-4f), K1(1.3981999507e-3f)); p = fma3(p, r, K1(8.3334519073e-3f)); p = fma3(p, r, K1(4.1665795894e-2f)); p = fma3(p, r, K1(1.6666665459e-1f)); p = fma3(p, r, K1(5.0000001201e-1f));
  p = A(A(M(M(r, r), p), r), K1(1.f));
  return wasm_i32x4_add(p, wasm_i32x4_shl(wasm_i32x4_trunc_sat_f32x4(n), 23));
}
// x times the share of a bell curve below x.
static void gelu_(int n, float *x) {
  for (int i = 0; i < n; i += 4) {
    V v = L(x + i), z = M(wasm_f32x4_abs(v), K1(0.70710678118f)), t = wasm_f32x4_div(K1(1.f), fma3(z, K1(0.3275911f), K1(1.f)));
    V p = fma3(t, K1(1.061405429f), K1(-1.453152027f)); p = fma3(p, t, K1(1.421413741f)); p = fma3(p, t, K1(-0.284496736f)); p = fma3(p, t, K1(0.254829592f));
    V q = M(M(M(p, t), vexp(wasm_f32x4_neg(M(z, z)))), K1(0.5f)); // the share beyond |x|
    ST(x + i, SB(wasm_f32x4_pmax(v, K1(0.f)), M(wasm_f32x4_abs(v), q)));
  }
}
EX(gelu) void gelu(int n, float *x) { gelu_(n, x); }
// x += (gelu(z w1)) w2, a few pixels at a time so that all of it stays close by. z may be x itself.
EX(mix) void mix(int n, int C, int H, const float *z, float *x, const float *w1, const float *w2, float *t) {
  const int B = 24; for (int i = 0; i < n; i += B) { int m = n - i < B ? n - i : B; rows(0, m, C, H, z + i * C, C, w1, t, H); gelu_(m * H, t); rows(1, m, H, C, t, H, w2, x + i * C, C); }
}
// Every channel on its own, over k by k pixels. w: k*k rows of C, then the offsets.
EX(deep) void deep(int k, int W, int H, int C, int step, const float *x, const float *w, float *y, const float *zero) {
  const int r = k / 2, n = k * k; const float *at[49], *b = w + n * C;
  for (int j = 0; j < H; j += step) for (int i = 0; i < W; i += step, y += C) {
    for (int v = 0, q = 0; v < k; v++) for (int u = 0; u < k; u++, q++) { int X = i + u - r, Y = j + v - r; at[q] = X < 0 || Y < 0 || X >= W || Y >= H ? zero : x + (Y * W + X) * C; }
    if (n == 9) for (int c = 0; c < C; c += 4) {
      V s = L(b + c);
#define T(q) s = A(s, M(L(at[q] + c), L(w + q * C + c)));
      T(0) T(1) T(2) T(3) T(4) T(5) T(6) T(7) T(8) ST(y + c, s);
    } else for (int c = 0; c < C; c += 8) { V s = L(b + c), z = L(b + c + 4); for (int q = 0; q < n; q++) { s = A(s, M(L(at[q] + c), L(w + q * C + c))); z = A(z, M(L(at[q] + c + 4), L(w + q * C + c + 4))); } ST(y + c, s); ST(y + c + 4, z); }
  }
}
// All channels over 3 by 3 pixels, every second pixel.
EX(half) void half(int W, int H, int C, int D, const float *x, const float *w, float *y, float *t) {
  const int B = 24, K = 9 * C; int m = 0; float *q = t;
  for (int j = 0; j < H; j += 2) for (int i = 0; i < W; i += 2) {
    for (int v = -1; v < 2; v++) for (int u = -1; u < 2; u++, q += C) { int X = i + u, Y = j + v; if (X < 0 || Y < 0 || X >= W || Y >= H) for (int c = 0; c < C; c++) q[c] = 0; else { const float *p = x + (Y * W + X) * C; for (int c = 0; c < C; c++) q[c] = p[c]; } }
    if (++m == B) { rows(0, m, K, D, t, K, w, y, D); y += m * D; m = 0; q = t; }
  }
  if (m) rows(0, m, K, D, t, K, w, y, D);
}
// An outline of W by W, drawn four times as large with soft steps, as numbers from -10 to 10. `hard`: only inside or outside.
EX(large) void large(int W, const float *x, int hard, float *y, float *t) {
  const int S = W * 4; static const float U[4] = {.625f, .875f, .125f, .375f};
  for (int j = 0; j < W; j++) for (int i = 0; i < S; i++) { int a = (i + 2) / 4 - 1, b = a + 1; float u = U[i & 3]; if (a < 0) a = 0; if (b >= W) b = W - 1; t[j * S + i] = x[j * W + a] * (1 - u) + x[j * W + b] * u; }
  for (int j = 0; j < S; j++) { int a = (j + 2) / 4 - 1, b = a + 1; if (a < 0) a = 0; if (b >= W) b = W - 1; const float *p = t + a * S, *q = t + b * S; V v = K1(U[j & 3]), w = K1(1 - U[j & 3]);
    for (int i = 0; i < S; i += 4) { V z = A(M(L(p + i), w), M(L(q + i), v)); z = hard ? wasm_v128_and(wasm_f32x4_gt(z, K1(0)), K1(1.f)) : wasm_f32x4_div(K1(1.f), A(K1(1.f), vexp(wasm_f32x4_neg(z)))); ST(y + j * S + i, SB(M(z, K1(20.f)), K1(10.f))); } }
}
// The first look at it: one number in, four out, three by three, every second pixel.
EX(rough) void rough(int S, const float *x, const float *w, float *y) {
  for (int j = 0; j < S; j += 2) for (int i = 0; i < S; i += 2, y += 4) { V s = L(w + 36); for (int v = -1, q = 0; v < 2; v++) for (int u = -1; u < 2; u++, q++) { int X = i + u, Y = j + v; if (X >= 0 && Y >= 0 && X < S && Y < S) s = A(s, M(S1(x + Y * S + X), L(w + q * 4))); } ST(y, s); }
}
EX(mean) void mean(int n, int C, const float *x, float *y) { for (int c = 0; c < C; c++) y[c] = 0; for (int i = 0; i < n; i++, x += C) for (int c = 0; c < C; c += 4) ST(y + c, A(L(y + c), L(x + c))); for (int c = 0; c < C; c++) y[c] /= n; }
EX(scale) void scale(int n, int C, float *x, const float *s) { for (int i = 0; i < n; i++, x += C) for (int c = 0; c < C; c += 4) ST(x + c, M(L(x + c), L(s + c))); }
// x (W by W) += y (half as wide), each of its pixels four times.
EX(twice) void twice(int W, int C, float *x, const float *y) { for (int j = 0; j < W; j++) for (int i = 0; i < W; i++, x += C) { const float *p = y + ((j >> 1) * (W >> 1) + (i >> 1)) * C; for (int c = 0; c < C; c += 4) ST(x + c, A(L(x + c), L(p + c))); } }
// From pixel by pixel to channel by channel, or back with n and C the other way round.
EX(turn) void turn(int n, int C, const float *x, float *y) { for (int c = 0; c < C; c += 8) for (int i = 0; i < n; i++) for (int d = c; d < c + 8 && d < C; d++) y[d * n + i] = x[i * C + d]; }

EX(norm) void norm(int n, int C, const float *x, const float *g, const float *b, float *y, float tiny) {
  for (int i = 0; i < n; i++, x += C, y += C) {
    V s = K1(0), q = K1(0); for (int c = 0; c < C; c += 4) s = A(s, L(x + c)); float m = (wasm_f32x4_extract_lane(s, 0) + wasm_f32x4_extract_lane(s, 1) + wasm_f32x4_extract_lane(s, 2) + wasm_f32x4_extract_lane(s, 3)) / C;
    for (int c = 0; c < C; c += 4) { V d = SB(L(x + c), K1(m)); q = A(q, M(d, d)); } float v = (wasm_f32x4_extract_lane(q, 0) + wasm_f32x4_extract_lane(q, 1) + wasm_f32x4_extract_lane(q, 2) + wasm_f32x4_extract_lane(q, 3)) / C;
    V k = K1(1.f / __builtin_sqrtf(v + tiny)); for (int c = 0; c < C; c += 4) ST(y + c, A(M(M(SB(L(x + c), K1(m)), k), L(g + c)), L(b + c)));
  }
}
// Turns pairs of numbers by the angles of a place, and scales by a quarter (the root of one over the width, taken once on either side).
EX(spin) void spin(int n, int C, const float *x, const float *co, const float *si, float z, float *y) {
  for (int i = 0; i < n * C; i += 4) { V v = L(x + i), r = wasm_i32x4_shuffle(v, v, 1, 0, 3, 2); r = wasm_v128_xor(r, wasm_i32x4_make(0x80000000, 0, 0x80000000, 0)); ST(y + i, M(A(M(v, L(co + i)), M(r, L(si + i))), K1(z))); }
}
// Rows of m by C into panels of eight rows, as weights: C steps of eight. Missing rows are zero.
EX(panels) void panels(int m, int C, const float *x, float *p) { for (int i = 0; i < m; i += 8) { for (int d = 0; d < 8; d++) p[d] = 0; p += 8; for (int c = 0; c < C; c++, p += 8) for (int d = 0; d < 8; d++) p[d] = i + d < m ? x[(i + d) * C + c] : 0; } }
int used;
EX(kept) int kept(void) { int u = used; used = 0; return u; }
// What each of n askers takes from m others: shares by likeness, then the mean of the values. Shares under `least` of the largest count nothing.
EX(gather) void gather(int n, int m, int C, const float *q, const float *keys, const float *val, float least, float *t, float *y) {
  const int m8 = (m + 7) & ~7;
  for (int i = 0; i < n; i += 36) { int R = n - i < 36 ? n - i : 36; rows(0, R, C, m8, q + i * C, C, keys, t, m8);
    for (int r = 0; r < R; r++) { float *s = t + r * m8; for (int j = m; j < m8; j++) s[j] = -1e30f;
      V h = L(s); for (int j = 4; j < m8; j += 4) h = wasm_f32x4_pmax(h, L(s + j)); float top = wasm_f32x4_extract_lane(h, 0); for (int l = 1; l < 4; l++) { float e = l == 1 ? wasm_f32x4_extract_lane(h, 1) : l == 2 ? wasm_f32x4_extract_lane(h, 2) : wasm_f32x4_extract_lane(h, 3); if (e > top) top = e; }
      V z = K1(0); for (int j = 0; j < m8; j += 4) { V e = vexp(SB(L(s + j), K1(top))); ST(s + j, e); z = A(z, e); } float sum = wasm_f32x4_extract_lane(z, 0) + wasm_f32x4_extract_lane(z, 1) + wasm_f32x4_extract_lane(z, 2) + wasm_f32x4_extract_lane(z, 3);
      int *ix = (int *)(t + 36 * m8), k = 0; float lost = 0, cut = least * sum; for (int j = 0; j < m; j++) { ix[k] = j; int on = s[j] > cut; k += on; if (!on) lost += s[j]; } used += k; float one = 1.f / (sum - lost);
      float *o = y + (i + r) * C; for (int c = 0; c < C; c += 4) ST(o + c, K1(0));
      int a = 0; for (; a + 4 <= k; a += 4) { const float *v0 = val + ix[a] * C, *v1 = val + ix[a + 1] * C, *v2 = val + ix[a + 2] * C, *v3 = val + ix[a + 3] * C; V p0 = K1(s[ix[a]] * one), p1_ = K1(s[ix[a + 1]] * one), p2_ = K1(s[ix[a + 2]] * one), p3_ = K1(s[ix[a + 3]] * one);
        for (int c = 0; c < C; c += 4) ST(o + c, A(L(o + c), A(A(M(p0, L(v0 + c)), M(p1_, L(v1 + c))), A(M(p2_, L(v2 + c)), M(p3_, L(v3 + c)))))); }
      for (; a < k; a++) { const float *v0 = val + ix[a] * C; V p0 = K1(s[ix[a]] * one); for (int c = 0; c < C; c += 4) ST(o + c, A(L(o + c), M(p0, L(v0 + c)))); }
    } }
}
// x += (relu(z w1)) w2, with w2 row by row: most of the wide numbers are zero, and those are left out.
EX(wide) void wide(int n, int C, int H, const float *z, float *x, const float *w1, const float *w2, float *t) {
  const float *b = w2 + H * C; const int B = 24;
  for (int i = 0; i < n; i += B) { int m = n - i < B ? n - i : B; rows(0, m, C, H, z + i * C, C, w1, t, H);
    for (int r = 0; r < m; r++) { const float *s = t + r * H; float *o = x + (i + r) * C; int ix[2052], k = 0; for (int j = 0; j < H; j++) { ix[k] = j; k += s[j] > 0; } used += k; V acc;
      for (int c = 0; c < C; c += 4) ST(o + c, A(L(o + c), L(b + c)));
      int a = 0; for (; a + 4 <= k; a += 4) { const float *v0 = w2 + ix[a] * C, *v1 = w2 + ix[a + 1] * C, *v2 = w2 + ix[a + 2] * C, *v3 = w2 + ix[a + 3] * C; V p0 = S1(s + ix[a]), p1_ = S1(s + ix[a + 1]), p2_ = S1(s + ix[a + 2]), p3_ = S1(s + ix[a + 3]);
        for (int c = 0; c < C; c += 4) ST(o + c, A(L(o + c), A(A(M(p0, L(v0 + c)), M(p1_, L(v1 + c))), A(M(p2_, L(v2 + c)), M(p3_, L(v3 + c)))))); }
      for (; a < k; a++) { const float *v0 = w2 + ix[a] * C; V p0 = S1(s + ix[a]); for (int c = 0; c < C; c += 4) ST(o + c, A(L(o + c), M(p0, L(v0 + c)))); } } }
}
void *memset(void *p, int v, unsigned long n) { unsigned char *q = p; while (n--) *q++ = v; return p; }
void *memcpy(void *d, const void *s, unsigned long n) { unsigned char *q = d; const unsigned char *r = s; while (n--) *q++ = *r++; return d; }
