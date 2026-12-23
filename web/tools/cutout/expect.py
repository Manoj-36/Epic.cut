"""expect.py FOLDER OUT.json : what the unshrunk or shrunk models answer to a small made-up clip, so that the browser's loop can be checked (check.mjs)."""
import sys, os, json, numpy as np, onnxruntime as ort


def picture(i, S):
    """a shaded disc with a bar, moving to the right over stripes"""
    y, x = np.mgrid[0:S, 0:S].astype(np.float64); k = S / 512
    bg = np.stack([(x / k * 0.3 + y / k * 0.2) % 256, (y / k * 0.5) % 256, ((x + y) / k * 0.25 + 60) % 256], -1)
    cx, cy = (200 + 12 * i) * k, (240 + 4 * i) * k
    on = ((x - cx) ** 2 + (y - cy) ** 2 < (80 * k) ** 2) | ((abs(x - cx) < 12 * k) & (y > cy) & (y < cy + 170 * k))
    bg[on] = np.array([200, 60, 40]) + ((y[on] - cy) / k * 0.3)[:, None]
    return np.floor(np.clip(bg, 0, 255)).astype(np.uint8)


if __name__ == '__main__':
    d, out = sys.argv[1:3]; sys.path.insert(0, '/root/work/cutmodel')
    import torch; from otrack import OrtTracker
    t = OrtTracker(d); S = t.S; k = S / 512; R = []
    cells = [(a, b) for a in range(8, S // 4, S // 24) for b in range(8, S // 4, S // 24)]
    def note(r): m = r['mask'][0, 0].numpy(); R.append(dict(cells=int((m > 0).sum()), iou=round(r['iou'], 3), score=round(r['score'], 2), some=[round(float(m[a, b]), 2) for a, b in cells]))
    see = lambda i: t.see(picture(i, S))
    f = see(0); r = t.click(f, [[120 * k, 160 * k], [280 * k, 410 * k]], [2, 3], remember=False); note(r)
    r = t.click(f, [[120 * k, 160 * k], [280 * k, 410 * k], [200 * k, 380 * k], [250 * k, 380 * k]], [2, 3, 1, 0], prior=r['mask']); note(r)
    for i in range(1, 5): note(t.next(see(i)))
    json.dump(dict(size=S, steps=R), open(out, 'w')); print([(q['cells'], q['iou'], q['score']) for q in R])
