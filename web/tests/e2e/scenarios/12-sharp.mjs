// The preview is as sharp as its place on the screen: a wire in a 4K picture stays a line, paused and playing, and the
// canvas has exactly the points it covers. (On 23 December it broke into dashes on a PC.)
import { load, project, put } from '../build.mjs';

const wires = (t) => t.ev(async () => {
  const c = new OffscreenCanvas(3840, 2160), x = c.getContext('2d'); x.fillStyle = '#a9c0cc'; x.fillRect(0, 0, 3840, 2160); x.strokeStyle = '#282828'; x.lineWidth = 5;
  for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(0, 600 + k * 260); x.lineTo(3840, 700 + k * 300); x.stroke(); }
  const b = await c.convertToBlob({ type: 'image/png' }); return (await epic.importFiles([new File([b], 'wires.png', { type: 'image/png' })]))[0];
});
/** How dark each wire is in every column: the same all along for a line, on and off for dashes. */
const even = (t) => t.ev(async () => {
  const cv = epic.player.canvas, c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0); const { width: w, height: h } = c, d = x.getImageData(0, 0, w, h).data; let worst = 0;
  for (let k = 0; k < 4; k++) { const l = []; for (let i = 8; i < w - 8; i++) { const y = ((600 + k * 260 + (100 + k * 40) * (i / w)) / 2160) * h; let s = 0; for (let j = Math.floor(y - 4); j <= y + 4; j++) s += 185 - d[(j * w + i) * 4 + 1]; l.push(s); } const m = l.reduce((a, b) => a + b, 0) / l.length; worst = Math.max(worst, Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / l.length) / Math.max(1, m)); }
  const r = cv.getBoundingClientRect(); return { worst: +worst.toFixed(3), points: [w, h], place: [r.width * devicePixelRatio, r.height * devicePixelRatio].map((v) => Math.round(v)) };
});

export default {
  async wires(t) {
    const a = await wires(t), p = project([a], 1920, 1080), wait = (ms) => new Promise((r) => setTimeout(r, ms)); put(p, a, { dur: 4 }); await load(t, p); await wait(900);
    const still = await even(t); await t.ev(() => epic.player.play(0)); await wait(900); const moving = await even(t); await t.ev(() => epic.player.pause());
    t.measure('unevenness', { paused: still.worst, playing: moving.worst });
    t.check('wires stay lines when paused', still.worst < 0.12, still); t.check('and while playing', moving.worst < 0.3, moving);
    t.check('the canvas has the points it covers, unless the device is slow', still.points[0] < 860 || still.points.every((v, i) => Math.abs(v - still.place[i]) <= 1), still);
  },
};
