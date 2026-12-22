//! The two heaviest number loops of the study of a finished video: following a camera move (`align` in
//! src/engine/shots.ts) and looking for straight seams (`bigOf` in src/engine/frames.ts). Same maths as the TypeScript
//! there, which stays and is used where WebAssembly with SIMD is missing. Built by build.sh into src/engine/study.wasm.
#![no_std]
#![allow(clippy::missing_safety_doc, clippy::needless_range_loop)]
#[panic_handler] fn stop(_: &core::panic::PanicInfo) -> ! { core::arch::wasm32::unreachable() }

const S: usize = 48;
const N: usize = S * S;
static mut A: [f32; N] = [0.0; N];
static mut B: [f32; N] = [0.0; N];
static mut OUT: [f64; 6] = [0.0; 6];
#[no_mangle] pub extern "C" fn a() -> *mut f32 { &raw mut A as *mut f32 }
#[no_mangle] pub extern "C" fn b() -> *mut f32 { &raw mut B as *mut f32 }
#[no_mangle] pub extern "C" fn out() -> *mut f64 { &raw mut OUT as *mut f64 }

#[inline(always)]
fn at(g: &[f32; N], x: f32, y: f32) -> f32 {
    const M: f32 = S as f32 - 1.001;
    let (x, y) = (x.clamp(0.0, M), y.clamp(0.0, M));
    let (i, j) = (x as usize, y as usize);
    let (u, v) = (x - i as f32, y - j as f32);
    let k = (j * S + i).min(N - S - 2);
    (g[k] * (1.0 - u) + g[k + 1] * u) * (1.0 - v) + (g[k + S] * (1.0 - u) + g[k + S + 1] * u) * v
}
fn cost(a: &[f32; N], b: &[f32; N], p: &[f32; 5], asp: f32) -> f32 {
    let c = (S as f32 - 1.0) / 2.0; let (mut s, mut n) = (0.0f32, 0u32); let e = S as f32 - 1.0;
    for y in (2..S - 2).step_by(2) { for x in (2..S - 2).step_by(2) {
        let (u, v) = (x as f32 - c, y as f32 - c);
        let (xx, yy) = (x as f32 + p[0] + p[2] * u - p[3] * v / asp, y as f32 + p[1] + p[2] * v + p[3] * u * asp);
        if xx < 0.0 || yy < 0.0 || xx > e || yy > e { continue; }
        s += (b[y * S + x] - at(a, xx, yy) - p[4]).abs().min(60.0); n += 1;
    } }
    if n > 90 { s / n as f32 } else { 99.0 }
}
fn solve(m: &mut [f64; 25], v: &mut [f64; 5]) -> bool {
    for i in 0..5 {
        let mut k = i; for j in i + 1..5 { if m[j * 5 + i].abs() > m[k * 5 + i].abs() { k = j; } }
        if m[k * 5 + i].abs() < 1e-9 { return false; }
        if k != i { for x in 0..5 { m.swap(i * 5 + x, k * 5 + x); } v.swap(i, k); }
        for j in 0..5 { if j != i { let q = m[j * 5 + i] / m[i * 5 + i]; for x in i..5 { m[j * 5 + x] -= q * m[i * 5 + x]; } v[j] -= q * v[i]; } }
    }
    for i in 0..5 { v[i] /= m[i * 5 + i]; }
    true
}
#[no_mangle] pub unsafe extern "C" fn align(light: f32, asp: f32, wide: u32) {
    let (a, b) = (&*&raw const A, &*&raw const B); let c = (S as f32 - 1.0) / 2.0;
    let mut p = [0.0f32, 0.0, 0.0, 0.0, light]; let base = cost(a, b, &p, asp);
    if wide != 0 {
        let mut best = base * 0.92; let mut q = [0.0f32; 3];
        for z in [0.0f32, -0.12, 0.14] { for dy in (-15..=15).step_by(3) { for dx in (-15..=15).step_by(3) { let v = cost(a, b, &[dx as f32, dy as f32, z, 0.0, light], asp) + ((dx as i32).abs() + (dy as i32).abs()) as f32 * 0.03; if v < best { best = v; q = [dx as f32, dy as f32, z]; } } } }
        p[0] = q[0]; p[1] = q[1]; p[2] = q[2];
    }
    for _ in 0..8 {
        let mut m = [0.0f64; 25]; let mut v = [0.0f64; 5];
        for y in 1..S - 1 { let mut x = 1 + (y & 1); while x < S - 1 {
            let (u, w) = (x as f32 - c, y as f32 - c);
            let (xx, yy) = (x as f32 + p[0] + p[2] * u - p[3] * w / asp, y as f32 + p[1] + p[2] * w + p[3] * u * asp);
            if xx >= 1.0 && yy >= 1.0 && xx <= S as f32 - 2.0 && yy <= S as f32 - 2.0 {
                let e = b[y * S + x] - at(a, xx, yy) - p[4]; let k = 1.0 / e.abs().max(6.0);
                let gx = (at(a, xx + 1.0, yy) - at(a, xx - 1.0, yy)) / 2.0; let gy = (at(a, xx, yy + 1.0) - at(a, xx, yy - 1.0)) / 2.0;
                let j = [gx, gy, gx * u + gy * w, -gx * w / asp + gy * u * asp, 1.0];
                for i in 0..5 { v[i] += (k * j[i] * e) as f64; for q in 0..=i { m[i * 5 + q] += (k * j[i] * j[q]) as f64; } }
            }
            x += 2;
        } }
        m[0] += 1.0; m[6] += 1.0; m[12] += 400.0; m[18] += 400.0; m[24] += 0.1;
        for i in 0..5 { for j in i + 1..5 { m[i * 5 + j] = m[j * 5 + i]; } }
        if !solve(&mut m, &mut v) { break; }
        for i in 0..5 { p[i] += v[i] as f32; }
        if p[0].abs() > 24.0 || p[1].abs() > 24.0 || p[2].abs() > 0.6 || p[3].abs() > 1.0 { p[0] = 0.0; p[1] = 0.0; p[2] = 0.0; p[3] = 0.0; break; }
        if v[0].abs() + v[1].abs() + 24.0 * (v[2].abs() + v[3].abs()) < 0.03 { break; }
    }
    let err = cost(a, b, &p, asp); let o = &mut *&raw mut OUT;
    if err > base { *o = [0.0, 0.0, 1.0, 0.0, base as f64, base as f64]; } else { *o = [-p[0] as f64 / S as f64, -p[1] as f64 / S as f64, 1.0 / (1.0 + p[2] as f64), -p[3] as f64, err as f64, base as f64]; }
}

// ---------- seams ----------
const BLOCKS: usize = 24;
static mut AT: usize = 0; // where the room for pictures begins
static mut HAVE: usize = 0;
const fn up(n: usize) -> usize { (n + 15) & !15 }
/// Makes room for an RGBA picture, its greys and the counts, in one piece at the end of the memory.
#[no_mangle] pub unsafe extern "C" fn room(w: usize, h: usize) -> *mut u8 {
    let need = up(w * h * 4) + up(w * h) + up((w + h) * BLOCKS) + up(w * 2);
    if HAVE < need { let pages = need.div_ceil(65536); let p = core::arch::wasm32::memory_grow(0, pages); if p == usize::MAX { return core::ptr::null_mut(); } AT = p * 65536; HAVE = pages * 65536; }
    AT as *mut u8
}
#[no_mangle] pub unsafe extern "C" fn grey(w: usize, h: usize) -> *mut u8 { (AT + up(w * h * 4)) as *mut u8 }
/// Rows first, then columns, 24 numbers for each line.
#[no_mangle] pub unsafe extern "C" fn lines(w: usize, h: usize) -> *const u8 {
    use core::slice::{from_raw_parts as ro, from_raw_parts_mut as rw};
    let (d, gp) = (ro(AT as *const u8, w * h * 4), grey(w, h)); let g = rw(gp, w * h); let o = rw((gp as usize + up(w * h)) as *mut u8, (w + h) * BLOCKS); let m = rw((o.as_ptr() as usize + up(o.len())) as *mut u16, w);
    for (p, q) in g.iter_mut().zip(d.chunks_exact(4)) { *p = ((q[0] as u32 * 54 + q[1] as u32 * 183 + q[2] as u32 * 19 + 128) >> 8) as u8; }
    o.fill(0);
    let hit = |a: u8, b: u8, c: u8, e: u8| -> u16 { let s = (a as i16 - b as i16).abs(); let r = (c as i16 - a as i16).abs() + (b as i16 - e as i16).abs(); (s > 10 && s > 2 * r) as u16 };
    for y in 3..h - 3 {
        let mut n = [0u16; BLOCKS]; let r = |k: usize| &g[k * w..(k + 1) * w]; let (p, q, c, e) = (r(y + 1), r(y - 2), r(y + 2), r(y - 3));
        for b in 0..BLOCKS { let (x0, x1) = ((b * w).div_ceil(BLOCKS), ((b + 1) * w).div_ceil(BLOCKS)); let mut s = 0; let mut x = x0 + (x0 & 1); while x < x1 { s += hit(p[x], q[x], c[x], e[x]); x += 2; } n[b] = s; }
        for b in 0..BLOCKS { o[y * BLOCKS + b] = ((n[b] as usize * 510 * BLOCKS) / w).min(255) as u8; }
    }
    for b in 0..BLOCKS {
        m.fill(0); let (y0, y1) = (b * h / BLOCKS, (b + 1) * h / BLOCKS); let mut c = 0; let mut y = y0;
        while y < y1 { let r = &g[y * w..(y + 1) * w]; for (x, v) in m[3..w - 3].iter_mut().enumerate() { let x = x + 3; *v += hit(r[x + 1], r[x - 2], r[x + 2], r[x - 3]); } c += 1; y += 2; }
        for x in 0..w { o[(h + x) * BLOCKS + b] = (m[x] as usize * 255 / c).min(255) as u8; }
    }
    o.as_ptr()
}
