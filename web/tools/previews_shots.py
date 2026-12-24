"""Turns still pictures into the short moving shots that tools/previews.mjs draws the picker loops on.
python3 -I tools/previews_shots.py SHOTS.json OUT_FOLDER   (needs numpy, OpenCV and ffmpeg; nothing of it is in the app)
SHOTS.json: {"face": {"pic": "face.png", "cx": 0.5}, "figure": {"person": "fig.png", "behind": "street.png", "h": 0.86}}
`pic`: one picture. The person in front moves a little against what is behind (a smooth bend, so nothing has to be invented), and the camera breathes.
`film`: a stretch of a real clip (`at` second, `crop` x y w h, `back`: played forwards and back so that it has no seam). With `wall` two colours: the person before a smooth plain wall is cut out and put before a studio backdrop of those colours; the outline is written too.
`person` + `behind`: somebody on a plain wall, cut out and put before another picture. Their outline is written too (NAME.raw, 144 by 180 cells a picture) and packed by tools/previews_pack.mjs.
Every movement comes back to its start after 22/12 seconds, so a loop has no seam."""
import json, os, subprocess, sys
import cv2, numpy as np
W, H, FPS, LOOP, SECS = 576, 720, 30, 22 / 12, 3.7
spec, out = json.load(open(sys.argv[1])), sys.argv[2]; base = os.path.dirname(os.path.abspath(sys.argv[1])); os.makedirs(out, exist_ok=True)

def load(name, crop=None):
    im = cv2.imread(os.path.join(base, name)); h, w = im.shape[:2]
    if crop: x, y, a, b = crop; im = im[int(y * h) : int((y + b) * h), int(x * w) : int((x + a) * w)]
    return im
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
    return subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-threads', '1', '-pix_fmt', 'yuv420p', '-g', '15', f'{out}/{name}.mp4'], stdin=subprocess.PIPE)
def place(w, h, zoom, x, y, turn=0.0, foot=(0.5, 0.5)):
    """Where a picture lands: filling the shot, `zoom` closer, moved by shares of the width."""
    k = max(W / w, H / h) * zoom; a = cv2.getRotationMatrix2D((w * foot[0], h * foot[1]), turn, k); a[0, 2] += W * foot[0] - w * foot[0] + x * W; a[1, 2] += H * foot[1] - h * foot[1] + y * W; return a

def frames(s):
    """The pictures of a stretch of a clip at 12 a second, one loop long."""
    x, y, w, h = s['crop']; k = 12 if s.get('back', True) else 22
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(s['at']), '-i', os.path.join(base, s['film']), '-vf', f"crop={w}:{h}:{x}:{y},setpts=PTS/{s.get('fast', 1)},fps=12", '-frames:v', str(k), '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3); return [*f, *f[-2:0:-1]] if s.get('back', True) else list(f)
def off_wall(im):
    """Who stands before a smooth plain wall, 0 to 1: the wall's shading is fitted, what differs from it is the person."""
    h, w = im.shape[:2]; lab = cv2.cvtColor(cv2.bilateralFilter(im, 7, 18, 5), cv2.COLOR_BGR2LAB).astype(np.float32); gy, gx = np.mgrid[0:h, 0:w].astype(np.float32); u, v = gx / w - 0.5, gy / h - 0.5
    A = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], -1); bg = np.zeros((h, w), bool); bg[: h // 14] = True; bg[: int(h * 0.6), : w // 12] = bg[: int(h * 0.6), -w // 12 :] = True
    for i in range(6):
        c = np.linalg.lstsq(A[bg], lab[bg], rcond=None)[0]; d = np.linalg.norm((lab - A @ c) * np.float32([0.7, 1.6, 1.6]), axis=2); bg = (d < 9) & (gy < h * (0.5 + 0.1 * i))
    m = np.full((h, w), cv2.GC_PR_BGD, np.uint8); m[d > 14] = cv2.GC_PR_FGD; m[d > 34] = cv2.GC_FGD; m[d < 6] = cv2.GC_BGD; m[int(h * 0.75) :, int(w * 0.35) : int(w * 0.65)] = cv2.GC_FGD
    cv2.grabCut(im, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK); f = np.isin(m, (1, 3)).astype(np.uint8); f = cv2.morphologyEx(cv2.morphologyEx(f, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    n, l, st, _ = cv2.connectedComponentsWithStats(f); f = (l == 1 + st[1:, 4].argmax()).astype(np.uint8); n, l, st, _ = cv2.connectedComponentsWithStats(1 - f)
    for i in range(1, n):
        if st[i, 4] < h * w * 0.01: f[l == i] = 1
    return f.astype(np.float32)
def grade(im, s):
    """Light and colour of a dull office clip: more contrast, more colour, a warmer skin."""
    f = im.astype(np.float32) / 255; f = np.clip((f - s.get('low', 0.06)) * s.get('gain', 1.25), 0, 1); f = f * (1 - 0.25 * (1 - f)) if s.get('deep') else f; g = f.mean(2, keepdims=True); return np.clip((g + (f - g) * s.get('sat', 1.35)) * np.float32(s.get('tint', [0.95, 1.0, 1.05])), 0, 1) * 255

for name, s in spec.items():
    v, n = film(name), int(SECS * FPS)
    if 'film' in s:
        f = frames(s); h, w = f[0].shape[:2]; wall = s.get('wall'); L = len(f)
        if wall:
            cut = [off_wall(x) for x in f]; cut = [cv2.GaussianBlur(np.median([cut[(i + j) % L] for j in (-1, 0, 1)], 0) if s.get('calm', True) else cut[i], (0, 0), 1.1) for i in range(L)]; raw = open(f'{out}/{name}.raw', 'wb')
            gy, gx = np.mgrid[0:H, 0:W].astype(np.float32); r = np.clip(np.hypot(gx / W - 0.5, (gy / H - 0.38) * 1.15) / 0.75, 0, 1)[..., None] ** 1.3; a, b = (np.float32([int(c[i : i + 2], 16) for i in (5, 3, 1)]) for c in wall); back = a * (1 - r) + b * r
        done = []
        for x, c in zip(f, cut if wall else f):
            k = place(w, h, s.get('zoom', 1.0), s.get('x', 0), s.get('y', 0), 0, (0.5, 1)); g = grade(cv2.warpAffine(x, k, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), s); q = None
            if wall: q = np.clip((cv2.warpAffine(c, k, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) - s.get('tight', 0.35)) / (0.9 - s.get('tight', 0.35)), 0, 1); g = back * (1 - q[..., None]) + g * q[..., None]; q = (cv2.resize(q, (144, 180), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8).tobytes()
            done.append((np.clip(g, 0, 255).astype(np.uint8).tobytes(), q))
        for i in range(n):
            g, q = done[int(i / FPS * 12 + 1e-6) % L]; v.stdin.write(g)
            if wall: raw.write(q)
        if wall: raw.close()
    elif 'pic' in s:
        im = load(s['pic'], s.get('crop')); h, w = im.shape[:2]; small = cv2.resize(im, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA); m = cv2.resize(cv2.GaussianBlur(front(small, False), (0, 0), w * 0.0125), (w, h), interpolation=cv2.INTER_CUBIC); kept = []; gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); go = s.get('go', 1.0)
        for i in range(n):
            if i >= round(FPS * LOOP): v.stdin.write(kept[i % round(FPS * LOOP)]); continue
            a = 2 * np.pi * i / FPS / LOOP; dx, dy = np.sin(a) * w * 0.022 * go, np.cos(a) * h * 0.006 * go
            bent = cv2.remap(im, np.float32(gx - m * dx + (1 - m) * dx * 0.6), np.float32(gy - m * dy), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101)
            kept.append(cv2.warpAffine(bent, place(w, h, s.get('zoom', 1.1) + 0.035 * go * np.sin(a - 0.6), s.get('x', 0), s.get('y', 0)), (W, H), flags=cv2.INTER_AREA if w > W else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101).tobytes()); v.stdin.write(kept[-1])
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
