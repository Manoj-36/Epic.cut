// Smooth slow-mo asks where every part of one picture lies in the next. The very shader is run here on a pattern that was
// moved by a known step, so that a graphics driver that gets it wrong shows itself.
import { FLOW_FINE } from '../../../src/engine/shaders.more.ts';

export default {
  async knownStep(t) {
    const r = await t.ev((src) => {
      const W = 128, H = 72, out = {};
      const see = (x, y) => 128 + 50 * Math.sin(x * 0.35 + 1) * Math.cos(y * 0.3) + 40 * Math.sin((x + y) * 0.21) * Math.cos(x * 0.6 - y * 0.5), step = [1.2, -0.7], d = new Uint8Array(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; d[i] = see(x, y); d[i + 1] = see(x - step[0], y - step[1]); d[i + 3] = 255; }
      for (const [name, fs] of Object.entries(src)) {
      const t0 = performance.now(), gl = new OffscreenCanvas(W, H).getContext('webgl2'); out.chip = gl.getParameter(gl.VERSION) + ' ' + (gl.getExtension('WEBGL_debug_renderer_info') ? gl.getParameter(0x9246) : '');
      const tex = (px) => { const q = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, q); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); for (const k of [10240, 10241]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [10242, 10243]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return q; };
      const a = tex(d), buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 q; out vec2 uv; void main(){ uv=q*.5+.5; gl_Position=vec4(q,0,1); }'], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }
        gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { out[name] = gl.getProgramInfoLog(p); continue; }
        gl.useProgram(p); const u = (k) => gl.getUniformLocation(p, k), at = gl.getAttribLocation(p, 'q'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, W, H);
        gl.uniform1i(u('u_see'), 0); gl.uniform1i(u('u_flow'), 2); gl.uniform2f(u('u_px'), 1 / W, 1 / H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a);
        let way = a; for (let i = 0; i < 8; i++) { const n = tex(null), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, n, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, way); gl.uniform1f(u('u_first'), i ? 0 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); way = n; }
        const o = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, o); let off = 0, n = 0;
        for (let y = 10; y < H - 10; y++) for (let x = 10; x < W - 10; x++) { const i = (y * W + x) * 4, fx = ((o[i] + o[i + 1] / 255) / 255 - 0.5) * W, fy = ((o[i + 2] + o[i + 3] / 255) / 255 - 0.5) * H; off += Math.hypot(fx - step[0], fy - step[1]); n++; }
        out[name] = +(off / n).toFixed(3); out[`${name}, ms`] = Math.round(performance.now() - t0); if (gl.isContextLost()) out[`${name}, lost`] = true; gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      return out;
    }, { now: FLOW_FINE, ...(globalThis.WAYS ?? {}) });
    t.measure('off by, points', r); t.check('finds the step to a tenth of a point', r.now < 0.12, r);
  },
};
