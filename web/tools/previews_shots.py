"""Turns still pictures into the short moving shots that tools/previews.mjs draws the picker loops on.
python3 -I tools/previews_shots.py SHOTS.json OUT_FOLDER   (needs numpy, OpenCV and ffmpeg; nothing of it is in the app)
SHOTS.json: {"face": {"pic": "face.png", "cx": 0.5}, "figure": {"person": "fig.png", "behind": "street.png", "h": 0.86}}
`pic`: one picture. The person in front moves a little against what is behind (a smooth bend, so nothing has to be invented), and the camera breathes.
`person` + `behind`: somebody on a plain wall, cut out and put before another picture. Their outline is written too (NAME.raw, 144 by 180 cells a picture) and packed by tools/previews_pack.mjs.
Every movement comes back to its start after 22/12 seconds, so a loop has no seam."""
import json, os, subprocess, sys
import cv2, numpy as np
W, H, FPS, LOOP, SECS = 576, 720, 30, 22 / 12, 3.7
spec, out = json.load(open(sys.argv[1])), sys.argv[2]; base = os.path.dirname(os.path.abspath(sys.argv[1])); os.makedirs(out, exist_ok=True)

def load(name):
    im = cv2.imread(os.path.join(base, name)); h = im.shape[0]; return im[: int(h * 0.955)]
def front(im, wall):
    """Who stands in front: 0 to 1."""
    h, w = im.shape[:2]; m = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    if wall:  # a plain wall: far from the colour of the wall beside it is somebody
        lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32); edge = np.concatenate([lab[:, : w // 16], lab[:, -w // 16 :]], 1).mean(1, keepdims=True); d = np.linalg.norm(lab - cv2.GaussianBlur(edge, (1, 61), 0)[:, None][:, 0], axis=2)
        m[d > 26] = cv2.GC_PR_FGD; m[d > 60] = cv2.GC_FGD; m[:, : w // 40] = m[:, -w // 40 :] = cv2.GC_BGD; m[: h // 60] = cv2.GC_BGD
    else:
        cv2.ellipse(m, (w // 2, int(h * 0.36)), (int(w * 0.24), int(h * 0.26)), 0, 0, 360, cv2.GC_PR_FGD, -1); cv2.rectangle(m, (int(w * 0.2), int(h * 0.6)), (int(w * 0.8), h), cv2.GC_PR_FGD, -1); m[: h // 20] = cv2.GC_BGD
    cv2.grabCut(im, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK); f = np.isin(m, (1, 3)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(f)
    if n > 1: f = (lab == 1 + st[1:, 4].argmax()).astype(np.uint8)
    f = cv2.morphologyEx(f, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); return f.astype(np.float32)
def film(name):
    return subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '12', '-threads', '2', '-pix_fmt', 'yuv420p', '-g', '15', f'{out}/{name}.mp4'], stdin=subprocess.PIPE)
def place(w, h, zoom, x, y, turn=0.0, foot=(0.5, 0.5)):
    """Where a picture lands: filling the shot, `zoom` closer, moved by shares of the width."""
    k = max(W / w, H / h) * zoom; a = cv2.getRotationMatrix2D((w * foot[0], h * foot[1]), turn, k); a[0, 2] += W * foot[0] - w * foot[0] + x * W; a[1, 2] += H * foot[1] - h * foot[1] + y * W; return a

for name, s in spec.items():
    v, n = film(name), int(SECS * FPS)
    if 'pic' in s:
        im = load(s['pic']); h, w = im.shape[:2]; m = cv2.GaussianBlur(front(im, False), (0, 0), w * 0.05); gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); go = s.get('go', 1.0)
        for i in range(n):
            a = 2 * np.pi * i / FPS / LOOP; dx, dy = np.sin(a) * w * 0.022 * go, np.cos(a) * h * 0.006 * go
            bent = cv2.remap(im, np.float32(gx - m * dx + (1 - m) * dx * 0.6), np.float32(gy - m * dy), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101)
            v.stdin.write(cv2.warpAffine(bent, place(w, h, s.get('zoom', 1.1) + 0.035 * go * np.sin(a - 0.6), s.get('x', 0), s.get('y', 0)), (W, H), flags=cv2.INTER_AREA if w > W else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101).tobytes())
    else:
        im, back = load(s['person']), load(s['behind']); m = front(im, True); ys, xs = np.nonzero(m); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        soft = cv2.GaussianBlur(cv2.erode(m, np.ones((3, 3), np.uint8)), (0, 0), 0.9); im, soft = im[y0:y1, x0:x1], soft[y0:y1, x0:x1]; h, w = im.shape[:2]; k = s.get('h', 0.86) * H / h
        back = cv2.GaussianBlur(back, (0, 0), s.get('blur', 2.2)); bh, bw = back.shape[:2]; raw = open(f'{out}/{name}.raw', 'wb'); foot = s.get('foot', 0.97); tint = np.array(s.get('tint', [0.94, 1.0, 1.04]), np.float32)
        for i in range(n):
            a = 2 * np.pi * i / FPS / LOOP; b = cv2.warpAffine(back, place(bw, bh, 1.12, -0.012 * np.sin(a), 0), (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101).astype(np.float32)
            r = cv2.getRotationMatrix2D((w / 2, h), 1.7 * np.sin(a), k); r[0, 2] += W * (0.5 + s.get('x', 0) + 0.012 * np.sin(a)) - w / 2; r[1, 2] += H * foot - h - abs(np.sin(a)) * H * 0.008
            q = cv2.warpAffine(soft, r, (W, H), flags=cv2.INTER_AREA); f = cv2.warpAffine(im, r, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) * tint
            if foot < 1: sh = np.zeros((H, W), np.float32); cv2.ellipse(sh, (int(W * (0.5 + s.get('x', 0))), int(H * foot) - 4), (int(w * k * 0.42), 13), 0, 0, 360, 0.55, -1); b *= 1 - cv2.GaussianBlur(sh, (0, 0), 9)[..., None]
            v.stdin.write(np.clip(b * (1 - q[..., None]) + f * q[..., None], 0, 255).astype(np.uint8).tobytes()); raw.write((cv2.resize(q, (144, 180), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8).tobytes())
        raw.close()
    v.stdin.close(); v.wait(); print(name)
