"""Makes test videos of fast words, as people set them for reels: thin beside bold, tight letters, words of a third of a second that
come one after another, blur, dark red on black, coloured cards, small print. Drawn without any of our code, with fonts we do not have
(Inter Display, Liberation Sans; Kannada in Noto). Writes NAME.mp4 and NAME.json with every single word, its place, time and look.
Usage: python3 tests/text/kinetic.py OUT [REGEX]    Look at them with: node tests/text/fast.mjs OUT --set=tune"""
import json, random, re, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = Path(__file__).resolve().parent; OUT = Path(sys.argv[1]); PICK = re.compile(sys.argv[2] if len(sys.argv) > 2 else '.'); OUT.mkdir(parents=True, exist_ok=True)
FPS, DUR = 24, 6.0
I = '/usr/share/fonts/opentype/inter/InterDisplay-%s.otf'; L = '/usr/share/fonts/truetype/liberation/LiberationSans-%s.ttf'
KN = str(HERE / '../../node_modules/@fontsource-variable/noto-sans-kannada/files/noto-sans-kannada-kannada-wght-normal.woff2')
FACES = {'thin': (I % 'ExtraLight', 200), 'light': (I % 'Light', 300), 'plain': (L % 'Regular', 400), 'bold': (I % 'Bold', 700), 'heavy': (L % 'Bold', 700), 'black': (I % 'Black', 900)}
SLANT = {'thin': I % 'ExtraLightItalic', 'light': I % 'LightItalic', 'plain': L % 'Italic', 'bold': I % 'BoldItalic', 'heavy': L % 'BoldItalic', 'black': I % 'BlackItalic'}
WORDS = {  # different words in the two halves, so that nothing can be learned by heart
    'tune': dict(one='money time sleep city night coffee train music family summer winter dream energy phone camera light street water'.split(), two=['7 days', '3 cities', 'and nights', 'no sleep', 'one camera', 'my street', 'the plan', 'so close'],
                 say=['i used to wake up early', 'nobody told me about this', 'the first month was hard', 'then the orders came in', 'we moved to a new city', 'this is where it changed', 'i quit my job in june', 'every morning at five'],
                 kn=['ನಮಸ್ಕಾರ', 'ಒಳ್ಳೆಯ ದಿನ', 'ಹೊಸ ಊಟ', 'ಮೈಸೂರು']),
    'held': dict(one='friends school paper garden river mountain doctor market picture window kitchen story reason future number answer letter office'.split(), two=['9 months', '2 brothers', 'and rain', 'no money', 'one letter', 'our school', 'the end', 'too late'],
                 say=['she never came back home', 'people laughed at the idea', 'the second try went better', 'now the shop is open', 'they asked for a refund', 'here is what i learned', 'it took us four years', 'write it down tonight']
                 , kn=['ಕರ್ನಾಟಕ', 'ಶುಭ ರಾತ್ರಿ', 'ಬನ್ನಿ ನೋಡೋಣ', 'ನಮ್ಮ ಊರು'])}
WHITE, RED, DEEP, INK = (250, 250, 248), (196, 10, 8), (120, 4, 8), (18, 18, 20)
fonts = {}
def face(kind, slant, size):
    k = (kind, slant, size)
    if k not in fonts:
        if kind.startswith('kn'): f = ImageFont.truetype(KN, size); f.set_variation_by_axes([800 if kind == 'knbold' else 400])
        else: f = ImageFont.truetype(SLANT[kind] if slant else FACES[kind][0], size)
        fonts[k] = f
    return fonts[k]
def word(text, kind, slant, size, track):
    """One word as a mask with its advance; `track` in shares of the size, between letters."""
    f = face(kind, slant, size); pad = size
    if kind.startswith('kn'):
        w = int(f.getlength(text)); m = Image.new('L', (w + 2 * pad, size * 3)); ImageDraw.Draw(m).text((pad, size * 2), text, font=f, fill=255, anchor='ls'); return m, w, pad
    S = 4; F = face(kind, slant, size * S); xs, x = [], 0.0
    for i, c in enumerate(text): xs.append(x); x += (F.getlength(text[i:i + 2]) - F.getlength(text[i + 1:i + 2]) if i + 1 < len(text) else F.getlength(c)) + track * size * S
    m = Image.new('L', (int(x) + 2 * pad * S, size * 3 * S)); d = ImageDraw.Draw(m)
    for c, q in zip(text, xs):
        one = Image.new('L', m.size); ImageDraw.Draw(one).text((pad * S + q, size * 2 * S), c, font=F, fill=255, anchor='ls'); m = Image.fromarray(np.maximum(np.asarray(m), np.asarray(one)))
    return m.resize((m.width // S, m.height // S), Image.LANCZOS), x / S - track * size, pad
class Film:
    def __init__(s, name, half, W, H, seed): s.name, s.half, s.W, s.H, s.r, s.items, s.backs = name, half, W, H, random.Random(seed), [], []
    def lay(s, lines, x, y, size, t0, t1, track, align='center', lead=1.0, step=0.0, way='cut', leave='cut', small=False):
        """lines: lists of (text, kind, slant, colour). `step`: seconds between one word and the next."""
        n = 0
        for j, l in enumerate(lines):
            ms = [word(t, k, sl, size, track) for t, k, sl, _ in l]; gap = size * (0.27 + track); tot = sum(m[1] for m in ms) + gap * (len(ms) - 1); q = x * s.W - (tot / 2 if align == 'center' else 0 if align == 'left' else tot); base = y * s.H + (j - (len(lines) - 1) / 2) * size * lead + size * 0.3
            for (t, k, sl, c), (m, adv, pad) in zip(l, ms):
                a = np.asarray(m); ys, xs = np.nonzero(a > 90); px, py = q - pad, base - size * 2; box = [px + xs.min(), py + ys.min(), px + xs.max() + 1, py + ys.max() + 1]
                s.items.append(dict(m=m, x=px, y=py, c=c, t0=t0 + n * step, t1=t1, way=way, leave=leave, truth=dict(w=t, line=j, start=round(t0 + n * step, 3), end=round(t1, 3), x=(box[0] + box[2]) / 2 / s.W, y=(box[1] + box[3]) / 2 / s.H, width=(box[2] - box[0]) / s.W, h=(box[3] - box[1]) / s.H, weight=800 if k == 'knbold' else 400 if k == 'kn' else FACES[k][1], italic=bool(sl), color='#%02x%02x%02x' % c, small=small, lang='kn' if k.startswith('kn') else 'en')))
                q += adv + gap; n += 1
    def back(s, t0, t1, kind, **o): s.backs.append((t0, t1, kind, o))
    def movie(s, name, at, t0, t1):
        n = int((t1 - t0) * FPS) + 2; raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(at), '-i', str(HERE / f'../media/{name}.mp4'), '-vf', f'fps={FPS},scale={s.W}:{s.H}:force_original_aspect_ratio=increase,crop={s.W}:{s.H}', '-frames:v', str(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
        return np.frombuffer(raw, np.uint8).reshape(-1, s.H, s.W, 3)
    def write(s):
        W, H = s.W, s.H; rng = np.random.default_rng(s.r.randrange(10 ** 6)); p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-b:v', '1500k', '-maxrate', '2400k', '-bufsize', '3000k', '-pix_fmt', 'yuv420p', '-g', '60', str(OUT / f'{s.name}.mp4')], stdin=subprocess.PIPE); made = {}
        for i in range(int(DUR * FPS)):
            t = i / FPS; t0, t1, kind, o = next(b for b in reversed(s.backs) if b[0] <= t + 1e-6)
            if kind == 'card':
                if t0 not in made:
                    grain = Image.fromarray((rng.random((H // 6, W // 6)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2)); g = (np.asarray(grain, np.float32) - 128) / 128 * o.get('rough', 10); made[t0] = np.clip(np.array(o['c'], np.float32) + g[..., None], 0, 255)
                f = made[t0].copy()
            else:
                if t0 not in made: made[t0] = s.movie(o['name'], o.get('at', 0), t0, t1)
                v = made[t0]; f = v[min(len(v) - 1, int(round((t - t0) * FPS)))].astype(np.float32) * o.get('dim', 0.5)
            for q in s.items:
                if not q['t0'] - 1e-6 <= t < q['t1'] - 1e-6: continue
                a, blur, sc = 1.0, 0.0, 1.0; u = (t - q['t0']) / 0.22; v = (q['t1'] - t) / 0.15
                if u < 1: a, blur, sc = dict(cut=(1, 0, 1), fade=(u, 0, 1), blur=(u, (1 - u) * 9, 1), zoom=(min(1, u * 2), (1 - u) * 5, 1 + 0.5 * (1 - u) ** 2))[q['way']]
                if v < 1 and q['leave'] != 'cut': a = min(a, v)
                if a <= 0: continue
                m, x, y = q['m'], q['x'], q['y']
                if sc != 1: w2, h2 = int(m.width * sc), int(m.height * sc); x, y = W / 2 + (x - W / 2) * sc, H / 2 + (y - H / 2) * sc; m = m.resize((w2, h2), Image.BILINEAR)
                if blur > 0.3: m = m.filter(ImageFilter.GaussianBlur(blur))
                x, y = int(round(x)), int(round(y)); X0, Y0, X1, Y1 = max(0, x), max(0, y), min(W, x + m.width), min(H, y + m.height)
                if X1 <= X0 or Y1 <= Y0: continue
                k = np.asarray(m, np.float32)[Y0 - y:Y1 - y, X0 - x:X1 - x, None] / 255 * a; f[Y0:Y1, X0:X1] = f[Y0:Y1, X0:X1] * (1 - k) + np.array(q['c'], np.float32) * k
            p.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
        p.stdin.close(); p.wait(); cards = [dict(start=b[0], end=b[1], color='#%02x%02x%02x' % b[3]['c']) for b in s.backs if b[2] == 'card']
        (OUT / f'{s.name}.json').write_text(json.dumps(dict(id=s.name, set=s.half, dur=DUR, words=[q['truth'] for q in s.items], cards=cards), ensure_ascii=False))
def make(half, n, seed):
    W, H = [(960, 720), (720, 1280)][n % 3 == 2]; f = Film(f'k{half[0]}-{n}', half, W, H, seed); r, V = f.r, WORDS[half]; one = V['one'][:]; r.shuffle(one); say = V['say'][:]; r.shuffle(say); two = V['two'][:]; r.shuffle(two); t = 0.0
    movies = ['b_astro', 'b_cat', 'b_coffee', 'b_rocket', 'b_moto', 'b_grass', 'b_bikes', 'b_bigbuckbunny']; big = 1 if W > H else 0.95; k = n; track = lambda: r.choice([-0.07, -0.06, -0.05, -0.03])
    while t < DUR - 0.8:
        kind = ['pair', 'stack', 'mixed', 'quick', 'card', 'dark', 'print', 'kannada'][k % 8]; k += 3; d = 0
        thin, bold = r.choice(['thin', 'light', 'plain']), r.choice(['bold', 'heavy', 'black']); T = track(); go = r.choice(['cut', 'fade', 'blur']); dim = r.uniform(0.3, 0.55); film = dict(name=r.choice(movies), at=r.uniform(0, 3), dim=dim)
        if kind == 'pair':
            d = 1.9; f.back(t, t + d, 'movie', **film); a, b = two.pop().split(' '); s = int(74 * big); x = r.uniform(0.35, 0.6)
            f.lay([[(a, thin, False, WHITE)]], x, 0.42, s, t + 0.1, t + 1.0, T, way=go); f.lay([[(b, bold, r.random() < .4, r.choice([RED, WHITE]))]], x, 0.42 + s * 0.95 / H, s, t + 0.3, t + 1.0, T)
            f.lay([[(one.pop(), bold, False, WHITE)]], x, 0.42 + s * 0.95 / H, s, t + 1.0, t + 1.4, T); f.lay([[(one.pop(), thin, False, r.choice([WHITE, DEEP, RED]))]], x, 0.42, s, t + 1.0, t + d, T, way=go)
        elif kind == 'stack':
            d = 1.5; f.back(t, t + d, 'movie', **film); ws = say.pop().split(' '); c = len(ws) // 2; s = int(r.choice([30, 36, 48]) * big); f.lay([[(w, thin, False, WHITE) for w in ws[:c]], [(w, bold, False, WHITE) for w in ws[c:]]], r.choice([0.1, 0.3]) if W > H else 0.08, r.uniform(0.35, 0.6), s, t + 0.1, t + r.choice([0.9, d]), T, align='left', lead=0.95, step=r.choice([0, 0.12]), way=go)
        elif kind == 'mixed':
            d = 1.6; f.back(t, t + d, 'movie', **film); ws = say.pop().split(' '); c = (len(ws) + 1) // 2; hot = r.sample(range(len(ws)), 2); col = r.choice([RED, WHITE]); st = [(w, bold if i in hot else thin, i in hot and col == RED, col if i in hot else WHITE) for i, w in enumerate(ws)]; f.lay([st[:c], st[c:]], 0.5, r.uniform(0.4, 0.6), int(r.choice([44, 58]) * big), t + 0.15, t + d, T, lead=0.95, way=go, leave=r.choice(['cut', 'fade']))
        elif kind == 'quick':
            d = 1.6; f.back(t, t + d, 'movie', **film); s = int(r.choice([64, 90]) * big); g = r.choice([0.3, 0.38]); q = t + 0.1
            while q + g < t + d and one: f.lay([[(one.pop(), r.choice([thin, bold]), False, r.choice([WHITE, WHITE, RED]))]], 0.5, 0.5, s, q, q + g, T); q += g
        elif kind == 'card':
            d = 1.7; c = r.choice([(222, 30, 24), (236, 234, 230), (24, 60, 160)]); f.back(t, t + d, 'card', c=c, rough=r.choice([6, 14])); ink = INK if c[0] > 230 else WHITE; ws = say.pop().split(' '); c2 = (len(ws) + 1) // 2
            f.lay([[(w, thin, False, ink) for w in ws[:c2]]], 0.5, 0.45, int(76 * big), t + 0.1, t + 0.9, T, way='zoom'); f.lay([[(w, bold, False, ink) for w in ws[c2:]]], 0.5, 0.45, int(76 * big), t + 0.9, t + d, T, leave='fade')
        elif kind == 'dark':
            d = 1.7; f.back(t, t + d, 'card', c=(0, 0, 0), rough=0); ws = say.pop().split(' '); s = int(34 * big); f.lay([[(w, bold, True, DEEP if r.random() < .5 else RED) for w in ws]], 0.5, 0.5, s, t + 0.05, t + d, T, way=r.choice(['cut', 'fade']))
        elif kind == 'print':
            d = 1.4; f.back(t, t + d, 'card', c=(214, 40, 30), rough=12); f.lay([[(w, 'thin', False, WHITE) for w in say[i % len(say)].split(' ')] for i in range(4)] if say else [], 0.3, 0.88, 13, t, t + d, -0.05, lead=1.0, small=True); f.lay([[(one.pop(), thin, False, WHITE), (one.pop(), bold, False, WHITE)]], 0.5, 0.5, int(54 * big), t + 0.15, t + d, T, way=go)
        else:
            d = 1.5; f.back(t, t + d, 'movie', **film); a, b = r.sample(V['kn'], 2); f.lay([[(w, 'knbold', False, WHITE) for w in a.split(' ')]], 0.5, 0.5, int(64 * big), t + 0.1, t + 0.8, 0, way=go); f.lay([[(w, r.choice(['kn', 'knbold']), False, r.choice([WHITE, RED])) for w in b.split(' ')]], 0.5, 0.5, int(64 * big), t + 0.8, t + d, 0)
        t += d
        if len(one) < 6: one += [w for w in V['one'] if w not in one]
        if len(say) < 2: say += [w for w in V['say'] if w not in say]
        if not two: two = V['two'][:]
    f.items = [q for q in f.items if q['t0'] < DUR - 0.2]
    for q in f.items: q['t1'] = min(q['t1'], DUR); q['truth']['end'] = min(q['truth']['end'], DUR)
    f.write()
for h, half in enumerate(['tune', 'held']):
    for n in range(12):
        if PICK.search(f'k{half[0]}-{n}'): make(half, n, 100 * h + n + 41); print(half, n, flush=True)
