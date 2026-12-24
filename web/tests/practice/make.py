"""Practice edits with a known recipe: short finished videos, made without any of our code, and a list of everything in them.
They hold what real reels do and our reader finds hard: words of a tenth of a second, words that come one after another and overlap, single
letters and digits, leaning words, words half covered by others, flicker, thin drawn rings and lines that touch letters, a picture in a picture,
cuts, flashes, dissolves, pushes; over filmed backgrounds that move, squeezed hard like the videos people download.
Words, fonts and backgrounds of the two halves differ. `held` is only ever used to score, never to tune.
Usage: python3 tests/practice/make.py OUT [REGEX] [--n=8]      then: node tests/practice/run.mjs OUT --set=tune --url=…"""
import os, json, math, random, re, subprocess, sys, zlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = Path(__file__).resolve().parent; ARG = [a for a in sys.argv[1:] if not a.startswith('--')]; OUT = Path(ARG[0]); PICK = re.compile(ARG[1] if len(ARG) > 1 else '.'); OUT.mkdir(parents=True, exist_ok=True)
N = int(next((a[4:] for a in sys.argv if a.startswith('--n=')), 8)); DUR = 9.0
T = '/usr/share/fonts/truetype/'; I = '/usr/share/fonts/opentype/inter/InterDisplay-%s.otf'; KN = str(HERE / '../../node_modules/@fontsource-variable/noto-sans-kannada/files/noto-sans-kannada-kannada-wght-normal.woff2')
FONTS = {  # name: (file, kind, weight, italic)
    'tune': dict(thin=(I % 'Light', 'sans', 'light', False), plain=(T + 'liberation/LiberationSans-Regular.ttf', 'sans', 'regular', False), bold=(I % 'Bold', 'sans', 'bold', False), black=(I % 'Black', 'sans', 'bold', False), slant=(I % 'BoldItalic', 'sans', 'bold', True), serif=(T + 'liberation/LiberationSerif-Bold.ttf', 'serif', 'bold', False)),
    'held': dict(thin=(I % 'ExtraLight', 'sans', 'light', False), plain=(T + 'crosextra/Carlito-Regular.ttf', 'sans', 'regular', False), bold=(T + 'liberation/LiberationSans-Bold.ttf', 'sans', 'bold', False), black=(T + 'freefont/FreeSansBold.ttf', 'sans', 'bold', False), slant=(T + 'crosextra/Carlito-BoldItalic.ttf', 'sans', 'bold', True), serif=(T + 'crosextra/Caladea-Bold.ttf', 'serif', 'bold', False))}
SAY = {
    'tune': ['i woke up at 6 and it was cold', 'my first job paid me 9 dollars', 'we had a van and no plan', 'so i sold it all in 2 days', 'he said it is not going to work', 'you can do it on your own', 'i lost 4 clients in a week', 'and then we got lucky', 'it was up to me now', 'they gave us a room by the sea', 'one more try and i quit', 'she is the best cook in town'],
    'held': ['i moved in with 3 friends', 'my dad had a small farm', 'we ate rice for 8 weeks', 'so i made a list of 5 names', 'nobody is coming to help us', 'if it rains we go anyway', 'i wrote to 7 of them', 'and one said yes to me', 'it is not up to you', 'he put it on the wall', 'try it for a month or so', 'she ran the shop by hand']}
QUICK = {'tune': 'go stop run money 1 2 3 up now yes late work city sun off'.split(), 'held': 'no wait eat paper 4 5 6 in out hot home road ice sea on'.split()}
KNW = {'tune': ['ನಮಸ್ಕಾರ', 'ಹೊಸ ದಿನ', 'ಮೈಸೂರು'], 'held': ['ಕರ್ನಾಟಕ', 'ಶುಭ ರಾತ್ರಿ', 'ನಮ್ಮ ಊರು']}
OWN = {'b_bikes': [1.2, 3.0333, 5.4667, 7.4667, 9.6667], 'b_bigbuckbunny': [5.2667]}  # seconds at which a clip cuts by itself
FILMS = {'tune': ['b_cat', 'b_moto', 'b_bikes', 'b_bigbuckbunny'], 'held': ['b_astro', 'b_coffee', 'b_rocket', 'b_grass', 'b_red']}
HEX = {'white': '#fafafa', 'red': '#d01414', 'yellow': '#ffdc3c', 'ink': '#141416', 'green': '#50e696'}
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)); cache = {}
def face(path, size):
    k = (path, size)
    if k not in cache: cache[k] = ImageFont.truetype(path, size)
    return cache[k]
def print_(text, path, size, turn, track=0.0):
    """The word drawn large and made small: a mask and where its ink is."""
    f = face(path, size * 3); p = size * 3; w = int(sum(f.getlength(c) for c in text) if track else f.getlength(text)) + abs(int(track * size * 3 * len(text))); m = Image.new('L', (w + 2 * p, size * 9)); d = ImageDraw.Draw(m)
    if 'kannada' in path or not track: d.text((p, size * 6), text, font=f, fill=255, anchor='ls')
    else:
        x = p
        for c in text: d.text((x, size * 6), c, font=f, fill=255, anchor='ls'); x += f.getlength(c) + track * size * 3
    if turn: m = m.rotate(turn, Image.BICUBIC, expand=True)
    m = m.resize((m.width // 3, m.height // 3), Image.LANCZOS); a = np.asarray(m); ys, xs = np.nonzero(a > 90); return m.crop((xs.min() - 12, ys.min() - 12, xs.max() + 13, ys.max() + 13)), xs.max() + 1 - xs.min(), ys.max() + 1 - ys.min()
def curve(kind, r, x0, y0, x1, y1):
    """A line as a hand draws it, as points from its start to its end."""
    cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0; j = [r.uniform(-1, 1) for _ in range(6)]
    if kind == 'ring': a0 = r.uniform(0, 6.28); return [(cx + w / 2 * (1 + 0.04 * math.sin(3 * t + j[0])) * math.cos(a0 + t), cy + h / 2 * (1 + 0.05 * math.sin(2 * t + j[1])) * math.sin(a0 + t)) for t in np.linspace(0, 6.28 * r.uniform(1.0, 1.12), 90)]
    if kind == 'line': return [(x0 + w * t, cy + h / 2 * math.sin(t * 5 + j[2]) * 0.6 + j[3] * h * (t - 0.5) * 0.5) for t in np.linspace(0, 1, 40)]
    if kind == 'zig': return [(x0 + w * t, cy + h / 2 * (1 if i % 2 else -1)) for i, t in enumerate(np.linspace(0, 1, 7))]
    if kind == 'tick': return [(x0, cy), (x0 + w * 0.35, y1), (x1, y0)]
    a = [(x0 + w * t, y1 - h * t + h * 0.3 * math.sin(3.14 * t)) for t in np.linspace(0, 1, 30)]; k = 0.22 * max(w, h); return a + [(x1 - k, y0 + k * 0.1), (x1, y0), (x1 - k * 0.2, y0 + k)]
class Edit:
    def __init__(s, name, half, seed):
        s.name, s.half, s.r = name, half, random.Random(seed); s.W, s.H = s.r.choice([(720, 1280), (720, 1280), (960, 720), (720, 900)]); s.fps = s.r.choice([24, 30, 30]); s.items, s.rings, s.pips, s.shots, s.cuts = [], [], [], [], []
        s.say = SAY[half][:]; s.r.shuffle(s.say); s.f = FONTS[half]
    q = lambda s, t: round(round(t * s.fps) / s.fps, 4)
    def word(s, text, look, size, cx, cy, a, b, color='white', turn=0, on='cut', left=False, z=0, blink=0):
        path, kind, weight, it = (KN, 'sans', 'any', False) if look == 'kn' else s.f[look]; m, w, h = print_(text, path, size, turn); a, b = s.q(a), s.q(min(b, DUR)); x0, y0 = (cx if left else cx - w / 2), cy - h / 2
        x0 = min(max(8, x0), max(8, s.W - w - 8)); s.items.append(dict(m=m, x=x0 - 12, y=y0 - 12, a=a, b=b, c=rgb(HEX[color]), on=on, z=z, blink=blink, truth=dict(text=text, start=a, end=b, box=[round(x0), round(y0), round(x0 + w), round(y0 + h)], kind=kind, weight=weight, italic=it, color=HEX[color]))); return x0, y0, x0 + w, y0 + h
    def draw(s, kind, a, b, x0, y0, x1, y1, color, thick, took=0.35):
        pts = curve(kind, s.r, x0, y0, x1, y1); a, b = s.q(a), s.q(min(b, DUR)); xs, ys = [p[0] for p in pts], [p[1] for p in pts]; t = thick / 2
        s.rings.append(dict(p=pts, a=a, b=b, c=rgb(HEX[color]), w=thick, took=took, truth=[a, b, round(max(0, min(xs) - t)), round(max(0, min(ys) - t)), round(min(s.W, max(xs) + t)), round(min(s.H, max(ys) + t)), HEX[color], 0, dict(kind=kind, width=thick, took=round(took, 3), pts=[[round(x, 1), round(y, 1)] for x, y in pts])]))
    # what a scene can be
    def crowd(s, t, d):
        """A sentence, word by word, in sizes and weights that change, close together and over each other, all staying till the end."""
        ws = s.say.pop().split(); n = len(ws); step = (d - 0.7) / n; y = s.H * s.r.uniform(0.28, 0.4); x = s.W * s.r.uniform(0.12, 0.25); big = s.r.randrange(n)
        for i, w in enumerate(ws):
            size = int(s.W * (s.r.choice([0.075, 0.09]) if i != big else 0.17)); m = print_(w, s.f['bold'][0], size, 0)[1]
            if x + m > s.W * 0.92: x = s.W * s.r.uniform(0.08, 0.2); y += s.W * s.r.uniform(0.09, 0.14)
            tilt = s.r.choice([0, 0, 0, s.r.uniform(-14, 14)]); b = s.word(w, s.r.choice(['thin', 'plain', 'bold', 'black', 'serif']), size, x, y, t + 0.05 + i * step, t + d, s.r.choice(['white', 'white', 'white', 'red', 'yellow']), tilt, s.r.choice(['cut', 'cut', 'fade']), True, i); x = b[2] + s.W * s.r.uniform(-0.012, 0.03)
    def quick(s, t, d):
        """One word after another in the same place, each a tenth to a quarter of a second."""
        q = t + 0.1; ws = QUICK[s.half][:]; s.r.shuffle(ws); look, size = s.r.choice(['black', 'bold', 'serif', 'thin']), int(s.W * s.r.choice([0.12, 0.2]))
        while q < t + d - 0.3 and ws: g = s.r.choice([0.1, 0.134, 0.17, 0.25]); s.word(ws.pop(), look, size, s.W / 2, s.H * 0.5, q, q + g, s.r.choice(['white', 'white', 'yellow'])); q += g
    def marked(s, t, d):
        """A calm line with lines drawn on it by hand, thin or thick, some touching the letters."""
        ws = s.say.pop().split(); c = len(ws) // 2; size = int(s.W * 0.07); boxes = [s.word(' '.join(p), s.r.choice(['plain', 'bold', 'serif']), size, s.W / 2, s.H * 0.42 + i * size * 1.9, t + 0.1 + i * 0.25, t + d, 'white', 0, s.r.choice(['cut', 'fade'])) for i, p in enumerate([ws[:c], ws[c:]])]
        col, th = s.r.choice(['red', 'yellow', 'white', 'green']), s.r.choice([3, 4, 6, 9]); x0, y0, x1, y1 = s.r.choice(boxes); w = (x1 - x0) * s.r.uniform(0.35, 0.6); x = x0 + (x1 - x0 - w) * s.r.random(); g = s.r.choice([2, 10, 18])
        k = s.r.choice(['ring', 'line', 'zig', 'line']); s.draw(k, t + 0.7, t + d, *((x - g, y0 - g, x + w + g, y1 + g) if k == 'ring' else (x, y1 + g - 4, x + w, y1 + g + 12)), col, th)
        if s.r.random() < 0.7: X, Y = s.W * s.r.uniform(0.15, 0.6), s.H * s.r.choice([0.14, 0.7]); s.draw(s.r.choice(['arrow', 'tick', 'ring']), t + 1.0, t + d, X, Y, X + s.W * 0.17, Y + s.W * 0.15, col, th)
    def lean(s, t, d):
        """Big leaning words that lie over each other."""
        ws = [w for w in s.say.pop().split() if len(w) > 1][:3]; tilt = s.r.uniform(-16, 16)
        for i, w in enumerate(ws): s.word(w, s.r.choice(['slant', 'black', 'thin']), int(s.W * s.r.uniform(0.15, 0.21)), s.W * (0.36 + 0.14 * i), s.H * 0.4 + i * s.W * 0.125, t + 0.1 + 0.2 * i, t + d, s.r.choice(['white', 'yellow', 'red']), tilt + s.r.uniform(-4, 4), z=i)
    def hidden(s, t, d):
        """Short words with a big one over part of them."""
        a, b = [w for w in s.say.pop().split() if len(w) < 4][:2] or ['to'], [w for w in s.say.pop().split() if len(w) > 3][:1] or ['money']; y = s.H * 0.45
        for i, w in enumerate(a): s.word(w, 'thin' if i else 'plain', int(s.W * 0.1), s.W * (0.3 + 0.35 * i), y - s.W * 0.075, t + 0.1 + 0.15 * i, t + d, 'white')
        s.word(b[0], 'black', int(s.W * 0.2), s.W / 2, y + s.W * 0.03, t + 0.4, t + d, 'red', z=5)
    def flicker(s, t, d): s.word(' '.join(s.say.pop().split()[:3]), s.r.choice(['bold', 'thin']), int(s.W * 0.09), s.W / 2, s.H * 0.5, t + 0.1, t + d - 0.1, 'white', blink=s.r.choice([5, 8]))
    def small(s, t, d):
        L = [s.say[i % len(s.say)] for i in range(3)]; k = int(s.W * 0.03)
        for i, l in enumerate(L): s.word(l, 'plain', k, s.W * 0.12, s.H * 0.75 + i * k * 1.5, t, t + d, 'white', left=True)
        s.word(s.say.pop().split()[-1], 'bold', int(s.W * 0.13), s.W / 2, s.H * 0.35, t + 0.2, t + d, 'yellow', on='fade')
    def kannada(s, t, d): w = s.r.choice(KNW[s.half]); s.word(w, 'kn', int(s.W * 0.13), s.W / 2, s.H * 0.4, t + 0.1, t + d, 'white', on='fade'); s.word(' '.join(s.say.pop().split()[:4]), 'plain', int(s.W * 0.06), s.W / 2, s.H * 0.55, t + 0.5, t + d, 'yellow')
    def bare(s, t, d):
        x, y, w, h = s.r.uniform(0.08, 0.3), s.r.uniform(0.12, 0.35), 0.5, 0.3; s.pips.append(dict(a=s.q(t + 0.4), b=s.q(t + d - 0.3), x=x, y=y, w=w, h=h, film=s.r.choice(FILMS[s.half]), at=s.r.uniform(0, 1.5)))
    def plan(s):
        kinds = ['crowd', 'quick', 'marked', 'lean', 'hidden', 'flicker', 'small', 'bare', 'kannada', 'marked', 'crowd', 'quick']; k = zlib.crc32(s.name.encode()) % 12; t = 0.0; first = True; last = ''
        while t < DUR - 1.0:
            kind = kinds[k % 12]; k += 5; d = dict(crowd=2.6, quick=1.5, marked=2.4, lean=1.4, hidden=1.3, flicker=1.2, small=1.6, bare=1.6, kannada=1.7)[kind]
            if t + d > DUR - 1.0: d = DUR - t
            t = s.q(t); film = s.r.choice([f for f in FILMS[s.half] if f != last]); last = film; way = 'none' if first else s.r.choice(['cut', 'cut', 'cut', 'flash', 'dissolve']); first = False
            s.shots.append(dict(t=t, d=d, film=film, at=s.r.uniform(0, 1.5), dim=s.r.uniform(0.35, 0.75), zoom=s.r.uniform(-0.05, 0.09), way=way)); 
            if way != 'none': s.cuts.append([t, way])
            getattr(s, kind)(t, d); t += d
            if len(s.say) < 3: s.say += [q for q in SAY[s.half] if q not in s.say]
        # Two of the free clips have cuts of their own. They are in the video, so they belong on the answer sheet.
        for q in s.shots:
            for c in OWN.get(q['film'], []):
                x = s.q(q['t'] + (c - q['at']))
                if q['t'] + 0.12 < x < q['t'] + q['d'] - 0.12: s.cuts.append([x, 'cut'])
        s.cuts.sort(key=lambda c: c[0])
    def movie(s, name, at, d, w, h):
        n = int(d * s.fps) + 12; raw = subprocess.run(['ffmpeg', '-v', 'error', '-stream_loop', '-1', '-ss', str(at), '-i', str(HERE / f'../media/{name}.mp4'), '-vf', f'fps={s.fps},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}', '-frames:v', str(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
        return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)
    def make(s):
        s.plan(); W, H, F = s.W, s.H, s.fps
        if os.environ.get('SHEET'): return s.sheet()
        bg = [s.movie(q['film'], q['at'], q['d'] + 0.5, W, H) for q in s.shots]; pip = [s.movie(q['film'], q['at'], q['b'] - q['a'], int(q['w'] * W), int(q['h'] * H)) for q in s.pips]; kb = s.r.choice([900, 1400, 2200])
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(F), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-b:v', f'{kb}k', '-maxrate', f'{kb * 2}k', '-bufsize', f'{kb * 2}k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(OUT / f'{s.name}.mp4')], stdin=subprocess.PIPE)
        def back(i, t):
            q, v = s.shots[i], bg[i]; u = (t - q['t']) / q['d']; f = v[min(len(v) - 1, max(0, int((t - q['t']) * F)))]; z = 1.06 + q['zoom'] * u; w, h = int(W / z), int(H / z); x, y = (W - w) // 2 + int(6 * math.sin(t * 4)), (H - h) // 2 + int(5 * math.cos(t * 3.1)); x, y = min(max(0, x), W - w), min(max(0, y), H - h)
            return np.asarray(Image.fromarray(f[y:y + h, x:x + w]).resize((W, H), Image.BILINEAR), np.float32) * q['dim']
        for n in range(int(DUR * F)):
            t = n / F + 1e-6; i = max(k for k, q in enumerate(s.shots) if q['t'] <= t); q = s.shots[i]; f = back(i, t)
            if i + 1 < len(s.shots) and s.shots[i + 1]['way'] == 'dissolve' and s.shots[i + 1]['t'] - t < 0.2: k = (0.2 - (s.shots[i + 1]['t'] - t)) / 0.4; f = f * (1 - k) + back(i + 1, t) * k
            if q['way'] == 'dissolve' and t - q['t'] < 0.2: k = 0.5 + (t - q['t']) / 0.4; f = f * k + back(i - 1, t) * (1 - k)
            f = f.copy()
            for g, v in zip(s.pips, pip):
                if g['a'] <= t < g['b']: x, y = int(g['x'] * W), int(g['y'] * H); w = v[min(len(v) - 1, int((t - g['a']) * F))]; f[y:y + w.shape[0], x:x + w.shape[1]] = w
            for g in sorted(s.items, key=lambda g: (g['a'] if not g['z'] else 0, g['z'])):
                if not g['a'] <= t < g['b'] or (g['blink'] and int((t - g['a']) * g['blink'] * 2) % 2): continue
                a = min(1, (t - g['a']) / 0.2 + 0.1) if g['on'] == 'fade' else 1; m = np.asarray(g['m'], np.float32) / 255 * a; x, y = int(round(g['x'])), int(round(g['y'])); X0, Y0, X1, Y1 = max(0, x), max(0, y), min(W, x + m.shape[1]), min(H, y + m.shape[0])
                if X1 > X0 and Y1 > Y0: k = m[Y0 - y:Y1 - y, X0 - x:X1 - x, None]; f[Y0:Y1, X0:X1] = f[Y0:Y1, X0:X1] * (1 - k) + np.array(g['c'], np.float32) * k
            for g in s.rings:
                if not g['a'] <= t < g['b']: continue
                P = g['p']; c = max(2, int(len(P) * min(1, (t - g['a'] + 1 / F) / g['took'])))
                if g.get('c0') != c: im = Image.new('L', (W * 2, H * 2)); ImageDraw.Draw(im).line([(x * 2, y * 2) for x, y in P[:c]], fill=255, width=g['w'] * 2, joint='curve'); k = np.asarray(im.resize((W, H), Image.LANCZOS), np.float32)[..., None] / 255; ys, xs = np.nonzero(k[..., 0]); g['c0'], g['box'] = c, (max(0, ys.min()), ys.max() + 1, max(0, xs.min()), xs.max() + 1); g['k'] = k[g['box'][0]:g['box'][1], g['box'][2]:g['box'][3]]
                Y0, Y1, X0, X1 = g['box']; f[Y0:Y1, X0:X1] = f[Y0:Y1, X0:X1] * (1 - g['k']) + np.array(g['c'], np.float32) * g['k']
            if q['way'] == 'flash' and t - q['t'] < 0.18: k = 1 - (t - q['t']) / 0.18; f = f + (255 - f) * k
            p.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
        p.stdin.close(); p.wait(); s.sheet()
    def sheet(s): W, H = s.W, s.H; (OUT / f'{s.name}.json').write_text(json.dumps(dict(id=s.name, set='held' if s.half == 'held' else 'tune', unit=[W, H], end=DUR, cuts=s.cuts, opening='none', ending='none', layers=[[g['a'], g['b'], g['x'], g['y'], g['x'] + int(g['w'] * W) / W, g['y'] + int(g['h'] * H) / H] for g in s.pips], texts=[g['truth'] for g in s.items], strokes=[g['truth'] for g in s.rings]), ensure_ascii=False))
for h, half in enumerate(['tune', 'held'] if __name__ == '__main__' else []):
    for n in range(N):
        if PICK.search(f'{half}-{n}'): Edit(f'{half}-{n}', half, 1000 * h + n * 7 + 5).make(); print(half, n, flush=True)
