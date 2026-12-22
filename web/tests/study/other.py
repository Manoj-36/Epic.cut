"""Test videos made without any code of the app: numpy draws the edits, ffmpeg packs them. Same description next to each video.
Usage: python other.py POOL OUT SET FIRST LAST"""
import sys, json, subprocess, random, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
pool, out, name, first, last = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
W, H = 540, 960
clips = {}
def clip(n):
    if n not in clips: clips[n] = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(pool / f'p{n:02d}.mp4'), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout, np.uint8).reshape(-1, H, W, 3)
    return clips[n]
def fit(a, w, h):
    """Cover crop to w by h."""
    im = Image.fromarray(a); k = max(w / W, h / H); cw, ch = w / k, h / k
    return np.asarray(im.resize((w, h), Image.BILINEAR, box=((W - cw) / 2, (H - ch) / 2, (W + cw) / 2, (H + ch) / 2)))
def look(a, how, tones):
    if not how: return a
    l = (a @ np.array([.2126, .7152, .0722])).astype(np.float32) / 255
    if how == 'mono': return np.repeat((np.clip(l * 1.1 - .03, 0, 1) * 255).astype(np.uint8)[..., None], 3, 2)
    d, b = np.array(tones[0], np.float32), np.array(tones[1], np.float32)
    if how == 'duotone': return (d + (b - d) * np.clip(l, 0, 1)[..., None]).astype(np.uint8)
    if how == 'blur': return np.asarray(Image.fromarray(a).filter(ImageFilter.GaussianBlur(a.shape[1] / 34)))
    if how == 'halftone':
        n, h, w = 9.5, *l.shape; y, x = np.mgrid[0:h, 0:w]; c, s = math.cos(.6), math.sin(.6); u, v = (x * c + y * s) / n, (-x * s + y * c) / n
        cu, cv = (np.floor(u) + .5) * n, (np.floor(v) + .5) * n; cx, cy = np.clip(cu * c - cv * s, 0, w - 1).astype(int), np.clip(cu * s + cv * c, 0, h - 1).astype(int)
        r = np.hypot(u - np.floor(u) - .5, v - np.floor(v) - .5); ink = np.clip((np.sqrt(1 - l[cy, cx]) * .7 - r) * 9 + .5, 0, 1)[..., None]
        return (b + (d - b) * ink).astype(np.uint8)
def rounded(w, h, r):
    m = Image.new('L', (w * 2, h * 2), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w * 2 - 1, h * 2 - 1), r * 2, fill=255); return np.asarray(m.resize((w, h), Image.BILINEAR), np.float32)[..., None] / 255
def make(seed):
    R = random.Random(seed * 7919 + 3); fps = R.choice([24, 25, 30, 30, 60]); f = lambda t: round(t * fps) / fps
    have = [n for n in (range(8, 24) if name == 'held' else range(0, 16)) if n not in (16, 17, 19, 20, 21)]; bag = []
    def pic():
        if not bag: bag.extend(R.sample(have, len(have)))
        return bag.pop()
    slots, layers, fx, draw = [], [], [], []; at = 0.
    S = lambda d, **k: {'dur': d, 'trans': None, 'kf': {}, 'effect': '', 'effectAmount': .8, 'animLoop': '', 'flash': False, **k}
    def shot(d, **k):
        nonlocal at; d = f(d); p = pic(); slots.append(S(d, **{q: v for q, v in k.items() if q != 'tn'})); draw.append(dict(a=at, b=at + d, pic=p, off=R.randint(0, 40), **{'eff': '', **k})); at += d; return draw[-1]
    tone = lambda: R.choice([((38, 18, 6), (238, 212, 170)), ((12, 22, 58), (170, 214, 255)), ((50, 8, 28), (255, 196, 160)), ((10, 40, 30), (210, 250, 220))])
    kinds = ['shots', 'panels', 'shots', 'pip', 'quick', 'soft', 'looks', 'shots']; R.shuffle(kinds)
    if R.random() < .5: kinds = kinds[:6]
    for k in kinds:
        if k == 'shots':
            for _ in range(R.randint(1, 3)): shot(R.uniform(.5, 1.7))
        if k == 'quick':
            d = R.choice([.12, .134, .167])
            for _ in range(R.randint(5, 9)): shot(d)
        if k == 'soft':
            for _ in range(R.randint(1, 2)):
                shot(R.uniform(1, 1.6)); how = R.choice(['mix', 'black', 'white', 'slideL', 'slideU', 'wipe', 'wipeD', 'whipL', 'leak']); x = shot(R.uniform(1, 1.6)); td = f(R.uniform(.25, .6)); slots[-1]['trans'] = {'id': how, 'dur': td}; x['tr'] = (how, td)
        if k == 'looks':
            how = R.choice(['duotone', 'halftone', 'blur', 'mono']); t = tone(); x = shot(R.uniform(1.4, 2.2), tn=t); part = R.random() < .5; a = f(x['a'] + (.4 if part else 0)); x['eff'], x['effa'] = how, a
            if how == 'mono' and not part: slots[-1]['look'] = {'filter': 'ink'}
            else: fx.append({'start': a, 'dur': x['b'] - a, 'effect': how, 'amount': .8})
        if k == 'panels':
            col = R.choice([(0, 0, 0), (0, 0, 0), (255, 255, 255), (225, 60, 40)]); how = R.choice(['rows2', 'rows3', 'rows4', 'cols2', 'grid']); cells = {'rows2': [(0, i / 2, 1, .5) for i in range(2)], 'rows3': [(0, i / 3, 1, 1 / 3) for i in range(3)], 'rows4': [(0, i / 4, 1, .25) for i in range(4)], 'cols2': [(i / 2, 0, .5, 1) for i in range(2)], 'grid': [(i / 2, j / 2, .5, .5) for j in range(2) for i in range(2)]}[how]
            step = R.choice([0, 0, .13, .25]); gap = R.choice([0, 0, 8]); d = f(step * len(cells) + R.uniform(.7, 1.2)); x = shot(d); x['solid'] = col; slots[-1]['solid'] = '#%02x%02x%02x' % col; order = list(range(len(cells)))
            if R.random() < .3: R.shuffle(order)
            for i, c in enumerate(order):
                s = f(x['a'] + step * (i + (1 if step else 0))); X, Y, w, h = cells[c]; X0, Y0, X1, Y1 = round(X * W) + gap, round(Y * H) + gap, round((X + w) * W) - gap, round((Y + h) * H) - gap
                layers.append(S(x['b'] - s, start=s, box={'x': (X0 + X1) / 2 / W, 'y': (Y0 + Y1) / 2 / H, 'w': (X1 - X0) / W, 'h': (Y1 - Y0) / H}, animIn='')); draw.append(dict(a=s, b=x['b'], pic=pic(), off=R.randint(0, 40), rect=(X0, Y0, X1, Y1), r=0))
        if k == 'pip':
            how, t = R.choice(['', 'duotone', 'halftone', 'blur']), tone(); n = R.randint(1, 6); hold = f(R.uniform(.13, .3) if n > 1 else R.uniform(.8, 1.4)); lead = f(R.uniform(.2, .5)); x = shot(lead + hold * n + .3, tn=t); x['eff'], x['effa'] = how, x['a']; slots[-1]['effect'] = how if how != 'mono' else ''
            w0 = R.uniform(.3, .5); w1 = R.uniform(.7, .9) if n > 1 else w0; rr = R.choice([0, 14, 30, 44]); enter = R.choice(['', 'grow', 'left', 'frombottom']) if n == 1 else ''
            for i in range(n):
                w = round((w0 + (w1 - w0) * i / max(1, n - 1)) * W); h = round(w * R.choice([1.5, 1.6]) if n == 1 else w * 1.6); s = f(x['a'] + lead) + hold * i; X0, Y0 = (W - w) // 2, (H - h) // 2; e = f(.27) if enter else 0
                layers.append(S(hold, start=s, box={'x': (X0 + w / 2) / W, 'y': (Y0 + h / 2) / H, 'w': w / W, 'h': h / H}, round=min(1, rr / (min(w, h) / 2)), animIn=enter)); draw.append(dict(a=s, b=s + hold, pic=pic(), off=R.randint(0, 40), rect=(X0, Y0, X0 + w, Y0 + h), r=rr, enter=enter, ed=e))
    dur = at; fin, fout = R.random() < .4, R.random() < .5
    if fin: fx.append({'start': 0, 'dur': .5, 'effect': 'blackout', 'amount': 1})
    if fout: fx.append({'start': dur - .7, 'dur': .7, 'effect': 'blackout', 'amount': 1})
    words = []
    if R.random() < .5:
        for _ in range(3): s = R.uniform(0, dur - 1.5); words.append((s, s + R.uniform(.7, 2), R.choice(['SHORT TRIP', 'monday', 'Look at this', 'DAY 2']), R.choice([54, 80, 110]), R.uniform(.2, .8), R.choice([(255, 255, 255), (230, 30, 30), (255, 220, 60)])))
    font = lambda s: ImageFont.truetype(R2, s) if R2 else ImageFont.load_default(s)
    base = [d for d in draw if 'rect' not in d]
    def picture(d, t):
        if 'solid' in d: return np.broadcast_to(np.array(d['solid'], np.uint8), (H, W, 3)).copy()
        c = clip(d['pic']); a = c[min(len(c) - 1, d['off'] + int((t - d['a']) * 30 + 1e-6))]
        return look(a, d['eff'], d.get('tn')) if d['eff'] and t >= d.get('effa', 0) - 1e-6 else a
    def under(t):
        i = max(k for k, d in enumerate(base) if d['a'] <= t + 1e-6); d = base[i]
        for k in (i, i + 1):
            if k < len(base) and 'tr' in base[k] and abs(t - base[k]['a']) < base[k]['tr'][1] / 2 - 1e-6 and k > 0:
                how, td = base[k]['tr']; p = (t - base[k]['a']) / td + .5; A, B = picture(base[k - 1], min(t, base[k]['a'] - 1e-3) if t > base[k]['a'] else t).astype(np.float32), picture(base[k], max(t, base[k]['a'])).astype(np.float32); e = 3 * p * p - 2 * p ** 3
                if how == 'mix': return A * (1 - p) + B * p
                if how in ('black', 'white'): c = 0 if how == 'black' else 255; return A * (1 - 2 * p) + c * 2 * p if p < .5 else B * (2 * p - 1) + c * (2 - 2 * p)
                if how == 'slideL': s = int(e * W); return np.concatenate([A[:, s:], B[:, :s]], 1)
                if how == 'slideU': s = int(e * H); return np.concatenate([A[s:], B[:s]], 0)
                if how == 'wipe': s = int((1 - e) * W); return np.concatenate([A[:, :s], B[:, s:]], 1)
                if how == 'wipeD': s = int(e * H); return np.concatenate([B[:s], A[s:]], 0)
                if how == 'whipL':
                    s = int((e * 2 if p < .5 else (1 - e) * -2) * W * .9); C = A if p < .5 else B; C = np.roll(C, -s, 1); n = max(1, int(140 * math.sin(math.pi * p))); z = np.cumsum(np.concatenate([C[:, -n:], C], 1), 1); return (z[:, n:] - z[:, :-n]) / n
                if how == 'leak': C = A if p < .5 else B; g = np.exp(-((np.linspace(0, 1, W) - (p * 1.6 - .3)) / .3) ** 2)[None, :, None] * math.sin(math.pi * p) * 1.3; return 255 - (255 - C) * (1 - np.clip(g * np.array([1, .5, .12]), 0, 1))
        return picture(d, t).astype(np.float32)
    n = round(dur * fps); rate = R.choice([None, 1, 1.5, 2, 3]); size = R.choice([(720, 1280), (540, 960)]); path = out / f'{name}-other-{seed}.mp4'
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-vf', f'scale={size[0]}:{size[1]}', '-c:v', 'libx264', '-preset', 'veryfast', *(['-crf', '25'] if not rate else ['-b:v', f'{rate}M', '-maxrate', f'{rate * 1.5}M', '-bufsize', f'{rate * 2}M']), '-pix_fmt', 'yuv420p', '-g', '250', str(path)], stdin=subprocess.PIPE)
    for i in range(n):
        t = i / fps; a = np.array(under(t), np.float32)
        for d in draw:
            if 'rect' not in d or not (d['a'] - 1e-6 <= t < d['b'] - 1e-6): continue
            x0, y0, x1, y1 = d['rect']; w, h = x1 - x0, y1 - y0; c = clip(d['pic']); src = c[min(len(c) - 1, d['off'] + int((t - d['a']) * 30 + 1e-6))]; sx = sy = 0
            if d.get('enter') and t < d['a'] + d['ed']:
                q = 1 - (1 - (t - d['a'] + 1 / fps) / d['ed']) ** 3; q = min(1, max(.03, q))
                if d['enter'] == 'grow': cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; w, h = max(2, int(w * q)), max(2, int(h * q)); x0, y0 = int(cx - w / 2), int(cy - h / 2)
                if d['enter'] == 'left': x0 += int((1 - q) * W)
                if d['enter'] == 'frombottom': y0 += int((1 - q) * H)
            b = fit(src, w, h).astype(np.float32); m = rounded(w, h, min(d['r'], w // 2, h // 2)) if d['r'] else np.ones((h, w, 1), np.float32); X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
            if X1 <= X0 or Y1 <= Y0: continue
            b, m = b[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0], m[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]; a[Y0:Y1, X0:X1] = a[Y0:Y1, X0:X1] * (1 - m) + b * m
        k = 1.
        if fin: k *= min(1, t / .5)
        if fout: k *= min(1, max(0, (dur - .1 - t) / .6))
        a = np.clip(a * k, 0, 255).astype(np.uint8)
        im = None
        for (s, e, w, z, y, col) in words:
            if s <= t < e: im = im or Image.fromarray(a); ImageDraw.Draw(im).text((W / 2, y * H), w, fill=col, anchor='mm', font=font(z), stroke_width=2, stroke_fill=(0, 0, 0))
        p.stdin.write((np.asarray(im) if im else a).tobytes())
    p.stdin.close(); p.wait()
    json.dump({'grey': [[d['a'], d['b']] for d in draw if d.get('pic') in (13, 14)], 'template': {'v': 1, 'name': f'other-{seed}', 'ratio': '9:16', 'duration': dur, 'bpm': 0, 'slots': slots, 'layers': layers, 'fx': fx, 'texts': []}, 'fps': fps, 'rate': f'{rate} Mbit' if rate else 'crf 25'}, open(out / f'{name}-other-{seed}.json', 'w')); print(path.name, round(dur, 1), 's')
R2 = next((str(q) for q in map(Path, ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']) if q.exists()), None)
for s in range(first, last + 1): make(s)
