// Checks that the device profile really took hold, and records how slow this machine is under it.
const burn = () => { const t = performance.now(); let x = 0; for (let i = 0; i < 2e7; i++) x += Math.sqrt(i); return Math.round(performance.now() - t) + (x < 0 ? 1 : 0); };
export default {
  async profile(t) {
    const w = t.worker();
    t.measure('pageBurnMs', await t.ev(burn)); t.measure('workerBurnMs', await w.evaluate(burn));
    const see = () => ({ hc: navigator.hardwareConcurrency, ad: typeof AudioDecoder, ae: typeof AudioEncoder, vd: typeof VideoDecoder, disk: typeof showSaveFilePicker, cw: typeof FileSystemFileHandle !== 'undefined' && 'createWritable' in FileSystemFileHandle.prototype });
    const a = await t.ev(see), b = await w.evaluate(see);
    for (const [where, s] of [['page', a], ['worker', b]]) {
      t.check(`${where}: cores reported`, s.hc === t.d.hc, s);
      t.check(`${where}: sound decoder ${t.d.hide.includes('AudioDecoder') ? 'hidden' : 'there'}`, (s.ad === 'undefined') === t.d.hide.includes('AudioDecoder'), s);
    }
    t.measure('touch', await t.ev(() => ({ touch: navigator.maxTouchPoints, w: innerWidth, h: innerHeight })));
  },
};
