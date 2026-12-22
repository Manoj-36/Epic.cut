//! A Rust copy of representative engine parts, to measure against the TypeScript ones.
//! See docs/rust-decision.md. Not used by the app.
use wasm_bindgen::prelude::*;
use web_sys::{WebGl2RenderingContext as GL, WebGlProgram, WebGlUniformLocation};

const RATE: f64 = 48000.0;
const HOP: i64 = 1024;
const WIN: usize = 2048;

/// Same cubic interpolation as AudioReader.sample.
#[inline]
fn sample(pcm: [&[f32]; 2], sr: f64, from: f64, step: f64, out: [&mut [f32]; 2]) {
    let n = out[0].len();
    let len = pcm[0].len() as i64;
    let [ol, or] = out;
    for i in 0..n {
        let x = (from + i as f64 * step) * sr;
        if x < 0.0 { ol[i] = 0.0; or[i] = 0.0; continue; }
        let j = x.floor() as i64;
        let f = (x - j as f64) as f32;
        for ch in 0..2 {
            let g = |k: i64| -> f32 { if k >= 0 && k < len { pcm[ch][k as usize] } else { 0.0 } };
            let b = g(j);
            let (a, q, d) = (if j > 0 { g(j - 1) } else { b }, g(j + 1), g(j + 2));
            let v = b + 0.5 * f * (q - a + f * (2.0 * a - 5.0 * b + 4.0 * q - d + f * (3.0 * (b - q) + d - a)));
            if ch == 0 { ol[i] = v } else { or[i] = v }
        }
    }
}

/// Mixes `clips` layers of the same sound at `speed` with pitch kept (the engine's grain method) or plainly at 1x.
#[wasm_bindgen]
pub fn mix(l: &[f32], r: &[f32], sr: f64, clips: usize, speed: f64, seconds: f64) -> f32 {
    let hann: Vec<f32> = (0..WIN).map(|i| (0.5 - 0.5 * (2.0 * std::f64::consts::PI * i as f64 / WIN as f64).cos()) as f32).collect();
    let block = 9600usize;
    let mut sum = 0.0f32;
    let mut state: Vec<std::collections::HashMap<i64, (Vec<f32>, Vec<f32>, f64)>> = (0..clips).map(|_| Default::default()).collect();
    let total = (seconds * RATE) as usize;
    let mut at = 0usize;
    while at < total {
        let mut bl = vec![0f32; block]; let mut br = vec![0f32; block];
        for c in 0..clips {
            let off = c as f64 * 0.37;
            let mut tl = vec![0f32; block]; let mut tr = vec![0f32; block];
            if speed == 1.0 { sample([l, r], sr, off + at as f64 / RATE, 1.0 / RATE, [&mut tl, &mut tr]); }
            else {
                let st = &mut state[c];
                let k0 = at as i64 / HOP - 1; let k1 = (at + block - 1) as i64 / HOP;
                st.retain(|k, _| *k >= k0 - 2);
                for k in k0..=k1 {
                    if !st.contains_key(&k) {
                        let step = 1.0 / RATE;
                        let mut pos = off + (k * HOP).max(0) as f64 / RATE * speed;
                        if let Some(p) = st.get(&(k - 1)) {
                            const M: usize = 480; const S: usize = 560;
                            let natural = p.2 + HOP as f64 * step;
                            let (mut x, mut y) = ([0f32; M], [0f32; M]); let (mut a, mut b) = ([0f32; S * 2 + M], [0f32; S * 2 + M]);
                            sample([l, r], sr, natural, step, [&mut x, &mut y]);
                            sample([l, r], sr, pos - S as f64 * step, step, [&mut a, &mut b]);
                            let (mut best, mut bi) = (f32::NEG_INFINITY, S);
                            let mut o = 0; while o <= S * 2 { let (mut d, mut e) = (0f32, 1e-6f32); let mut i = 0; while i < M { let v = a[o + i] + b[o + i]; d += (x[i] + y[i]) * v; e += v * v; i += 4; } let q = d / e.sqrt(); if q > best { best = q; bi = o; } o += 8; }
                            let mut fine = bi;
                            for o in bi.saturating_sub(7)..=(bi + 7).min(S * 2) { let (mut d, mut e) = (0f32, 1e-6f32); let mut i = 0; while i < M { let v = a[o + i] + b[o + i]; d += (x[i] + y[i]) * v; e += v * v; i += 2; } let q = d / e.sqrt(); if q > best { best = q; fine = o; } }
                            pos += (fine as f64 - S as f64) * step;
                        }
                        let mut gl = vec![0f32; WIN]; let mut gr = vec![0f32; WIN];
                        sample([l, r], sr, pos, step, [&mut gl, &mut gr]);
                        st.insert(k, (gl, gr, pos));
                    }
                    let g = &st[&k];
                    let o = k * HOP - at as i64;
                    for i in 0..WIN { let q = o + i as i64; if q >= 0 && (q as usize) < block { tl[q as usize] += g.0[i] * hann[i]; tr[q as usize] += g.1[i] * hann[i]; } }
                }
            }
            for i in 0..block { bl[i] += tl[i] * 0.5; br[i] += tr[i] * 0.5; }
        }
        for v in bl.iter_mut().chain(br.iter_mut()) { let q = v.abs(); if q > 0.85 { *v = v.signum() * (0.85 + 0.15 * ((q - 0.85) / 0.15).tanh()); } }
        sum += bl[100] + br[200];
        at += block;
    }
    sum
}

/// The motion search from the video study: best shift and zoom between two 48 x 48 pictures.
#[wasm_bindgen]
pub fn motion(a: &[u8], b: &[u8], times: usize) -> f32 {
    let mut keep = 0.0;
    for _ in 0..times {
        let (mut best, mut arg) = (f32::MAX, 0.0);
        for z in [0.88f32, 0.94, 1.0, 1.06, 1.12] { for dy in (-10..=10).step_by(2) { for dx in (-10..=10).step_by(2) {
            let (mut s, mut n) = (0i32, 0i32);
            for y in (3..45).step_by(2) { for x in (3..45).step_by(2) {
                let xx = ((x as f32 - 23.5) / z + 23.5 - dx as f32).round() as i32; let yy = ((y as f32 - 23.5) / z + 23.5 - dy as f32).round() as i32;
                if xx < 0 || yy < 0 || xx >= 48 || yy >= 48 { continue; }
                s += (b[y * 48 + x] as i32 - a[yy as usize * 48 + xx as usize] as i32).abs(); n += 1;
            } }
            let c = if n > 120 { s as f32 / n as f32 } else { 1e9 };
            if c < best { best = c; arg = z + dx as f32 + dy as f32; }
        } } }
        keep += arg;
    }
    keep
}

/// Crossing the border with a project: parse it, touch it, write it back.
#[wasm_bindgen]
pub fn project_round_trip(json: &str) -> String { let mut v: serde_json::Value = serde_json::from_str(json).unwrap(); v["modified"] = 1.into(); serde_json::to_string(&v).unwrap() }

/// Issues the draw calls of a frame: uniforms, texture binds, draws. Returns nothing; the caller times it.
#[wasm_bindgen]
pub struct Draws { gl: GL, u: Vec<Option<WebGlUniformLocation>>, p: WebGlProgram }
#[wasm_bindgen]
impl Draws {
    #[wasm_bindgen(constructor)]
    pub fn new(gl: GL, p: WebGlProgram) -> Draws { let u = ["u_m", "u_a", "u_b", "u_c", "u_crop", "u_op", "u_tex"].iter().map(|n| gl.get_uniform_location(&p, n)).collect(); Draws { gl, u, p } }
    pub fn frame(&self, layers: usize, t: f32) {
        let gl = &self.gl;
        gl.use_program(Some(&self.p));
        for i in 0..layers {
            let k = t + i as f32;
            gl.uniform1i(self.u[6].as_ref(), 0);
            gl.uniform4f(self.u[1].as_ref(), k, 0.1, 0.2, 0.3); gl.uniform4f(self.u[2].as_ref(), k, 0.1, 0.2, 0.3); gl.uniform4f(self.u[3].as_ref(), k, 0.1, 0.2, 0.3);
            gl.uniform4f(self.u[4].as_ref(), 0.0, 0.0, 1.0, 1.0); gl.uniform1f(self.u[5].as_ref(), 0.5);
            let (c, s) = (k.cos() * 0.01, k.sin() * 0.01);
            gl.uniform_matrix3fv_with_f32_array(self.u[0].as_ref(), false, &[c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0]);
            gl.draw_arrays(GL::TRIANGLE_STRIP, 0, 4);
        }
    }
}
