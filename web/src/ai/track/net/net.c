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
// a times b on top of c. Newer browsers do both in one step (build.sh makes a program with it and one without).
#ifdef __wasm_relaxed_simd__
#define FM(a, b, c) wasm_f32x4_relaxed_madd(a, b, c)
#else
#define FM(a, b, c) wasm_f32x4_add(wasm_f32x4_mul(a, b), c)
#endif

#define R1(X) X(0)
#define R2(X) R1(X) X(1)
#define R3(X) R2(X) X(2)
#define R4(X) R3(X) X(3)
#define R5(X) R4(X) X(4)
#define R6(X) R5(X) X(5)
#define DEF(r) V a##r = b0, c##r = b1; const float *x##r = x + r * xs;
#define STEP(r) { V s = S1(x##r + k); a##r = FM(s, w0, a##r); c##r = FM(s, w1, c##r); }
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

static inline V fma3(V a, V b, V c) { return FM(a, b, c); }
static inline V vexp(V x) { // for x from -87 to 87
  x = wasm_f32x4_pmax(wasm_f32x4_pmin(x, K1(87.f)), K1(-87.f));
  V n = wasm_f32x4_nearest(M(x, K1(1.44269504088896341f))), r = SB(SB(x, M(n, K1(0.693359375f))), M(n, K1(-2.12194440e-4f)));
  V p = fma3(r, K1(1.9875691500e-4f), K1(1.3981999507e-3f)); p = fma3(p, r, K1(8.3334519073e-3f)); p = fma3(p, r, K1(4.1665795894e-2f)); p = fma3(p, r, K1(1.6666665459e-1f)); p = fma3(p, r, K1(5.0000001201e-1f));
  p = A(A(M(M(r, r), p), r), K1(1.f));
  return wasm_i32x4_add(p, wasm_i32x4_shl(wasm_i32x4_trunc_sat_f32x4(n), 23));
}
// x times the share of a bell curve below x: what the curve takes off beyond |x| is a sum of powers, right to 0.00003.
static void gelu_(int n, float *x) {
  for (int i = 0; i < n; i += 4) {
    V v = L(x + i), u = wasm_f32x4_pmin(wasm_f32x4_abs(v), K1(4.3f)), q = K1(8.72459198e-07f);
    q = FM(q, u, K1(-3.60963277e-05f)); q = FM(q, u, K1(0.000570488986f)); q = FM(q, u, K1(-0.00468211048f)); q = FM(q, u, K1(0.0217357798f)); q = FM(q, u, K1(-0.0551188433f)); q = FM(q, u, K1(0.0572844101f)); q = FM(q, u, K1(0.0220952164f)); q = FM(q, u, K1(0.0198995269f)); q = FM(q, u, K1(-0.403499964f)); q = FM(q, u, K1(0.500406332f)); q = FM(q, u, K1(-5.97645407e-06f));
    ST(x + i, SB(wasm_f32x4_pmax(v, K1(0.f)), q));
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
#define T(q) s = FM(L(at[q] + c), L(w + q * C + c), s);
      T(0) T(1) T(2) T(3) T(4) T(5) T(6) T(7) T(8) ST(y + c, s);
    } else for (int c = 0; c < C; c += 8) { V s = L(b + c), z = L(b + c + 4); for (int q = 0; q < n; q++) { s = FM(L(at[q] + c), L(w + q * C + c), s); z = FM(L(at[q] + c + 4), L(w + q * C + c + 4), z); } ST(y + c, s); ST(y + c + 4, z); }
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
EX(twice) void twice(int W, int H, int C, float *x, const float *y) { for (int j = 0; j < H; j++) for (int i = 0; i < W; i++, x += C) { const float *p = y + ((j >> 1) * (W >> 1) + (i >> 1)) * C; for (int c = 0; c < C; c += 4) ST(x + c, A(L(x + c), L(p + c))); } }
// From pixel by pixel to channel by channel, or back with n and C the other way round.
EX(turn) void turn(int n, int C, const float *x, float *y) { for (int c = 0; c < C; c += 8) for (int i = 0; i < n; i++) for (int d = c; d < c + 8 && d < C; d++) y[d * n + i] = x[i * C + d]; }

EX(norm) void norm(int n, int C, const float *x, const float *g, const float *b, float *y, float tiny) {
  for (int i = 0; i < n; i++, x += C, y += C) {
    V s = K1(0), q = K1(0); for (int c = 0; c < C; c += 4) s = A(s, L(x + c)); float m = (wasm_f32x4_extract_lane(s, 0) + wasm_f32x4_extract_lane(s, 1) + wasm_f32x4_extract_lane(s, 2) + wasm_f32x4_extract_lane(s, 3)) / C;
    for (int c = 0; c < C; c += 4) { V d = SB(L(x + c), K1(m)); q = FM(d, d, q); } float v = (wasm_f32x4_extract_lane(q, 0) + wasm_f32x4_extract_lane(q, 1) + wasm_f32x4_extract_lane(q, 2) + wasm_f32x4_extract_lane(q, 3)) / C;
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
        for (int c = 0; c < C; c += 4) ST(o + c, FM(p3_, L(v3 + c), FM(p2_, L(v2 + c), FM(p1_, L(v1 + c), FM(p0, L(v0 + c), L(o + c)))))); }
      for (; a < k; a++) { const float *v0 = val + ix[a] * C; V p0 = K1(s[ix[a]] * one); for (int c = 0; c < C; c += 4) ST(o + c, FM(p0, L(v0 + c), L(o + c))); }
    } }
}
// x += (relu(z w1)) w2, with w2 row by row: most of the wide numbers are zero, and those are left out.
EX(wide) void wide(int n, int C, int H, const float *z, float *x, const float *w1, const float *w2, float *t) {
  const float *b = w2 + H * C; const int B = 24;
  for (int i = 0; i < n; i += B) { int m = n - i < B ? n - i : B; rows(0, m, C, H, z + i * C, C, w1, t, H);
    for (int r = 0; r < m; r++) { const float *s = t + r * H; float *o = x + (i + r) * C; int ix[2052], k = 0; for (int j = 0; j < H; j++) { ix[k] = j; k += s[j] > 0; } used += k; V acc;
      for (int c = 0; c < C; c += 4) ST(o + c, A(L(o + c), L(b + c)));
      int a = 0; for (; a + 4 <= k; a += 4) { const float *v0 = w2 + ix[a] * C, *v1 = w2 + ix[a + 1] * C, *v2 = w2 + ix[a + 2] * C, *v3 = w2 + ix[a + 3] * C; V p0 = S1(s + ix[a]), p1_ = S1(s + ix[a + 1]), p2_ = S1(s + ix[a + 2]), p3_ = S1(s + ix[a + 3]);
        for (int c = 0; c < C; c += 4) ST(o + c, FM(p3_, L(v3 + c), FM(p2_, L(v2 + c), FM(p1_, L(v1 + c), FM(p0, L(v0 + c), L(o + c)))))); }
      for (; a < k; a++) { const float *v0 = w2 + ix[a] * C; V p0 = S1(s + ix[a]); for (int c = 0; c < C; c += 4) ST(o + c, FM(p0, L(v0 + c), L(o + c))); } } }
}
void *memset(void *p, int v, unsigned long n) { unsigned char *q = p; while (n--) *q++ = v; return p; }
void *memcpy(void *d, const void *s, unsigned long n) { unsigned char *q = d; const unsigned char *r = s; while (n--) *q++ = *r++; return d; }

// For the small third network (graph.ts), step by step. Four sizes, how far apart in x each of them lies; y is without gaps.
EX(perm) void perm(int a, int b, int c, int d, int sa, int sb, int sc, int sd, const float *x, float *y) {
  for (int i = 0; i < a; i++) for (int j = 0; j < b; j++) for (int k = 0; k < c; k++) { const float *p = x + i * sa + j * sb + k * sc; for (int l = 0; l < d; l++, p += sd) *y++ = *p; }
}
// y (n by C) = a (n by K) times b (K by C). t: room for (C + 8) * (K + 1) + (C + 8) * 48.
EX(times) void times(int n, int K, int C, const float *a, const float *b, float *t, float *y) {
  const int C8 = (C + 7) & ~7; float *p = t, *z = t + C8 * (K + 1);
  for (int c = 0; c < C; c += 8) { ST(p, K1(0)); ST(p + 4, K1(0)); p += 8; if (c + 8 <= C) for (int k = 0; k < K; k++, p += 8) { ST(p, L(b + k * C + c)); ST(p + 4, L(b + k * C + c + 4)); } else for (int k = 0; k < K; k++, p += 8) for (int d = 0; d < 8; d++) p[d] = c + d < C ? b[k * C + c + d] : 0; }
  for (int i = 0; i < n; i += 48) { int m = n - i < 48 ? n - i : 48; if (C8 == C) rows(0, m, K, C, a + i * K, K, t, y + i * C, C); else { rows(0, m, K, C8, a + i * K, K, t, z, C8); for (int r = 0; r < m; r++) for (int c = 0; c < C; c++) y[(i + r) * C + c] = z[r * C8 + c]; } }
}
// Shares that add up to one in every row.
EX(shares) void shares(int n, int C, const float *x, float *y) {
  for (int i = 0; i < n; i++, x += C, y += C) { float top = x[0]; for (int c = 1; c < C; c++) if (x[c] > top) top = x[c]; float sum = 0; int c = 0; V z = K1(0);
    for (; c + 4 <= C; c += 4) { V e = vexp(SB(L(x + c), K1(top))); ST(y + c, e); z = A(z, e); }
    if (c < C) { float q[4] = {-1e30f, -1e30f, -1e30f, -1e30f}; for (int d = c; d < C; d++) q[d - c] = x[d] - top; V e = vexp(L(q)); ST(q, e); for (int d = c; d < C; d++) { y[d] = q[d - c]; sum += y[d]; } }
    sum += wasm_f32x4_extract_lane(z, 0) + wasm_f32x4_extract_lane(z, 1) + wasm_f32x4_extract_lane(z, 2) + wasm_f32x4_extract_lane(z, 3); sum = 1.f / sum; for (c = 0; c < C; c++) y[c] *= sum; }
}

// Two rows of numbers into one, number by number; a step of 0 takes the same number all along.
#define PAIR(E) for (; i + 4 <= n; i += 4) { V p = ia ? L(a + i) : u, q = ib ? L(b + i) : v; ST(y + i, E); }
#define PAIR1(E) for (; i < n; i++) { float p = a[ia ? i : 0], q = b[ib ? i : 0]; y[i] = E; }
#define ON(E) wasm_v128_and(E, K1(1.f))
EX(pair) void pair(int op, int n, const float *a, int ia, const float *b, int ib, float *y) {
  V u = S1(a), v = S1(b); int i = 0;
  if (op == 0) { PAIR(A(p, q)) PAIR1(p + q) } else if (op == 1) { PAIR(M(p, q)) PAIR1(p * q) } else if (op == 2) { PAIR(SB(p, q)) PAIR1(p - q) } else if (op == 3) { PAIR(wasm_f32x4_div(p, q)) PAIR1(p / q) }
  else if (op == 4) { PAIR(ON(wasm_f32x4_gt(p, q))) PAIR1(p > q) } else if (op == 5) { PAIR(ON(wasm_f32x4_lt(p, q))) PAIR1(p < q) } else if (op == 6) { PAIR(ON(wasm_f32x4_ge(p, q))) PAIR1(p >= q) } else { PAIR1(p != 0 && q != 0) }
}
EX(clip) void clip(int n, const float *x, float lo, float hi, float *y) { int i = 0; for (; i + 4 <= n; i += 4) ST(y + i, wasm_f32x4_pmin(wasm_f32x4_pmax(L(x + i), K1(lo)), K1(hi))); for (; i < n; i++) y[i] = x[i] < lo ? lo : x[i] > hi ? hi : x[i]; }
EX(total) float total(int n, const float *x) { V s = K1(0); int i = 0; for (; i + 4 <= n; i += 4) s = A(s, L(x + i)); float t = wasm_f32x4_extract_lane(s, 0) + wasm_f32x4_extract_lane(s, 1) + wasm_f32x4_extract_lane(s, 2) + wasm_f32x4_extract_lane(s, 3); for (; i < n; i++) t += x[i]; return t; }
// Squares of s by s pixels, each as one row, and back from rows of 2 by 2 to maps.
EX(cut) void cut(int C, int H, int W, int s, const float *x, float *y) { for (int j = 0; j < H; j += s) for (int i = 0; i < W; i += s) for (int c = 0; c < C; c++) for (int e = 0; e < s; e++) for (int g = 0; g < s; g++) *y++ = x[(c * H + j + e) * W + i + g]; }
EX(paste) void paste(int C, int h, int w, const float *x, float *y) { const int W = w * 2, K = C * 4; for (int c = 0; c < C; c++) for (int j = 0; j < h; j++) { float *o = y + (c * h * 2 + j * 2) * W; const float *p = x + j * w * K + c * 4; for (int i = 0; i < w; i++, p += K) { o[i * 2] = p[0]; o[i * 2 + 1] = p[1]; o[W + i * 2] = p[2]; o[W + i * 2 + 1] = p[3]; } } }
// A picture of W by W, C numbers a pixel, drawn twice as large with soft steps.
EX(soft) void soft(int W, int C, const float *x, float *y) {
  for (int j = 0; j < 2 * W; j++) { int a = (j + 1) / 2 - 1, b = a + 1; const V v = K1(j & 1 ? .25f : .75f), v1 = K1(j & 1 ? .75f : .25f); if (a < 0) a = 0; if (b >= W) b = W - 1; const float *p = x + a * W * C, *q = x + b * W * C;
    for (int i = 0; i < 2 * W; i++, y += C) { int s = (i + 1) / 2 - 1, t = s + 1; const V u = K1(i & 1 ? .25f : .75f), u1 = K1(i & 1 ? .75f : .25f); if (s < 0) s = 0; if (t >= W) t = W - 1;
      for (int c = 0; c < C; c += 4) ST(y + c, A(M(v1, A(M(u1, L(p + s * C + c)), M(u, L(p + t * C + c)))), M(v, A(M(u1, L(q + s * C + c)), M(u, L(q + t * C + c)))))); } }
}

// For the network that looks for a marked spot (dots.ts). The rim lies before and behind as its teachers had it: one cell more behind.
// k by k pixels of all channels at once, every `step`-th pixel, `pad` of the rim before the first.
EX(patch) void patch(int k, int step, int pad, int W, int C, int D, const float *x, const float *w, float *y, float *t) {
  const int B = 24, K = k * k * C, S = (W + step - 1) / step; int m = 0; float *q = t;
  for (int j = 0; j < S; j++) for (int i = 0; i < S; i++) {
    for (int v = 0; v < k; v++) for (int u = 0; u < k; u++, q += C) { int X = i * step + u - pad, Y = j * step + v - pad; if (X < 0 || Y < 0 || X >= W || Y >= W) for (int c = 0; c < C; c++) q[c] = 0; else { const float *p = x + (Y * W + X) * C; for (int c = 0; c < C; c++) q[c] = p[c]; } }
    if (++m == B) { rows(0, m, K, D, t, K, w, y, D); y += m * D; m = 0; q = t; }
  }
  if (m) rows(0, m, K, D, t, K, w, y, D);
}
// Three by three over all channels, by way of 36 sums a square of four by four pixels (Winograd's way): a quarter of the products.
// w: 36 times panels without offsets that count. t: room for 36 * B * (C + D) + 36 * D numbers.
#define SIX(a, b, c, d, e, f, A0, B0, C0, D0, E0, F0) { V p = FM(c, K1(-4.f), e), q = FM(b, K1(-4.f), d), r = SB(e, c), s = M(SB(d, b), K1(2.f)); \
  A0 = A(FM(a, K1(4.f), e), M(c, K1(-5.f))); B0 = A(p, q); C0 = SB(p, q); D0 = A(r, s); E0 = SB(r, s); F0 = A(FM(b, K1(4.f), f), M(d, K1(-5.f))); }
EX(square) void square(int W, int C, int D, const float *x, const float *w, float *y, float *t) {
  const int B = 12, G = W / 4, n = G * G, P = (C + 1) * D; float *in = t, *out = t + 36 * B * C, *o6 = out + 36 * B * D;
  for (int at = 0; at < n; at += B) { const int m = n - at < B ? n - at : B;
    for (int z = 0; z < m; z++) { const int I = (at + z) % G * 4 - 1, J = (at + z) / G * 4 - 1; const float *px[36];
      for (int v = 0, q = 0; v < 6; v++) for (int u = 0; u < 6; u++, q++) { int X = I + u, Y = J + v; px[q] = X < 0 || Y < 0 || X >= W || Y >= W ? 0 : x + (Y * W + X) * C; }
      for (int c = 0; c < C; c += 4) { V a[36];
        for (int v = 0; v < 6; v++) { V g[6]; for (int u = 0; u < 6; u++) { const float *p = px[v * 6 + u]; g[u] = p ? L(p + c) : K1(0); } V *h = a + v * 6; SIX(g[0], g[1], g[2], g[3], g[4], g[5], h[0], h[1], h[2], h[3], h[4], h[5]) }
        for (int u = 0; u < 6; u++) { V h[6]; V *g = a + u; SIX(g[0], g[6], g[12], g[18], g[24], g[30], h[0], h[1], h[2], h[3], h[4], h[5]) for (int v = 0; v < 6; v++) ST(in + ((v * 6 + u) * B + z) * C + c, h[v]); } } }
    for (int q = 0; q < 36; q++) rows(0, m, C, D, in + q * B * C, C, w + q * P, out + q * B * D, D);
    for (int z = 0; z < m; z++) { float *to = y + ((at + z) / G * 4 * W + (at + z) % G * 4) * D;
      for (int c = 0; c < D; c += 4) { V a[24];
#define FOUR(g0, g1, g2, g3, g4, g5, h0, h1, h2, h3) { V p = A(g1, g2), q = SB(g1, g2), r = A(g3, g4), s = SB(g3, g4); h0 = A(A(g0, p), r); h1 = FM(s, K1(2.f), q); h2 = FM(r, K1(4.f), p); h3 = A(FM(s, K1(8.f), q), g5); }
        for (int v = 0; v < 6; v++) { V g[6]; for (int u = 0; u < 6; u++) g[u] = L(out + ((v * 6 + u) * B + z) * D + c); V *h = a + v * 4; FOUR(g[0], g[1], g[2], g[3], g[4], g[5], h[0], h[1], h[2], h[3]) }
        for (int u = 0; u < 4; u++) { V h[4]; V *g = a + u; FOUR(g[0], g[4], g[8], g[12], g[16], g[20], h[0], h[1], h[2], h[3]) for (int v = 0; v < 4; v++) ST(to + (v * W + u) * D + c, h[v]); } } } }
}
// Every channel brought to the same mean and spread over the picture, times g plus b, and nothing below zero.
EX(even) void even(int n, int C, const float *x, const float *g, const float *b, float *y, float *t) {
  float *m = t, *s = t + C; for (int c = 0; c < 2 * C; c++) t[c] = 0;
  for (int i = 0; i < n; i++) for (int c = 0; c < C; c += 4) ST(m + c, A(L(m + c), L(x + i * C + c)));
  for (int c = 0; c < C; c++) m[c] /= n;
  for (int i = 0; i < n; i++) for (int c = 0; c < C; c += 4) { V d = SB(L(x + i * C + c), L(m + c)); ST(s + c, FM(d, d, L(s + c))); }
  for (int c = 0; c < C; c++) { float k = g[c] / __builtin_sqrtf(s[c] / n + 1e-5f); s[c] = k; m[c] = b[c] - m[c] * k; }
  for (int i = 0; i < n; i++) for (int c = 0; c < C; c += 4) ST(y + i * C + c, wasm_f32x4_pmax(FM(L(x + i * C + c), L(s + c), L(m + c)), K1(0)));
}
EX(plus) void plus(int n, float *x, const float *y) { for (int i = 0; i < n; i += 4) ST(x + i, A(L(x + i), L(y + i))); }
// Rows of length one, times z, as whole numbers from -127 to 127.
EX(whole) void whole(int n, int C, const float *x, float z, signed char *y) {
  for (int i = 0; i < n; i++, x += C, y += C) { V s = K1(1e-12f); for (int c = 0; c < C; c += 4) { V v = L(x + c); s = FM(v, v, s); }
    float e = wasm_f32x4_extract_lane(s, 0) + wasm_f32x4_extract_lane(s, 1) + wasm_f32x4_extract_lane(s, 2) + wasm_f32x4_extract_lane(s, 3); V k = K1(z / __builtin_sqrtf(e)), hi = K1(127.f), lo = K1(-127.f);
#define Q(o) wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(wasm_f32x4_pmax(wasm_f32x4_pmin(M(L(x + c + o), k), hi), lo)))
    for (int c = 0; c < C; c += 16) ST(y + c, wasm_i8x16_narrow_i16x8(wasm_i16x8_narrow_i32x4(Q(0), Q(4)), wasm_i16x8_narrow_i32x4(Q(8), Q(12)))); }
}
// How alike each of 49 rows is to each of 49 others (as panels): once by the first, once by the second. t: room for 49 * 56.
EX(alike) void alike(int C, const float *x, const float *others, float *a, float *b, float *t) {
  rows(0, 49, C, 56, x, C, others, t, 56); for (int i = 0; i < 49; i++) for (int j = 0; j < 49; j++) a[i * 49 + j] = b[j * 49 + i] = t[i * 56 + j];
}
// Groups of 16 channels brought to the same mean and spread over the few cells of one thing, times g plus b, nothing below zero.
EX(bunch) void bunch(int n, int cells, int C, float *x, const float *g, const float *b) {
  for (int i = 0; i < n; i++, x += cells * C) for (int c = 0; c < C; c += 16) { float s = 0, q = 0; const int N = cells * 16;
    for (int k = 0; k < cells; k++) for (int d = c; d < c + 16; d++) s += x[k * C + d]; s /= N;
    for (int k = 0; k < cells; k++) for (int d = c; d < c + 16; d++) { float e = x[k * C + d] - s; q += e * e; } q = 1.f / __builtin_sqrtf(q / N + 1e-5f);
    for (int k = 0; k < cells; k++) for (int d = c; d < c + 16; d++) { float e = (x[k * C + d] - s) * q * g[d] + b[d]; x[k * C + d] = e > 0 ? e : 0; } }
}
// What each of n looks takes from the others, in four heads of 64: likeness plus `apart` (4 by n by n), as shares. t: room for n numbers.
EX(heed) void heed(int n, const float *q, const float *k, const float *v, const float *apart, float *y, float *t) {
  for (int h = 0; h < 4; h++) for (int i = 0; i < n; i++) { const float *a = q + i * 256 + h * 64, *f = apart + (h * n + i) * n; float top = -1e30f, sum = 0; V o[16]; for (int c = 0; c < 16; c++) o[c] = K1(0);
    for (int j = 0; j < n; j++) { V s = K1(0); const float *b = k + j * 256 + h * 64; for (int c = 0; c < 64; c += 4) s = FM(L(a + c), L(b + c), s); t[j] = (wasm_f32x4_extract_lane(s, 0) + wasm_f32x4_extract_lane(s, 1) + wasm_f32x4_extract_lane(s, 2) + wasm_f32x4_extract_lane(s, 3)) * .125f + f[j]; if (t[j] > top) top = t[j]; }
    for (int j = 0; j < n; j++) { float d = t[j] - top; if (d < -20.f) { t[j] = 0; continue; } t[j] = wasm_f32x4_extract_lane(vexp(K1(d)), 0); sum += t[j]; }
    for (int j = 0; j < n; j++) if (t[j] > 0) { V s = K1(t[j] / sum); const float *b = v + j * 256 + h * 64; for (int c = 0; c < 16; c++) o[c] = FM(s, L(b + c * 4), o[c]); }
    for (int c = 0; c < 16; c++) ST(y + i * 256 + h * 64 + c * 4, o[c]); }
}
