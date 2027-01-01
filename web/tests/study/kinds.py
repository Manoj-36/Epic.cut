#!/usr/bin/env python3
"""Short edits of the kinds people really post, drawn from free photos, with a full answer sheet.
python3 kinds.py PHOTOS OUT [--set=tune|held]    PHOTOS: a folder of free pictures. Writes OUT/<set>-<kind>-<n>.mp4 and .json.
The answer sheet says for every picture where it is in every frame (middle, size, turn, strength), so an edit without any
cut, such as an endless zoom, can be scored too. Nothing here shares code with the app."""
import json, math, random, subprocess, sys, zlib
from pathlib import Path
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

args = [a for a in sys.argv[1:] if not a.startswith('--')]; opt = dict(a[2:].split('=') for a in sys.argv[1:] if a.startswith('--') and '=' in a)
SRC, OUT, SET = Path(args[0]), Path(args[1]), opt.get('set', 'tune'); OUT.mkdir(parents=True, exist_ok=True)
W, H, FPS = 720, 1280, 30
FILES = sorted(p for p in SRC.iterdir() if p.suffix.lower() in ('.jpg', '.png'))
FONT = next((f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf') if Path(f).exists()), None)

ease = lambda u: u * u * (3 - 2 * u)
soft = lambda u: 1 - (1 - u) ** 3
class Pic:
    """A photo cut to a shape, with smaller copies, drawn with any place, size and turn."""
    def __init__(s, path, asp, border=0):
        im = cv2.imread(str(path)); h, w = im.shape[:2]
        if w / h > asp: d = int(round(h * asp)); im = im[:, (w - d) // 2:(w - d) // 2 + d]
        else: d = int(round(w / asp)); im = im[(h - d) // 2:(h - d) // 2 + d]
        long = 1400; k = long / max(im.shape[:2]); im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
        s.bare = s.whole = im
        if border: b = int(min(im.shape[:2]) * border); im = cv2.copyMakeBorder(im, b, b * 1, b, b, cv2.BORDER_CONSTANT, value=(245, 245, 245))
        s.path, s.asp, s.lv = path.name, im.shape[1] / im.shape[0], [im]
        while max(s.lv[-1].shape[:2]) > 24: s.lv.append(cv2.resize(s.lv[-1], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA))
    def draw(s, to, x, y, w, rot=0, op=1, clip=None):
        """x, y: middle and w: width, all in points."""
        im = s.lv[0]; i = 0
        while i + 1 < len(s.lv) and s.lv[i + 1].shape[1] >= w: i += 1
        im = s.lv[i]; k = w / im.shape[1]; c, n = math.cos(math.radians(rot)) * k, math.sin(math.radians(rot)) * k; ih, iw = im.shape[:2]
        M = np.float32([[c, -n, x - c * (iw - 1) / 2 + n * (ih - 1) / 2], [n, c, y - n * (iw - 1) / 2 - c * (ih - 1) / 2]])
        a = cv2.warpAffine(np.full((ih, iw), 255, np.uint8), M, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32) / 255 * op
        if clip: m = np.zeros((H, W), np.float32); m[clip[1]:clip[3], clip[0]:clip[2]] = 1; a = a * m
        p = cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32); a = a[..., None]
        return to * (1 - a) + p * a

def words(text, x, y, size, colour=(255, 255, 255)):
    im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im); f = ImageFont.truetype(FONT, size); b = d.textbbox((0, 0), text, font=f)
    d.text((x * W - (b[2] - b[0]) / 2 - b[0], y * H - (b[3] - b[1]) / 2 - b[1]), text, font=f, fill=colour + (255,)); a = np.asarray(im).astype(np.float32)
    return a[..., 2::-1], a[..., 3:] / 255, {'text': text, 'x': x, 'y': y, 'w': (b[2] - b[0]) / W, 'h': (b[3] - b[1]) / H}

class Edit:
    def __init__(s, name, seed):
        s.name, s.r = name, random.Random(zlib.crc32(f'{SET}-{name}-{seed}'.encode())); s.n = seed; s.files = FILES[::2] if SET == 'tune' else FILES[1::2] if SET == 'held' else FILES; s.files = s.r.sample(s.files, len(s.files)); s.at = 0
        s.back, s.pics, s.text, s.over = (0, 0, 0), [], [], None  # pics: (Pic, start, end, place(t), z); over: (window) with everything beyond it painted `back`
    def photo(s, asp, border=0): p = Pic(s.files[s.at % len(s.files)], asp, border); s.at += 1; return p
    def add(s, p, a, b, place, clip=None): s.pics.append((p, a, b, place, clip))
    def photos(s, base):
        """The pictures as they were put in, without a border the edit drew, for filling the template with the right ones. Where the edit shows more of a photo behind it, the whole photo."""
        for i, q in enumerate(s.pics): cv2.imwrite(f'{base}-p{i}.jpg', q[0].whole, [cv2.IMWRITE_JPEG_QUALITY, 93])
    def write(s, dur):
        if 'photos' in opt: return s.photos(OUT / f'{SET}-{s.name}-{s.n}')
        n = round(dur * FPS); base = OUT / f'{SET}-{s.name}-{s.n}'; crf = s.r.choice(['23', '25', '27'])
        ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'fast', '-crf', crf, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'{base}.mp4'], stdin=subprocess.PIPE)
        path = [[] for _ in s.pics]
        for k in range(n):
            t = k / FPS; im = np.empty((H, W, 3), np.float32); im[:] = s.back(t) if callable(s.back) else s.back
            for i, (p, a, b, place, clip) in enumerate(s.pics):
                if t < a - 1e-6 or t >= b - 1e-6: continue
                x, y, w, *more = place(t); rot, op = (more + [0, 1])[:2] if len(more) < 2 else more[:2]
                if op > 0: im = p.draw(im, x, y, w, rot, op, clip)
                path[i].append([k, round(x / W, 4), round(y / H, 4), round(w / W, 4), round(w / p.asp / H, 4), round(rot, 2), round(op, 3)])
            for c, a, _, t0, t1 in s.text:
                if t0 <= t < t1: im = im * (1 - a) + c * a
            ff.stdin.write(np.clip(im + 0.5, 0, 255).astype(np.uint8).tobytes())
        ff.stdin.close(); ff.wait(); s.photos(base)
        json.dump({'kind': s.name, 'w': W, 'h': H, 'fps': FPS, 'dur': n / FPS, 'back': None if callable(s.back) else list(s.back)[::-1],
                   'pics': [{'file': p.path, 'asp': round(p.asp, 4), 'start': round(a, 4), 'end': round(b, 4), 'clip': clip, 'path': path[i]} for i, (p, a, b, _, clip) in enumerate(s.pics)],
                   'texts': [{**w, 'start': a, 'end': b} for _, _, w, a, b in s.text]}, open(f'{base}.json', 'w')); print(base.name)

# ---------- the kinds ----------
def bars(e): h = e.r.choice([540, 480, 600]); y = (H - h) // 2; return (0, y, W, y + h)
def say(e, dur, clip=None):
    if FONT and e.r.random() < 0.8: y = 0.5; e.text = [(*words(a, x, y, 26), 0, dur) for a, x in (('my days', 0.2), ('in photos', 0.76))]

def nest(e, inward, full):
    """Each photo sits small somewhere in the next one, and the view pulls back (or dives in) from one to the other with a short rest."""
    clip = (0, 0, W, H) if full else bars(e); cw, ch = clip[2] - clip[0], clip[3] - clip[1]; cx, cy = (clip[0] + clip[2]) / 2, (clip[1] + clip[3]) / 2; asp = cw / ch
    n = e.r.choice([5, 6, 7]); step = e.r.uniform(1.5, 2.2); rest = e.r.uniform(0.05, 0.35); f = e.r.choice([ease, soft]); small = e.r.uniform(0.09, 0.2)
    ps = [e.photo(asp) for _ in range(n)]; put = [(e.r.uniform(0.2, 0.8), e.r.uniform(0.15, 0.75)) if e.r.random() < 0.8 else (0.5, 0.5) for _ in range(n)]
    # Where photo j lies in photo j+1: middle put[j], size `small`. `at` counts photos: at = 2.3 is on the way from photo 2 to 3.
    def view(t):
        q = t / step; i = min(n - 1, int(q)); u = (q - i) * step; g = 0 if u < rest else min(1, (u - rest) / (step - rest)); return i, f(g) if i < n - 1 else 0
    def place(j):
        def go(t):
            i, g = view(t if not inward else dur - t - 1 / FPS)
            # the view on photo i+1 while going from photo i (g = 0) to all of i+1 (g = 1)
            top = min(i + 1, n - 1); z = 1 if top == i else small ** (g - 1); m = put[top - 1] if top else (0.5, 0.5)
            k = (1 / small - z) / (1 / small - 1) if top != i else 1  # the point that stays still while the scale goes from 1/small to 1
            x, y = cx + (0.5 - m[0]) * cw * z * (1 - k), cy + (0.5 - m[1]) * ch * z * (1 - k); w = cw * z
            if top == i: x, y, w = cx, cy, cw
            for q in range(top, j, -1): m = put[q - 1]; x, y, w = x + (m[0] - 0.5) * w, y + (m[1] - 0.5) * w / asp, w * small
            return (x, y, w) if j <= top else (0, 0, 0)
        return go
    dur = step * (n - 1) + 0.9
    for j in range(n - 1, -1, -1):
        a, b = (max(0, (j - 1) * step + rest * 0), dur) if not inward else (0, min(dur, dur - (j - 1) * step))
        e.add(ps[j], a if j else 0, b if j or not inward else dur, place(j), clip)
    # What is too small to be seen, or not yet there, is left out of the sheet.
    say(e, dur); e.write(dur)

def window(e, white):
    """Photos follow one another by plain cuts in a window, with bars above and below."""
    clip = bars(e); asp = W / (clip[3] - clip[1]); e.back = (250, 250, 250) if white else (0, 0, 0); m = 60 if white else 0; t = 0
    for _ in range(e.r.choice([7, 9, 11])): d = e.r.choice([0.4, 0.6, 0.8, 1.2]); p = e.photo(asp); e.add(p, t, t + d, lambda _, w=W - 2 * m: (W / 2, H / 2, w)); t += d
    if not white: say(e, t)
    e.write(t)

def slides(e):
    """A slow push on every photo, one melting into the next."""
    t = 0; n = e.r.choice([4, 5]); x = 0.5
    for i in range(n):
        d = e.r.uniform(1.8, 2.6); z = e.r.choice([1.18, 1.25]); inn = e.r.random() < 0.6; p = e.photo(W / H); a, b = t, t + d
        def place(q, a=a, b=b, z=z, inn=inn, i=i): u = (q - a) / (b - a); return (W / 2, H / 2, W * (1 + (z - 1) * (u if inn else 1 - u)), 0, 1 if i == 0 else min(1, (q - a) / x))
        e.add(p, a, b, place); t = b - x if i < n - 1 else b
    e.write(t)

def strip(e, down):
    """Photos in a row scroll by: move, rest, move."""
    gap = e.r.choice([0, 24, 40]); e.back = e.r.choice([(250, 250, 250), (12, 12, 12), (214, 228, 240)]); n = e.r.choice([5, 6]); w = W * e.r.choice([1, 0.82]); asp = e.r.choice([4 / 5, 1, 3 / 4]); go, rest = e.r.uniform(0.35, 0.6), e.r.uniform(0.5, 0.9); f = e.r.choice([ease, soft]); each = (w / asp if down else w) + gap
    def at(t): i = int(t / (go + rest)); u = t - i * (go + rest); return i + (0 if u < rest else f((u - rest) / go))
    dur = (n - 1) * (go + rest) + rest
    for j in range(n):
        p = e.photo(asp); e.add(p, 0, dur, (lambda t, j=j: (W / 2, H / 2 + (j - min(n - 1, at(t))) * each, w)) if down else (lambda t, j=j: (W / 2 + (j - min(n - 1, at(t))) * each, H / 2, w)))
    e.write(dur)

def stack(e):
    """Prints with a white rim are thrown on a table, turned a little, and stay."""
    c = e.r.choice([(58, 72, 90), (205, 220, 232), (30, 30, 34)]); e.back = c; t = 0.3; n = e.r.choice([5, 6]); dur = t + n * 0.7 + 1
    for _ in range(n):
        p = e.photo(e.r.choice([4 / 5, 1]), 0.05); x, y, w, rot = W * e.r.uniform(0.38, 0.62), H * e.r.uniform(0.36, 0.64), W * e.r.uniform(0.62, 0.74), e.r.uniform(-13, 13)
        def place(q, a=t, x=x, y=y, w=w, rot=rot): u = min(1, (q - a) / 0.22); k = 1.5 - 0.5 * soft(u); return (x, y, w * k, rot * soft(u), min(1, u * 2.5 + 0.2))
        e.add(p, t, dur, place); t += e.r.uniform(0.55, 0.8)
    e.write(dur)

def blurred(e):
    """A wide photo in the middle, the same photo blurred and large behind it, changing by cuts."""
    t = 0
    for _ in range(e.r.choice([5, 6, 7])):
        d = e.r.choice([0.6, 0.8, 1.2]); p = e.photo(1.2); p.whole = cv2.imread(str(SRC / p.path)); big = Pic(SRC / p.path, W / H); big.lv = [cv2.GaussianBlur(big.lv[0], (0, 0), 38) * 1]
        e.add(big, t, t + d, lambda _: (W / 2, H / 2, W)); e.add(p, t, t + d, lambda _: (W / 2, H / 2, W)); t += d
    e.write(t)

def dimmed(e):
    """The same with other strengths: how far it is blurred, how dark and how large the copy is."""
    t = 0; far, dark, big_by, asp = e.r.choice([14, 24, 52]), e.r.choice([0.45, 0.6, 0.8, 1]), e.r.choice([1, 1.15, 1.3]), e.r.choice([1, 4 / 3, 16 / 9])
    for _ in range(e.r.choice([5, 6, 7])):
        d = e.r.choice([0.6, 0.8, 1.2]); p = e.photo(asp); big = Pic(SRC / p.path, asp); k = H / (W / asp) * big_by; big.lv = [cv2.GaussianBlur(big.lv[0], (0, 0), far / (W * k / big.lv[0].shape[1])) * dark]
        e.add(big, t, t + d, lambda _, k=k: (W / 2, H / 2, W * k)); e.add(p, t, t + d, lambda _: (W / 2, H / 2, W)); t += d
    e.write(t)

def grid(e):
    """Two by two, or three strips, filled one after the other."""
    four = e.r.random() < 0.5; gap = e.r.choice([0, 12]); t = 0.0; e.back = (0, 0, 0); boxes = [(x, y, W / 2 - gap, H / 2 - gap) for y in (H / 4, 3 * H / 4) for x in (W / 4, 3 * W / 4)] if four else [(W / 2, H * (i + 0.5) / 3, W, H / 3 - gap) for i in range(3)]; end = 0.5 * len(boxes) + 1.2; turn = 0
    for r in range(2):
        for i, (x, y, w, h) in enumerate(boxes): a = turn + 0.45 * (i if r == 0 else i); p = e.photo(w / h); e.add(p, a, turn + end, lambda _, b=(x, y, w): b)
        turn += end
    e.write(turn)

def popups(e):
    """One photo stays, smaller ones pop up on it one after another."""
    t = 0
    for _ in range(2):
        big = e.photo(W / H); n = e.r.choice([2, 3]); d = 0.7 + n * 0.8 + 0.4; e.add(big, t, t + d, lambda _: (W / 2, H / 2, W))
        for i in range(n):
            p = e.photo(1); a = t + 0.7 + i * 0.8; x, y, w = W * e.r.uniform(0.3, 0.7), H * (0.2 + 0.28 * i), W * e.r.uniform(0.34, 0.5)
            e.add(p, a, t + d, lambda q, a=a, x=x, y=y, w=w: (x, y, w * (0.3 + 0.7 * soft(min(1, (q - a) / 0.25)))))
        t += d
    e.write(t)

def punch(e):
    """Quick cuts, each shot starting a little closer and settling."""
    t = 0
    for _ in range(e.r.choice([8, 10])): d = e.r.choice([0.4, 0.5, 0.7]); p = e.photo(W / H); z = e.r.choice([1.25, 1.35]); e.add(p, t, t + d, lambda q, a=t, z=z: (W / 2, H / 2, W * (1 + (z - 1) * (1 - soft(min(1, (q - a) / 0.3)))))); t += d
    e.write(t)

KINDS = {'zoomout': lambda e: nest(e, False, False), 'zoomoutfull': lambda e: nest(e, False, True), 'zoomin': lambda e: nest(e, True, e.n % 2 == 1), 'window': lambda e: window(e, False), 'card': lambda e: window(e, True), 'slides': slides,
         'scrollx': lambda e: strip(e, False), 'scrolly': lambda e: strip(e, True), 'stack': stack, 'blurred': blurred, 'dimmed': dimmed, 'grid': grid, 'popups': popups, 'punch': punch}
for k, f in KINDS.items():
    if 'only' in opt and opt['only'] not in k: continue
    for n in range(int(opt.get('n', 2))): f(Edit(k, n))
